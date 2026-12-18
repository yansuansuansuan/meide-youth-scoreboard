-- CloudBase v3 exposes phone_number, not a trusted phone_verified flag in this tenant.
-- An authenticated account can ask for a code, never grant itself access. Only an
-- admin who has verified the family out of band can activate that exact account.
CREATE TABLE public.md_parent_activation(
 uid text PRIMARY KEY,
 code text NOT NULL UNIQUE CHECK(code ~ '^P-[0-9A-F]{32}$'),
 expires_at timestamptz NOT NULL
);
ALTER TABLE public.md_parent_activation ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.md_parent_activation FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.member_request_activation() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u text:=auth.uid(); c text; e timestamptz; t timestamptz:=clock_timestamp();
BEGIN
 IF nullif(u,'') IS NULL THEN RAISE EXCEPTION '请先登录' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(u,42));
 IF NOT EXISTS(SELECT FROM auth.users a WHERE a.sub=u AND nullif(btrim(a.phone_number),'') IS NOT NULL)
    OR EXISTS(SELECT FROM public.md_profiles WHERE uid=u)
    OR EXISTS(SELECT FROM public.mdx_staff WHERE uid=u)
    OR EXISTS(SELECT FROM public.md_member_access WHERE uid=u) THEN
    RAISE EXCEPTION '请联系工作人员核对已有账号' USING ERRCODE='42501';
 END IF;
 SELECT code,expires_at INTO c,e FROM public.md_parent_activation WHERE uid=u;
 IF c IS NULL OR e<=t THEN
   c:='P-'||upper(replace(gen_random_uuid()::text,'-',''));e:=t+interval '1 day';
   INSERT INTO public.md_parent_activation(uid,code,expires_at) VALUES(u,c,e)
   ON CONFLICT(uid) DO UPDATE SET code=excluded.code,expires_at=excluded.expires_at;
 END IF;
 RETURN jsonb_build_object('code',c,'expiresAt',e);
END $$;
REVOKE ALL ON FUNCTION public.member_request_activation() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.member_request_activation() TO authenticated;

CREATE OR REPLACE FUNCTION public.member_enable_parent(p_username text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u text:=auth.uid(); target text; r text; v text:=btrim(p_username); using_code boolean;
BEGIN
 IF (public.member_context()->>'staff')::boolean IS NOT TRUE THEN RAISE EXCEPTION '无会员管理权限' USING ERRCODE='42501'; END IF;
 using_code:=coalesce(upper(v) ~ '^P-[0-9A-F]{32}$',false);
 IF using_code THEN
    SELECT uid INTO target FROM public.md_parent_activation
     WHERE code=upper(v) AND expires_at>clock_timestamp();
    IF target IS NULL THEN RAISE EXCEPTION '家庭开通码无效或已过期'; END IF;
 ELSE
    target:=public.mdx_account(v);
    IF target IS NULL THEN RAISE EXCEPTION '请先创建家长登录账号'; END IF;
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(target,42));
 IF using_code THEN
    DELETE FROM public.md_parent_activation
     WHERE uid=target AND code=upper(v) AND expires_at>clock_timestamp();
    IF NOT FOUND THEN RAISE EXCEPTION '家庭开通码无效或已过期'; END IF;
    PERFORM 1 FROM auth.users WHERE sub=target AND nullif(btrim(phone_number),'') IS NOT NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION '家庭开通码无效或已过期';
    END IF;
 END IF;
 INSERT INTO public.md_profiles(uid,name,role)
 VALUES(target,CASE WHEN using_code THEN '家庭会员' ELSE v END,'pending') ON CONFLICT(uid) DO NOTHING;
 SELECT role INTO r FROM public.md_profiles WHERE uid=target FOR UPDATE;
 IF r IS DISTINCT FROM 'pending' OR EXISTS(SELECT FROM public.mdx_staff WHERE uid=target) THEN
   RAISE EXCEPTION '工作人员账号不能作为家长账号启用';
 END IF;
 INSERT INTO public.md_member_access(uid,granted_by) VALUES(target,u) ON CONFLICT(uid) DO NOTHING;
 INSERT INTO public.mdx_audit(actor,action) VALUES(u,'enable_parent');
 RETURN jsonb_build_object('ok',true);
END $$;
