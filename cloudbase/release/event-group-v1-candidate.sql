-- Private, event-specific organizer and group QR. No previous records modified.
CREATE TABLE public.mdx_event_group (
 event_id uuid PRIMARY KEY REFERENCES public.mdx_events(id),
 leader text NOT NULL CHECK(length(leader)<=80),
 qr bytea CHECK(qr IS NULL OR octet_length(qr) BETWEEN 32 AND 307200),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.mdx_event_group ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mdx_event_group FROM PUBLIC,anon,authenticated;
ALTER FUNCTION public.member_work(text,jsonb) RENAME TO member_work_before_group_v1;
REVOKE ALL ON FUNCTION public.member_work_before_group_v1(text,jsonb) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.member_work(p_action text,p_data jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE ev uuid; u text:=auth.uid(); ctx jsonb; rec public.mdx_event_group; leader_name text; pic bytea; raw text; closed_event boolean;
BEGIN
 IF p_action NOT IN ('event_group_get','event_group_save') OR p_action IS NULL THEN
  RETURN public.member_work_before_group_v1(p_action,p_data);
 END IF;
 ctx:=public.member_context();
 IF jsonb_typeof(p_data) IS DISTINCT FROM 'object' OR octet_length(p_data::text)>420000 THEN RAISE EXCEPTION '请求格式有误'; END IF;
 ev:=(p_data->>'eventId')::uuid;
 IF NOT (coalesce((ctx->>'staff')::boolean,false) OR
  (p_action='event_group_get' AND coalesce((ctx->>'volunteer')::boolean,false) AND EXISTS(SELECT FROM public.mdx_staff WHERE event_id=ev AND uid=u AND active)))
 THEN RAISE EXCEPTION '无活动管理权限' USING ERRCODE='42501'; END IF;
 SELECT closed INTO closed_event FROM public.mdx_events WHERE id=ev FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION '活动不存在'; END IF;
 SELECT * INTO rec FROM public.mdx_event_group WHERE event_id=ev;
 IF p_action='event_group_get' THEN
  RETURN jsonb_build_object('leader',coalesce(rec.leader,''),'qr',CASE WHEN rec.qr IS NOT NULL THEN 'data:image/jpeg;base64,'||replace(encode(rec.qr,'base64'),E'\n','') ELSE NULL END,'revision',rec.updated_at);
 END IF;
 IF closed_event THEN RAISE EXCEPTION '已结束活动不可修改群码'; END IF;
 IF (p_data->>'revision') IS DISTINCT FROM (to_jsonb(rec.updated_at)#>>'{}') THEN RAISE EXCEPTION '活动设置已更新，请重新打开'; END IF;
 leader_name:=btrim(coalesce(p_data->>'leader',''));
 IF length(leader_name)>80 THEN RAISE EXCEPTION '负责人不能超过80字'; END IF;
 pic:=rec.qr; raw:=p_data->>'qr';
 IF coalesce((p_data->>'clearQr')::boolean,false) THEN pic:=NULL;
 ELSIF raw IS NOT NULL THEN
  IF raw !~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$' THEN RAISE EXCEPTION '请选择有效二维码图片'; END IF;
  pic:=decode(substr(raw,24),'base64');
  IF octet_length(pic) NOT BETWEEN 32 AND 307200 OR substring(pic from 1 for 3)<>decode('ffd8ff','hex') THEN RAISE EXCEPTION '图片格式或大小不正确'; END IF;
 END IF;
 INSERT INTO public.mdx_event_group(event_id,leader,qr) VALUES(ev,leader_name,pic)
 ON CONFLICT(event_id) DO UPDATE SET leader=excluded.leader,qr=excluded.qr,updated_at=clock_timestamp();
 INSERT INTO public.mdx_audit(actor,action,event_id) VALUES(u,'event_group_save',ev);
 RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION public.member_work(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.member_work(text,jsonb) TO authenticated;
