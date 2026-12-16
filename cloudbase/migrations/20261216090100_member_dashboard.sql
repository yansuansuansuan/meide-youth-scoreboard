-- Internal projections. Not a public view, no public scoreboard joins.
-- Existing registrations have no reliable original timestamp; retain NULL rather than use last edit time.
ALTER TABLE public.md_families ADD COLUMN registered_at timestamptz;
ALTER TABLE public.md_families ALTER COLUMN registered_at SET DEFAULT now();
CREATE INDEX mdx_family_registered_at ON public.md_families(registered_at);
CREATE VIEW public.mdx_directory AS
 SELECT m.id,m.owner_uid,c->>'name' AS name,c->>'grade' AS grade,c->>'school' AS school,c->'age' AS age
 FROM public.md_families f JOIN public.md_profiles p ON p.uid=f.owner_uid AND p.role='pending'
 CROSS JOIN LATERAL jsonb_array_elements(public.md_live_children(f.children,(now() AT TIME ZONE 'Asia/Shanghai')::date)) c
 JOIN public.md_member_children m ON m.id=(c->>'memberId')::uuid AND m.owner_uid=f.owner_uid AND m.active;
REVOKE ALL ON public.mdx_directory FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.mdx_event_info(e public.mdx_events) RETURNS jsonb
LANGUAGE sql STABLE STRICT SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('title',e.title,'date',e.day,'venue',e.venue,
   'startTime',coalesce(to_char(e.start_at,'HH24:MI'),''),'endTime',coalesce(to_char(e.end_at,'HH24:MI'),''))
$$;
REVOKE ALL ON FUNCTION public.mdx_event_info(public.mdx_events) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.mdx_dashboard() RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE
 u text:=auth.uid(); ctx jsonb:=public.member_context(); admin boolean:=(ctx->>'staff')::boolean;
 family boolean:=(ctx->>'parent')::boolean; vol boolean:=(ctx->>'volunteer')::boolean;
 events jsonb:='[]'; children jsonb:='[]'; requests jsonb:='[]'; links jsonb:='[]'; vr jsonb:='[]';
 rec record; assignments jsonb; roster jsonb; sales jsonb; entries jsonb;
