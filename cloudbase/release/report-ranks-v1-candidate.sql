-- Optional verified competition results. Preserve them through editing and final review.
ALTER FUNCTION public.member_work(text,jsonb) RENAME TO member_work_before_ranks_v1;
REVOKE ALL ON FUNCTION public.member_work_before_ranks_v1(text,jsonb) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.member_work(p_action text,p_data jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE ev uuid; m uuid; ctx jsonb; old_report jsonb; ranks jsonb:='{}'; r jsonb; rows jsonb; k text; v jsonb;
BEGIN
 IF p_action='report_batch_review' THEN
  r:=public.member_work_before_ranks_v1(p_action,p_data);
  ev:=(p_data->>'eventId')::uuid;
  SELECT coalesce(jsonb_agg(x||jsonb_build_object('teamRank',a.report->'teamRank','personalRank',a.report->'personalRank') ORDER BY ord),'[]') INTO rows
  FROM jsonb_array_elements(r->'reports') WITH ORDINALITY z(x,ord)
  JOIN public.mdx_report_batches b ON b.event_id=ev
  JOIN LATERAL jsonb_array_elements(b.members) mm ON mm->>'key'=x->>'key'
  JOIN public.mdx_attendance a ON a.event_id=ev AND a.child=(mm->>'memberId')::uuid;
  RETURN jsonb_set(r,'{reports}',rows);
 END IF;
 IF p_action IS DISTINCT FROM 'report' THEN RETURN public.member_work_before_ranks_v1(p_action,p_data); END IF;
 ctx:=public.member_context();ev:=(p_data->>'eventId')::uuid;m:=(p_data->>'memberId')::uuid;
 PERFORM FROM public.mdx_events WHERE id=ev FOR UPDATE;
 SELECT report INTO old_report FROM public.mdx_attendance WHERE event_id=ev AND child=m FOR UPDATE;
 FOREACH k IN ARRAY ARRAY['teamRank','personalRank'] LOOP
  IF p_data ? k THEN
   IF (ctx->>'staff')::boolean IS NOT TRUE THEN RAISE EXCEPTION '仅工作人员可录入活动名次' USING ERRCODE='42501'; END IF;
   v:=p_data->k;
   IF v IS DISTINCT FROM 'null'::jsonb THEN
    IF jsonb_typeof(v) IS DISTINCT FROM 'number' OR (v::text)::numeric NOT BETWEEN 1 AND 1000 OR (v::text)::numeric<>round((v::text)::numeric) THEN RAISE EXCEPTION '名次须为1至1000的整数'; END IF;
    ranks:=ranks||jsonb_build_object(k,v);
   END IF;
  ELSIF old_report ? k AND old_report->k IS DISTINCT FROM 'null'::jsonb THEN ranks:=ranks||jsonb_build_object(k,old_report->k);
  END IF;
 END LOOP;
 r:=public.member_work_before_ranks_v1(p_action,p_data);
 UPDATE public.mdx_attendance SET report=report||ranks WHERE event_id=ev AND child=m;
 RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.member_work(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.member_work(text,jsonb) TO authenticated;
