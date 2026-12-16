-- Pin the Auth phone at staff activation. This is not proof of OTP or identity.
-- No legacy profiles are backfilled. Staff must still verify the guardian.
ALTER TABLE public.md_member_access ADD COLUMN activation_contact text
 CHECK (activation_contact ~ '^1[3-9][0-9]{9}$');

CREATE FUNCTION public.md_bind_guardian_phone() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE n text;
BEGIN
 SELECT nullif(btrim(to_jsonb(a)->>'phone_number'),'') INTO n FROM auth.users a WHERE a.sub=NEW.uid;
 IF n IS NOT NULL THEN
   n:=regexp_replace(n,'[ ()-]','','g');
   n:=regexp_replace(n,'^[+]?86','');
   IF n !~ '^1[3-9][0-9]{9}$' THEN RAISE EXCEPTION '请核实家长账号的手机号'; END IF;
 END IF;
 NEW.activation_contact:=n;
 RETURN NEW;
END $$;
CREATE TRIGGER md_bind_contact BEFORE INSERT ON public.md_member_access
 FOR EACH ROW EXECUTE FUNCTION public.md_bind_guardian_phone();

CREATE FUNCTION public.md_guard_family_contact() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE n text;
BEGIN
 SELECT activation_contact INTO n FROM public.md_member_access WHERE uid=NEW.owner_uid;
 IF n IS NOT NULL AND NEW.parent_contact IS DISTINCT FROM n THEN
   RAISE EXCEPTION '联系电话须与开通手机号一致，请联系工作人员核对';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER md_check_contact BEFORE INSERT OR UPDATE ON public.md_families
 FOR EACH ROW EXECUTE FUNCTION public.md_guard_family_contact();
REVOKE ALL ON FUNCTION public.md_bind_guardian_phone(),public.md_guard_family_contact() FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.member_get_own() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u text := auth.uid(); result jsonb; n text;
BEGIN
 IF NOT COALESCE((public.member_context()->>'parent')::boolean,false) THEN RAISE EXCEPTION '未开通家庭档案权限' USING ERRCODE='42501'; END IF;
 SELECT activation_contact INTO n FROM public.md_member_access WHERE uid=u;
 SELECT jsonb_build_object('parentName',parent_name,'parentContact',parent_contact,'registrationComplete',source IS NOT NULL,'children',public.md_live_children(children,(now() AT TIME ZONE 'Asia/Shanghai')::date),'childCount',jsonb_array_length(children),'revision',revision) INTO result FROM public.md_families WHERE owner_uid=u;
 RETURN COALESCE(result,jsonb_build_object('parentName','','parentContact',coalesce(n,''),'registrationComplete',false,'children','[]'::jsonb,'childCount',0,'revision',0)) || jsonb_build_object('contactLocked',n IS NOT NULL);
END $$;