BEGIN
 IF NOT (admin OR family OR vol) THEN RAISE EXCEPTION '没有访问权限' USING ERRCODE='42501'; END IF;
 IF admin OR family THEN
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.id,'memberId',d.id,'name',d.name,'status',r.status,'at',r.at,'cost',r.cost,'item',r.item) ORDER BY r.at DESC),'[]')
    INTO requests FROM public.mdx_requests r JOIN public.mdx_directory d ON d.id=r.child WHERE admin OR d.owner_uid=u;
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',l.id,'memberId',d.id,'name',d.name,'status',l.status,'at',l.at,
   'temporaryName',CASE WHEN admin THEN t.name ELSE NULL END,'group',t.grp,'eventId',e.id)||public.mdx_event_info(e) ORDER BY l.at DESC),'[]')
    INTO links FROM public.mdx_links l JOIN public.mdx_directory d ON d.id=l.child JOIN public.mdx_temp t ON t.id=l.temp_id
    JOIN public.mdx_events e ON e.id=t.event_id WHERE admin OR d.owner_uid=u;
  SELECT coalesce(jsonb_agg((jsonb_build_object('memberId',d.id,'name',d.name,'grade',d.grade,'school',d.school,'age',d.age,
    'tags',CASE WHEN admin THEN coalesce((SELECT to_jsonb(t.tags) FROM public.mdx_tags t WHERE t.child=d.id),'[]') ELSE '[]'::jsonb END,
    'requests',coalesce((SELECT jsonb_agg(x) FROM jsonb_array_elements(requests) x WHERE x->>'memberId'=d.id::text),'[]'),
    'activities',coalesce((SELECT jsonb_agg(public.mdx_event_info(e)||jsonb_build_object('eventId',e.id,'group',a.grp,'summary',e.summary,'consent',a.consent,
     'photos',coalesce((SELECT jsonb_agg(jsonb_build_object('id',ph.id,'status',ph.status) ORDER BY ph.at DESC)
      FROM public.mdx_photos ph WHERE ph.event_id=e.id AND ph.child=d.id AND a.consent AND ph.jpeg IS NOT NULL AND ph.status IN ('approved','normal','select')),'[]')) ORDER BY e.day DESC,e.start_at DESC NULLS LAST,e.id)
      FROM public.mdx_attendance a JOIN public.mdx_events e ON a.event_id=e.id WHERE a.child=d.id),'[]'),
    'reports',coalesce((SELECT jsonb_agg(a.report||public.mdx_event_info(e) ORDER BY e.day DESC,e.start_at DESC NULLS LAST,e.id) FROM public.mdx_attendance a JOIN public.mdx_events e ON a.event_id=e.id
      WHERE a.child=d.id AND a.report IS NOT NULL AND (admin OR a.report->>'published'='true')),'[]'))
    || public.mdx_child_wallet(d.id)) ORDER BY d.name,d.id),'[]') INTO children
   FROM public.mdx_directory d WHERE admin OR d.owner_uid=u;
 END IF;
 IF admin OR vol THEN
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.id,'status',r.status,'at',r.at,'cost',r.cost,'item',r.item,
   'username',(SELECT username FROM public.mdx_staff s WHERE s.uid=r.volunteer LIMIT 1)) ORDER BY r.at DESC),'[]')
   INTO vr FROM public.mdx_requests r WHERE r.volunteer IS NOT NULL AND (admin OR r.volunteer=u);
  FOR rec IN SELECT e.*,public.mdx_event_info(e) AS info,CASE WHEN admin THEN 'admin' ELSE s.role END AS myrole,s.grp,s.confirmed
   FROM public.mdx_events e LEFT JOIN public.mdx_staff s ON s.event_id=e.id AND s.uid=u AND s.active
   WHERE admin OR s.uid=u ORDER BY e.closed,e.day DESC,e.start_at NULLS LAST,e.title,e.venue,e.id LOOP
    assignments:='[]';sales:='[]';entries:='[]';
    IF admin THEN
     SELECT coalesce(jsonb_agg(jsonb_build_object('username',s.username,'role',s.role,'group',s.grp,'confirmed',s.confirmed,
       'points',round(public.mdx_service(s.event_id,s.uid),2),'balance',public.mdx_vol_wallet(s.uid)->'volunteerPoints') ORDER BY s.role,s.grp,s.username),'[]')
      INTO assignments FROM public.mdx_staff s WHERE s.event_id=rec.id AND s.active;
    END IF;
    SELECT coalesce(jsonb_agg(jsonb_build_object('id',a.child,'memberId',a.child,'name',d.name,'group',a.grp,'attended',true,
      'consent',CASE WHEN rec.myrole IN ('admin','lead') THEN a.consent ELSE false END,
      'report',CASE WHEN rec.myrole IN ('admin','lead') THEN a.report ELSE NULL END,
      'photos',coalesce((SELECT jsonb_agg(jsonb_build_object('id',ph.id,'status',ph.status) ORDER BY ph.at DESC)
       FROM public.mdx_photos ph WHERE ph.event_id=rec.id AND ph.child=a.child AND a.consent AND ph.jpeg IS NOT NULL
       AND (admin OR (rec.myrole='lead' AND ph.actor=u))),'[]')) ORDER BY a.grp,d.name,a.child),'[]')
      INTO roster FROM public.mdx_attendance a JOIN public.mdx_directory d ON d.id=a.child
      WHERE a.event_id=rec.id AND (rec.myrole<>'lead' OR rec.grp=a.grp);
    SELECT coalesce(jsonb_agg(jsonb_build_object('id',s.id,'memberId',s.child,'item',s.item,'qty',s.qty,'cents',s.cents,'pay',s.pay,'at',s.at,'status',s.status) ORDER BY s.at DESC),'[]')
      INTO sales FROM public.mdx_sales s WHERE s.event_id=rec.id AND (admin OR (rec.myrole='stall' AND s.actor=u));
    SELECT coalesce(jsonb_agg(jsonb_build_object('id',b.id,'memberId',b.child,'delta',b.delta,'kind',b.kind,'reason',b.reason,'at',b.at,
      'reversed',EXISTS(SELECT FROM public.mdx_book rev WHERE rev.undo=b.id)) ORDER BY b.at DESC),'[]')
      INTO entries FROM public.mdx_book b WHERE b.event_id=rec.id AND b.child IS NOT NULL AND b.undo IS NULL AND (admin OR b.actor=u);
    events:=events||jsonb_build_array(rec.info||jsonb_build_object('id',rec.id,'summary',rec.summary,'closed',rec.closed,
      'role',rec.myrole,'group',rec.grp,'confirmed',coalesce(rec.confirmed,false),'points',coalesce(round(public.mdx_service(rec.id,u),2),0),
      'assignments',assignments,'roster',roster,'sales',sales,'entries',entries));
  END LOOP;
 END IF;
 RETURN jsonb_build_object('events',events,'children',children,'links',links,'requests',requests,'volunteerRequests',vr)||
   CASE WHEN vol THEN public.mdx_vol_wallet(u)||jsonb_build_object(
     'volunteerName',coalesce((SELECT nullif(btrim(p.name),'') FROM public.md_profiles p WHERE p.uid=u),''),
     'volunteerHistory',coalesce((
       SELECT jsonb_agg(public.mdx_event_info(e)||jsonb_build_object('eventId',e.id,'role',s.role,'group',s.grp,
            'points',coalesce(round(public.mdx_service(e.id,u),2),0))
         ORDER BY e.day DESC,e.start_at DESC NULLS LAST,e.title,e.id)
       FROM public.mdx_staff s JOIN public.mdx_events e ON e.id=s.event_id
       WHERE s.uid=u AND s.confirmed),'[]'::jsonb))
   ELSE jsonb_build_object('volunteerPoints',0,'volunteerLedger',jsonb_build_array()) END;
