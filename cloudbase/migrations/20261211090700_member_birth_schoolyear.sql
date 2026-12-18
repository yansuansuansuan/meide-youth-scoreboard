-- All ages and grade levels derive from a Shanghai calendar date, not device settings.
CREATE FUNCTION public.md_school_year(p_day date) RETURNS integer LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $$
 SELECT extract(year FROM p_day)::int-CASE WHEN extract(month FROM p_day)<9 THEN 1 ELSE 0 END
$$;
CREATE FUNCTION public.md_age_at(p_birth date,p_day date) RETURNS integer LANGUAGE sql IMMUTABLE SET search_path=pg_catalog AS $$
 SELECT extract(year FROM p_day)::int-extract(year FROM p_birth)::int-CASE WHEN to_char(p_day,'MMDD')<to_char(p_birth,'MMDD') THEN 1 ELSE 0 END
$$;
CREATE FUNCTION public.md_grade_at(p_grade text,p_base integer,p_year integer) RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE levels text[]:=ARRAY['幼儿园小班','幼儿园中班','幼儿园大班','小学1年级','小学2年级','小学3年级','小学4年级','小学5年级','小学6年级','初一','初二','初三','高一','高二','高三']; pos integer;
BEGIN pos:=array_position(levels,p_grade); IF pos IS NULL OR p_base IS NULL THEN RETURN p_grade; END IF; RETURN COALESCE(levels[pos+greatest(0,p_year-p_base)],'毕业/待确认'); END $$;
CREATE FUNCTION public.md_live_children(p_children jsonb,p_day date) RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path=pg_catalog,public AS $$
DECLARE c jsonb; a integer; result jsonb:='[]'; g text; BEGIN
 FOR c IN SELECT value FROM jsonb_array_elements(p_children) LOOP
  a:=CASE WHEN NULLIF(c->>'birthday','') IS NULL THEN NULL ELSE public.md_age_at((c->>'birthday')::date,p_day) END;
  g:=public.md_grade_at(c->>'grade',COALESCE((c->>'gradeSchoolYear')::int,2026),public.md_school_year(p_day));
  IF a IS NOT NULL THEN c:=c||jsonb_build_object('age',a,'ageBand',CASE WHEN a<=3 THEN '0-3' WHEN a<=6 THEN '4-6' WHEN a<=9 THEN '7-9' WHEN a<=12 THEN '10-12' WHEN a<=15 THEN '13-15' WHEN a<=18 THEN '16-18' ELSE '18+' END); END IF;
  result:=result||jsonb_build_array(c||jsonb_build_object('grade',g));
 END LOOP; RETURN result; END $$;
REVOKE ALL ON FUNCTION public.md_school_year(date),public.md_age_at(date,date),public.md_grade_at(text,integer,integer),public.md_live_children(jsonb,date) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.member_get_own() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth,pg_temp AS $$
DECLARE u text := auth.uid(); result jsonb;
BEGIN
 IF NOT COALESCE((public.member_context()->>'parent')::boolean,false) THEN RAISE EXCEPTION '未开通家庭档案权限' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('parentName',parent_name,'parentContact',parent_contact,'registrationComplete',source IS NOT NULL,'children',public.md_live_children(children,(now() AT TIME ZONE 'Asia/Shanghai')::date),'childCount',jsonb_array_length(children),'revision',revision) INTO result FROM public.md_families WHERE owner_uid=u;
 RETURN COALESCE(result,jsonb_build_object('parentName','','parentContact','','registrationComplete',false,'children','[]'::jsonb,'childCount',0,'revision',0));
END $$;

