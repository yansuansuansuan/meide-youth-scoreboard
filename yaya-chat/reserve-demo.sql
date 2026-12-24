CREATE OR REPLACE FUNCTION public.md_yaya_demo_reserve() RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE day_cn date:=(now() AT TIME ZONE 'Asia/Shanghai')::date; n int;
BEGIN
 IF now() >= '2026-12-26 00:00:00+08'::timestamptz THEN RETURN false; END IF;
 PERFORM pg_advisory_xact_lock(6220261224::bigint);
 SELECT coalesce(sum(requests),0) INTO n FROM public.md_yaya_usage_v1 WHERE actor_hash='DEMO-20261225';
 IF n>=30 THEN RETURN false; END IF;
 INSERT INTO public.md_yaya_usage_v1(actor_hash,day,requests) VALUES('DEMO-20261225',day_cn,1)
 ON CONFLICT(actor_hash,day) DO UPDATE SET requests=md_yaya_usage_v1.requests+1;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.md_yaya_demo_reserve() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.md_yaya_demo_reserve() TO anon,authenticated;
