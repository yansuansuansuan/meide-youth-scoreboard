-- Staging before actual member identity is verified. No photos for unverified children.
CREATE TABLE public.mdx_temp_points (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), temp_id uuid NOT NULL REFERENCES public.mdx_temp,
 actor text NOT NULL, nonce uuid NOT NULL UNIQUE, delta numeric(12,2) NOT NULL CHECK(delta<>0 AND abs(delta)<=10000),
 reason text NOT NULL CHECK(length(reason) BETWEEN 1 AND 160), at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE public.mdx_temp_reports (
 temp_id uuid PRIMARY KEY REFERENCES public.mdx_temp, actor text NOT NULL, scores jsonb NOT NULL,
 comment text NOT NULL CHECK(length(comment) BETWEEN 1 AND 500), at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE public.mdx_temp_sales (
 temp_id uuid NOT NULL REFERENCES public.mdx_temp, sale_id uuid PRIMARY KEY REFERENCES public.mdx_sales
);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['mdx_temp_points','mdx_temp_reports','mdx_temp_sales'] LOOP
 EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',t);
 END LOOP;
END $$;
ALTER FUNCTION public.member_work(text,jsonb) RENAME TO member_work_before_temp_v1;
REVOKE ALL ON FUNCTION public.member_work_before_temp_v1(text,jsonb) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.member_work(p_action text,p_data jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
#variable_conflict use_column
DECLARE uid_now text:=auth.uid(); ctx jsonb; is_admin boolean; ev uuid; tr public.mdx_temp; event_row public.mdx_events;
 role_name text; group_name text; rows jsonb; r jsonb; link_row public.mdx_links; target_child uuid; amount numeric;
 n uuid; reason_text text; report_scores jsonb; observation text; staged public.mdx_temp_reports;
BEGIN
 IF p_action='self_assign' THEN
  ctx:=public.member_context();
  IF coalesce((ctx->>'volunteer')::boolean,false) IS TRUE THEN
   ev:=(p_data->>'eventId')::uuid;
   PERFORM FROM public.mdx_events WHERE id=ev FOR UPDATE;
   IF EXISTS(SELECT FROM public.mdx_temp_points p JOIN public.mdx_temp t ON t.id=p.temp_id WHERE t.event_id=ev AND p.actor=uid_now)
    OR EXISTS(SELECT FROM public.mdx_temp_reports p JOIN public.mdx_temp t ON t.id=p.temp_id WHERE t.event_id=ev AND p.actor=uid_now) THEN RAISE EXCEPTION '已有现场工作记录，请由负责人协助调整'; END IF;
  END IF;
  RETURN public.member_work_before_temp_v1(p_action,p_data);
 END IF;
 IF p_action='dashboard' THEN
  r:=public.member_work_before_temp_v1(p_action,p_data);ctx:=public.member_context();
  IF coalesce((ctx->>'volunteer')::boolean,false) THEN
   SELECT coalesce(jsonb_agg(x||CASE WHEN EXISTS(SELECT FROM public.mdx_temp_points p JOIN public.mdx_temp t ON t.id=p.temp_id WHERE t.event_id=(x->>'id')::uuid AND p.actor=uid_now) OR EXISTS(SELECT FROM public.mdx_temp_reports p JOIN public.mdx_temp t ON t.id=p.temp_id WHERE t.event_id=(x->>'id')::uuid AND p.actor=uid_now) THEN '{"canChangeRole":false}'::jsonb ELSE '{}'::jsonb END ORDER BY ord),'[]') INTO rows FROM jsonb_array_elements(r->'events') WITH ORDINALITY z(x,ord);
   r:=jsonb_set(r,'{events}',rows);
  END IF;
  RETURN r;
 END IF;
 IF p_action NOT IN ('temp_list','temp_points','temp_report','temp_sale','link_status') OR p_action IS NULL THEN RETURN public.member_work_before_temp_v1(p_action,p_data); END IF;
 IF jsonb_typeof(p_data) IS DISTINCT FROM 'object' OR octet_length(p_data::text)>420000 THEN RAISE EXCEPTION '请求格式有误'; END IF;
 ctx:=public.member_context();is_admin:=coalesce((ctx->>'staff')::boolean,false);
 IF p_action='link_status' THEN
  IF NOT is_admin OR p_data->>'status' IS DISTINCT FROM 'approved' THEN RETURN public.member_work_before_temp_v1(p_action,p_data); END IF;
  SELECT * INTO link_row FROM public.mdx_links WHERE id=(p_data->>'linkId')::uuid AND status='pending';
  IF NOT FOUND THEN RETURN public.member_work_before_temp_v1(p_action,p_data); END IF;
  SELECT * INTO tr FROM public.mdx_temp WHERE id=link_row.temp_id;
  SELECT * INTO event_row FROM public.mdx_events WHERE id=tr.event_id FOR UPDATE;
  PERFORM FROM public.mdx_temp WHERE id=tr.id FOR UPDATE;
  target_child:=link_row.child;
  r:=public.member_work_before_temp_v1(p_action,p_data);
  SELECT * INTO staged FROM public.mdx_temp_reports WHERE temp_id=tr.id;
  IF FOUND THEN
   IF EXISTS(SELECT FROM public.mdx_attendance WHERE event_id=tr.event_id AND child=target_child AND report IS NOT NULL) THEN RAISE EXCEPTION '已有正式报告，请先人工核对临时记录'; END IF;
   UPDATE public.mdx_attendance SET report=jsonb_build_object('eventId',tr.event_id,'title',event_row.title,'date',event_row.day,'scores',staged.scores,'comment',staged.comment,'advice','','published',false,'stage','submitted','reviewVersion',gen_random_uuid(),'at',staged.at),author=staged.actor WHERE event_id=tr.event_id AND child=target_child;
  END IF;
  IF (public.mdx_child_wallet(target_child)->>'balance')::numeric+(SELECT coalesce(sum(delta),0) FROM public.mdx_temp_points WHERE temp_id=tr.id)<0 THEN RAISE EXCEPTION '关联后可用积分不足，请先核对临时记录'; END IF;
  INSERT INTO public.mdx_book(event_id,actor,child,kind,delta,reason,nonce,at)
   SELECT tr.event_id,p.actor,target_child,'points',p.delta,p.reason,p.nonce,p.at FROM public.mdx_temp_points p WHERE p.temp_id=tr.id ORDER BY p.at,p.id;
  UPDATE public.mdx_sales s SET child=target_child FROM public.mdx_temp_sales a WHERE a.temp_id=tr.id AND s.id=a.sale_id AND s.event_id=tr.event_id AND s.child IS NULL;
  INSERT INTO public.mdx_audit(actor,action,event_id,child,reference_id) VALUES(uid_now,'temp_bridge',tr.event_id,target_child,tr.id);
  RETURN r;
 END IF;
 ev:=(p_data->>'eventId')::uuid;
 IF is_admin THEN role_name:='admin'; ELSE
  IF coalesce((ctx->>'volunteer')::boolean,false) IS NOT TRUE THEN RAISE EXCEPTION '无活动操作权限' USING ERRCODE='42501'; END IF;
  SELECT role,grp INTO role_name,group_name FROM public.mdx_staff WHERE event_id=ev AND uid=uid_now AND active;
  IF NOT FOUND THEN RAISE EXCEPTION '无本场权限' USING ERRCODE='42501'; END IF;
 END IF;
 SELECT * INTO event_row FROM public.mdx_events WHERE id=ev FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION '活动不存在'; END IF;
 IF p_action='temp_list' THEN
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'group',t.grp,
   'code',CASE WHEN role_name IN ('admin','lead','sign') THEN t.code ELSE NULL END,
   'pending',EXISTS(SELECT FROM public.mdx_links l WHERE l.temp_id=t.id AND l.status='pending'),
   'points',CASE WHEN role_name IN ('admin','lead') THEN (SELECT coalesce(sum(delta),0) FROM public.mdx_temp_points WHERE temp_id=t.id) ELSE NULL END,
   'report',CASE WHEN role_name IN ('admin','lead') THEN (SELECT jsonb_build_object('scores',p.scores,'comment',p.comment) FROM public.mdx_temp_reports p WHERE p.temp_id=t.id) ELSE NULL END) ORDER BY t.at),'[]') INTO rows
   FROM public.mdx_temp t WHERE t.event_id=ev AND (role_name<>'lead' OR t.grp=group_name) AND NOT EXISTS(SELECT FROM public.mdx_links l WHERE l.temp_id=t.id AND l.status='approved');
  RETURN jsonb_build_object('rows',rows);
 END IF;
 IF event_row.closed AND NOT is_admin THEN RAISE EXCEPTION '活动已结束'; END IF;
 SELECT * INTO tr FROM public.mdx_temp WHERE id=(p_data->>'tempId')::uuid AND event_id=ev AND (role_name<>'lead' OR grp=group_name) FOR UPDATE;
 IF NOT FOUND OR EXISTS(SELECT FROM public.mdx_links WHERE temp_id=tr.id AND status='approved') THEN RAISE EXCEPTION '临时记录不存在或已经关联' USING ERRCODE='42501'; END IF;
 IF p_action IN ('temp_points','temp_report') AND role_name NOT IN ('admin','lead') THEN RAISE EXCEPTION '仅带队和工作人员可以记录' USING ERRCODE='42501'; END IF;
 IF p_action='temp_points' THEN
  n:=(p_data->>'nonce')::uuid;amount:=(p_data->>'delta')::numeric;reason_text:=btrim(p_data->>'reason');
  IF amount IS NULL OR amount=0 OR abs(amount)>10000 OR amount<>round(amount,2) OR n IS NULL OR coalesce(length(reason_text),0) NOT BETWEEN 1 AND 160 THEN RAISE EXCEPTION '请检查分值及事由'; END IF;
  IF 10+(SELECT coalesce(sum(delta),0) FROM public.mdx_temp_points WHERE temp_id=tr.id)+amount<0 THEN RAISE EXCEPTION '临时记录可用积分不足'; END IF;
  INSERT INTO public.mdx_temp_points(temp_id,actor,nonce,delta,reason) VALUES(tr.id,uid_now,n,amount,reason_text);
 ELSIF p_action='temp_report' THEN
  report_scores:=p_data->'scores';observation:=btrim(p_data->>'comment');
  IF jsonb_typeof(report_scores) IS DISTINCT FROM 'object' OR coalesce(length(observation),0) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION '请填写六维评价和成长记录'; END IF;
  IF NOT report_scores ?& ARRAY['participation','responsibility','cooperation','communication','empathy','reflection'] OR (SELECT count(*) FROM jsonb_object_keys(report_scores))<>6 OR EXISTS(SELECT FROM jsonb_each(report_scores) v WHERE v.value NOT IN ('1','2','3','4','5','null')) THEN RAISE EXCEPTION '每项评分须为1至5或不评价'; END IF;
  INSERT INTO public.mdx_temp_reports(temp_id,actor,scores,comment) VALUES(tr.id,uid_now,report_scores,observation)
   ON CONFLICT(temp_id) DO UPDATE SET actor=excluded.actor,scores=excluded.scores,comment=excluded.comment,at=clock_timestamp();
 ELSIF p_action='temp_sale' THEN
  IF role_name NOT IN ('admin','stall') THEN RAISE EXCEPTION '仅摆摊和工作人员允许登记交易' USING ERRCODE='42501'; END IF;
  r:=public.member_work_before_temp_v1('sale',(p_data-'tempId'-'memberId')||jsonb_build_object('memberId',NULL));
  INSERT INTO public.mdx_temp_sales(temp_id,sale_id) VALUES(tr.id,(r->>'referenceId')::uuid);
 END IF;
 INSERT INTO public.mdx_audit(actor,action,event_id,reference_id) VALUES(uid_now,p_action,ev,tr.id);
 RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION public.member_work(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.member_work(text,jsonb) TO authenticated;
