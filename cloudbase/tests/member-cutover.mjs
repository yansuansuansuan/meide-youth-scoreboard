import {PGlite} from '@electric-sql/pglite';
import {readFile, readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const db = new PGlite();
try {
  const dir = 'cloudbase/migrations';
  const base = (await readdir(dir)).filter(n=>n.startsWith('20261209')).sort();
  const auth = await readFile('cloudbase/tests/member-auth-stub.sql','utf8');
  await db.exec(auth);
  await db.exec(await readFile(dir+'/'+base[0],'utf8'));
  await db.exec(`
      CREATE TABLE public.cloudbase_schema_migrations(version text primary key,checksum text not null,applied_at timestamptz default now());
      INSERT INTO public.md_profiles(uid,name,role) VALUES('dummy-staff','Synthetic Staff','admin');
      INSERT INTO public.md_children(id,name) VALUES('dummy-child','Synthetic Child');
      INSERT INTO public.md_activities(id,name,date) VALUES('dummy-event','Synthetic Event','2026-12-16');
      INSERT INTO public.md_records(id,child_id,activity_id,delta,note) VALUES('dummy-record','dummy-child','dummy-event',12,'synthetic fixture');`);
  for(const f of base) {
    const hash=createHash('sha256').update(await readFile(dir+'/'+f)).digest('hex');
    await db.query('INSERT INTO public.cloudbase_schema_migrations(version,checksum) VALUES($1,$2)',[f.slice(0,-4),hash]);
  }
  await db.exec(await readFile('cloudbase/release/legacy-snapshot.sql','utf8'));
  await db.exec('SET ROLE authenticated');
  await assert.rejects(db.query('SELECT * FROM meide_release_backup_v1.records'), /permission denied/);
  await db.exec('RESET ROLE');
  assert.equal(Number((await db.query('SELECT delta FROM meide_release_backup_v1.records')).rows[0].delta), 12);
  console.log('PASS private snapshot and restore validation; application role denied');
  const count = async () => Number((await db.query('SELECT count(*) AS c FROM public.cloudbase_schema_migrations')).rows[0].c);
  const points = async () => Number((await db.query('SELECT delta FROM public.md_records WHERE id=$1',['dummy-record'])).rows[0].delta);
  const broken = execFileSync('python3',['-c','from cloudbase.member_release_sql import transaction; print(transaction(test_hook="UPDATE public.md_records SET delta=99;"))'],{encoding:'utf8'});
  await assert.rejects(db.exec(broken),/Historical data changed/);
  await db.exec('ROLLBACK;');
  assert.equal(await count(),2);
  assert.equal(await points(),12);
  const sql = execFileSync('python3',['cloudbase/member_release_sql.py'],{encoding:'utf8'});
  await db.exec(sql);
  assert.equal(await count(),13);
  assert.equal(await points(),12);
  await assert.rejects(db.exec(sql),/Membership migration already recorded/);
  await db.exec('ROLLBACK;');
  assert.equal(await count(),13);
  console.log('PASS atomic cutover, row-level historical-data guard, forced rollback, and duplicate-release rejection');
} finally { await db.close(); }
