-- All accounts and records below are synthetic, in an ephemeral PostgreSQL container.
INSERT INTO auth.users(sub,username) VALUES ('qa-admin','qa-admin'),('qa-parent-a','qa-parent-a'),('qa-parent-b','qa-parent-b'),('qa-volunteer','qa-volunteer'),('qa-unknown','qa-unknown');
INSERT INTO public.md_profiles(uid,name,role) VALUES ('qa-admin','QA staff','admin'),('qa-volunteer','QA volunteer','volunteer');
INSERT INTO public.md_children(id,name) VALUES ('qa-score-child','虚构积分儿童');
INSERT INTO public.md_activities(id,name,date) VALUES ('qa-score-activity','虚构历史活动','2026-01-01');
INSERT INTO public.md_records(id,child_id,activity_id,delta) VALUES ('qa-score-record','qa-score-child','qa-score-activity',3.5);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','qa-admin',false);
SELECT public.member_enable_parent('qa-parent-a');
SELECT public.member_enable_parent('qa-parent-b');
DO $$ BEGIN
 BEGIN PERFORM public.member_enable_parent('qa-volunteer'); RAISE EXCEPTION 'Volunteer was incorrectly enabled'; EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'工作人员账号不能作为家长账号启用' THEN RAISE; END IF; END;
END $$;
SELECT set_config('request.jwt.claim.sub','qa-parent-a',false);
DO $$ DECLARE f jsonb; first_id text; first_code text; second_id text; edited jsonb; BEGIN
 f:=public.member_get_own(); IF (f->>'revision')::int<>0 THEN RAISE EXCEPTION 'Expected empty family'; END IF;
 BEGIN PERFORM public.member_save_own('缺联系','','mall',NULL,NULL, '[]'::jsonb,'{}',NULL,0); RAISE EXCEPTION 'Missing contact accepted'; EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'请输入有效的家长联系方式' THEN RAISE; END IF; END;
 BEGIN PERFORM public.member_save_own('缺孩子','00000000000','mall',NULL,NULL,'[]'::jsonb,'{}',NULL,0); RAISE EXCEPTION 'Missing child accepted'; EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'请至少填写一位孩子的资料' THEN RAISE; END IF; END;
 BEGIN PERFORM public.member_save_own('缺学校','00000000000','mall',NULL,NULL,'[{"name":"虚构儿童","ageBand":"4-6","age":5,"birthday":"2021-01-01","grade":"幼儿园中班"}]'::jsonb,'{}',NULL,0); RAISE EXCEPTION 'Missing school accepted'; EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'请填写孩子就读学校（未入学可填写未入学）' THEN RAISE; END IF; END;
 f:=public.member_save_own('虚构家庭甲','00000000000','mall',NULL,NULL,'[{"name":"测试小禾","ageBand":"4-6","age":5,"birthday":"2021-01-01","grade":"幼儿园中班","school":"演示幼儿园"},{"name":"测试小树","ageBand":"10-12","age":11,"birthday":"2015-01-01","grade":"小学5年级","school":"演示小学"}]'::jsonb,ARRAY['social','family'],true,0);
 IF f->>'parentContact'<>'00000000000' OR f->'children'->0->>'school'<>'演示幼儿园' OR (f->>'childCount')::int<>2 OR (f->>'registrationComplete')::boolean IS DISTINCT FROM true OR f ? 'psychologyInterest' OR f ? 'interests' THEN RAISE EXCEPTION 'Create failed'; END IF;
 first_id:=f->'children'->0->>'memberId';first_code:=f->'children'->0->>'memberCode';second_id:=f->'children'->1->>'memberId';
 IF first_id IS NULL OR first_code IS NULL OR first_id=second_id THEN RAISE EXCEPTION 'Missing stable IDs'; END IF;
 edited:=jsonb_build_array((f->'children'->0)||'{"name":"测试小禾","ageBand":"7-9","age":8,"birthday":"2018-01-01","grade":"小学2年级","school":"演示小学"}'::jsonb,(f->'children'->1)||'{"diagnosis":"discard-me"}'::jsonb);
 f:=public.member_save_own('虚构家庭甲（已修改）','00000000000','mall',NULL,NULL,edited,ARRAY['volunteer'],false,1);
 IF f->'children'->0->>'memberId'<>first_id OR f->'children'->0->>'memberCode'<>first_code OR f->'children'->1->>'memberId'<>second_id THEN RAISE EXCEPTION 'Identity rotated'; END IF;

 IF (f->>'revision')::int<>2 OR f->'children'->1 ? 'diagnosis' OR f ? 'interests' THEN RAISE EXCEPTION 'Edit/minimization failed'; END IF;
 BEGIN PERFORM public.member_save_own('陈旧版本','00000000000','mall',NULL,NULL,'[{"name":"测试小禾","ageBand":"7-9","age":8,"birthday":"2018-01-01","grade":"小学2年级","school":"演示小学"}]'::jsonb,'{}',NULL,1); RAISE EXCEPTION 'Stale write accepted'; EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'档案已在其他页面更新，请刷新后重试' THEN RAISE; END IF; END;
 BEGIN PERFORM public.member_search(NULL,NULL,NULL,0); RAISE EXCEPTION 'Parent could search'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM * FROM public.md_member_children; RAISE EXCEPTION 'Parent raw member ID access'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM * FROM public.md_families; RAISE EXCEPTION 'Parent could read raw table'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.member_enable_parent('qa-unknown'); RAISE EXCEPTION 'Parent could grant access'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('request.jwt.claim.sub','qa-parent-b',false);
