-- Assigned volunteers may self-select an eligible role before starting work; administrators retain control.
ALTER TABLE public.mdx_staff ADD COLUMN eligible_roles text[] NOT NULL DEFAULT ARRAY['lead','sign','stall'],
 ADD CONSTRAINT mdx_eligible_role CHECK(cardinality(eligible_roles) BETWEEN 1 AND 3 AND eligible_roles <@ ARRAY['lead','sign','stall'] AND role=ANY(eligible_roles));
-- Allow two active lead volunteers per group; lock the event on all changes to preserve capacity in concurrent requests.
CREATE FUNCTION public.mdx_lead_capacity() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF NEW.role='lead' AND NEW.active THEN
   PERFORM FROM public.mdx_events WHERE id=NEW.event_id FOR UPDATE;
   IF (SELECT count(*) FROM public.mdx_staff s WHERE s.event_id=NEW.event_id AND s.grp=NEW.grp AND s.role='lead' AND s.active AND s.uid<>NEW.uid)>=2 THEN
     RAISE EXCEPTION '该组两位带队志愿者名额已满';
   END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER mdx_lead_capacity_guard BEFORE INSERT OR UPDATE OF role,grp,active ON public.mdx_staff FOR EACH ROW EXECUTE FUNCTION public.mdx_lead_capacity();
