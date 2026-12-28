-- Add explicit photo types and shared-image metadata without relabeling historical photos.
-- Group image copies are revoked as a unit if any tagged child's authorization is withdrawn.
CREATE TABLE public.mdx_photo_assets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_id uuid NOT NULL REFERENCES public.mdx_events,
 actor text NOT NULL, kind text NOT NULL CHECK(kind IN ('single','group','scene')),
 grp text CHECK(grp IN ('红组','黄组','蓝组','绿组','紫组')),
 hash text NOT NULL, status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','normal','select','returned','rejected')),
 scene_jpeg bytea CHECK(scene_jpeg IS NULL OR octet_length(scene_jpeg) BETWEEN 32 AND 307200),
 at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK((kind='scene')=(grp IS NULL)),CHECK(kind='scene' OR scene_jpeg IS NULL)
);
CREATE UNIQUE INDEX mdx_photo_asset_once ON public.mdx_photo_assets(event_id,hash) WHERE status<>'rejected';
ALTER TABLE public.mdx_photo_assets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mdx_photo_assets FROM PUBLIC,anon,authenticated;
ALTER TABLE public.mdx_photos ADD COLUMN asset_id uuid REFERENCES public.mdx_photo_assets;
CREATE INDEX mdx_photo_asset_members ON public.mdx_photos(asset_id) WHERE asset_id IS NOT NULL;
-- Preserve old rules for historical unclassified photos. New group photos count once per image.
CREATE OR REPLACE FUNCTION public.mdx_service(p_event uuid,p_uid text) RETURNS numeric LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT CASE WHEN s.confirmed THEN 5 +
 CASE s.role
 WHEN 'sign' THEN 5+(SELECT count(*)/20.0 FROM public.mdx_attendance WHERE event_id=p_event)+
 (SELECT coalesce(sum(cents),0)/2000.0 FROM public.mdx_sales WHERE event_id=p_event AND child IS NOT NULL AND status='confirmed')/
 greatest(1,(SELECT count(*) FROM public.mdx_staff WHERE event_id=p_event AND role='sign' AND confirmed))
 WHEN 'stall' THEN 10+(SELECT coalesce(sum(cents),0)/1000.0 FROM public.mdx_sales WHERE event_id=p_event AND actor=p_uid AND status='confirmed')
 WHEN 'lead' THEN (SELECT count(*)+2*count(*) FILTER(WHERE a.author=p_uid AND a.report->>'published'='true')
 FROM public.mdx_attendance a WHERE a.event_id=p_event AND a.grp=s.grp)
 + (SELECT count(*) FROM public.mdx_attendance a WHERE a.event_id=p_event AND a.grp=s.grp AND a.consent
 AND (SELECT count(DISTINCT a1.id) FROM public.mdx_photo_assets a1 JOIN public.mdx_photos ph ON ph.asset_id=a1.id WHERE a1.event_id=p_event AND a1.kind='single' AND a1.status IN ('approved','normal','select') AND ph.child=a.child)>=2
 AND (SELECT count(DISTINCT a1.id) FROM public.mdx_photo_assets a1 JOIN public.mdx_photos ph ON ph.asset_id=a1.id WHERE a1.event_id=p_event AND a1.kind='group' AND a1.status IN ('approved','normal','select') AND ph.child=a.child)>=2
 AND (SELECT count(*) FROM public.mdx_photo_assets a1 WHERE a1.event_id=p_event AND a1.grp=s.grp AND a1.kind='group' AND a1.status IN ('approved','normal','select'))>=greatest(10,2*(SELECT count(*) FROM public.mdx_attendance a2 WHERE a2.event_id=p_event AND a2.grp=s.grp AND a2.consent)))
 END +
 (SELECT coalesce(sum(CASE WHEN status='select' THEN 0.5 ELSE 0.2 END),0) FROM public.mdx_photos WHERE event_id=p_event AND actor=p_uid AND asset_id IS NULL AND status IN ('approved','normal','select'))
 + (SELECT coalesce(sum(CASE WHEN status='select' THEN 0.5 ELSE 0.2 END),0) FROM public.mdx_photo_assets WHERE event_id=p_event AND actor=p_uid AND status IN ('approved','normal','select'))
 ELSE 0 END FROM public.mdx_staff s WHERE event_id=p_event AND uid=p_uid
