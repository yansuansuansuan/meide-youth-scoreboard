-- Independent from public scoreboard tables. All records are private, including photos.
-- PostgreSQL, run after 20261211090700. No records are matched by name.
CREATE TABLE public.mdx_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title text NOT NULL CHECK(length(title) BETWEEN 1 AND 100),
 day date NOT NULL, summary text NOT NULL DEFAULT '' CHECK(length(summary)<=1000),
 closed boolean NOT NULL DEFAULT false, created_by text NOT NULL
);
-- The same activity can run at several venues or in successive sessions.
-- 24:00 is reserved as the index marker for a missing start, distinct from midnight.
ALTER TABLE public.mdx_events
 ADD COLUMN venue text NOT NULL DEFAULT '' CHECK (length(venue)<=120),
 ADD COLUMN start_at time(0) CHECK(start_at < time '24:00'),
 ADD COLUMN end_at time(0) CHECK(end_at < time '24:00'),
 ADD CONSTRAINT mdx_time_range CHECK (end_at IS NULL OR (start_at IS NOT NULL AND end_at>start_at));
CREATE UNIQUE INDEX mdx_event_slot ON public.mdx_events(day,title,venue,coalesce(start_at,time '24:00'));
CREATE TABLE public.mdx_staff (
 event_id uuid REFERENCES public.mdx_events NOT NULL, uid text NOT NULL,
 username text NOT NULL, role text NOT NULL CHECK(role IN ('lead','sign','stall')),
 grp text, active boolean NOT NULL DEFAULT true, confirmed boolean NOT NULL DEFAULT false, PRIMARY KEY(event_id,uid),
 CHECK((role='lead' AND grp IS NOT NULL AND grp IN ('红组','黄组','蓝组','绿组','紫组')) OR (role<>'lead' AND grp IS NULL))
);
CREATE INDEX mdx_staff_user ON public.mdx_staff(uid);
CREATE UNIQUE INDEX mdx_leader ON public.mdx_staff(event_id,grp) WHERE role='lead' AND active;
CREATE TABLE public.mdx_attendance (
 event_id uuid REFERENCES public.mdx_events NOT NULL, child uuid REFERENCES public.md_member_children NOT NULL,
 grp text NOT NULL CHECK(grp IN ('红组','黄组','蓝组','绿组','紫组')),
 actor text NOT NULL, at timestamptz NOT NULL DEFAULT clock_timestamp(),
 consent boolean NOT NULL DEFAULT false, report jsonb, author text,
 PRIMARY KEY(event_id,child)
);
CREATE INDEX mdx_attendee ON public.mdx_attendance(child);
CREATE TABLE public.mdx_photos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_id uuid NOT NULL, child uuid NOT NULL,
 actor text NOT NULL, at timestamptz NOT NULL DEFAULT clock_timestamp(),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','select','normal')),
 jpeg bytea CHECK(octet_length(jpeg) BETWEEN 32 AND 307200),
 FOREIGN KEY(event_id,child) REFERENCES public.mdx_attendance(event_id,child),
 UNIQUE(event_id,child,id)
);
CREATE UNIQUE INDEX mdx_unique_photo ON public.mdx_photos(event_id,child,(md5(jpeg))) WHERE jpeg IS NOT NULL;
CREATE TABLE public.mdx_tags(child uuid PRIMARY KEY REFERENCES public.md_member_children, tags text[] NOT NULL);
CREATE TABLE public.mdx_temp (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL UNIQUE DEFAULT ('T-'||upper(replace(gen_random_uuid()::text,'-',''))),
 event_id uuid NOT NULL REFERENCES public.mdx_events, grp text NOT NULL CHECK(grp IN ('红组','黄组','蓝组','绿组','紫组')),
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 40), actor text NOT NULL, at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.mdx_links (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), temp_id uuid NOT NULL REFERENCES public.mdx_temp,
 child uuid NOT NULL REFERENCES public.md_member_children, at timestamptz NOT NULL DEFAULT clock_timestamp(),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected'))
);
CREATE UNIQUE INDEX mdx_link_once ON public.mdx_links(temp_id) WHERE status<>'rejected';
CREATE TABLE public.mdx_sales (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_id uuid NOT NULL REFERENCES public.mdx_events,
 actor text NOT NULL, child uuid, item text NOT NULL CHECK(length(item) BETWEEN 1 AND 80),
 qty int NOT NULL CHECK(qty BETWEEN 1 AND 9999), cents int NOT NULL CHECK(cents BETWEEN 1 AND 100000000),
 pay text NOT NULL CHECK(pay IN ('现金','微信','其他')), nonce uuid NOT NULL, UNIQUE(actor,nonce),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','refunded')),
 at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(event_id,child) REFERENCES public.mdx_attendance(event_id,child)
);
CREATE INDEX mdx_sales_event ON public.mdx_sales(event_id);
CREATE TABLE public.mdx_book (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_id uuid NOT NULL REFERENCES public.mdx_events,
 actor text NOT NULL, child uuid, volunteer text,
 kind text NOT NULL CHECK(kind IN ('points','game','vol_adjust','reverse')),
 delta numeric(12,2) NOT NULL CHECK(delta<>0 AND abs(delta)<=100000),
 reason text NOT NULL CHECK(length(reason) BETWEEN 1 AND 160), nonce uuid NOT NULL, UNIQUE(actor,nonce),
 undo uuid UNIQUE REFERENCES public.mdx_book, at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(event_id,child) REFERENCES public.mdx_attendance(event_id,child),
 CHECK ((child IS NOT NULL)<>(volunteer IS NOT NULL)), CHECK ((kind='reverse')=(undo IS NOT NULL))
);
CREATE INDEX mdx_book_child ON public.mdx_book(child);
CREATE INDEX mdx_book_volunteer ON public.mdx_book(volunteer);
CREATE INDEX mdx_book_event ON public.mdx_book(event_id);
CREATE TABLE public.mdx_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), child uuid REFERENCES public.md_member_children, volunteer text,
 actor text NOT NULL, item text NOT NULL CHECK(length(item) BETWEEN 1 AND 80),
 cost numeric(12,2) NOT NULL CHECK(cost>0 AND cost<=100000),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','completed','cancelled')),
 at timestamptz NOT NULL DEFAULT clock_timestamp(), resolved_by text, resolved_at timestamptz,
 CHECK ((child IS NOT NULL)<>(volunteer IS NOT NULL))
);
CREATE UNIQUE INDEX mdx_one_consult ON public.mdx_requests(child) WHERE status<>'cancelled';
CREATE INDEX mdx_req_volunteer ON public.mdx_requests(volunteer);
CREATE TABLE public.mdx_audit(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), at timestamptz NOT NULL DEFAULT clock_timestamp(),
 actor text NOT NULL, action text NOT NULL, event_id uuid, child uuid, reference_id uuid
);
DO $$ DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['mdx_events','mdx_staff','mdx_attendance','mdx_photos','mdx_tags','mdx_temp','mdx_links','mdx_sales','mdx_book','mdx_requests','mdx_audit'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC,anon,authenticated',t);
 END LOOP;
END $$;

-- The original tenant uses sub, newer CloudBase tables can expose id instead.
-- Never accept a role, account id, or verified phone asserted by the browser.
CREATE FUNCTION public.mdx_account(p_username text) RETURNS text LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT COALESCE(NULLIF(to_jsonb(a)->>'sub',''),NULLIF(to_jsonb(a)->>'id',''))
 FROM auth.users a WHERE btrim(p_username)<>'' AND to_jsonb(a)->>'username'=btrim(p_username)
$$;
CREATE OR REPLACE FUNCTION public.member_context() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u text:=auth.uid(); r text; family boolean;
BEGIN
 IF NULLIF(u,'') IS NULL THEN RAISE EXCEPTION '请先登录' USING ERRCODE='42501'; END IF;
 SELECT role INTO r FROM public.md_profiles WHERE uid=u;
 family:=r IS NOT DISTINCT FROM 'pending' AND EXISTS(SELECT FROM public.md_member_access WHERE uid=u);
 RETURN jsonb_build_object('staff',r IS NOT DISTINCT FROM 'admin','parent',family,
 'volunteer',NOT family AND r IS DISTINCT FROM 'admin' AND EXISTS(SELECT FROM public.mdx_staff WHERE uid=u AND active));
END $$;
CREATE OR REPLACE FUNCTION public.member_enable_parent(p_username text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u text:=auth.uid(); target text; r text;
BEGIN
 IF (public.member_context()->>'staff')::boolean IS NOT TRUE THEN RAISE EXCEPTION '无会员管理权限' USING ERRCODE='42501'; END IF;
 target:=public.mdx_account(p_username);
 IF target IS NULL THEN RAISE EXCEPTION '请先创建家长登录账号'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(target,42));
 INSERT INTO public.md_profiles(uid,name,role) VALUES(target,btrim(p_username),'pending') ON CONFLICT(uid) DO NOTHING;
 SELECT role INTO r FROM public.md_profiles WHERE uid=target FOR UPDATE;
 IF r IS DISTINCT FROM 'pending' OR EXISTS(SELECT FROM public.mdx_staff WHERE uid=target) THEN RAISE EXCEPTION '工作人员账号不能作为家长账号启用'; END IF;
 INSERT INTO public.md_member_access(uid,granted_by) VALUES(target,u) ON CONFLICT(uid) DO NOTHING;
 INSERT INTO public.mdx_audit(actor,action) VALUES(u,'enable_parent');
 RETURN jsonb_build_object('ok',true);
END $$;
-- One welcome per permanent UUID; event attendance has a unique (event,child).
-- Book adjustments are append-only. A pending redemption freezes points, completion
-- retains the deduction, cancellation releases it. Lifetime ignores spending.
CREATE FUNCTION public.mdx_child_wallet(p_child uuid) RETURNS jsonb LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 WITH rows AS (
  SELECT c.created_at AS at,10::numeric delta,'首次建档欢迎积分' reason,true AS earned,NULL::uuid event_id,c.id
  FROM public.md_member_children c WHERE c.id=p_child
  UNION ALL SELECT a.at,10,'参加活动 · '||e.title,true,a.event_id,a.event_id FROM public.mdx_attendance a JOIN public.mdx_events e ON e.id=a.event_id WHERE a.child=p_child
  UNION ALL SELECT b.at,b.delta,b.reason,coalesce(o.delta,b.delta)>0,b.event_id,b.id
  FROM public.mdx_book b LEFT JOIN public.mdx_book o ON o.id=b.undo WHERE b.child=p_child
  UNION ALL SELECT r.at,-r.cost,CASE WHEN r.status='pending' THEN '预约冻结' ELSE '预约兑换' END,false,NULL,r.id FROM public.mdx_requests r WHERE r.child=p_child AND r.status<>'cancelled'
 )
 SELECT jsonb_build_object('balance',coalesce(sum(delta),0),'lifetime',coalesce(sum(delta) FILTER(WHERE earned),0),
 'ledger',coalesce(jsonb_agg(jsonb_build_object('id',id,'at',at,'delta',delta,'reason',reason,'eventId',event_id) ORDER BY at DESC,id),'[]')) FROM rows
$$;
CREATE FUNCTION public.mdx_service(p_event uuid,p_uid text) RETURNS numeric LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 SELECT CASE WHEN s.confirmed THEN 5 +
 CASE s.role
  WHEN 'sign' THEN 5+(SELECT count(*)/20.0 FROM public.mdx_attendance WHERE event_id=p_event)+
   (SELECT coalesce(sum(cents),0)/2000.0 FROM public.mdx_sales WHERE event_id=p_event AND child IS NOT NULL AND status='confirmed')/
   greatest(1,(SELECT count(*) FROM public.mdx_staff WHERE event_id=p_event AND role='sign' AND confirmed))
  WHEN 'stall' THEN 10+(SELECT coalesce(sum(cents),0)/1000.0 FROM public.mdx_sales WHERE event_id=p_event AND actor=p_uid AND status='confirmed')
  WHEN 'lead' THEN (SELECT count(*)+2*count(*) FILTER(WHERE a.author=p_uid AND a.report->>'published'='true') FROM public.mdx_attendance a WHERE a.event_id=p_event AND a.grp=s.grp)
 END +
 (SELECT coalesce(sum(CASE WHEN status='select' THEN 0.5 ELSE 0.2 END),0) FROM public.mdx_photos WHERE event_id=p_event AND actor=p_uid AND status IN ('approved','normal','select'))
 ELSE 0 END FROM public.mdx_staff s WHERE event_id=p_event AND uid=p_uid
$$;
CREATE FUNCTION public.mdx_vol_wallet(p_uid text) RETURNS jsonb LANGUAGE sql STABLE SET search_path=pg_catalog AS $$
 WITH rows AS (
  SELECT e.day AT TIME ZONE 'Asia/Shanghai' AS at,round(public.mdx_service(e.id,p_uid),2) delta,'志愿服务 · '||e.title reason
  FROM public.mdx_staff s JOIN public.mdx_events e ON s.event_id=e.id WHERE s.uid=p_uid AND s.confirmed
  UNION ALL SELECT at,delta,reason FROM public.mdx_book WHERE volunteer=p_uid
  UNION ALL SELECT at,-cost,CASE WHEN status='pending' THEN '预约冻结 · ' ELSE '已兑换 · ' END||item FROM public.mdx_requests WHERE volunteer=p_uid AND status<>'cancelled'
 )
 SELECT jsonb_build_object('volunteerPoints',coalesce(sum(delta),0),'volunteerLedger',coalesce(jsonb_agg(to_jsonb(rows) ORDER BY at DESC),'[]')) FROM rows
$$;
REVOKE ALL ON FUNCTION public.mdx_account(text),public.mdx_child_wallet(uuid),public.mdx_service(uuid,text),public.mdx_vol_wallet(text) FROM PUBLIC,anon,authenticated;

-- A child with existing private records must not silently disappear on an omitted
-- field during a household edit. Deletion/erasure is a separate reviewed workflow.
CREATE FUNCTION public.mdx_keep_ids() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF EXISTS(SELECT FROM jsonb_array_elements(OLD.children) old_child WHERE old_child->>'memberId' IS NOT NULL
    AND NOT EXISTS(SELECT FROM jsonb_array_elements(NEW.children) new_child WHERE new_child->>'memberId'=old_child->>'memberId')) THEN
   RAISE EXCEPTION '原有孩子档案不能从编辑页面移除，请联系管理员处理';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER mdx_keep_ids BEFORE UPDATE OF children ON public.md_families
 FOR EACH ROW EXECUTE FUNCTION public.mdx_keep_ids();
REVOKE ALL ON FUNCTION public.mdx_keep_ids() FROM PUBLIC,anon,authenticated;

-- Only accept a framed JPEG with bounded dimensions. Drop comments and all APP
-- metadata (including EXIF/GPS); use together with the browser's canvas redraw.
-- This is a structural filter, not a decoder or malware scanner.
CREATE FUNCTION public.mdx_jpeg(raw bytea) RETURNS bytea LANGUAGE plpgsql IMMUTABLE STRICT SET search_path=pg_catalog AS $$
DECLARE n int:=octet_length(raw); idx int:=2; start_at int; marker int; size int;
 frame boolean:=false; quant boolean:=false; huff boolean:=false; scan boolean:=false;
 output bytea:=decode('ffd8','hex'); segments int:=0;
BEGIN
 IF n NOT BETWEEN 32 AND 307200 OR substr(raw,1,2)<>output THEN RAISE EXCEPTION '请上传300KB以内的 JPEG 照片'; END IF;
 WHILE idx+1<n LOOP
  segments:=segments+1;
  EXIT WHEN segments>256 OR get_byte(raw,idx)<>255;
  marker:=get_byte(raw,idx+1);
  IF marker=217 THEN
   IF idx+2=n AND frame AND quant AND huff AND scan THEN RETURN output||decode('ffd9','hex'); END IF;
   EXIT;
  END IF;
  EXIT WHEN idx+4>n;
  size:=get_byte(raw,idx+2)*256+get_byte(raw,idx+3);
  EXIT WHEN size<2 OR idx+2+size>n;
  CASE
   WHEN marker IN (192,194) THEN
    EXIT WHEN frame OR size<11 OR get_byte(raw,idx+4)<>8
       OR get_byte(raw,idx+5)*256+get_byte(raw,idx+6) NOT BETWEEN 1 AND 1600
       OR get_byte(raw,idx+7)*256+get_byte(raw,idx+8) NOT BETWEEN 1 AND 1600;
    frame:=true;
   WHEN marker=219 THEN quant:=true;
   WHEN marker=196 THEN huff:=true;
   WHEN marker=218 THEN
    EXIT WHEN NOT (frame AND quant AND huff) OR size<8;
    scan:=true;
   WHEN marker BETWEEN 224 AND 239 OR marker=254 THEN idx:=idx+2+size; CONTINUE;
   WHEN marker=221 THEN NULL;
   ELSE EXIT;
  END CASE;
  output:=output||substr(raw,idx+1,size+2);
  idx:=idx+size+2;
  IF marker=218 THEN
   start_at:=idx;
   WHILE idx+1<n LOOP
    IF get_byte(raw,idx)=255 THEN
     EXIT WHEN get_byte(raw,idx+1)<>0 AND get_byte(raw,idx+1) NOT BETWEEN 208 AND 215;
     idx:=idx+2;
    ELSE idx:=idx+1;
    END IF;
   END LOOP;
   EXIT WHEN idx=start_at;
   output:=output||substr(raw,start_at+1,idx-start_at);
  END IF;
 END LOOP;
 RAISE EXCEPTION '请重新选择有效的 JPEG 照片';
END $$;
REVOKE ALL ON FUNCTION public.mdx_jpeg(bytea) FROM PUBLIC,anon,authenticated;