DROP INDEX public.mdx_leader;
REVOKE ALL ON FUNCTION public.mdx_lead_capacity() FROM PUBLIC,anon,authenticated;
ALTER FUNCTION public.member_work(text,jsonb) RENAME TO member_work_before_role_v2;
REVOKE ALL ON FUNCTION public.member_work_before_role_v2(text,jsonb) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.member_work(p_action text,p_data jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
#variable_conflict use_column
DECLARE
 u text:=auth.uid(); ctx jsonb:=public.member_context(); admin boolean:=(ctx->>'staff')::boolean; vol boolean:=(ctx->>'volunteer')::boolean;
 ev uuid; e public.mdx_events; own public.mdx_staff; target text; pos text; grp_target text; eligible text[]; ret jsonb; rows jsonb;
BEGIN
 IF p_action IS NULL OR jsonb_typeof(p_data) IS DISTINCT FROM 'object' OR octet_length(p_data::text)>420000 THEN RAISE EXCEPTION '请求格式有误'; END IF;
 IF p_action='dashboard' THEN
   ret:=public.member_work_before_role_v2(p_action,p_data);
   IF admin OR vol THEN
     SELECT coalesce(jsonb_agg(x||CASE WHEN admin THEN jsonb_build_object('assignments',coalesce((SELECT jsonb_agg(a||jsonb_build_object('eligibleRoles',to_jsonb(s.eligible_roles)) ORDER BY no) FROM jsonb_array_elements(x->'assignments') WITH ORDINALITY z2(a,no) JOIN public.mdx_staff s ON s.event_id=(x->>'id')::uuid AND s.username=a->>'username'),'[]')) ELSE jsonb_build_object('eligibleRoles',to_jsonb(st.eligible_roles),'canChangeRole',NOT st.confirmed AND NOT (x->>'closed')::boolean AND NOT EXISTS(SELECT 1 FROM public.mdx_attendance a WHERE a.event_id=st.event_id AND (a.actor=u OR a.author=u)) AND NOT EXISTS(SELECT 1 FROM public.mdx_photos p WHERE p.event_id=st.event_id AND p.actor=u) AND NOT EXISTS(SELECT 1 FROM public.mdx_book b WHERE b.event_id=st.event_id AND b.actor=u) AND NOT EXISTS(SELECT 1 FROM public.mdx_sales sl WHERE sl.event_id=st.event_id AND sl.actor=u) AND NOT EXISTS(SELECT 1 FROM public.mdx_temp t WHERE t.event_id=st.event_id AND t.actor=u)) END ORDER BY ord),'[]') INTO rows
       FROM jsonb_array_elements(ret->'events') WITH ORDINALITY z(x,ord) LEFT JOIN public.mdx_staff st ON st.event_id=(x->>'id')::uuid AND st.uid=u;
     ret:=jsonb_set(ret,'{events}',rows);
   END IF;
   RETURN ret;
 END IF;
 IF p_action='assign' AND p_data->>'role'='remove' THEN RETURN public.member_work_before_role_v2(p_action,p_data); END IF;
 IF p_action NOT IN ('assign','self_assign') THEN RETURN public.member_work_before_role_v2(p_action,p_data); END IF;
 IF (p_action='assign' AND NOT admin) OR (p_action='self_assign' AND NOT vol) THEN RAISE EXCEPTION '没有操作权限' USING ERRCODE='42501'; END IF;
 ev:=(p_data->>'eventId')::uuid;pos:=p_data->>'role';grp_target:=CASE WHEN pos='lead' THEN p_data->>'group' END;
 SELECT * INTO e FROM public.mdx_events WHERE id=ev FOR UPDATE;
 IF NOT FOUND OR e.closed THEN RAISE EXCEPTION '活动不存在或已结束'; END IF;
 IF pos IS NULL OR pos NOT IN ('lead','sign','stall') OR (pos='lead' AND (grp_target IS NULL OR grp_target NOT IN ('红组','黄组','蓝组','绿组','紫组'))) THEN RAISE EXCEPTION '请选择有效岗位和小组'; END IF;
 IF p_action='self_assign' THEN
   SELECT * INTO own FROM public.mdx_staff WHERE event_id=ev AND uid=u AND active FOR UPDATE;
   IF NOT FOUND OR own.confirmed OR NOT pos=ANY(own.eligible_roles) THEN RAISE EXCEPTION '当前岗位不可调整，请联系负责人' USING ERRCODE='42501'; END IF;
   IF EXISTS(SELECT FROM public.mdx_attendance a WHERE a.event_id=ev AND (a.actor=u OR a.author=u)) OR EXISTS(SELECT FROM public.mdx_photos p WHERE p.event_id=ev AND p.actor=u) OR EXISTS(SELECT FROM public.mdx_book b WHERE b.event_id=ev AND b.actor=u) OR EXISTS(SELECT FROM public.mdx_sales sl WHERE sl.event_id=ev AND sl.actor=u) OR EXISTS(SELECT FROM public.mdx_temp t WHERE t.event_id=ev AND t.actor=u) THEN RAISE EXCEPTION '已有现场工作记录，请由负责人协助调整'; END IF;
   UPDATE public.mdx_staff SET role=pos,grp=grp_target WHERE event_id=ev AND uid=u;
 ELSE
   target:=public.mdx_account(p_data->>'username');IF target IS NULL THEN RAISE EXCEPTION '找不到此登录账号，请先创建账号'; END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended(target,42));
   IF EXISTS(SELECT FROM public.md_member_access WHERE uid=target) OR EXISTS(SELECT FROM public.md_profiles WHERE uid=target AND role='admin') THEN RAISE EXCEPTION '请使用独立的志愿者账号'; END IF;
   SELECT * INTO own FROM public.mdx_staff WHERE event_id=ev AND uid=target FOR UPDATE;
   IF FOUND AND own.confirmed AND (own.role<>pos OR own.grp IS DISTINCT FROM grp_target) THEN RAISE EXCEPTION '已确认服务，不能改岗'; END IF;
   IF p_data ? 'eligibleRoles' THEN
     IF jsonb_typeof(p_data->'eligibleRoles') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION '可选岗位格式不正确'; END IF;
     SELECT array_agg(DISTINCT x) INTO eligible FROM jsonb_array_elements_text(p_data->'eligibleRoles') x;
   ELSE eligible:=coalesce(own.eligible_roles,ARRAY['lead','sign','stall']); END IF;
   IF eligible IS NULL OR NOT eligible <@ ARRAY['lead','sign','stall'] OR NOT pos=ANY(eligible) THEN RAISE EXCEPTION '可选岗位必须包含初始岗位'; END IF;
   INSERT INTO public.mdx_staff(event_id,uid,username,role,grp,eligible_roles) VALUES(ev,target,btrim(p_data->>'username'),pos,grp_target,eligible)
    ON CONFLICT(event_id,uid) DO UPDATE SET username=excluded.username,role=excluded.role,grp=excluded.grp,eligible_roles=excluded.eligible_roles,active=true;
 END IF;
 INSERT INTO public.mdx_audit(actor,action,event_id) VALUES(u,p_action,ev);
 RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION public.member_work(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.member_work(text,jsonb) TO authenticated;
