BEGIN;
SET LOCAL ROLE authenticated;
DO $$
DECLARE kids jsonb; k1 text; k2 text; m1 text; m2 text; ev text; e jsonb; rows jsonb; r jsonb;
BEGIN
 PERFORM set_config('request.jwt.claim.sub','qa-parent-a',true);kids:=public.member_get_own()->'children';k1:=kids->0->>'memberCode';k2:=kids->1->>'memberCode';m1:=kids->0->>'memberId';m2:=kids->1->>'memberId';
 PERFORM set_config('request.jwt.claim.sub','qa-admin',true);
 ev:=public.member_work('create_event',jsonb_build_object('title','批量积分测试','date',current_date))->>'id';e:=jsonb_build_object('eventId',ev);
 PERFORM public.member_work('assign',e||'{"username":"qa-volunteer","role":"lead","group":"红组"}'::jsonb);
 PERFORM public.member_work('attend',e||jsonb_build_object('code',k1,'group','红组'));
 PERFORM public.member_work('attend',e||jsonb_build_object('code',k2,'group','红组'));
 PERFORM set_config('request.jwt.claim.sub','qa-volunteer',true);
 rows:=jsonb_build_array(jsonb_build_object('memberId',m1,'nonce',gen_random_uuid()),jsonb_build_object('memberId',m2,'nonce',gen_random_uuid()));
 r:=public.member_work('points_batch',e||jsonb_build_object('members',rows,'delta',2,'reason','集体公益任务'));ASSERT (r->>'count')::int=2;
 ASSERT jsonb_array_length(public.member_work('dashboard')->'events'->0->'entries')=2;
 BEGIN PERFORM public.member_work('points_batch',e||jsonb_build_object('members',rows,'delta',2,'reason','重复'));RAISE EXCEPTION 'Duplicate batch wrongly recorded';EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '记录已存在%' THEN RAISE; END IF; END;
 ASSERT jsonb_array_length(public.member_work('dashboard')->'events'->0->'entries')=2;
 rows:=jsonb_build_array(jsonb_build_object('memberId',m1,'nonce',gen_random_uuid()),jsonb_build_object('memberId',gen_random_uuid(),'nonce',gen_random_uuid()));
 BEGIN PERFORM public.member_work('points_batch',e||jsonb_build_object('members',rows,'delta',2,'reason','非法孩子'));RAISE EXCEPTION 'Wrong child allowed';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 ASSERT jsonb_array_length(public.member_work('dashboard')->'events'->0->'entries')=2;
END $$;
ROLLBACK;
SELECT 'PASS atomic multi-child points, duplicate and invalid-child rollback';
