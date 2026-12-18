-- Single PostgREST endpoint; no author, role or balance is derived from a browser.
CREATE FUNCTION public.member_work(p_action text,p_data jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
<<ops>>
DECLARE
 u text:=auth.uid(); ctx jsonb:=public.member_context(); admin boolean:=(ctx->>'staff')::boolean;
 family boolean:=(ctx->>'parent')::boolean; vol boolean:=(ctx->>'volunteer')::boolean;
 ev uuid:=NULLIF(p_data->>'eventId','')::uuid; m uuid:=NULLIF(p_data->>'memberId','')::uuid;
 ref uuid; target text; uname text:=btrim(p_data->>'username'); st text:=p_data->>'status';
 pos text:=p_data->>'role'; g text:=p_data->>'group'; my_role text; my_grp text; amount numeric;
 code text:=upper(btrim(p_data->>'code')); item text:=btrim(p_data->>'item');
 nonce uuid:=NULLIF(p_data->>'nonce','')::uuid; reason text:=btrim(p_data->>'reason');
 e public.mdx_events; a public.mdx_attendance; b public.mdx_book; req public.mdx_requests;
 t public.mdx_temp; ph public.mdx_photos; d public.mdx_directory;
 scores jsonb:=p_data->'scores'; advice text:=coalesce(btrim(p_data->>'advice'),''); comment_text text:=btrim(p_data->>'comment');
 published boolean:=coalesce((p_data->>'published')::boolean,false); tags text[]; output jsonb:='{"ok":true}';
BEGIN
 IF NOT (admin OR family OR vol) THEN RAISE EXCEPTION '没有访问权限' USING ERRCODE='42501'; END IF;
 IF p_action IS NULL OR jsonb_typeof(p_data) IS DISTINCT FROM 'object' OR octet_length(p_data::text)>420000 THEN RAISE EXCEPTION '请求格式或文件大小不符合要求'; END IF;
 IF p_action='dashboard' THEN RETURN public.mdx_dashboard(); END IF;
 IF p_action='directory' THEN RETURN public.mdx_search(p_data); END IF;

 IF p_action='create_event' AND admin THEN
  IF NULLIF(btrim(p_data->>'title'),'') IS NULL OR (p_data->>'date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$') IS NOT TRUE THEN RAISE EXCEPTION '请填写活动名称和日期'; END IF;
  IF EXISTS(SELECT FROM jsonb_each(p_data) kv WHERE kv.key IN ('title','venue','date','summary','startTime','endTime')
    AND jsonb_typeof(kv.value) NOT IN ('null','string')) THEN RAISE EXCEPTION '请检查活动资料格式'; END IF;
  e.venue:=coalesce(btrim(p_data->>'venue'),'');
  IF length(e.venue)>120 THEN RAISE EXCEPTION '活动地点不能超过120字'; END IF;
  IF EXISTS(SELECT FROM jsonb_each_text(p_data) kv WHERE kv.key IN ('startTime','endTime')
    AND nullif(kv.value,'') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') THEN RAISE EXCEPTION '请选择有效的活动时间'; END IF;
  e.start_at:=nullif(p_data->>'startTime','')::time;
  e.end_at:=nullif(p_data->>'endTime','')::time;
  IF e.end_at IS NOT NULL AND (e.start_at IS NULL OR e.end_at<=e.start_at) THEN RAISE EXCEPTION '请先选择开始时间，结束时间须晚于开始时间'; END IF;
  INSERT INTO public.mdx_events(title,day,venue,start_at,end_at,summary,created_by)
   VALUES(btrim(p_data->>'title'),(p_data->>'date')::date,e.venue,e.start_at,e.end_at,coalesce(btrim(p_data->>'summary'),''),u)
   ON CONFLICT DO NOTHING RETURNING id INTO ev;
  IF NOT FOUND THEN RAISE EXCEPTION '该地点和时段已创建同名活动，请勿重复创建'; END IF;
  output:=output||jsonb_build_object('id',ev);
 ELSIF p_action='tags' AND admin THEN
  IF NOT EXISTS(SELECT FROM public.mdx_directory WHERE id=m) OR jsonb_typeof(p_data->'tags') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION '请检查孩子及标签'; END IF;
  SELECT coalesce(array_agg(DISTINCT x),'{}') INTO tags FROM jsonb_array_elements_text(p_data->'tags') x;
  IF NOT tags <@ ARRAY['新会员','常规活动参与','亲子活动','手工实践','志愿服务','资料待完善'] THEN RAISE EXCEPTION '标签不在允许的范围内'; END IF;
  INSERT INTO public.mdx_tags(child,tags) VALUES(m,tags) ON CONFLICT(child) DO UPDATE SET tags=excluded.tags;
 ELSIF p_action='redeem' AND family THEN
  PERFORM FROM public.md_member_children WHERE id=m AND owner_uid=u AND active FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '仅能为自己的孩子预约' USING ERRCODE='42501'; END IF;
  IF (public.mdx_child_wallet(m)->>'balance')::numeric<20 THEN RAISE EXCEPTION '可用积分不足20分'; END IF;
  IF EXISTS(SELECT FROM public.mdx_requests WHERE child=m AND status<>'cancelled') THEN RAISE EXCEPTION '该权益已经申请或兑换'; END IF;
  INSERT INTO public.mdx_requests(child,actor,item,cost) VALUES(m,u,'首次1对1心理咨询预约',20) RETURNING id INTO ref;
 ELSIF p_action='vol_redeem' AND vol THEN
  PERFORM pg_advisory_xact_lock(hashtextextended(u,42));
  amount:=(p_data->>'cost')::numeric;
  IF amount IS NULL OR amount<=0 OR amount<>round(amount,2) OR amount>(public.mdx_vol_wallet(u)->>'volunteerPoints')::numeric THEN RAISE EXCEPTION '请检查兑换分值或可用积分'; END IF;
  IF EXISTS(SELECT FROM public.mdx_requests req2 WHERE req2.volunteer=u AND req2.item=ops.item AND status='pending') THEN RAISE EXCEPTION '该奖品已有待处理申请'; END IF;
  INSERT INTO public.mdx_requests(volunteer,actor,item,cost) VALUES(u,u,item,amount) RETURNING id INTO ref;
 ELSIF p_action IN ('resolve','vol_resolve') THEN
  SELECT * INTO req FROM public.mdx_requests r WHERE r.id=(p_data->>'requestId')::uuid AND (r.child IS NOT NULL)=(p_action='resolve')
   AND (admin OR (r.actor=u AND st='cancelled' AND ((family AND r.child IS NOT NULL) OR (vol AND r.volunteer IS NOT NULL)))) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '不能处理此预约' USING ERRCODE='42501'; END IF;
  IF req.status<>'pending' OR st IS NULL OR st NOT IN ('completed','cancelled') THEN RAISE EXCEPTION '请刷新预约状态'; END IF;
  m:=req.child; ref:=req.id;
  IF m IS NOT NULL THEN
   PERFORM FROM public.md_member_children WHERE id=m FOR UPDATE;
   IF st='completed' AND (public.mdx_child_wallet(m)->>'balance')::numeric<0 THEN RAISE EXCEPTION '请先核实积分'; END IF;
  ELSE
   PERFORM pg_advisory_xact_lock(hashtextextended(req.volunteer,42));
   IF st='completed' AND (public.mdx_vol_wallet(req.volunteer)->>'volunteerPoints')::numeric<0 THEN RAISE EXCEPTION '请先核实积分'; END IF;
  END IF;
  UPDATE public.mdx_requests SET status=st,resolved_by=u,resolved_at=clock_timestamp() WHERE id=ref;
 ELSIF p_action='link' AND family THEN
  PERFORM FROM public.md_member_children WHERE id=m AND owner_uid=u AND active FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '仅能关联自己的孩子' USING ERRCODE='42501'; END IF;
  code:=regexp_replace(code,'[[:space:]]+','','g');
  IF code IS NULL OR code !~ '^T-[0-9A-F]{32}$' THEN RAISE EXCEPTION '请粘贴完整的临时编号'; END IF;
  SELECT * INTO t FROM public.mdx_temp x WHERE x.code=ops.code FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '未找到此临时编号，请核对后再试'; END IF;
  -- A retry after a lost response must not duplicate a claim or leak another child's identity.
  SELECT l.id INTO ref FROM public.mdx_links l WHERE l.temp_id=t.id AND l.child=m AND l.status<>'rejected';
  IF FOUND THEN RETURN output||jsonb_build_object('referenceId',ref,'alreadySubmitted',true); END IF;
  IF EXISTS(SELECT FROM public.mdx_links WHERE temp_id=t.id AND status<>'rejected') THEN RAISE EXCEPTION '该临时编号已被使用，请联系工作人员'; END IF;
  ev:=t.event_id;
  IF EXISTS(SELECT FROM public.mdx_attendance WHERE event_id=ev AND child=m) THEN RAISE EXCEPTION '本场活动已经关联'; END IF;
  IF EXISTS(SELECT FROM public.mdx_links l JOIN public.mdx_temp x ON x.id=l.temp_id
    WHERE x.event_id=ev AND l.child=m AND l.status='pending') THEN RAISE EXCEPTION '该孩子已有本场活动的待审核申请'; END IF;
  INSERT INTO public.mdx_links(temp_id,child) VALUES(t.id,m) RETURNING id INTO ref;
 ELSIF p_action='link_status' AND admin THEN
  SELECT l.id,l.child,l.temp_id INTO ref,m,target FROM public.mdx_links l WHERE l.id=(p_data->>'linkId')::uuid AND l.status='pending' FOR UPDATE;
  IF NOT FOUND OR st IS NULL OR st NOT IN ('approved','rejected') THEN RAISE EXCEPTION '请刷新关联申请'; END IF;
  SELECT * INTO t FROM public.mdx_temp WHERE id=target::uuid;
  ev:=t.event_id;
  IF st='approved' THEN
   PERFORM FROM public.md_member_children WHERE id=m AND active FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION '找不到有效会员'; END IF;
   INSERT INTO public.mdx_attendance(event_id,child,grp,actor) VALUES(ev,m,t.grp,u) ON CONFLICT DO NOTHING;
   IF NOT FOUND AND NOT EXISTS(SELECT FROM public.mdx_attendance WHERE event_id=ev AND child=m AND grp=t.grp)
    THEN RAISE EXCEPTION '该孩子已在其他组签到，请核对后驳回此申请'; END IF;
  END IF;
  UPDATE public.mdx_links SET status=st WHERE id=ref;
 ELSIF p_action='consent' AND family THEN
  IF jsonb_typeof(p_data->'consent') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION '请明确选择授权状态'; END IF;
  UPDATE public.mdx_attendance SET consent=(p_data->>'consent')::boolean
   WHERE event_id=ev AND child=m AND EXISTS(SELECT FROM public.md_member_children WHERE id=m AND owner_uid=u AND active);
  IF NOT FOUND THEN RAISE EXCEPTION '没有照片授权权限' USING ERRCODE='42501'; END IF;
  IF NOT (p_data->>'consent')::boolean THEN
   UPDATE public.mdx_photos SET status='rejected',jpeg=NULL WHERE event_id=ev AND child=m;
  END IF;
 ELSIF p_action='image' THEN
  SELECT x.* INTO ph FROM public.mdx_photos x JOIN public.mdx_attendance y ON y.event_id=x.event_id AND y.child=x.child AND y.consent
   WHERE x.id=(p_data->>'photoId')::uuid AND x.jpeg IS NOT NULL AND (
    admin OR (vol AND x.actor=u AND EXISTS(SELECT FROM public.mdx_staff s WHERE s.event_id=x.event_id AND s.uid=u AND s.role='lead' AND s.grp=y.grp AND s.active))
    OR (family AND x.status IN ('approved','normal','select') AND EXISTS(SELECT FROM public.md_member_children c WHERE c.id=x.child AND c.owner_uid=u AND c.active)));
  IF NOT FOUND THEN RAISE EXCEPTION '照片不存在或未授权' USING ERRCODE='42501'; END IF;
  RETURN jsonb_build_object('data','data:image/jpeg;base64,'||replace(encode(ph.jpeg,'base64'),E'\n',''));
 ELSE
  IF NOT (admin OR vol) OR ev IS NULL THEN RAISE EXCEPTION '没有活动操作权限' USING ERRCODE='42501'; END IF;
  SELECT * INTO e FROM public.mdx_events WHERE id=ev FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION '活动不存在'; END IF;
  IF admin THEN my_role:='admin';
  ELSE
   SELECT s.role,s.grp INTO my_role,my_grp FROM public.mdx_staff s WHERE s.event_id=ev AND s.uid=u AND s.active;
   IF NOT FOUND THEN RAISE EXCEPTION '未获本场活动授权' USING ERRCODE='42501'; END IF;
  END IF;
  IF e.closed AND NOT (admin AND (p_action IN ('report','moderate','reverse','sale_status','vol_adjust','confirm_service') OR (p_action='assign' AND pos='remove'))) THEN RAISE EXCEPTION '该活动已结束'; END IF;
  IF p_action='close_event' AND admin THEN
   UPDATE public.mdx_events SET closed=true WHERE id=ev;
  ELSIF p_action IN ('assign','confirm_service','vol_adjust') AND admin THEN
   target:=public.mdx_account(uname);
   IF target IS NULL THEN RAISE EXCEPTION '找不到此登录账号，请先创建账号'; END IF;
   PERFORM pg_advisory_xact_lock(hashtextextended(target,42));
   IF p_action='assign' THEN
    IF pos='remove' THEN
     UPDATE public.mdx_staff SET active=false WHERE event_id=ev AND uid=target AND active;
     IF NOT FOUND THEN RAISE EXCEPTION '没有此岗位'; END IF;
    ELSE
     IF EXISTS(SELECT FROM public.md_member_access WHERE uid=target) OR EXISTS(SELECT FROM public.md_profiles WHERE uid=target AND role='admin') THEN RAISE EXCEPTION '请使用独立的志愿者账号'; END IF;
     IF pos IS NULL OR pos NOT IN ('lead','sign','stall') THEN RAISE EXCEPTION '请选择岗位'; END IF;
     IF EXISTS(SELECT FROM public.mdx_staff s WHERE s.event_id=ev AND s.uid=target AND s.confirmed AND (s.role<>pos OR s.grp IS DISTINCT FROM (CASE WHEN pos='lead' THEN g END))) THEN RAISE EXCEPTION '已确认服务，不能改岗'; END IF;
     IF pos='lead' AND EXISTS(SELECT FROM public.mdx_staff s WHERE s.event_id=ev AND s.grp=g AND s.uid<>target AND s.active) THEN RAISE EXCEPTION '该组已有带队人员'; END IF;
     INSERT INTO public.mdx_staff(event_id,uid,username,role,grp) VALUES(ev,target,uname,pos,CASE WHEN pos='lead' THEN g END)
      ON CONFLICT(event_id,uid) DO UPDATE SET username=excluded.username,role=excluded.role,grp=excluded.grp,active=true;
    END IF;
   ELSIF p_action='confirm_service' THEN
    UPDATE public.mdx_staff SET confirmed=true WHERE event_id=ev AND uid=target AND active;
    IF NOT FOUND THEN RAISE EXCEPTION '请先分配岗位'; END IF;
   ELSE
    amount:=(p_data->>'delta')::numeric;
    IF NOT EXISTS(SELECT FROM public.mdx_staff WHERE event_id=ev AND uid=target) OR amount IS NULL OR amount<>round(amount,2) OR amount=0
      OR coalesce(length(reason),0) NOT BETWEEN 1 AND 160 OR nonce IS NULL THEN RAISE EXCEPTION '请检查岗位、分值和调整原因'; END IF;
    INSERT INTO public.mdx_book(event_id,actor,volunteer,kind,delta,reason,nonce) VALUES(ev,u,target,p_action,amount,reason,nonce) RETURNING id INTO ref;
   END IF;
  ELSIF p_action='temporary' AND my_role IN ('admin','lead','sign') THEN
   IF my_role='lead' THEN g:=my_grp; END IF;
   INSERT INTO public.mdx_temp(event_id,grp,name,actor) VALUES(ev,g,btrim(p_data->>'name'),u) RETURNING id,mdx_temp.code INTO ref,code;
   output:=output||jsonb_build_object('code',code);
  ELSIF p_action IN ('attend','lookup') AND my_role IN ('admin','sign','lead') THEN
   IF NOT admin OR m IS NULL THEN
    SELECT c.id INTO m FROM public.md_member_children c WHERE c.member_code=ops.code AND c.active FOR UPDATE;
   END IF;
   SELECT * INTO d FROM public.mdx_directory WHERE id=m;
   IF NOT FOUND THEN RAISE EXCEPTION '会员编号无效'; END IF;
   SELECT * INTO a FROM public.mdx_attendance WHERE event_id=ev AND child=m;
   IF p_action='lookup' THEN RETURN jsonb_build_object('name',d.name,'memberId',m,'attended',a.child IS NOT NULL,'group',a.grp); END IF;
   IF my_role='lead' THEN g:=my_grp; END IF;
   IF a.child IS NOT NULL THEN RAISE EXCEPTION '已签到，请勿重复登记'; END IF;
   INSERT INTO public.mdx_attendance(event_id,child,grp,actor) VALUES(ev,m,g,u);
  ELSIF p_action='sale' AND my_role IN ('stall','admin') THEN
   INSERT INTO public.mdx_sales(event_id,actor,child,item,qty,cents,pay,nonce)
    VALUES(ev,u,m,item,(p_data->>'qty')::int,(p_data->>'cents')::int,p_data->>'pay',nonce) RETURNING id INTO ref;
  ELSIF p_action='sale_status' AND admin THEN
   UPDATE public.mdx_sales SET status=st WHERE event_id=ev AND id=(p_data->>'saleId')::uuid AND
    ((st='confirmed' AND status='pending') OR (st='refunded' AND status IN ('pending','confirmed'))) RETURNING id INTO ref;
   IF NOT FOUND THEN RAISE EXCEPTION '请刷新交易状态'; END IF;
  ELSIF p_action='moderate' AND admin THEN
   UPDATE public.mdx_photos SET status=st,jpeg=CASE WHEN st='rejected' THEN NULL ELSE jpeg END
    WHERE event_id=ev AND id=(p_data->>'photoId')::uuid AND jpeg IS NOT NULL AND st IN ('approved','rejected','normal','select') RETURNING id,child INTO ref,m;
   IF NOT FOUND THEN RAISE EXCEPTION '请刷新照片状态'; END IF;
  ELSIF p_action='reverse' AND admin THEN
   SELECT * INTO b FROM public.mdx_book WHERE event_id=ev AND id=(p_data->>'entryId')::uuid AND child IS NOT NULL AND undo IS NULL FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION '找不到可冲正的记录'; END IF;
   m:=b.child;
   PERFORM FROM public.md_member_children WHERE id=m FOR UPDATE;
   IF (public.mdx_child_wallet(m)->>'balance')::numeric-b.delta<0 THEN RAISE EXCEPTION '请先处理关联的预约或扣分'; END IF;
   INSERT INTO public.mdx_book(event_id,actor,child,kind,delta,reason,nonce,undo)
     VALUES(ev,u,m,'reverse',-b.delta,'冲正 · '||left(b.reason,150),gen_random_uuid(),b.id) RETURNING id INTO ref;
  ELSIF (p_action IN ('report','points','photo') AND my_role IN ('admin','lead')) OR (p_action='game' AND my_role IN ('admin','stall')) THEN
   SELECT * INTO a FROM public.mdx_attendance WHERE event_id=ev AND child=m AND (my_role<>'lead' OR grp=my_grp) FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION '请先确认该会员已在本组签到' USING ERRCODE='42501'; END IF;
   PERFORM FROM public.md_member_children WHERE id=m AND active FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION '会员已停用'; END IF;
   IF p_action='report' THEN
    IF NOT admin AND (published OR a.report->>'published'='true' OR advice<>'') THEN RAISE EXCEPTION '仅管理员可发布或修改已审核报告' USING ERRCODE='42501'; END IF;
    IF jsonb_typeof(scores) IS DISTINCT FROM 'object' OR coalesce(length(comment_text),0) NOT BETWEEN 1 AND 500 OR length(advice)>500 THEN RAISE EXCEPTION '请填写六维评价和成长记录'; END IF;
    IF NOT scores ?& ARRAY['participation','responsibility','cooperation','communication','empathy','reflection']
      OR (SELECT count(*) FROM jsonb_object_keys(scores))<>6 OR EXISTS(SELECT FROM jsonb_each(scores) v WHERE v.value NOT IN ('1','2','3','4','5','null')) THEN RAISE EXCEPTION '每项评分须为1至5或不评价'; END IF;
    UPDATE public.mdx_attendance SET report=jsonb_build_object('eventId',ev,'title',e.title,'date',e.day,'scores',scores,
      'comment',comment_text,'advice',advice,'published',published,'at',clock_timestamp()),author=CASE WHEN admin THEN coalesce(author,u) ELSE u END
      WHERE event_id=ev AND child=m;
   ELSIF p_action='photo' THEN
    IF NOT a.consent THEN RAISE EXCEPTION '尚未取得监护人照片授权' USING ERRCODE='42501'; END IF;
    IF left(p_data->>'data',23) IS DISTINCT FROM 'data:image/jpeg;base64,' THEN RAISE EXCEPTION '请使用 JPEG 格式'; END IF;
    ph.jpeg:=public.mdx_jpeg(decode(substr(p_data->>'data',24),'base64'));
    IF (SELECT count(*) FROM public.mdx_photos WHERE event_id=ev AND child=m AND jpeg IS NOT NULL)>=20 THEN RAISE EXCEPTION '每场每人最多保存20张照片'; END IF;
    INSERT INTO public.mdx_photos(event_id,child,actor,jpeg) VALUES(ev,m,u,ph.jpeg) RETURNING id INTO ref;
   ELSE
    amount:=CASE WHEN p_action='game' THEN -(p_data->>'cost')::numeric ELSE (p_data->>'delta')::numeric END;
    IF p_action='game' THEN reason:=item; END IF;
    IF amount IS NULL OR amount=0 OR abs(amount)>10000 OR (p_action='game' AND amount>=0) OR amount<>round(amount,2)
      OR coalesce(length(reason),0) NOT BETWEEN 1 AND 160 OR nonce IS NULL THEN RAISE EXCEPTION '请检查积分和事由'; END IF;
    IF (public.mdx_child_wallet(m)->>'balance')::numeric+amount<0 THEN RAISE EXCEPTION '可用积分不足'; END IF;
    INSERT INTO public.mdx_book(event_id,actor,child,kind,delta,reason,nonce) VALUES(ev,u,m,p_action,amount,reason,nonce) RETURNING id INTO ref;
   END IF;
  ELSE RAISE EXCEPTION '该岗位没有此操作权限' USING ERRCODE='42501';
  END IF;
 END IF;
 INSERT INTO public.mdx_audit(actor,action,event_id,child,reference_id) VALUES(u,p_action,ev,m,ref);
 RETURN output||jsonb_build_object('referenceId',ref);
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION '记录已存在，请刷新后查看';
 WHEN check_violation OR not_null_violation OR foreign_key_violation OR invalid_text_representation OR numeric_value_out_of_range OR datetime_field_overflow OR invalid_datetime_format THEN RAISE EXCEPTION '请检查资料格式与取值范围';
END $$;
REVOKE ALL ON FUNCTION public.member_work(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.member_work(text,jsonb) TO authenticated;
