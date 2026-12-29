-- Candidate only: do not enable or deploy until server-side real SMS proof adapter is independently verified.
-- A phone_number by itself or ordinary auth.uid() is NOT proof of SMS. Existing roles are not changed.
CREATE TABLE public.md_volunteer_intake_gate(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO public.md_volunteer_intake_gate(singleton,enabled) VALUES(true,false);
CREATE TABLE public.md_volunteer_otp_receipts(uid text PRIMARY KEY,phone text NOT NULL,expires_at timestamptz NOT NULL);
CREATE TABLE public.md_volunteer_applications(
 uid text PRIMARY KEY, username text NOT NULL UNIQUE,name text NOT NULL,phone text NOT NULL UNIQUE,
 qq text NOT NULL DEFAULT '',wechat text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 created_at timestamptz NOT NULL DEFAULT now(),reviewed_at timestamptz,reviewer text
);
ALTER TABLE public.md_volunteer_intake_gate ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.md_volunteer_otp_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.md_volunteer_applications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.md_volunteer_intake_gate,public.md_volunteer_otp_receipts,public.md_volunteer_applications FROM PUBLIC,anon,authenticated;
-- Only an audited server-side SMS adapter, using the existing service role AFTER provider verification,
-- may record a short-lived receipt. No public/authenticated receipt writer is exposed.
GRANT SELECT,INSERT,UPDATE,DELETE ON public.md_volunteer_otp_receipts TO service_role;
GRANT SELECT,UPDATE ON public.md_volunteer_intake_gate TO service_role;
CREATE FUNCTION public.member_volunteer_registration_available() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT enabled FROM public.md_volunteer_intake_gate WHERE singleton=true
$$;
CREATE FUNCTION public.member_volunteer_application_status() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u text:=auth.uid(); r record;
BEGIN IF nullif(u,'') IS NULL THEN RAISE EXCEPTION '请先登录' USING ERRCODE='42501'; END IF;
 SELECT status,created_at,reviewed_at INTO r FROM public.md_volunteer_applications WHERE uid=u;
 RETURN CASE WHEN FOUND THEN to_jsonb(r) ELSE jsonb_build_object('status','none') END;
END $$;
CREATE FUNCTION public.member_volunteer_apply(p_name text,p_qq text,p_wechat text,p_agreed boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u text:=auth.uid(); ph text; un text; n text:=btrim(coalesce(p_name,'')); q text:=btrim(coalesce(p_qq,'')); w text:=btrim(coalesce(p_wechat,''));
BEGIN
 IF public.member_volunteer_registration_available() IS NOT TRUE OR nullif(u,'') IS NULL THEN RAISE EXCEPTION '正式志愿者自助注册尚未开放' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(u,42));
 SELECT regexp_replace(coalesce(to_jsonb(a)->>'phone_number',to_jsonb(a)->>'phone',''),'[^0-9]','','g'),to_jsonb(a)->>'username' INTO ph,un FROM auth.users a WHERE coalesce(nullif(to_jsonb(a)->>'sub',''),nullif(to_jsonb(a)->>'id',''))=u;
 IF ph ~ '^86[0-9]{11}$' THEN ph:=substr(ph,3);END IF;
 IF ph IS NULL OR ph!~'^1[3-9][0-9]{9}$' OR un IS NULL OR un!~'^[A-Za-z][A-Za-z0-9_-]{3,23}$' OR length(n) NOT BETWEEN 1 AND 40 OR length(q)>30 OR length(w)>40 OR p_agreed IS NOT TRUE THEN RAISE EXCEPTION '请核对验证手机号和志愿者资料';END IF;
 IF EXISTS(SELECT FROM public.md_member_access WHERE uid=u) OR EXISTS(SELECT FROM public.md_profiles WHERE uid=u AND role IN('admin','volunteer')) OR EXISTS(SELECT FROM public.mdx_staff WHERE uid=u) OR EXISTS(SELECT FROM public.md_parent_activation WHERE uid=u AND expires_at>now()) THEN RAISE EXCEPTION '现有账号与独立志愿者注册冲突，请使用原账号或联系工作人员' USING ERRCODE='42501'; END IF;
 DELETE FROM public.md_volunteer_otp_receipts WHERE uid=u AND phone=ph AND expires_at>clock_timestamp();
 IF NOT FOUND THEN RAISE EXCEPTION '缺少已验证的手机号凭证，请重新完成真实短信验证' USING ERRCODE='42501'; END IF;
 INSERT INTO public.md_volunteer_applications(uid,username,name,phone,qq,wechat) VALUES(u,lower(un),n,ph,q,w);
 RETURN jsonb_build_object('status','pending');
END $$;
CREATE FUNCTION public.member_volunteer_registration_list(p_query text,p_status text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE q text:=lower(btrim(coalesce(p_query,''))); result jsonb;
BEGIN IF (public.member_context()->>'staff')::boolean IS NOT TRUE THEN RAISE EXCEPTION '需要管理员权限' USING ERRCODE='42501'; END IF;
 IF length(q)>60 OR p_status NOT IN ('pending','approved','rejected','all') THEN RAISE EXCEPTION '查询格式有误'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(a)),'[]') INTO result FROM (SELECT uid,username,name,phone,qq,wechat,status,created_at,reviewed_at FROM public.md_volunteer_applications WHERE (p_status='all' OR status=p_status) AND (q='' OR position(q in lower(username))>0 OR position(q in lower(name))>0 OR position(q in phone)>0) ORDER BY created_at DESC LIMIT 50) a;
 RETURN jsonb_build_object('rows',result);