CREATE OR REPLACE FUNCTION public.member_save_own(p_parent_name text,p_parent_contact text,p_source text,p_support_topic text,p_support_format text,p_children jsonb,p_interests text[],p_psychology_interest boolean,p_revision integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth,pg_temp AS $$
DECLARE u text := auth.uid(); child jsonb; clean jsonb := '[]'::jsonb; item text; affected integer; age_num integer; band text; registered boolean; current_children jsonb; birth date; today date:=(now() AT TIME ZONE 'Asia/Shanghai')::date;
BEGIN
 IF NOT COALESCE((public.member_context()->>'parent')::boolean,false) THEN RAISE EXCEPTION '未开通家庭档案权限' USING ERRCODE='42501'; END IF;
 IF p_parent_name IS NULL OR length(btrim(p_parent_name)) NOT BETWEEN 1 AND 40 THEN RAISE EXCEPTION '请输入家长称呼（1至40字）'; END IF;
 IF p_parent_contact IS NULL OR btrim(p_parent_contact) !~ '^\+?[0-9][0-9 ()-]{5,23}$' OR length(regexp_replace(p_parent_contact,'[^0-9]','','g'))<7 THEN RAISE EXCEPTION '请输入有效的家长联系方式'; END IF;
 SELECT COALESCE((SELECT source IS NOT NULL FROM public.md_families WHERE owner_uid=u),false) INTO registered;
 IF NOT registered AND (p_source IS NULL OR p_source NOT IN ('wechat','school','community','mall','friend','social','other','skip')) THEN RAISE EXCEPTION '请选择来源渠道'; END IF;
 IF p_support_topic IS NOT NULL AND p_support_topic NOT IN ('communication','emotion','peer','learning','none') THEN RAISE EXCEPTION '服务主题无效'; END IF;
 IF p_support_format IS NOT NULL AND p_support_format NOT IN ('article','workshop','private','none') THEN RAISE EXCEPTION '服务方式无效'; END IF;
 IF p_children IS NULL OR jsonb_typeof(p_children) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION '孩子资料格式错误'; END IF;
 IF jsonb_array_length(p_children)<1 THEN RAISE EXCEPTION '请至少填写一位孩子的资料'; END IF;
 IF jsonb_array_length(p_children)>10 THEN RAISE EXCEPTION '一期最多支持10个孩子'; END IF;
 FOR child IN SELECT value FROM jsonb_array_elements(p_children) LOOP
  IF jsonb_typeof(child) IS DISTINCT FROM 'object' OR jsonb_typeof(child->'name') IS DISTINCT FROM 'string' OR jsonb_typeof(child->'ageBand') IS DISTINCT FROM 'string' OR length(btrim(child->>'name')) NOT BETWEEN 1 AND 40 OR (child->>'ageBand') NOT IN ('0-3','4-6','7-9','10-12','13-15','16-18','18+') THEN RAISE EXCEPTION '请填写有效的孩子称呼和年龄段'; END IF;
  IF jsonb_typeof(child->'school') IS DISTINCT FROM 'string' OR length(btrim(child->>'school')) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION '请填写孩子就读学校（未入学可填写未入学）'; END IF;
  IF jsonb_typeof(child->'birthday') IS DISTINCT FROM 'string' OR (child->>'birthday') !~ '^\d{4}-\d{2}-\d{2}$' THEN RAISE EXCEPTION '请填写有效出生日期'; END IF;
  birth:=(child->>'birthday')::date; age_num:=public.md_age_at(birth,today);
  IF birth>today OR age_num NOT BETWEEN 0 AND 25 THEN RAISE EXCEPTION '请填写有效出生日期'; END IF;
  IF jsonb_typeof(child->'grade') IS DISTINCT FROM 'string' OR child->>'grade' NOT IN ('未入学','幼儿园小班','幼儿园中班','幼儿园大班','小学1年级','小学2年级','小学3年级','小学4年级','小学5年级','小学6年级','初一','初二','初三','高一','高二','高三','中职/技校','大学及以上','毕业/待确认','其他') THEN RAISE EXCEPTION '请选择就读年级'; END IF;
  band:=CASE WHEN age_num<=3 THEN '0-3' WHEN age_num<=6 THEN '4-6' WHEN age_num<=9 THEN '7-9' WHEN age_num<=12 THEN '10-12' WHEN age_num<=15 THEN '13-15' WHEN age_num<=18 THEN '16-18' ELSE '18+' END;
  clean := clean || jsonb_build_array(jsonb_build_object('name',btrim(child->>'name'),'birthday',birth,'gradeSchoolYear',public.md_school_year(today),'age',age_num,'ageBand',band,'grade',child->>'grade','school',btrim(child->>'school'),'memberId',NULLIF(child->>'memberId','')));
 END LOOP;
 FOREACH item IN ARRAY COALESCE(p_interests,ARRAY[]::text[]) LOOP
  IF item IS NULL OR item NOT IN ('social','family','volunteer') THEN RAISE EXCEPTION '服务意向无效'; END IF;
 END LOOP;
 IF p_revision<>0 THEN
  SELECT children INTO current_children FROM public.md_families WHERE owner_uid=u AND revision=p_revision FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '档案已在其他页面更新，请刷新后重试'; END IF;
  IF jsonb_array_length(current_children)>0 AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(clean) c WHERE c->>'memberId' IS NOT NULL) THEN RAISE EXCEPTION '请刷新到新版会员页面后修改资料'; END IF;
 END IF;
 IF p_revision=0 THEN
  INSERT INTO public.md_families(owner_uid,parent_name,parent_contact,source,support_topic,support_format,children,interests,psychology_interest) VALUES(u,btrim(p_parent_name),btrim(p_parent_contact),p_source,p_support_topic,p_support_format,clean,COALESCE(p_interests,'{}'),p_psychology_interest) ON CONFLICT DO NOTHING;
 ELSE
  UPDATE public.md_families SET parent_name=btrim(p_parent_name),parent_contact=btrim(p_parent_contact),children=clean,source=CASE WHEN source IS NULL THEN p_source ELSE source END,support_topic=CASE WHEN source IS NULL THEN p_support_topic ELSE support_topic END,support_format=CASE WHEN source IS NULL THEN p_support_format ELSE support_format END,interests=CASE WHEN source IS NULL THEN COALESCE(p_interests,'{}') ELSE interests END,psychology_interest=CASE WHEN source IS NULL THEN p_psychology_interest ELSE psychology_interest END,revision=revision+1,updated_at=now() WHERE owner_uid=u AND revision=p_revision;
 END IF;
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>1 THEN RAISE EXCEPTION '档案已在其他页面更新，请刷新后重试'; END IF;
 RETURN public.member_get_own();
