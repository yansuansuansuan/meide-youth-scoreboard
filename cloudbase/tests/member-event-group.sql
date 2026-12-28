BEGIN;
SET LOCAL ROLE authenticated;
DO $$
DECLARE e jsonb; ev uuid; x jsonb; qr text:='data:image/jpeg;base64,'||encode(decode('ffd8ff'||repeat('00',80),'hex'),'base64');
BEGIN
 PERFORM set_config('request.jwt.claim.sub','qa-admin',true);
 ev:=(public.member_work('create_event',jsonb_build_object('title','群入口测试','date',current_date,'summary','仅虚构测试'))->>'id')::uuid;
 e:=jsonb_build_object('eventId',ev);
 PERFORM public.member_work('assign',e||'{"username":"qa-volunteer","role":"lead","group":"红组"}');
 x:=public.member_work('event_group_get',e); ASSERT x->>'leader'='';
 PERFORM public.member_work('event_group_save',e||jsonb_build_object('leader','演示负责人','qr',replace(qr,E'\n',''),'revision',x->'revision'));
 x:=public.member_work('event_group_get',e); ASSERT x->>'leader'='演示负责人' AND x->>'qr' IS NOT NULL;
 PERFORM public.member_work('event_group_save',e||jsonb_build_object('leader','更改负责人','revision',x->'revision'));
 x:=public.member_work('event_group_get',e); ASSERT x->>'leader'='更改负责人' AND x->>'qr' IS NOT NULL;
 PERFORM set_config('request.jwt.claim.sub','qa-volunteer',true);
 ASSERT public.member_work('event_group_get',e)->>'leader'='更改负责人';
 BEGIN PERFORM public.member_work('event_group_save',e||'{"leader":"不允许"}'); RAISE EXCEPTION 'volunteer write allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub','qa-parent-a',true);
 BEGIN PERFORM public.member_work('event_group_get',e); RAISE EXCEPTION 'parent read allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM set_config('request.jwt.claim.sub','qa-admin',true);
 PERFORM public.member_work('event_group_save',e||jsonb_build_object('leader','更改负责人','clearQr',true,'revision',x->'revision'));
 ASSERT public.member_work('event_group_get',e)->>'qr' IS NULL;
 BEGIN PERFORM public.member_work_before_group_v1('dashboard'); RAISE EXCEPTION 'old function exposed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
SET LOCAL ROLE anon;
DO $$ BEGIN BEGIN PERFORM public.member_work('event_group_get','{}'); RAISE EXCEPTION 'anon allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END; END $$;
ROLLBACK;