END $$;
CREATE FUNCTION public.member_volunteer_registration_review(p_uid text,p_status text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE r public.md_volunteer_applications; actor text:=auth.uid();
BEGIN
 IF (public.member_context()->>'staff')::boolean IS NOT TRUE OR public.member_volunteer_registration_available() IS NOT TRUE THEN RAISE EXCEPTION '审核功能未开放或没有管理员权限' USING ERRCODE='42501'; END IF;
 IF p_status NOT IN('approved','rejected') THEN RAISE EXCEPTION '审核状态有误'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_uid,42));
 SELECT * INTO r FROM public.md_volunteer_applications WHERE uid=p_uid FOR UPDATE;
 IF NOT FOUND OR r.status<>'pending' THEN RAISE EXCEPTION '申请状态已变化';END IF;
 IF EXISTS(SELECT FROM public.md_member_access WHERE uid=p_uid) OR EXISTS(SELECT FROM public.md_profiles WHERE uid=p_uid AND role IN('admin','volunteer')) OR EXISTS(SELECT FROM public.mdx_staff WHERE uid=p_uid) THEN RAISE EXCEPTION '账号身份冲突，请工作人员核对' USING ERRCODE='42501'; END IF;
 UPDATE public.md_volunteer_applications SET status=p_status,reviewed_at=now(),reviewer=actor WHERE uid=p_uid;
 RETURN jsonb_build_object('ok',true);
END $$;
-- Preserve role behavior for every existing account. New applicant can only become volunteer on explicit approval.
CREATE OR REPLACE FUNCTION public.member_context() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u text:=auth.uid(); r text; family boolean; intake text;
BEGIN
 IF nullif(u,'') IS NULL THEN RAISE EXCEPTION '请先登录' USING ERRCODE='42501'; END IF;
 SELECT role INTO r FROM public.md_profiles WHERE uid=u;
 SELECT status INTO intake FROM public.md_volunteer_applications WHERE uid=u;
 family:=r IS NOT DISTINCT FROM 'pending' AND EXISTS(SELECT FROM public.md_member_access WHERE uid=u);
 RETURN jsonb_build_object('staff',r IS NOT DISTINCT FROM 'admin','parent',family,
 'volunteer',NOT family AND r IS DISTINCT FROM 'admin' AND
 ((intake='approved') IS TRUE OR (intake IS NULL AND EXISTS(SELECT FROM public.mdx_staff WHERE uid=u AND active))));
END $$;
CREATE FUNCTION public.md_volunteer_prevent_pending_assignment() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN PERFORM pg_advisory_xact_lock(hashtextextended(NEW.uid,42));
 IF NEW.active AND EXISTS(SELECT FROM public.md_volunteer_applications a WHERE a.uid=NEW.uid AND a.status<>'approved') THEN RAISE EXCEPTION '志愿者尚未审核通过' USING ERRCODE='42501'; END IF; RETURN NEW;END $$;
CREATE TRIGGER md_volunteer_pending_assignment_guard BEFORE INSERT OR UPDATE OF active,uid ON public.mdx_staff FOR EACH ROW EXECUTE FUNCTION public.md_volunteer_prevent_pending_assignment();
CREATE FUNCTION public.md_volunteer_prevent_family_conflict() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN PERFORM pg_advisory_xact_lock(hashtextextended(NEW.uid,42));IF EXISTS(SELECT FROM public.md_volunteer_applications a WHERE a.uid=NEW.uid AND a.status IN('pending','approved')) THEN RAISE EXCEPTION '该账号有独立志愿者申请，不能开通家庭角色' USING ERRCODE='42501'; END IF; RETURN NEW; END $$;
CREATE TRIGGER md_volunteer_family_conflict_guard BEFORE INSERT ON public.md_member_access FOR EACH ROW EXECUTE FUNCTION public.md_volunteer_prevent_family_conflict();
REVOKE ALL ON FUNCTION public.member_volunteer_registration_available(),public.member_volunteer_application_status(),public.member_volunteer_apply(text,text,text,boolean),public.member_volunteer_registration_list(text,text),public.member_volunteer_registration_review(text,text),public.md_volunteer_prevent_pending_assignment(),public.md_volunteer_prevent_family_conflict() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.member_volunteer_registration_available() TO anon,authenticated;
GRANT EXECUTE ON FUNCTION public.member_volunteer_application_status(),public.member_volunteer_apply(text,text,text,boolean),public.member_volunteer_registration_list(text,text),public.member_volunteer_registration_review(text,text) TO authenticated;
-- A formal auth adapter is still required; gate defaults disabled and must never be toggled on merely because the SMS carrier is approved.
