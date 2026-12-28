BEGIN;
SET LOCAL ROLE authenticated;
DO $$
DECLARE e jsonb; ev uuid; id1 text; code text; r jsonb; payload jsonb; report jsonb; b jsonb;
BEGIN
 PERFORM set_config('request.jwt.claim.sub','qa-parent-a',true);
 id1:=public.member_get_own()->'children'->0->>'memberId';code:=public.member_get_own()->'children'->0->>'memberCode';
 PERFORM set_config('request.jwt.claim.sub','qa-admin',true);
 ev:=(public.member_work('create_event',jsonb_build_object('title','实际活动名次测试','date',current_date))->>'id')::uuid;e:=jsonb_build_object('eventId',ev);
 PERFORM public.member_work('assign',e||'{"username":"qa-volunteer","role":"lead","group":"红组"}');
 PERFORM public.member_work('attend',e||jsonb_build_object('code',code,'group','红组'));
 payload:=e||jsonb_build_object('memberId',id1,'comment','实际观察','scores','{"participation":5,"responsibility":4,"cooperation":3,"communication":2,"empathy":1,"reflection":null}'::jsonb,'published',false);
 PERFORM public.member_work('report',payload||'{"teamRank":2,"personalRank":3}');
 PERFORM set_config('request.jwt.claim.sub','qa-volunteer',true);
 BEGIN PERFORM public.member_work('report',payload||'{"teamRank":1}');RAISE EXCEPTION 'wrong role'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 PERFORM public.member_work('report',payload);
 SELECT x->'roster'->0->'report' INTO report FROM jsonb_array_elements(public.member_work('dashboard')->'events') x WHERE x->>'id'=ev::text;
 ASSERT report->>'teamRank'='2' AND report->>'personalRank'='3';
 PERFORM set_config('request.jwt.claim.sub','qa-admin',true);
 PERFORM public.member_work('report',payload||'{"teamRank":2,"personalRank":null}');
 SELECT x->'roster'->0->'report' INTO report FROM jsonb_array_elements(public.member_work('dashboard')->'events') x WHERE x->>'id'=ev::text;
 ASSERT report->>'teamRank'='2' AND NOT report?'personalRank';
END $$;
ROLLBACK;
