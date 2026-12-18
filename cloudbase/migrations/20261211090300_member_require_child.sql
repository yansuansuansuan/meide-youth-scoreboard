CREATE OR REPLACE FUNCTION public.member_save_own(p_parent_name text,p_parent_contact text,p_children jsonb,p_interests text[],p_psychology_interest boolean,p_revision integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth,pg_temp AS $$
DECLARE u text := auth.uid(); child jsonb; clean jsonb := '[]'::jsonb; item text; affected integer;
BEGIN
 IF NOT COALESCE((public.member_context()->>'parent')::boolean,false) THEN RAISE EXCEPTION '未开通家庭档案权限' USING ERRCODE='42501'; END IF;
 IF p_parent_name IS NULL OR length(btrim(p_parent_name)) NOT BETWEEN 1 AND 40 THEN RAISE EXCEPTION '请输入家长称呼（1至40字）'; END IF;
 IF p_parent_contact IS NULL OR btrim(p_parent_contact) !~ '^\+?[0-9][0-9 ()-]{5,23}$' OR length(regexp_replace(p_parent_contact,'[^0-9]','','g'))<7 THEN RAISE EXCEPTION '请输入有效的家长联系方式'; END IF;
 IF p_children IS NULL OR jsonb_typeof(p_children) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION '孩子资料格式错误'; END IF;
 IF jsonb_array_length(p_children)<1 THEN RAISE EXCEPTION '请至少填写一位孩子的资料'; END IF;
 IF jsonb_array_length(p_children)>10 THEN RAISE EXCEPTION '一期最多支持10个孩子'; END IF;
 FOR child IN SELECT value FROM jsonb_array_elements(p_children) LOOP
  IF jsonb_typeof(child) IS DISTINCT FROM 'object' OR jsonb_typeof(child->'name') IS DISTINCT FROM 'string' OR jsonb_typeof(child->'ageBand') IS DISTINCT FROM 'string' OR length(btrim(child->>'name')) NOT BETWEEN 1 AND 40 OR (child->>'ageBand') NOT IN ('0-3','4-6','7-9','10-12','13-15','16-18','18+') THEN RAISE EXCEPTION '请填写有效的孩子称呼和年龄段'; END IF;
  IF jsonb_typeof(child->'school') IS DISTINCT FROM 'string' OR length(btrim(child->>'school')) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION '请填写孩子就读学校（未入学可填写未入学）'; END IF;
  clean := clean || jsonb_build_array(jsonb_build_object('name',btrim(child->>'name'),'ageBand',child->>'ageBand','school',btrim(child->>'school')));
 END LOOP;
 FOREACH item IN ARRAY COALESCE(p_interests,ARRAY[]::text[]) LOOP
  IF item IS NULL OR item NOT IN ('social','family','volunteer') THEN RAISE EXCEPTION '服务意向无效'; END IF;
 END LOOP;
 IF p_revision=0 THEN
  INSERT INTO public.md_families(owner_uid,parent_name,parent_contact,children,interests,psychology_interest) VALUES(u,btrim(p_parent_name),btrim(p_parent_contact),clean,COALESCE(p_interests,'{}'),p_psychology_interest) ON CONFLICT DO NOTHING;
 ELSE
  UPDATE public.md_families SET parent_name=btrim(p_parent_name),parent_contact=btrim(p_parent_contact),children=clean,interests=COALESCE(p_interests,'{}'),psychology_interest=p_psychology_interest,revision=revision+1,updated_at=now() WHERE owner_uid=u AND revision=p_revision;
 END IF;
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>1 THEN RAISE EXCEPTION '档案已在其他页面更新，请刷新后重试'; END IF;
 RETURN public.member_get_own();
END $$;