$$;
ALTER FUNCTION public.member_work(text,jsonb) RENAME TO member_work_before_photo_types_v1;
REVOKE ALL ON FUNCTION public.member_work_before_photo_types_v1(text,jsonb) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.member_work(p_action text,p_data jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
#variable_conflict use_column
DECLARE ev uuid; u text:=auth.uid(); ctx jsonb; is_admin boolean; is_vol boolean; my_role text; my_group text; evrow public.mdx_events;
 kind_value text; g text; raw text; jpeg_value bytea; tags jsonb; tag jsonb; member_id uuid; asset uuid; pid uuid; r jsonb; rows jsonb; prior public.mdx_photo_assets; new_status text;
BEGIN
 IF p_action='self_assign' THEN
  ctx:=public.member_context();
  IF coalesce((ctx->>'volunteer')::boolean,false) IS TRUE THEN
   ev:=(p_data->>'eventId')::uuid;PERFORM FROM public.mdx_events WHERE id=ev FOR UPDATE;
   IF EXISTS(SELECT FROM public.mdx_photo_assets WHERE event_id=ev AND actor=u) THEN RAISE EXCEPTION '已有现场工作记录，请由负责人协助调整'; END IF;
  END IF;
  RETURN public.member_work_before_photo_types_v1(p_action,p_data);
 END IF;
 IF p_action='dashboard' THEN
  r:=public.member_work_before_photo_types_v1(p_action,p_data);ctx:=public.member_context();
  IF coalesce((ctx->>'volunteer')::boolean,false) THEN
   SELECT coalesce(jsonb_agg(x||CASE WHEN EXISTS(SELECT FROM public.mdx_photo_assets WHERE event_id=(x->>'id')::uuid AND actor=u) THEN '{"canChangeRole":false}'::jsonb ELSE '{}'::jsonb END ORDER BY ord),'[]') INTO rows FROM jsonb_array_elements(r->'events') WITH ORDINALITY z(x,ord);
   r:=jsonb_set(r,'{events}',rows);
  END IF;
  RETURN r;
 END IF;
 IF p_action NOT IN ('photo_classified_upload','photo_scene_list','photo_scene_image','photo_scene_moderate','photo_progress','consent','image','moderate','photo_return','photo_restore') OR p_action IS NULL THEN RETURN public.member_work_before_photo_types_v1(p_action,p_data); END IF;
 ctx:=public.member_context();is_admin:=coalesce((ctx->>'staff')::boolean,false);is_vol:=coalesce((ctx->>'volunteer')::boolean,false);
 IF p_action='image' THEN
  SELECT asset_id INTO asset FROM public.mdx_photos WHERE id=(p_data->>'photoId')::uuid;
  IF asset IS NOT NULL AND EXISTS(SELECT FROM public.mdx_photos p JOIN public.mdx_attendance a ON a.event_id=p.event_id AND a.child=p.child WHERE p.asset_id=asset AND (NOT a.consent OR p.jpeg IS NULL)) THEN RAISE EXCEPTION '照片不可读取或授权已撤回' USING ERRCODE='42501'; END IF;
  RETURN public.member_work_before_photo_types_v1(p_action,p_data);
 END IF;
 ev:=(p_data->>'eventId')::uuid;
 IF p_action='consent' THEN
  PERFORM FROM public.mdx_events WHERE id=ev FOR UPDATE;
  r:=public.member_work_before_photo_types_v1(p_action,p_data);
  IF p_data->'consent'='false'::jsonb THEN
   member_id:=(p_data->>'memberId')::uuid;
   UPDATE public.mdx_photo_assets a SET status='rejected' WHERE a.event_id=ev AND EXISTS(SELECT FROM public.mdx_photos p WHERE p.asset_id=a.id AND p.child=member_id);
   UPDATE public.mdx_photos p SET status='rejected',jpeg=NULL FROM public.mdx_photo_assets a WHERE a.id=p.asset_id AND a.event_id=ev AND a.status='rejected';
  END IF;
  RETURN r;
 END IF;
 IF p_action IN ('moderate','photo_return','photo_restore') THEN
  IF NOT is_admin THEN RETURN public.member_work_before_photo_types_v1(p_action,p_data); END IF;
  PERFORM FROM public.mdx_events WHERE id=ev FOR UPDATE;
  SELECT asset_id INTO asset FROM public.mdx_photos WHERE id=(p_data->>'photoId')::uuid AND event_id=ev;
  r:=public.member_work_before_photo_types_v1(p_action,p_data);
  IF asset IS NOT NULL THEN
   new_status:=CASE p_action WHEN 'photo_return' THEN 'returned' WHEN 'photo_restore' THEN 'pending' ELSE p_data->>'status' END;
   IF new_status<>'rejected' AND EXISTS(SELECT FROM public.mdx_photos p JOIN public.mdx_attendance a ON a.event_id=p.event_id AND a.child=p.child WHERE p.asset_id=asset AND (NOT a.consent OR p.jpeg IS NULL)) THEN RAISE EXCEPTION '有参与者已撤回照片授权' USING ERRCODE='42501'; END IF;
   UPDATE public.mdx_photo_assets SET status=new_status WHERE id=asset;
   UPDATE public.mdx_photos SET status=new_status,jpeg=CASE WHEN new_status='rejected' THEN NULL ELSE jpeg END WHERE asset_id=asset;
  END IF;
  RETURN r;
 END IF;
 IF p_action='photo_scene_image' THEN
  SELECT * INTO prior FROM public.mdx_photo_assets WHERE id=(p_data->>'assetId')::uuid AND kind='scene' AND scene_jpeg IS NOT NULL;
  IF NOT FOUND OR NOT (is_admin OR (is_vol AND prior.actor=u AND EXISTS(SELECT FROM public.mdx_staff WHERE event_id=prior.event_id AND uid=u AND active))) THEN RAISE EXCEPTION '照片不存在或未授权' USING ERRCODE='42501'; END IF;
  RETURN jsonb_build_object('data','data:image/jpeg;base64,'||replace(encode(prior.scene_jpeg,'base64'),E'\n',''));
 END IF;
 IF is_admin THEN my_role:='admin';ELSIF is_vol THEN SELECT role,grp INTO my_role,my_group FROM public.mdx_staff WHERE event_id=ev AND uid=u AND active; END IF;
 IF my_role IS NULL THEN RAISE EXCEPTION '无本场权限' USING ERRCODE='42501'; END IF;
 SELECT * INTO evrow FROM public.mdx_events WHERE id=ev FOR UPDATE;IF NOT FOUND THEN RAISE EXCEPTION '活动不存在'; END IF;
 IF p_action='photo_progress' THEN
  IF my_role NOT IN ('lead','admin') THEN RAISE EXCEPTION '仅带队及工作人员可查看照片进度' USING ERRCODE='42501'; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('group',a.grp,'name',d.name,
    'single',(SELECT count(DISTINCT t.id) FROM public.mdx_photo_assets t JOIN public.mdx_photos p ON p.asset_id=t.id WHERE t.event_id=ev AND t.kind='single' AND t.status IN ('approved','normal','select') AND p.child=a.child),
    'groupPhotos',(SELECT count(DISTINCT t.id) FROM public.mdx_photo_assets t JOIN public.mdx_photos p ON p.asset_id=t.id WHERE t.event_id=ev AND t.kind='group' AND t.status IN ('approved','normal','select') AND p.child=a.child),
    'groupTotal',(SELECT count(*) FROM public.mdx_photo_assets t WHERE t.event_id=ev AND t.kind='group' AND t.grp=a.grp AND t.status IN ('approved','normal','select')),
    'groupTarget',greatest(10,2*(SELECT count(*) FROM public.mdx_attendance a2 WHERE a2.event_id=ev AND a2.grp=a.grp AND a2.consent))
   ) ORDER BY a.grp,d.name),'[]') INTO rows FROM public.mdx_attendance a JOIN public.mdx_directory d ON d.id=a.child WHERE a.event_id=ev AND a.consent AND (my_role='admin' OR a.grp=my_group);
  RETURN jsonb_build_object('rows',rows);
 ELSIF p_action='photo_scene_list' THEN
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.id,'status',a.status,'at',a.at) ORDER BY a.at DESC),'[]') INTO rows FROM public.mdx_photo_assets a WHERE a.event_id=ev AND a.kind='scene' AND a.scene_jpeg IS NOT NULL AND (is_admin OR a.actor=u);
  RETURN jsonb_build_object('rows',rows);
 ELSIF p_action='photo_scene_moderate' THEN
  IF NOT is_admin THEN RAISE EXCEPTION '需要管理员权限' USING ERRCODE='42501'; END IF;
  new_status:=p_data->>'status';IF new_status NOT IN ('approved','normal','select','rejected','returned','pending') THEN RAISE EXCEPTION '状态无效'; END IF;
  UPDATE public.mdx_photo_assets SET status=new_status,scene_jpeg=CASE WHEN new_status='rejected' THEN NULL ELSE scene_jpeg END WHERE id=(p_data->>'assetId')::uuid AND event_id=ev AND kind='scene' AND scene_jpeg IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION '照片不存在或已删除'; END IF;
  RETURN jsonb_build_object('ok',true);
 END IF;
 IF evrow.closed THEN RAISE EXCEPTION '活动已结束'; END IF;
 IF jsonb_typeof(p_data) IS DISTINCT FROM 'object' OR octet_length(p_data::text)>420000 THEN RAISE EXCEPTION '请求格式有误'; END IF;
 kind_value:=p_data->>'kind';tags:=p_data->'members';g:=p_data->>'group';
 IF kind_value NOT IN ('single','group','scene') OR jsonb_typeof(tags) IS DISTINCT FROM 'array' OR jsonb_array_length(tags)>30 THEN RAISE EXCEPTION '请核对照片类型及人物'; END IF;
 IF kind_value='scene' THEN
  IF jsonb_array_length(tags)<>0 OR p_data->'noIdentifiablePeople' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION '花絮照片不得包含可识别人物'; END IF;IF (SELECT count(*) FROM public.mdx_photo_assets WHERE event_id=ev AND actor=u AND kind='scene' AND scene_jpeg IS NOT NULL)>=100 THEN RAISE EXCEPTION '本场花絮最多100张';END IF;g:=NULL;
 ELSE
  IF my_role NOT IN ('admin','lead') THEN RAISE EXCEPTION '仅带队及工作人员可标记孩子' USING ERRCODE='42501'; END IF;
  IF my_role='lead' THEN g:=my_group;END IF;
  IF g NOT IN ('红组','黄组','蓝组','绿组','紫组') OR (kind_value='single' AND jsonb_array_length(tags)<>1) OR (kind_value='group' AND jsonb_array_length(tags)<2) OR (SELECT count(DISTINCT value) FROM jsonb_array_elements_text(tags))<>jsonb_array_length(tags) THEN RAISE EXCEPTION '单人照一人，集体照至少两名本组孩子'; END IF;
  FOR tag IN SELECT x FROM jsonb_array_elements(tags)x ORDER BY x::text LOOP
   member_id:=(tag#>>'{}')::uuid;
   PERFORM FROM public.mdx_attendance WHERE event_id=ev AND child=member_id AND grp=g AND consent FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION '所有标记孩子须已签到并有有效照片授权' USING ERRCODE='42501'; END IF;
  END LOOP;
 END IF;
 raw:=p_data->>'data';IF left(raw,23) IS DISTINCT FROM 'data:image/jpeg;base64,' THEN RAISE EXCEPTION '请选择JPEG图片'; END IF;
 jpeg_value:=public.mdx_jpeg(decode(substr(raw,24),'base64'));IF jpeg_value IS NULL THEN RAISE EXCEPTION '图片无效'; END IF;
 INSERT INTO public.mdx_photo_assets(event_id,actor,kind,grp,hash,scene_jpeg) VALUES(ev,u,kind_value,g,md5(jpeg_value),CASE WHEN kind_value='scene' THEN jpeg_value ELSE NULL END) RETURNING id INTO asset;
 IF kind_value<>'scene' THEN
  FOR tag IN SELECT x FROM jsonb_array_elements(tags)x ORDER BY x::text LOOP
   member_id:=(tag#>>'{}')::uuid;
   r:=public.member_work_before_photo_types_v1('photo',jsonb_build_object('eventId',ev,'memberId',member_id,'data',raw));
   pid:=(r->>'referenceId')::uuid;
   UPDATE public.mdx_photos SET asset_id=asset WHERE id=pid;
  END LOOP;
 END IF;
 INSERT INTO public.mdx_audit(actor,action,event_id,reference_id) VALUES(u,p_action,ev,asset);
 RETURN jsonb_build_object('ok',true,'assetId',asset);
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION '本场已有相同图片，请勿重复上传';
END $$;
REVOKE ALL ON FUNCTION public.member_work(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.member_work(text,jsonb) TO authenticated;
