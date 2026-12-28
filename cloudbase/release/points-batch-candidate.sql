-- Atomic multi-child points recording using the existing per-child authenticated validator.
ALTER FUNCTION public.member_work(text,jsonb) RENAME TO member_work_before_points_batch;
REVOKE ALL ON FUNCTION public.member_work_before_points_batch(text,jsonb) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.member_work(p_action text,p_data jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE items jsonb; entry jsonb; count_items int; r jsonb; event_id uuid;
BEGIN
 IF p_action IS DISTINCT FROM 'points_batch' THEN RETURN public.member_work_before_points_batch(p_action,p_data); END IF;
 IF jsonb_typeof(p_data) IS DISTINCT FROM 'object' OR octet_length(p_data::text)>420000 THEN RAISE EXCEPTION '请求格式有误';END IF;
 event_id:=(p_data->>'eventId')::uuid;items:=p_data->'members';
 IF jsonb_typeof(items) IS DISTINCT FROM 'array' OR jsonb_array_length(items) NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION '请勾选1至50位孩子'; END IF;
 count_items:=jsonb_array_length(items);
 IF (SELECT count(DISTINCT x->>'memberId') FROM jsonb_array_elements(items)x)<>count_items OR (SELECT count(DISTINCT x->>'nonce') FROM jsonb_array_elements(items)x)<>count_items THEN RAISE EXCEPTION '孩子或记录编号重复';END IF;
 FOR entry IN SELECT x FROM jsonb_array_elements(items)x ORDER BY x->>'memberId' LOOP
   r:=public.member_work_before_points_batch('points',jsonb_build_object('eventId',event_id,'memberId',entry->>'memberId','nonce',entry->>'nonce','delta',p_data->'delta','reason',p_data->>'reason'));
 END LOOP;
 RETURN jsonb_build_object('ok',true,'count',count_items);
END $$;
REVOKE ALL ON FUNCTION public.member_work(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.member_work(text,jsonb) TO authenticated;
