CREATE TABLE IF NOT EXISTS public.md_yaya_usage_v1 (
  actor_hash text NOT NULL,
  day date NOT NULL,
  requests integer NOT NULL DEFAULT 0 CHECK (requests >= 0),
  PRIMARY KEY(actor_hash,day)
);
ALTER TABLE public.md_yaya_usage_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.md_yaya_usage_v1 FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.md_yaya_reserve() RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE actor text:=auth.uid(); day_cn date:=(now() AT TIME ZONE 'Asia/Shanghai')::date; ctx jsonb; n int;
BEGIN
 IF NULLIF(actor,'') IS NULL THEN RETURN false; END IF;
 ctx:=public.member_context();
 IF NOT (coalesce((ctx->>'parent')::boolean,false) OR coalesce((ctx->>'staff')::boolean,false) OR coalesce((ctx->>'volunteer')::boolean,false)) THEN RETURN false; END IF;
 PERFORM pg_advisory_xact_lock(6220261224::bigint);
 SELECT coalesce(sum(requests),0) INTO n FROM public.md_yaya_usage_v1;
 IF n>=800 THEN RETURN false; END IF;
 SELECT coalesce(sum(requests),0) INTO n FROM public.md_yaya_usage_v1 WHERE day=day_cn;
 IF n>=60 THEN RETURN false; END IF;
 SELECT coalesce(sum(requests),0) INTO n FROM public.md_yaya_usage_v1 WHERE day=day_cn AND actor_hash=md5(actor);
 IF n>=10 THEN RETURN false; END IF;
 INSERT INTO public.md_yaya_usage_v1(actor_hash,day,requests) VALUES(md5(actor),day_cn,1)
 ON CONFLICT(actor_hash,day) DO UPDATE SET requests=md_yaya_usage_v1.requests+1;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.md_yaya_reserve() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.md_yaya_reserve() TO authenticated;