DO $$ DECLARE f jsonb; BEGIN
 f:=public.member_get_own(); IF (f->>'revision')::int<>0 OR (f->>'childCount')::int<>0 THEN RAISE EXCEPTION 'Cross-family exposure'; END IF;
 f:=public.member_save_own('虚构家庭乙','00000000000','mall',NULL,NULL,'[{"name":"测试小月","ageBand":"4-6","age":5,"birthday":"2021-01-01","grade":"幼儿园中班","school":"演示幼儿园"}]'::jsonb,ARRAY['social'],false,0);
 IF (f->>'childCount')::int<>1 THEN RAISE EXCEPTION 'Second family failed'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','qa-admin',false);
DO $$ DECLARE f jsonb; BEGIN
 f:=public.member_search('7-9','family',true,0);
 IF f->'families'->0->'children'->0 ? 'memberCode' THEN RAISE EXCEPTION 'Directory disclosed member code'; END IF;
 IF f->'families'->0->>'parentContact'<>'00000000000' OR f->'families'->0->'children'->0->>'school'<>'演示小学' OR (f->>'total')::int<>1 OR f->'families'->0->>'parentName'<>'虚构家庭甲（已修改）' THEN RAISE EXCEPTION 'Combined filter failed'; END IF;
 f:=public.member_search('4-6','social',true,0);
 IF (f->>'total')::int<>0 THEN RAISE EXCEPTION 'Filter AND failed'; END IF;
 f:=public.member_search(NULL,NULL,NULL,0);
 IF (f->>'total')::int<>2 THEN RAISE EXCEPTION 'Total families failed'; END IF;
 f:=public.member_search(NULL,'volunteer',false,0); IF (f->>'total')::int<>0 THEN RAISE EXCEPTION 'Registration answers overwritten'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','qa-volunteer',false);
DO $$ BEGIN
 BEGIN PERFORM public.member_search(NULL,NULL,NULL,0); RAISE EXCEPTION 'Volunteer could search'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.member_get_own(); RAISE EXCEPTION 'Volunteer could read family'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SELECT set_config('request.jwt.claim.sub','qa-unknown',false);
DO $$ BEGIN
 BEGIN PERFORM public.member_get_own(); RAISE EXCEPTION 'Unprovisioned user could read'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM public.search_children(''); RAISE EXCEPTION 'Unprofiled user could access score roster'; EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'账号尚未激活' THEN RAISE; END IF; END;
END $$;
RESET ROLE;
SET ROLE anon;
DO $$ BEGIN
 BEGIN PERFORM public.member_context(); RAISE EXCEPTION 'Anonymous could invoke'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN PERFORM * FROM public.md_families; RAISE EXCEPTION 'Anonymous raw access'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 IF (SELECT count(*) FROM public.md_public_children)<>1 OR (SELECT count(*) FROM public.md_public_activities)<>1 OR (SELECT count(*) FROM public.md_public_records)<>1 OR (SELECT sum(delta) FROM public.md_public_records)<>3.5 THEN RAISE EXCEPTION 'Public score changed'; END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
 IF public.md_age_at('2018-12-20','2026-12-19')<>7 OR public.md_age_at('2018-12-20','2026-12-20')<>8 OR public.md_school_year('2027-08-31')<>2026 OR public.md_school_year('2027-09-01')<>2027 OR public.md_grade_at('小学6年级',2026,2027)<>'初一' OR public.md_grade_at('高三',2026,2027)<>'毕业/待确认' THEN RAISE EXCEPTION 'Birthday/grade boundary failed'; END IF;
END $$;
SELECT 'PASS: create two children; edit; optional intent; combined filters; own-family isolation; volunteer, anonymous and unprovisioned denial; historical score unchanged' AS result;
