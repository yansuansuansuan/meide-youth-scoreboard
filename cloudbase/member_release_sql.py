"""Build a fail-closed, atomic membership cutover transaction; never deploy by itself."""
from hashlib import sha256
from pathlib import Path

HERE = Path(__file__).resolve().parent
LEGACY = {"md_profiles": "uid", "md_children": "id", "md_activities": "id", "md_records": "id"}

def literal(s):
    return "'" + s.replace("'", "''") + "'"

def fingerprint(table, key, schema="public"):
    return f"(SELECT ROW(count(*), md5(coalesce(string_agg(md5(to_jsonb(t)::text), '' ORDER BY t.{key}), ''))) FROM {schema}.{table} t)"

def transaction(*, test_hook="", create_snapshot=False):
    files = sorted((HERE / "migrations").glob("*.sql"))
    base = [f for f in files if f.name.startswith("20261209")]
    member = [f for f in files if f.name.startswith(("20261211", "20261216"))]
    if len(base) != 2 or len(member) != 13 or not {'20261216090300_member_phone_registration.sql','20261216090400_member_contact_lock.sql'}.issubset({f.name for f in member}) or len(files) != len(base) + len(member):
        raise RuntimeError("Unexpected release migration set; review scope before release")
    hashfile = lambda p: sha256(p.read_bytes()).hexdigest()
    sql = ["BEGIN;", "SET LOCAL lock_timeout = '4s';", "SET LOCAL statement_timeout = '40s';",
           "LOCK TABLE " + ", ".join("public." + t for t in (*LEGACY, "cloudbase_schema_migrations")) + " IN SHARE ROW EXCLUSIVE MODE;"]
    for f in base:
        sql.append(f"""DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM public.cloudbase_schema_migrations
          WHERE version={literal(f.stem)} AND checksum={literal(hashfile(f))}) THEN
          RAISE EXCEPTION 'Unexpected legacy migration baseline'; END IF; END $$;""")
    for f in member:
        sql.append(f"""DO $$ BEGIN IF EXISTS (SELECT 1 FROM public.cloudbase_schema_migrations
          WHERE version={literal(f.stem)}) THEN
          RAISE EXCEPTION 'Membership migration already recorded; abort and reconcile'; END IF; END $$;""")
    if create_snapshot:
        protected = (HERE / "release" / "legacy-snapshot.sql").read_text(encoding="utf-8")
        if protected.count("\nBEGIN;") != 1 or not protected.rstrip().endswith("COMMIT;"):
            raise RuntimeError("Unexpected snapshot transaction wrapper")
        snapshot = protected.split("\nBEGIN;",1)[1].rsplit("COMMIT;",1)[0]
        sql.append(snapshot)
    sql.append("CREATE TEMP TABLE md_release_before ON COMMIT DROP AS SELECT " + ", ".join(
        f"{fingerprint(t,k)}::text AS {t}" for t,k in LEGACY.items()) + ";")
    backup_condition = " OR ".join(
        f"b.{t} IS DISTINCT FROM {fingerprint(t.removeprefix('md_'), k, 'meide_release_backup_v1')}::text"
        for t,k in LEGACY.items()
    )
    sql.append(f"""DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_temp.md_release_before b WHERE {backup_condition}) THEN
      RAISE EXCEPTION 'Legacy backup differs from production; take a fresh verified snapshot';
      END IF; END $$;""")
    for f in member:
        sql += [f.read_text(), "INSERT INTO public.cloudbase_schema_migrations(version, checksum) VALUES ("
                + literal(f.stem) + ", " + literal(hashfile(f)) + ");"]
    if test_hook:
        sql.append(test_hook)  # Used only by the isolated regression fixture.
    condition = " OR ".join(f"b.{t} IS DISTINCT FROM {fingerprint(t,k)}::text" for t,k in LEGACY.items())
    sql.append(f"""DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_temp.md_release_before b WHERE {condition}) THEN
      RAISE EXCEPTION 'Historical data changed, rolling back entire membership release';
      END IF; END $$;""")
    return "\n".join(sql + ["COMMIT;"])

if __name__ == "__main__":
    print(transaction())
