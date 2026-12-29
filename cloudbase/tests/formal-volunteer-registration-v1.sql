-- Disposable PostgreSQL only. Synthetic fixtures, never production.
CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE TABLE auth.users(sub text PRIMARY KEY,username text,phone_number text);
CREATE FUNCTION auth.uid() RETURNS text LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('test.uid',true),'')$$;
GRANT USAGE ON SCHEMA auth TO authenticated,anon;
GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated,anon;
CREATE TABLE public.md_profiles(uid text PRIMARY KEY,name text,role text);
CREATE TABLE public.md_member_access(uid text PRIMARY KEY);
CREATE TABLE public.mdx_staff(uid text PRIMARY KEY,active boolean);
CREATE TABLE public.md_parent_activation(uid text PRIMARY KEY,expires_at timestamptz);
CREATE FUNCTION public.member_context() RETURNS jsonb LANGUAGE sql AS $$SELECT '{"staff":false}'::jsonb$$;
\ir ../release/volunteer-registration-v1-candidate.sql
INSERT INTO auth.users VALUES ('qa-new','qa_newx','+86 19900000201'),('qa-admin','qa_admin','+86 19900000202'),('qa-parent','qa_parent','+86 19900000203'),('qa-old','qa_oldvol','+86 19900000204'),('qa-pending','qa_pend','+86 19900000205');
INSERT INTO public.md_profiles VALUES ('qa-admin','admin','admin'),('qa-parent','family','pending');
INSERT INTO public.md_member_access VALUES('qa-parent');
INSERT INTO public.mdx_staff VALUES('qa-old',true);
DO $$BEGIN IF public.member_volunteer_registration_available() THEN RAISE EXCEPTION 'Gate must default false';END IF;IF has_table_privilege('authenticated','public.md_volunteer_otp_receipts','INSERT') OR has_table_privilege('authenticated','public.md_volunteer_applications','SELECT') THEN RAISE EXCEPTION 'Private application data/proof exposed';END IF;END$$;
SET ROLE authenticated;
SELECT set_config('test.uid','qa-new',false);
DO $$BEGIN BEGIN PERFORM public.member_volunteer_apply('demo','','',true);RAISE EXCEPTION 'unexpected success';EXCEPTION WHEN insufficient_privilege THEN NULL;END;END$$;
RESET ROLE;
-- Gate flip and proof inserts happen strictly inside this disposable test, mimicking a verified server result.
UPDATE public.md_volunteer_intake_gate SET enabled=true;
SET ROLE authenticated;
DO $$BEGIN BEGIN PERFORM public.member_volunteer_apply('demo','','',true);RAISE EXCEPTION 'missing proof accepted';EXCEPTION WHEN insufficient_privilege THEN NULL;END;END$$;
RESET ROLE;
INSERT INTO public.md_volunteer_otp_receipts VALUES('qa-new','19900000201',now()+interval '1 minute'),('qa-parent','19900000203',now()+interval '1 minute');
SET ROLE authenticated;
SELECT set_config('test.uid','qa-parent',false);
DO $$BEGIN BEGIN PERFORM public.member_volunteer_apply('family','','',true);RAISE EXCEPTION 'family role conflict accepted';EXCEPTION WHEN insufficient_privilege THEN NULL;END;END$$;
SELECT set_config('test.uid','qa-new',false);
DO $$BEGIN IF public.member_volunteer_apply('demo','','',true)->>'status'<>'pending' OR (public.member_context()->>'volunteer')::boolean THEN RAISE EXCEPTION 'pending granted work access';END IF;BEGIN PERFORM public.member_volunteer_registration_review('qa-new','approved');RAISE EXCEPTION 'non-admin approval accepted';EXCEPTION WHEN insufficient_privilege THEN NULL;END;END$$;
RESET ROLE;
DO $$BEGIN BEGIN INSERT INTO public.mdx_staff VALUES('qa-new',true);RAISE EXCEPTION 'pending assignment accepted';EXCEPTION WHEN insufficient_privilege THEN NULL;END;END$$;
SET ROLE authenticated;
SELECT set_config('test.uid','qa-admin',false);
DO $$BEGIN IF jsonb_array_length(public.member_volunteer_registration_list('qa_new','pending')->'rows')<>1 THEN RAISE EXCEPTION 'missing pending search';END IF;PERFORM public.member_volunteer_registration_review('qa-new','approved');END$$;
SELECT set_config('test.uid','qa-new',false);
DO $$BEGIN IF NOT (public.member_context()->>'volunteer')::boolean OR (public.member_context()->>'parent')::boolean OR (public.member_context()->>'staff')::boolean THEN RAISE EXCEPTION 'approved role incorrect';END IF;END$$;
SELECT set_config('test.uid','qa-old',false);
DO $$BEGIN IF NOT (public.member_context()->>'volunteer')::boolean THEN RAISE EXCEPTION 'old role regressed';END IF;END$$;
RESET ROLE;
DO $$BEGIN BEGIN INSERT INTO public.md_member_access VALUES('qa-new');RAISE EXCEPTION 'volunteer could become family';EXCEPTION WHEN insufficient_privilege THEN NULL;END;END$$;
\echo PASS isolated volunteer registration candidate: gate off, trusted receipt only, family conflict, pending cannot assign or review, approval, old volunteer preserved
