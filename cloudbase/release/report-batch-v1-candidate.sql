-- Candidate additive production workflow: not applied; isolate and test first.
-- No change to existing published reports, child records, points, or photo access.
CREATE TABLE public.mdx_report_batches (
 event_id uuid PRIMARY KEY REFERENCES public.mdx_events(id),
 batch_id uuid UNIQUE NOT NULL DEFAULT gen_random_uuid(),
 owner_uid text NOT NULL, reviewer_uid text NOT NULL,
 template_snapshot jsonb NOT NULL, members jsonb NOT NULL, results jsonb,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.mdx_report_batches ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.mdx_report_batches FROM PUBLIC,anon,authenticated;
ALTER TABLE public.mdx_events ADD COLUMN report_templates jsonb;
CREATE FUNCTION public.mdx_report_scrub(p_event uuid,p_text text,p_child uuid DEFAULT NULL) RETURNS text LANGUAGE plpgsql STABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE v text:=coalesce(p_text,''); rec record;
BEGIN
 FOR rec IN SELECT d.id,d.name,d.school FROM public.mdx_directory d JOIN public.mdx_attendance a ON a.child=d.id WHERE a.event_id=p_event ORDER BY length(d.name) DESC LOOP
  IF nullif(rec.name,'') IS NOT NULL THEN v:=replace(v,rec.name,CASE WHEN rec.id=p_child THEN '{name}' ELSE '[其他参与者]' END); END IF;
  IF nullif(rec.school,'') IS NOT NULL AND rec.school<>'未入学' THEN v:=replace(v,rec.school,'[学校已隐去]'); END IF;
 END LOOP;
 v:=regexp_replace(v,'[[:alnum:]._%+-]+@[[:alnum:].-]+\.[[:alpha:]]{2,}','[联系方式已隐去]','g');
 v:=regexp_replace(v,'[0-9]{7,}[0-9Xx]?','[编号已隐去]','g');
 RETURN v;
END $$;
REVOKE ALL ON FUNCTION public.mdx_report_scrub(uuid,text,uuid) FROM PUBLIC,anon,authenticated;
-- Existing report validator and permissions are retained under a non-client-callable name.
ALTER FUNCTION public.member_work(text,jsonb) RENAME TO member_work_before_batch_v1;
REVOKE ALL ON FUNCTION public.member_work_before_batch_v1(text,jsonb) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.member_work(p_action text,p_data jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
#variable_conflict use_column
DECLARE u text:=auth.uid(); ctx jsonb:=public.member_context(); admin boolean:=(ctx->>'staff')::boolean;
 ev uuid; m uuid; e public.mdx_events; a public.mdx_attendance; b public.mdx_report_batches;
 ret jsonb; tpl jsonb; rows jsonb; refs jsonb; rec record; t jsonb; text_value text; advice_value text; name_value text; k text;
 allowed boolean; uid_target text; q text; pos text; target_grp text;
BEGIN
 IF p_action IS NULL OR jsonb_typeof(p_data) IS DISTINCT FROM 'object' OR octet_length(p_data::text)>420000 THEN RAISE EXCEPTION '请求格式有误'; END IF;
 IF p_action='dashboard' THEN
   ret:=public.member_work_before_batch_v1(p_action,p_data);
   IF admin OR (ctx->>'volunteer')::boolean THEN SELECT coalesce(jsonb_agg(x||jsonb_build_object('reportTemplates',e.report_templates,'reportBatch',
      CASE WHEN admin THEN (SELECT jsonb_build_object('id',b.batch_id,'results',CASE WHEN b.results IS NOT NULL THEN true ELSE false END,'reviewer',b.reviewer_uid=u) FROM public.mdx_report_batches b WHERE b.event_id=e.id) ELSE NULL END) ORDER BY ord),'[]') INTO rows
      FROM jsonb_array_elements(ret->'events') WITH ORDINALITY z(x,ord) JOIN public.mdx_events e ON e.id=(x->>'id')::uuid;
      ret:=jsonb_set(ret,'{events}',rows); END IF;
   IF (ctx->>'parent')::boolean THEN
     SELECT coalesce(jsonb_agg(x||jsonb_build_object('reports',coalesce((SELECT jsonb_agg(r - ARRAY['rawComment','reviewedBy','reviewVersion','reviewedAt','polishMode']::text[] ORDER BY rn) FROM jsonb_array_elements(x->'reports') WITH ORDINALITY AS v(r,rn)),'[]')) ORDER BY ord),'[]') INTO rows
     FROM jsonb_array_elements(ret->'children') WITH ORDINALITY z(x,ord);
     ret:=jsonb_set(ret,'{children}',rows);
   END IF;
   RETURN ret;
 END IF;
 IF p_action='report' THEN
   ev:=(p_data->>'eventId')::uuid; m:=(p_data->>'memberId')::uuid;
   IF coalesce((p_data->>'published')::boolean,false) THEN RAISE EXCEPTION '请通过最终复核发布' USING ERRCODE='42501'; END IF;
   PERFORM FROM public.mdx_events WHERE id=ev FOR UPDATE;
   SELECT * INTO a FROM public.mdx_attendance WHERE event_id=ev AND child=m FOR UPDATE;
   IF a.report->>'published'='true' THEN RAISE EXCEPTION '已发布报告保留原版本'; END IF;
   ret:=public.member_work_before_batch_v1(p_action,p_data);
   UPDATE public.mdx_attendance SET report=report||jsonb_build_object('stage','submitted','reviewVersion',gen_random_uuid()) WHERE event_id=ev AND child=m;
   RETURN ret;
 END IF;
 IF p_action NOT IN ('save_report_templates','report_first_review','report_batch_export','report_batch_import','report_batch_review','report_batch_publish','volunteer_search','report_reviewers','self_assign') THEN
   RETURN public.member_work_before_batch_v1(p_action,p_data);
 END IF;
 IF p_action='self_assign' THEN
   IF (ctx->>'volunteer')::boolean IS NOT TRUE THEN RAISE EXCEPTION '仅本场志愿者可选择本人岗位' USING ERRCODE='42501'; END IF;
   ev:=(p_data->>'eventId')::uuid; pos:=p_data->>'role'; target_grp:=p_data->>'group';
   SELECT * INTO e FROM public.mdx_events WHERE id=ev FOR UPDATE;
   IF NOT FOUND OR e.closed OR pos NOT IN ('lead','sign','stall') THEN RAISE EXCEPTION '活动不允许调岗'; END IF;
   -- A volunteer may change within an existing role eligibility only. A staff member must authorize expanded capabilities.
   UPDATE public.mdx_staff s SET grp=CASE WHEN pos='lead' THEN target_grp ELSE NULL END
    WHERE s.event_id=ev AND s.uid=u AND s.active AND NOT s.confirmed AND s.role=pos AND
      (pos<>'lead' OR target_grp IN ('红组','黄组','蓝组','绿组','紫组'));
   IF NOT FOUND THEN RAISE EXCEPTION '更换岗位类型请由工作人员授权，已确认服务不可修改'; END IF;
   INSERT INTO public.mdx_audit(actor,action,event_id) VALUES(u,p_action,ev);
   RETURN jsonb_build_object('ok',true);
 END IF;
 IF admin IS NOT TRUE THEN RAISE EXCEPTION '需要管理员权限' USING ERRCODE='42501'; END IF;
 IF p_action='report_reviewers' THEN
   SELECT coalesce(jsonb_agg(jsonb_build_object('username',to_jsonb(a)->>'username','name',p.name)),'[]') INTO rows FROM auth.users a JOIN public.md_profiles p ON p.uid=coalesce(nullif(to_jsonb(a)->>'sub',''),nullif(to_jsonb(a)->>'id','')) WHERE p.role='admin' AND to_jsonb(a)->>'username' IS NOT NULL;
   RETURN jsonb_build_object('reviewers',rows);
 END IF;
 IF p_action='volunteer_search' THEN
   q:=lower(btrim(coalesce(p_data->>'query','')));IF length(q)<2 OR length(q)>40 THEN RETURN jsonb_build_object('matches','[]'::jsonb);END IF;
   SELECT coalesce(jsonb_agg(to_jsonb(v)),'[]') INTO rows FROM (
     SELECT t.username,coalesce(nullif(p.name,''),t.display_name,t.username) name
     FROM (SELECT coalesce(nullif(to_jsonb(a)->>'sub',''),nullif(to_jsonb(a)->>'id','')) uid,to_jsonb(a)->>'username' username,nullif(to_jsonb(a)->>'name','') display_name FROM auth.users a) t
     LEFT JOIN public.md_profiles p ON p.uid=t.uid
     WHERE t.username IS NOT NULL AND t.uid IS NOT NULL AND (position(q in lower(t.username))>0 OR position(q in lower(coalesce(p.name,t.display_name,'')))>0)
       AND NOT EXISTS(SELECT FROM public.md_member_access x WHERE x.uid=t.uid) AND p.role IS DISTINCT FROM 'admin'
     ORDER BY t.username LIMIT 20) v;
   RETURN jsonb_build_object('matches',rows);
 END IF;
 ev:=(p_data->>'eventId')::uuid;
 SELECT * INTO e FROM public.mdx_events WHERE id=ev FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION '活动不存在'; END IF;
 IF p_action='save_report_templates' THEN
   tpl:=p_data->'templates'; IF jsonb_typeof(tpl) IS DISTINCT FROM 'array' OR jsonb_array_length(tpl) NOT BETWEEN 2 AND 10 THEN RAISE EXCEPTION '每场至少两套报告模板'; END IF;
   IF EXISTS(SELECT FROM jsonb_array_elements(tpl) v WHERE jsonb_typeof(v) IS DISTINCT FROM 'object' OR coalesce(length(btrim(v->>'id')),0) NOT BETWEEN 1 AND 100 OR coalesce(length(btrim(v->>'label')),0) NOT BETWEEN 1 AND 50 OR coalesce(length(btrim(v->>'body')),0) NOT BETWEEN 1 AND 1000 OR position('{name}' in coalesce(v->>'body',''))=0) OR (SELECT count(DISTINCT v->>'id') FROM jsonb_array_elements(tpl) v)<>jsonb_array_length(tpl) THEN RAISE EXCEPTION '模板字段、编号或姓名占位不正确'; END IF;
   UPDATE public.mdx_events SET report_templates=tpl WHERE id=ev;
 ELSIF p_action='report_first_review' THEN
   m:=(p_data->>'memberId')::uuid;SELECT * INTO a FROM public.mdx_attendance WHERE event_id=ev AND child=m FOR UPDATE;
   IF NOT FOUND OR a.report IS NULL OR a.report->>'published'='true' THEN RAISE EXCEPTION '请先提交未发布的观察记录'; END IF;
   SELECT v INTO t FROM jsonb_array_elements(e.report_templates) v WHERE v->>'id'=p_data->>'templateId';
   IF NOT FOUND THEN RAISE EXCEPTION '请先选择本场已保存的模板'; END IF;
   UPDATE public.mdx_attendance SET report=report||jsonb_build_object('stage','reviewed','reviewVersion',gen_random_uuid(),'reviewedBy',u,'reviewedAt',clock_timestamp(),'templateId',t->>'id','templateText',t->>'body') WHERE event_id=ev AND child=m;
 ELSIF p_action='report_batch_export' THEN
   IF jsonb_typeof(e.report_templates) IS DISTINCT FROM 'array' OR jsonb_array_length(e.report_templates)<2 THEN RAISE EXCEPTION '请先保存本场两套模板'; END IF;
   IF EXISTS(SELECT FROM public.mdx_report_batches WHERE event_id=ev AND results IS NOT NULL) THEN RAISE EXCEPTION '当前已有导入待复核的批次'; END IF;
   SELECT coalesce(jsonb_agg(jsonb_build_object('key','R'||lpad(rn::text,3,'0'),'memberId',child,'version',report->>'reviewVersion') ORDER BY rn),'[]') INTO refs FROM (SELECT child,report,row_number() over(order by child) rn FROM public.mdx_attendance WHERE event_id=ev AND report->>'stage'='reviewed' AND report->>'published'='false') z;
   IF jsonb_array_length(refs)=0 THEN RAISE EXCEPTION '没有已初审的报告'; END IF;
   uid_target:=u; IF nullif(btrim(p_data->>'reviewerUsername'),'') IS NOT NULL THEN uid_target:=public.mdx_account(p_data->>'reviewerUsername');IF uid_target IS NULL OR NOT EXISTS(SELECT FROM public.md_profiles WHERE uid=uid_target AND role='admin') THEN RAISE EXCEPTION '指定审核人没有管理员权限'; END IF;END IF;
   INSERT INTO public.mdx_report_batches(event_id,owner_uid,reviewer_uid,members,template_snapshot) VALUES(ev,u,uid_target,refs,e.report_templates) ON CONFLICT(event_id) DO UPDATE SET batch_id=gen_random_uuid(),owner_uid=excluded.owner_uid,reviewer_uid=excluded.reviewer_uid,members=excluded.members,template_snapshot=excluded.template_snapshot,created_at=clock_timestamp(),results=NULL RETURNING * INTO b;
   -- Known names/schools/numbers are redacted. Operator must inspect the preview before downloading; no external network transfer.
   SELECT jsonb_agg(jsonb_build_object('key',v->>'key','template',public.mdx_report_scrub(ev,a.report->>'templateText',a.child),'group',a.grp,'scores',a.report->'scores','observation',public.mdx_report_scrub(ev,a.report->>'comment',a.child), 'advice',public.mdx_report_scrub(ev,a.report->>'advice',a.child), 'points',10+coalesce((SELECT sum(x.delta) FROM public.mdx_book x WHERE x.event_id=ev AND x.child=a.child),0)) ORDER BY v->>'key') INTO rows FROM jsonb_array_elements(refs) v JOIN public.mdx_attendance a ON a.event_id=ev AND a.child=(v->>'memberId')::uuid;
   INSERT INTO public.mdx_audit(actor,action,event_id,reference_id) VALUES(u,p_action,ev,b.batch_id);
   RETURN jsonb_build_object('ok',true,'payload',jsonb_build_object('schema','meide-report-batch-v1','batchId',b.batch_id,'event',jsonb_build_object('title',public.mdx_report_scrub(ev,e.title),'date',e.day),'instructions','只润色观察与建议，姓名用{name}，不补造事实，不改分值，只返回schema、batchId和reports（key/comment/advice）。导出前人工核对脱敏。','reports',rows));
 ELSE
   SELECT * INTO b FROM public.mdx_report_batches WHERE event_id=ev AND batch_id=(p_data->>'batchId')::uuid FOR UPDATE;
   IF NOT FOUND OR b.template_snapshot IS DISTINCT FROM e.report_templates THEN RAISE EXCEPTION '模板或批次已变化，请重新初审导出'; END IF;
   IF EXISTS(SELECT FROM jsonb_array_elements(b.members) v LEFT JOIN public.mdx_attendance a ON a.event_id=ev AND a.child=(v->>'memberId')::uuid WHERE a.child IS NULL OR a.report->>'reviewVersion' IS DISTINCT FROM v->>'version' OR a.report->>'published' IS DISTINCT FROM 'false') THEN RAISE EXCEPTION '观察记录已变化，请重新导出'; END IF;
   IF p_action='report_batch_import' THEN
     IF b.owner_uid<>u AND b.reviewer_uid<>u THEN RAISE EXCEPTION '不是本批次工作人员' USING ERRCODE='42501'; END IF;
     rows:=p_data->'reports';IF jsonb_typeof(rows) IS DISTINCT FROM 'array' OR jsonb_array_length(rows)<>jsonb_array_length(b.members) OR (SELECT count(DISTINCT v->>'key') FROM jsonb_array_elements(rows) v)<>jsonb_array_length(b.members) OR EXISTS(SELECT FROM jsonb_array_elements(rows) v WHERE NOT EXISTS(SELECT FROM jsonb_array_elements(b.members) m WHERE m->>'key'=v->>'key') OR coalesce(length(btrim(v->>'comment')),0) NOT BETWEEN 1 AND 500 OR jsonb_typeof(v->'comment') IS DISTINCT FROM 'string' OR jsonb_typeof(v->'advice') IS DISTINCT FROM 'string' OR length(v->>'advice')>500) THEN RAISE EXCEPTION '报告数量、编号或文本错误'; END IF;
     UPDATE public.mdx_report_batches SET results=(SELECT jsonb_agg(jsonb_build_object('key',v->>'key','comment',v->>'comment','advice',v->>'advice')) FROM jsonb_array_elements(rows) v) WHERE event_id=ev;
   ELSE
     IF b.reviewer_uid<>u THEN RAISE EXCEPTION '请由指定管理员进行最终审核' USING ERRCODE='42501'; END IF;
     IF b.results IS NULL THEN RAISE EXCEPTION '还未导入润色结果'; END IF;
     IF p_action='report_batch_review' THEN
       SELECT jsonb_agg(jsonb_build_object('key',v->>'key','name',d.name,'raw',a.report->>'comment','comment',r->>'comment','advice',r->>'advice','template',a.report->>'templateText','scores',a.report->'scores','group',a.grp,'points',10+coalesce((SELECT sum(x.delta) FROM public.mdx_book x WHERE x.event_id=ev AND x.child=a.child),0)) ORDER BY v->>'key') INTO rows FROM jsonb_array_elements(b.members) v JOIN public.mdx_attendance a ON a.event_id=ev AND a.child=(v->>'memberId')::uuid JOIN public.mdx_directory d ON d.id=a.child JOIN LATERAL jsonb_array_elements(b.results) r ON r->>'key'=v->>'key';
       RETURN jsonb_build_object('ok',true,'batchId',b.batch_id,'reports',rows);
     END IF;
     IF p_data->'confirm' IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(p_data->'reviewedKeys') IS DISTINCT FROM 'array' OR jsonb_array_length(p_data->'reviewedKeys')<>jsonb_array_length(b.members) OR EXISTS(SELECT FROM jsonb_array_elements(b.members) v WHERE NOT (p_data->'reviewedKeys' ? (v->>'key'))) THEN RAISE EXCEPTION '请逐份复核后发布'; END IF;
     FOR rec IN SELECT a.child,d.name,a.report,r->>'comment' AS comment,r->>'advice' AS advice FROM jsonb_array_elements(b.members) v JOIN public.mdx_attendance a ON a.event_id=ev AND a.child=(v->>'memberId')::uuid JOIN public.mdx_directory d ON d.id=a.child JOIN LATERAL jsonb_array_elements(b.results) r ON r->>'key'=v->>'key' FOR UPDATE OF a LOOP
       UPDATE public.mdx_attendance SET report=report||jsonb_build_object('rawComment',report->>'comment','comment',replace(rec.comment,'{name}',rec.name),'advice',replace(rec.advice,'{name}',rec.name),'published',true,'stage','published','polishMode','external-batch-reviewed','publishedAt',clock_timestamp()) WHERE event_id=ev AND child=rec.child;
       INSERT INTO public.mdx_audit(actor,action,event_id,child,reference_id) VALUES(u,p_action,ev,rec.child,b.batch_id);
     END LOOP;
     DELETE FROM public.mdx_report_batches WHERE event_id=ev;
     RETURN jsonb_build_object('ok',true,'published',jsonb_array_length(b.members));
   END IF;
 END IF;
 INSERT INTO public.mdx_audit(actor,action,event_id,child) VALUES(u,p_action,ev,m);
 RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION public.member_work(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.member_work(text,jsonb) TO authenticated;
