-- A verified CloudBase account may open only its own empty family.
-- No supplied identity, role, child ID or metadata is accepted as proof.
CREATE FUNCTION public.member_register_self() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u text:=auth.uid(); existing_role text;
BEGIN
 IF nullif(u,'') IS NULL THEN RAISE EXCEPTION '请先登录' USING ERRCODE='42501'; END IF;
 -- Same lock order as member_enable_parent and member_work('assign').
 PERFORM pg_advisory_xact_lock(hashtextextended(u,42));
 IF NOT EXISTS (
   SELECT 1 FROM auth.users a WHERE a.sub=u
    AND nullif(btrim(a.email),'') IS NOT NULL AND to_jsonb(a.email_verified)='true'::jsonb
 ) THEN RAISE EXCEPTION '请先完成邮箱验证' USING ERRCODE='42501'; END IF;
 SELECT role INTO existing_role FROM public.md_profiles WHERE uid=u FOR UPDATE;
 IF existing_role IN ('admin','volunteer') OR EXISTS(SELECT 1 FROM public.mdx_staff WHERE uid=u) THEN
   RAISE EXCEPTION '工作人员请使用独立的家庭账号' USING ERRCODE='42501';
 END IF;
 IF existing_role='pending' AND EXISTS(SELECT 1 FROM public.md_member_access WHERE uid=u) THEN
   RETURN jsonb_build_object('ok',true,'created',false);
 END IF;
 -- Do not reopen revoked accounts or convert an existing pending staff profile.
 IF existing_role IS NOT NULL OR EXISTS(SELECT 1 FROM public.md_member_access WHERE uid=u) THEN
   RAISE EXCEPTION '请联系工作人员核对已有账号' USING ERRCODE='42501';
 END IF;
 INSERT INTO public.md_profiles(uid,name,role) VALUES(u,'家庭会员','pending');
 INSERT INTO public.md_member_access(uid,granted_by) VALUES(u,u);
 INSERT INTO public.mdx_audit(actor,action) VALUES(u,'register_verified_family');
 RETURN jsonb_build_object('ok',true,'created',true);
END $$;
REVOKE ALL ON FUNCTION public.member_register_self() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.member_register_self() TO authenticated;
