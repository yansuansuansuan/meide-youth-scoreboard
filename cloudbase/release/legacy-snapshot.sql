-- Production writes: run only as the institution's approved pre-release operator.
-- A protected copy in the same instance, not recovery from loss of the entire instance.
-- No row data is returned to the client.
BEGIN;
SET LOCAL lock_timeout = '4s';
SET LOCAL statement_timeout = '40s';
LOCK TABLE public.md_profiles, public.md_children, public.md_activities, public.md_records,
  public.cloudbase_schema_migrations IN SHARE MODE;
CREATE SCHEMA meide_release_backup_v1;
REVOKE ALL ON SCHEMA meide_release_backup_v1 FROM PUBLIC, anon, authenticated, service_role;
CREATE TABLE meide_release_backup_v1.profiles AS TABLE public.md_profiles;
CREATE TABLE meide_release_backup_v1.children AS TABLE public.md_children;
CREATE TABLE meide_release_backup_v1.activities AS TABLE public.md_activities;
CREATE TABLE meide_release_backup_v1.records AS TABLE public.md_records;
CREATE TABLE meide_release_backup_v1.migration_history AS TABLE public.cloudbase_schema_migrations;
REVOKE ALL ON ALL TABLES IN SCHEMA meide_release_backup_v1 FROM PUBLIC, anon, authenticated, service_role;
DO $$
DECLARE t text; r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
    IF has_schema_privilege(r, 'meide_release_backup_v1', 'USAGE') THEN
      RAISE EXCEPTION 'Backup schema not private for API role %', r;
    END IF;
  END LOOP;
  FOREACH t IN ARRAY ARRAY['profiles','children','activities','records'] LOOP
    EXECUTE format('CREATE TEMP TABLE restore_%1$I (LIKE public.md_%1$I INCLUDING CONSTRAINTS INCLUDING INDEXES) ON COMMIT DROP',t);
    EXECUTE format('INSERT INTO restore_%1$I SELECT * FROM meide_release_backup_v1.%1$I',t);
  END LOOP;
  ALTER TABLE restore_records ADD FOREIGN KEY(child_id) REFERENCES restore_children(id);
  ALTER TABLE restore_records ADD FOREIGN KEY(activity_id) REFERENCES restore_activities(id);
  IF EXISTS (SELECT * FROM restore_profiles EXCEPT ALL SELECT * FROM public.md_profiles)
     OR EXISTS (SELECT * FROM public.md_profiles EXCEPT ALL SELECT * FROM restore_profiles)
     OR EXISTS (SELECT * FROM restore_children EXCEPT ALL SELECT * FROM public.md_children)
     OR EXISTS (SELECT * FROM public.md_children EXCEPT ALL SELECT * FROM restore_children)
     OR EXISTS (SELECT * FROM restore_activities EXCEPT ALL SELECT * FROM public.md_activities)
     OR EXISTS (SELECT * FROM public.md_activities EXCEPT ALL SELECT * FROM restore_activities)
     OR EXISTS (SELECT * FROM restore_records EXCEPT ALL SELECT * FROM public.md_records)
     OR EXISTS (SELECT * FROM public.md_records EXCEPT ALL SELECT * FROM restore_records) THEN
    RAISE EXCEPTION 'Release backup restore differs from legacy tables';
  END IF;
END $$;
SELECT 'protected snapshot and temporary restore matched' AS result;
COMMIT;
