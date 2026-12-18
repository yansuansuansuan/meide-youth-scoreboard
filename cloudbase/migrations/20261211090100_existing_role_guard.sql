-- Reject unprofiled authenticated accounts as well as pending accounts.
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
  IF v_role IS NULL OR v_role NOT IN ('volunteer', 'admin') THEN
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
  IF v_role IS NULL OR v_role NOT IN ('volunteer', 'admin') THEN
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
  IF v_role IS NULL OR v_role NOT IN ('volunteer', 'admin') THEN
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
  IF v_role IS NULL OR v_role NOT IN ('volunteer', 'admin') THEN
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
