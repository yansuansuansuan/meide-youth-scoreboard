-- 美德少年成长积分榜：CloudBase PostgreSQL 业务模型
-- 公开数据通过白名单视图暴露；业务写入只允许受控 RPC。

DROP TABLE IF EXISTS public.__schema_probe;

CREATE TABLE IF NOT EXISTS public.md_profiles (
  uid text PRIMARY KEY,
  name text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'pending' CHECK (role IN ('pending', 'volunteer', 'admin')),
  is_student boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.md_children (
  id text PRIMARY KEY,
  legacy_id text UNIQUE,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 40),
  is_test boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS md_children_active_name_type_uidx
  ON public.md_children (lower(btrim(name)), is_test) WHERE active = true;

CREATE TABLE IF NOT EXISTS public.md_activities (
  id text PRIMARY KEY,
  legacy_id text UNIQUE,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  date date NOT NULL,
  location text,
  status text NOT NULL DEFAULT 'ongoing' CHECK (status IN ('upcoming', 'ongoing', 'finished')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.md_records (
  id text PRIMARY KEY,
  legacy_id text UNIQUE,
  child_id text NOT NULL REFERENCES public.md_children(id) ON DELETE RESTRICT,
  activity_id text NOT NULL REFERENCES public.md_activities(id) ON DELETE RESTRICT,
  delta numeric(10,2) NOT NULL CHECK (delta <> 0 AND abs(delta) <= 10000),
  note text,
  operator_uid text,
  operator_name text,
  idem_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS md_records_child_idx ON public.md_records(child_id, created_at DESC);
CREATE INDEX IF NOT EXISTS md_records_activity_idx ON public.md_records(activity_id, created_at DESC);

-- 只读公开视图：不暴露事由、操作人、测试儿童等内部字段。
CREATE OR REPLACE VIEW public.md_public_children AS
SELECT
  c.id AS "childId",
  c.legacy_id AS "legacyId",
  c.name,
  c.name AS "displayName",
  COALESCE(SUM(r.delta), 0)::numeric AS "totalPoints"
FROM public.md_children c
LEFT JOIN public.md_records r ON r.child_id = c.id
WHERE c.is_test = false AND c.active = true
GROUP BY c.id, c.legacy_id, c.name;

CREATE OR REPLACE VIEW public.md_public_activities AS
SELECT
  a.id AS "activityId",
  a.legacy_id AS "legacyId",
  a.name,
  a.date,
  a.status
FROM public.md_activities a;

CREATE OR REPLACE VIEW public.md_public_records AS
SELECT
  r.id AS "recordId",
  r.legacy_id AS "legacyId",
  r.child_id AS "childId",
  r.activity_id AS "activityId",
  a.date AS "activityDate",
  r.delta,
  (extract(epoch FROM r.created_at) * 1000)::bigint AS "createdAt"
FROM public.md_records r
JOIN public.md_activities a ON a.id = r.activity_id
JOIN public.md_children c ON c.id = r.child_id
WHERE c.is_test = false AND c.active = true;

ALTER TABLE public.md_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.md_children ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.md_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.md_records ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.md_profiles, public.md_children, public.md_activities, public.md_records FROM anon, authenticated;
GRANT SELECT ON public.md_public_children, public.md_public_activities, public.md_public_records TO anon, authenticated;
GRANT ALL ON public.md_profiles, public.md_children, public.md_activities, public.md_records TO service_role;

CREATE OR REPLACE FUNCTION public.register_profile(p_name text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_uid text := auth.uid();
  v_profile public.md_profiles%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR v_uid = '' THEN
    RAISE EXCEPTION '未登录';
  END IF;
  INSERT INTO public.md_profiles(uid, name, role)
  VALUES (v_uid, COALESCE(NULLIF(btrim(p_name), ''), '志愿者'), 'pending')
  ON CONFLICT (uid) DO UPDATE
    SET name = COALESCE(NULLIF(NULLIF(btrim(p_name), ''), '志愿者'), public.md_profiles.name),
        updated_at = now()
  RETURNING * INTO v_profile;
  RETURN jsonb_build_object(
    'uid', v_profile.uid,
    'name', v_profile.name,
    'role', v_profile.role,
    'isStudent', v_profile.is_student
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.create_activity(p_name text, p_date date, p_location text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_uid text := auth.uid();
  v_role text;
  v_activity public.md_activities%ROWTYPE;
BEGIN
  SELECT role INTO v_role FROM public.md_profiles WHERE uid = v_uid;
  IF v_role IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION '只有管理员可以创建活动';
  END IF;
  IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 1 AND 120 OR p_date IS NULL THEN
    RAISE EXCEPTION '活动名称或日期无效';
  END IF;
  INSERT INTO public.md_activities(id, name, date, location, status)
  VALUES (gen_random_uuid()::text, btrim(p_name), p_date, NULLIF(btrim(COALESCE(p_location, '')), ''), 'ongoing')
  RETURNING * INTO v_activity;
  RETURN jsonb_build_object('activity', jsonb_build_object(
    'id', v_activity.id,
    'name', v_activity.name,
    'date', v_activity.date,
    'location', v_activity.location,
    'status', v_activity.status
  ));
END;
$$;

CREATE OR REPLACE FUNCTION public.search_children(p_keyword text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_uid text := auth.uid();
  v_role text;
BEGIN
  SELECT role INTO v_role FROM public.md_profiles WHERE uid = v_uid;
  IF v_role NOT IN ('volunteer', 'admin') THEN
    RAISE EXCEPTION '账号尚未激活';
  END IF;
  RETURN jsonb_build_object('children', COALESCE((
    SELECT jsonb_agg(row_to_json(s) ORDER BY s.name)
    FROM (
      SELECT c.id, c.name, c.is_test AS "isTest",
             COALESCE(SUM(r.delta), 0)::numeric AS "totalPoints"
      FROM public.md_children c
      LEFT JOIN public.md_records r ON r.child_id = c.id
      WHERE c.active = true AND c.name ILIKE '%' || COALESCE(p_keyword, '') || '%'
      GROUP BY c.id, c.name, c.is_test
      ORDER BY c.name
      LIMIT 20
    ) s
  ), '[]'::jsonb));
END;
$$;

CREATE OR REPLACE FUNCTION public.add_child(p_name text, p_is_test boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_uid text := auth.uid();
  v_role text;
  v_child public.md_children%ROWTYPE;
  v_total numeric;
BEGIN
  SELECT role INTO v_role FROM public.md_profiles WHERE uid = v_uid;
  IF v_role NOT IN ('volunteer', 'admin') THEN
    RAISE EXCEPTION '账号尚未激活';
  END IF;
  IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 1 AND 40 THEN
    RAISE EXCEPTION '儿童姓名无效';
  END IF;
  SELECT * INTO v_child
  FROM public.md_children
  WHERE lower(btrim(name)) = lower(btrim(p_name)) AND is_test = COALESCE(p_is_test, false) AND active = true
  LIMIT 1;
  IF FOUND THEN
    SELECT COALESCE(SUM(delta), 0) INTO v_total FROM public.md_records WHERE child_id = v_child.id;
    RETURN jsonb_build_object('existed', true, 'child', jsonb_build_object(
      'id', v_child.id, 'name', v_child.name, 'isTest', v_child.is_test, 'totalPoints', v_total
    ));
  END IF;
  INSERT INTO public.md_children(id, name, is_test)
  VALUES (gen_random_uuid()::text, btrim(p_name), COALESCE(p_is_test, false))
  RETURNING * INTO v_child;
  RETURN jsonb_build_object('existed', false, 'child', jsonb_build_object(
    'id', v_child.id, 'name', v_child.name, 'isTest', v_child.is_test, 'totalPoints', 0
  ));
END;
$$;

CREATE OR REPLACE FUNCTION public.record_points(
  p_child_id text,
  p_activity_id text,
  p_delta numeric,
  p_note text DEFAULT NULL,
  p_idem_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_uid text := auth.uid();
  v_role text;
  v_operator text;
  v_existing public.md_records%ROWTYPE;
  v_total numeric;
  v_id text;
BEGIN
  SELECT role, COALESCE(NULLIF(name, ''), uid) INTO v_role, v_operator
  FROM public.md_profiles WHERE uid = v_uid;
  IF v_role NOT IN ('volunteer', 'admin') THEN
    RAISE EXCEPTION '账号尚未激活';
  END IF;
  IF p_delta IS NULL OR p_delta = 0 OR abs(p_delta) > 10000 THEN
    RAISE EXCEPTION '积分必须为非零且绝对值不超过 10000';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.md_children WHERE id = p_child_id AND active = true) THEN
    RAISE EXCEPTION '儿童不存在或已停用';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.md_activities WHERE id = p_activity_id) THEN
    RAISE EXCEPTION '活动不存在';
  END IF;
  IF p_idem_key IS NOT NULL AND length(btrim(p_idem_key)) > 0 THEN
    SELECT * INTO v_existing FROM public.md_records WHERE idem_key = p_idem_key;
    IF FOUND THEN
      SELECT COALESCE(SUM(delta), 0) INTO v_total FROM public.md_records WHERE child_id = v_existing.child_id;
      RETURN jsonb_build_object('duplicate', true, 'recordId', v_existing.id, 'totalPoints', v_total);
    END IF;
  END IF;
  v_id := gen_random_uuid()::text;
  INSERT INTO public.md_records(id, child_id, activity_id, delta, note, operator_uid, operator_name, idem_key)
  VALUES (v_id, p_child_id, p_activity_id, round(p_delta, 2), NULLIF(btrim(COALESCE(p_note, '')), ''), v_uid, v_operator,
          NULLIF(btrim(COALESCE(p_idem_key, '')), ''));
  SELECT COALESCE(SUM(delta), 0) INTO v_total FROM public.md_records WHERE child_id = p_child_id;
  RETURN jsonb_build_object('duplicate', false, 'recordId', v_id, 'totalPoints', v_total);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_list_users()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_uid text := auth.uid();
  v_role text;
BEGIN
  SELECT role INTO v_role FROM public.md_profiles WHERE uid = v_uid;
  IF v_role IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION '只有管理员可以查看用户';
  END IF;
  RETURN jsonb_build_object('users', COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'uid', u.sub,
      'name', COALESCE(NULLIF(p.name, ''), NULLIF(u.name, ''), u.username),
      'username', u.username,
      'role', COALESCE(p.role, 'pending'),
      'isStudent', COALESCE(p.is_student, false)
    ) ORDER BY u.created_at)
    FROM auth.users u
    LEFT JOIN public.md_profiles p ON p.uid = u.sub
  ), '[]'::jsonb));
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_role(p_target_uid text, p_role text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_uid text := auth.uid();
  v_role text;
  v_name text;
BEGIN
  SELECT role INTO v_role FROM public.md_profiles WHERE uid = v_uid;
  IF v_role IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION '只有管理员可以修改角色';
  END IF;
  IF p_role NOT IN ('volunteer', 'admin') THEN
    RAISE EXCEPTION '角色无效';
  END IF;
  SELECT COALESCE(NULLIF(name, ''), username) INTO v_name FROM auth.users WHERE sub = p_target_uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION '用户不存在';
  END IF;
  INSERT INTO public.md_profiles(uid, name, role)
  VALUES (p_target_uid, v_name, p_role)
  ON CONFLICT (uid) DO UPDATE SET role = EXCLUDED.role, name = EXCLUDED.name, updated_at = now();
  RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.list_records(p_child_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_uid text := auth.uid();
  v_role text;
BEGIN
  SELECT role INTO v_role FROM public.md_profiles WHERE uid = v_uid;
  IF v_role NOT IN ('volunteer', 'admin') THEN
    RAISE EXCEPTION '账号尚未激活';
  END IF;
  RETURN jsonb_build_object('records', COALESCE((
    SELECT jsonb_agg(row_to_json(s) ORDER BY s.created_at DESC)
    FROM (
      SELECT r.id, r.delta, r.note, r.operator_name, r.created_at, a.name AS activity_name
      FROM public.md_records r
      JOIN public.md_activities a ON a.id = r.activity_id
      WHERE r.child_id = p_child_id
      ORDER BY r.created_at DESC
      LIMIT 50
    ) s
  ), '[]'::jsonb));
END;
$$;

CREATE OR REPLACE FUNCTION public.retract_record(p_record_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_temp
AS $$
DECLARE
  v_uid text := auth.uid();
  v_role text;
BEGIN
  SELECT role INTO v_role FROM public.md_profiles WHERE uid = v_uid;
  IF v_role IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION '只有管理员可以撤销记录';
  END IF;
  DELETE FROM public.md_records WHERE id = p_record_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION '记录不存在';
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.register_profile(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.create_activity(text, date, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.search_children(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.add_child(text, boolean) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.record_points(text, text, numeric, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.admin_list_users() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.admin_set_role(text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.list_records(text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.retract_record(text) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.register_profile(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_activity(text, date, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.search_children(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_child(text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_points(text, text, numeric, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_users() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_role(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_records(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.retract_record(text) TO authenticated;
