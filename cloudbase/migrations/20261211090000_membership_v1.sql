-- Phase 1: private family records, intentionally independent of historic score children.
CREATE TABLE public.md_member_access (
 uid text PRIMARY KEY,
 granted_by text NOT NULL,
 granted_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.md_families (
 owner_uid text PRIMARY KEY REFERENCES public.md_member_access(uid) ON DELETE CASCADE,
 parent_name text NOT NULL CHECK (length(btrim(parent_name)) BETWEEN 1 AND 40),
 children jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(children)='array'),
 interests text[] NOT NULL DEFAULT '{}',
 psychology_interest boolean,
 revision integer NOT NULL DEFAULT 1,
 updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.md_member_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.md_families ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.md_member_access,public.md_families FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.md_member_access,public.md_families TO service_role;

CREATE FUNCTION public.member_context() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth,pg_temp AS $$
DECLARE u text := auth.uid(); r text;
BEGIN
 IF u IS NULL OR u='' THEN RAISE EXCEPTION '请先登录' USING ERRCODE='42501'; END IF;
 SELECT role INTO r FROM public.md_profiles WHERE uid=u;
 RETURN jsonb_build_object('staff',r IS NOT DISTINCT FROM 'admin',
 'parent',r IS NOT DISTINCT FROM 'pending' AND EXISTS(SELECT 1 FROM public.md_member_access WHERE uid=u));
END $$;

-- Staff must explicitly enable a previously created CloudBase username.
CREATE FUNCTION public.member_enable_parent(p_username text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth,pg_temp AS $$
DECLARE u text := auth.uid(); target text; r text;
BEGIN
 IF u IS NULL OR NOT EXISTS(SELECT 1 FROM public.md_profiles WHERE uid=u AND role='admin') THEN RAISE EXCEPTION '无会员管理权限' USING ERRCODE='42501'; END IF;
 SELECT sub INTO target FROM auth.users WHERE username=btrim(p_username);
 IF target IS NULL THEN RAISE EXCEPTION '请先创建家长登录账号'; END IF;
 INSERT INTO public.md_profiles(uid,name,role) VALUES(target,btrim(p_username),'pending') ON CONFLICT(uid) DO NOTHING;
 SELECT role INTO r FROM public.md_profiles WHERE uid=target FOR UPDATE;
 IF r IS DISTINCT FROM 'pending' THEN RAISE EXCEPTION '工作人员账号不能作为家长账号启用'; END IF;
 INSERT INTO public.md_member_access(uid,granted_by) VALUES(target,u) ON CONFLICT(uid) DO NOTHING;
 RETURN jsonb_build_object('ok',true);
END $$;

CREATE FUNCTION public.member_get_own() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth,pg_temp AS $$
DECLARE u text := auth.uid(); result jsonb;
BEGIN
 IF NOT COALESCE((public.member_context()->>'parent')::boolean,false) THEN RAISE EXCEPTION '未开通家庭档案权限' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('parentName',parent_name,'children',children,'childCount',jsonb_array_length(children),'interests',interests,'psychologyInterest',psychology_interest,'revision',revision) INTO result FROM public.md_families WHERE owner_uid=u;
 RETURN COALESCE(result,jsonb_build_object('parentName','','children','[]'::jsonb,'childCount',0,'interests','[]'::jsonb,'psychologyInterest',NULL,'revision',0));
END $$;

CREATE FUNCTION public.member_save_own(p_parent_name text,p_children jsonb,p_interests text[],p_psychology_interest boolean,p_revision integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth,pg_temp AS $$
DECLARE u text := auth.uid(); child jsonb; clean jsonb := '[]'::jsonb; item text; affected integer;
BEGIN
 IF NOT COALESCE((public.member_context()->>'parent')::boolean,false) THEN RAISE EXCEPTION '未开通家庭档案权限' USING ERRCODE='42501'; END IF;
 IF p_parent_name IS NULL OR length(btrim(p_parent_name)) NOT BETWEEN 1 AND 40 THEN RAISE EXCEPTION '请输入家长称呼（1至40字）'; END IF;
 IF p_children IS NULL OR jsonb_typeof(p_children) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION '孩子资料格式错误'; END IF;
 IF jsonb_array_length(p_children)>10 THEN RAISE EXCEPTION '一期最多支持10个孩子'; END IF;
 FOR child IN SELECT value FROM jsonb_array_elements(p_children) LOOP
  IF jsonb_typeof(child) IS DISTINCT FROM 'object' OR jsonb_typeof(child->'name') IS DISTINCT FROM 'string' OR jsonb_typeof(child->'ageBand') IS DISTINCT FROM 'string' OR length(btrim(child->>'name')) NOT BETWEEN 1 AND 40 OR (child->>'ageBand') NOT IN ('0-3','4-6','7-9','10-12','13-15','16-18','18+') THEN RAISE EXCEPTION '请填写有效的孩子称呼和年龄段'; END IF;
  clean := clean || jsonb_build_array(jsonb_build_object('name',btrim(child->>'name'),'ageBand',child->>'ageBand'));
 END LOOP;
 FOREACH item IN ARRAY COALESCE(p_interests,ARRAY[]::text[]) LOOP
  IF item IS NULL OR item NOT IN ('social','family','volunteer') THEN RAISE EXCEPTION '服务意向无效'; END IF;
 END LOOP;
 IF p_revision=0 THEN
  INSERT INTO public.md_families(owner_uid,parent_name,children,interests,psychology_interest) VALUES(u,btrim(p_parent_name),clean,COALESCE(p_interests,'{}'),p_psychology_interest) ON CONFLICT DO NOTHING;
 ELSE
  UPDATE public.md_families SET parent_name=btrim(p_parent_name),children=clean,interests=COALESCE(p_interests,'{}'),psychology_interest=p_psychology_interest,revision=revision+1,updated_at=now() WHERE owner_uid=u AND revision=p_revision;
 END IF;
 GET DIAGNOSTICS affected=ROW_COUNT;
 IF affected<>1 THEN RAISE EXCEPTION '档案已在其他页面更新，请刷新后重试'; END IF;
 RETURN public.member_get_own();
END $$;

CREATE FUNCTION public.member_search(p_age_band text DEFAULT NULL,p_interest text DEFAULT NULL,p_psychology boolean DEFAULT NULL,p_offset integer DEFAULT 0) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,auth,pg_temp AS $$
DECLARE u text := auth.uid(); result jsonb;
BEGIN
 IF u IS NULL OR NOT EXISTS(SELECT 1 FROM public.md_profiles WHERE uid=u AND role='admin') THEN RAISE EXCEPTION '无会员库权限' USING ERRCODE='42501'; END IF;
 IF p_age_band IS NOT NULL AND p_age_band NOT IN ('0-3','4-6','7-9','10-12','13-15','16-18','18+') THEN RAISE EXCEPTION '年龄段无效'; END IF;
 IF p_interest IS NOT NULL AND p_interest NOT IN ('social','family','volunteer') THEN RAISE EXCEPTION '意向无效'; END IF;
 WITH matches AS (
 SELECT f.owner_uid,f.parent_name,f.children,f.interests,f.psychology_interest,f.updated_at FROM public.md_families f JOIN public.md_profiles p ON p.uid=f.owner_uid AND p.role='pending'
 WHERE (p_age_band IS NULL OR EXISTS(SELECT 1 FROM jsonb_array_elements(f.children) c WHERE c->>'ageBand'=p_age_band))
 AND (p_interest IS NULL OR p_interest=ANY(f.interests))
 AND (p_psychology IS NULL OR f.psychology_interest=p_psychology)
 ), page AS (SELECT * FROM matches ORDER BY updated_at DESC,owner_uid LIMIT 50 OFFSET GREATEST(COALESCE(p_offset,0),0))
 SELECT jsonb_build_object('total',(SELECT count(*) FROM matches),'families',COALESCE((SELECT jsonb_agg(jsonb_build_object('parentName',parent_name,'children',children,'childCount',jsonb_array_length(children),'interests',interests,'psychologyInterest',psychology_interest) ORDER BY updated_at DESC,owner_uid) FROM page),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;

REVOKE ALL ON FUNCTION public.member_context(),public.member_enable_parent(text),public.member_get_own(),public.member_save_own(text,jsonb,text[],boolean,integer),public.member_search(text,text,boolean,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.member_context(),public.member_enable_parent(text),public.member_get_own(),public.member_save_own(text,jsonb,text[],boolean,integer),public.member_search(text,text,boolean,integer) TO authenticated;