END $$;

CREATE OR REPLACE FUNCTION public.member_search(p_age_band text DEFAULT NULL,p_interest text DEFAULT NULL,p_psychology boolean DEFAULT NULL,p_offset integer DEFAULT 0) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth,pg_temp AS $$
DECLARE u text := auth.uid(); result jsonb;
BEGIN
 IF u IS NULL OR NOT EXISTS(SELECT 1 FROM public.md_profiles WHERE uid=u AND role='admin') THEN RAISE EXCEPTION '无会员库权限' USING ERRCODE='42501'; END IF;
 IF p_age_band IS NOT NULL AND p_age_band NOT IN ('0-3','4-6','7-9','10-12','13-15','16-18','18+') THEN RAISE EXCEPTION '年龄段无效'; END IF;
 IF p_interest IS NOT NULL AND p_interest NOT IN ('social','family','volunteer') THEN RAISE EXCEPTION '意向无效'; END IF;
 WITH matches AS (
 SELECT f.owner_uid,f.parent_name,f.parent_contact,f.source,f.support_topic,f.support_format,public.md_live_children(f.children,(now() AT TIME ZONE 'Asia/Shanghai')::date) AS children,f.interests,f.psychology_interest,f.updated_at FROM public.md_families f JOIN public.md_profiles p ON p.uid=f.owner_uid AND p.role='pending'
 WHERE (p_age_band IS NULL OR EXISTS(SELECT 1 FROM jsonb_array_elements(public.md_live_children(f.children,(now() AT TIME ZONE 'Asia/Shanghai')::date)) c WHERE c->>'ageBand'=p_age_band))
 AND (p_interest IS NULL OR p_interest=ANY(f.interests))
 AND (p_psychology IS NULL OR f.psychology_interest=p_psychology)
 ), page AS (SELECT * FROM matches ORDER BY updated_at DESC,owner_uid LIMIT 50 OFFSET GREATEST(COALESCE(p_offset,0),0))
 SELECT jsonb_build_object('total',(SELECT count(*) FROM matches),'families',COALESCE((SELECT jsonb_agg(jsonb_build_object('parentName',parent_name,'parentContact',parent_contact,'source',source,'supportTopic',CASE WHEN psychology_interest IS TRUE THEN support_topic ELSE NULL END,'supportFormat',CASE WHEN psychology_interest IS TRUE THEN support_format ELSE NULL END,'children',(SELECT COALESCE(jsonb_agg(c-'memberCode'),'[]'::jsonb) FROM jsonb_array_elements(page.children) c),'childCount',jsonb_array_length(children),'interests',interests,'psychologyInterest',psychology_interest) ORDER BY updated_at DESC,owner_uid) FROM page),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;