END $$;
REVOKE ALL ON FUNCTION public.mdx_dashboard() FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.mdx_search(p jsonb) RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path=pg_catalog,pg_temp AS $$
DECLARE q text:=lower(btrim(coalesce(p->>'query',''))); age_band text:=nullif(p->>'ageBand',''); grade_filter text:=nullif(p->>'grade','');
 tag text:=nullif(p->>'tag',''); interest text:=nullif(p->>'interest',''); psych boolean:=nullif(p->>'psychology','')::boolean; result jsonb;
 source_filter text:=nullif(p->>'source',''); sort_by text:=coalesce(nullif(p->>'sort',''),'updated');
 school_filter text:=lower(btrim(coalesce(p->>'school','')));
 event_filter uuid:=nullif(p->>'activityId','')::uuid; participation text:=nullif(p->>'participation','');
 support_filter text:=nullif(p->>'supportFormat',''); recent_since date:=nullif(p->>'activeSince','')::date;
 from_text text:=nullif(p->>'registeredFrom',''); to_text text:=nullif(p->>'registeredTo',''); from_day date; to_day date;
BEGIN
 IF (public.member_context()->>'staff')::boolean IS NOT TRUE THEN RAISE EXCEPTION '无会员库权限' USING ERRCODE='42501'; END IF;
 IF greatest(length(q),length(school_filter))>100 THEN RAISE EXCEPTION '请缩短关键词'; END IF;
 IF (from_text IS NOT NULL AND from_text !~ '^\d{4}-\d{2}-\d{2}$') OR (to_text IS NOT NULL AND to_text !~ '^\d{4}-\d{2}-\d{2}$') THEN RAISE EXCEPTION '请选择有效的注册日期'; END IF;
 from_day:=from_text::date; to_day:=to_text::date;
 IF from_day IS NOT NULL AND to_day IS NOT NULL AND from_day>to_day THEN RAISE EXCEPTION '注册起始日期不能晚于截止日期'; END IF;
 WITH people AS (
  SELECT f.owner_uid,f.parent_name,f.parent_contact,f.source,f.support_topic,f.support_format,f.interests,f.psychology_interest,f.updated_at,f.registered_at,
    public.md_live_children(f.children,(now() AT TIME ZONE 'Asia/Shanghai')::date) AS kids
  FROM public.md_families f JOIN public.md_profiles r ON r.uid=f.owner_uid AND r.role='pending'
  WHERE (interest IS NULL OR interest=ANY(f.interests)) AND (psych IS NULL OR f.psychology_interest=psych)
    AND (p->>'psychologyUnset' IS DISTINCT FROM 'true' OR f.psychology_interest IS NULL)
    AND (source_filter IS NULL OR f.source=source_filter)
    AND (support_filter IS NULL OR (f.psychology_interest IS TRUE AND f.support_format=support_filter))
    AND (from_day IS NULL OR f.registered_at>=from_day::timestamp AT TIME ZONE 'Asia/Shanghai')
    AND (to_day IS NULL OR f.registered_at<(to_day+1)::timestamp AT TIME ZONE 'Asia/Shanghai')
 ), matches_kids AS (
  SELECT f.* FROM people f WHERE EXISTS(SELECT FROM jsonb_array_elements(f.kids) c
   LEFT JOIN public.mdx_tags t ON t.child=(c->>'memberId')::uuid WHERE
    (age_band IS NULL OR c->>'ageBand'=age_band) AND (grade_filter IS NULL OR c->>'grade'=grade_filter)
    AND (school_filter='' OR strpos(lower(coalesce(c->>'school','')),school_filter)>0)
    AND (tag IS NULL OR tag=ANY(t.tags))
    AND (event_filter IS NULL OR EXISTS(SELECT FROM public.mdx_attendance a WHERE a.child=(c->>'memberId')::uuid AND a.event_id=event_filter))
    AND (q='' OR strpos(lower(concat_ws(' ',f.parent_name,f.parent_contact,c->>'name',c->>'school',c->>'grade')),q)>0 OR lower(c->>'memberCode')=q))
 ), matches AS (
  SELECT f.*,hist.event_count,hist.last_activity FROM matches_kids f CROSS JOIN LATERAL (
   SELECT count(DISTINCT e.id) AS event_count,max(e.day) AS last_activity
   FROM jsonb_array_elements(f.kids) c JOIN public.mdx_attendance a ON a.child=(c->>'memberId')::uuid
    JOIN public.mdx_events e ON e.id=a.event_id
  ) hist
  WHERE (recent_since IS NULL OR hist.last_activity>=recent_since)
   AND (participation IS NULL OR (participation='none' AND hist.event_count=0)
     OR (participation='once' AND hist.event_count=1) OR (participation='repeat' AND hist.event_count>=2)
     OR (participation='any' AND hist.event_count>=1))
 ), ordered AS (
  SELECT *,row_number() OVER (ORDER BY
    CASE WHEN sort_by='recentActivity' THEN last_activity END DESC NULLS LAST,
    CASE WHEN sort_by='oldest' THEN registered_at END ASC NULLS LAST,
    CASE WHEN sort_by='newest' THEN registered_at END DESC NULLS LAST,
    updated_at DESC,owner_uid) AS display_order FROM matches
 ), page AS (SELECT * FROM ordered ORDER BY display_order LIMIT 50 OFFSET greatest(0,(p->>'offset')::integer))
 SELECT jsonb_build_object('total',(SELECT count(*) FROM matches),'families',coalesce(jsonb_agg(jsonb_build_object(
   'parentName',parent_name,'parentContact',parent_contact,'source',source,'childCount',jsonb_array_length(kids),
   'registeredDate',to_char(registered_at AT TIME ZONE 'Asia/Shanghai','YYYY-MM-DD'),
   'activityCount',event_count,'lastActivityDate',last_activity,
   'interests',interests,'psychologyInterest',psychology_interest,
   'supportTopic',CASE WHEN psychology_interest THEN support_topic END,'supportFormat',CASE WHEN psychology_interest THEN support_format END,
   'children',(SELECT jsonb_agg((c-'memberCode')||jsonb_build_object('tags',coalesce(t.tags,'{}')) ORDER BY i)
     FROM jsonb_array_elements(kids) WITH ORDINALITY AS k(c,i) LEFT JOIN public.mdx_tags t ON t.child=(c->>'memberId')::uuid)
  ) ORDER BY display_order),'[]')) INTO result FROM page;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.mdx_search(jsonb) FROM PUBLIC,anon,authenticated;
