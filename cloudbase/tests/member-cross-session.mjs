// Isolated PostgreSQL only: synthetic identities, fresh transaction for every RPC,
// reopen the data directory at each role transition. Never touches CloudBase.
import {PGlite} from '@electric-sql/pglite';
import {readFile,readdir,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const dir=await mkdtemp(join(tmpdir(),'meide-qa-'));
let db=new PGlite(dir);
const reopen=async()=>{await db.close();db=new PGlite(dir)};
function as(uid){
 return (action,data={})=>db.transaction(async tx=>{
  await tx.exec('SET LOCAL ROLE authenticated');
  await tx.query("SELECT set_config('request.jwt.claim.sub',$1,true)",[uid]);
  return (await tx.query('SELECT public.member_work($1,$2::jsonb) AS v',[action,JSON.stringify(data)])).rows[0].v;
 });
}
const admin=as('qa-admin'),parent=as('qa-parent-a'),other=as('qa-parent-b'),vol=as('qa-volunteer');
try {
 const migrations=(await readdir('cloudbase/migrations')).sort().filter(f=>f.endsWith('.sql')&&!f.includes('seed'));
 for(const p of ['tests/member-auth-stub.sql',...migrations.map(m=>'migrations/'+m),'tests/member-permissions.sql']){
  await db.exec(await readFile('cloudbase/'+p,'utf8'));
 }
 const event={title:'公益活动',date:'2027-01-09',venue:'虚构甲馆',startTime:'08:30',endTime:'09:30'};
 const {id:eventId}=await admin('create_event',event);
 const {id:otherId}=await admin('create_event',{...event,venue:'虚构乙馆'});
 const {id:later}=await admin('create_event',{...event,startTime:'14:30',endTime:'15:10'});
 const {id:old}=await admin('create_event',{date:event.date,title:event.title});
 assert.equal(new Set([eventId,otherId,later,old]).size,4);
 const unscheduled=(await admin('dashboard')).events.find(e=>e.id===old);
 for(const key of ['venue','startTime','endTime'])assert.equal(unscheduled[key],'');
 await assert.rejects(admin('create_event',event),/重复创建/);
 for(const diff of [{startTime:'23:61'},{startTime:'24:00'},{startTime:''},{endTime:'07:16'},{endTime:'08:30'},{venue:'甲'.repeat(121)}]){
  await assert.rejects(admin('create_event',{...event,...diff}),/时间|地点/);
 }
 assert.equal((await admin('dashboard')).events.length,4);
 await admin('assign',{eventId,username:'qa-volunteer',role:'sign'});
 await assert.rejects(vol('create_event',event),e=>e.code==='42501');
 await assert.rejects(vol('temporary',{eventId:otherId,group:'红组',name:'测试'}),/未获本场/);
 const {events}=await vol('dashboard');
 assert.equal(events.length,1);assert.equal(events[0].role,'sign');
 const sameEvent=e=>{for(const key of Object.keys(event))assert.equal(e[key],event[key])};
 sameEvent(events[0]);
 console.log('PASS same-day venue/time slots, legacy event input, duplicate/invalid times, assignment scoping');

 const temp=()=>vol('temporary',{eventId,group:'红组',name:'虚构称呼'});
 const {code}=await temp();assert.match(code,/^T-[0-9A-F]{32}$/);
 await reopen();
 const [a,b]=(await parent('dashboard')).children;
 const p={memberId:a.memberId,code};
 await assert.rejects(other('link',p),e=>e.code==='42501');
 const {referenceId:linkId}=await parent('link',{...p,code:' '+code.toLowerCase()+'\n'});
 assert.equal((await parent('link',p)).referenceId,linkId);
 await assert.rejects(parent('link',{...p,memberId:b.memberId}),/已被使用/);
 const second=await temp();
 await assert.rejects(parent('link',{...p,code:second.code}),/待审核申请/);
 const decision={linkId,status:'approved'};
 await assert.rejects(vol('link_status',decision),e=>e.code==='42501');
 await assert.rejects(parent('link_status',decision),e=>e.code==='42501');
 assert.equal((await parent('dashboard')).links[0].temporaryName,null);
 assert.equal((await other('dashboard')).links.length,0);
 await reopen();
 const links=(await admin('dashboard')).links;
 assert.equal(links.length,1);
 assert.equal(links[0].temporaryName,'虚构称呼');sameEvent(links[0]);
 await admin('link_status',decision);
 await assert.rejects(admin('link_status',decision),/刷新/);
 await reopen();
 const household=await parent('dashboard');
 assert.equal(household.links[0].status,'approved');
 const c=household.children.find(c=>c.memberId===a.memberId);
 assert.equal(c.activities.length,1);sameEvent(c.activities[0]);
 assert.equal(c.balance,a.balance+10);
 await assert.rejects(parent('link',{...p,code:second.code}),/本场活动已经关联/);
 assert.equal((await vol('dashboard')).events[0].roster.length,1);
 console.log('PASS separate sessions: temporary registration, family claim, staff approval, no duplicate points');
 const {referenceId}=await parent('link',{memberId:b.memberId,code:second.code});
 await admin('attend',{eventId,memberId:b.memberId,group:'红组'});
 await admin('link_status',{...decision,linkId:referenceId});
 assert.equal((await parent('dashboard')).children.find(c=>c.memberId===b.memberId).balance,b.balance+10);
 console.log('PASS consistent same-group direct check-in during pending approval');
}finally{
 await db.close();
 await rm(dir,{recursive:true,force:true});
}
