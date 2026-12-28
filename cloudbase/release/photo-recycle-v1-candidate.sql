-- Recoverable rejection is separate from deletion and withdrawal, which still erase JPEG bytes.
ALTER TABLE public.mdx_photos DROP CONSTRAINT mdx_photos_status_check;
ALTER TABLE public.mdx_photos ADD CONSTRAINT mdx_photos_status_check CHECK(status IN ('pending','approved','rejected','select','normal','returned'));
ALTER FUNCTION public.member_work(text,jsonb) RENAME TO member_work_before_photo_recycle_v1;
REVOKE ALL ON FUNCTION public.member_work_before_photo_recycle_v1(text,jsonb) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.member_work(p_action text,p_data jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE ev uuid; pid uuid; ch uuid; uid_now text:=auth.uid(); ctx jsonb;
BEGIN
 IF p_action NOT IN ('photo_return','photo_restore') OR p_action IS NULL THEN RETURN public.member_work_before_photo_recycle_v1(p_action,p_data); END IF;
 ctx:=public.member_context();
 IF (ctx->>'staff')::boolean IS NOT TRUE THEN RAISE EXCEPTION '仅工作人员可复核照片' USING ERRCODE='42501'; END IF;
 ev:=(p_data->>'eventId')::uuid;pid:=(p_data->>'photoId')::uuid;
 PERFORM FROM public.mdx_events WHERE id=ev FOR UPDATE;
 UPDATE public.mdx_photos ph SET status=CASE WHEN p_action='photo_return' THEN 'returned' ELSE 'pending' END
 FROM public.mdx_attendance a WHERE ph.id=pid AND ph.event_id=ev AND a.event_id=ph.event_id AND a.child=ph.child AND a.consent AND ph.jpeg IS NOT NULL
 AND ((p_action='photo_return' AND ph.status IN ('pending','approved','select','normal')) OR (p_action='photo_restore' AND ph.status='returned')) RETURNING ph.child INTO ch;
 IF NOT FOUND THEN RAISE EXCEPTION '照片不存在、状态已变化或授权已撤回'; END IF;
 INSERT INTO public.mdx_audit(actor,action,event_id,child,reference_id) VALUES(uid_now,p_action,ev,ch,pid);
 RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION public.member_work(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.member_work(text,jsonb) TO authenticated;
