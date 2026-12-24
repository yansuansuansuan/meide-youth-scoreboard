-- Store the shared objective/content in the existing event summary, not in each child's report.
CREATE OR REPLACE FUNCTION public.mdx_save_event_report_context(p_event uuid,p_expected text,p_purpose text,p_content text) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
DECLARE u text:=auth.uid(); combined text;
BEGIN
 IF NULLIF(u,'') IS NULL OR (public.member_context()->>'staff')::boolean IS NOT TRUE THEN
   RAISE EXCEPTION '没有活动管理权限' USING ERRCODE='42501';
 END IF;
 IF p_event IS NULL OR p_expected IS NULL OR NULLIF(btrim(p_purpose),'') IS NULL OR NULLIF(btrim(p_content),'') IS NULL
    OR length(btrim(p_purpose))>450 OR length(btrim(p_content))>450 THEN RAISE EXCEPTION '请填写活动目的与内容，每项不超过450字'; END IF;
 combined:='活动目的：'||btrim(p_purpose)||E'\n活动内容：'||btrim(p_content);
 UPDATE public.mdx_events SET summary=combined WHERE id=p_event AND summary=p_expected;
 IF NOT FOUND THEN RAISE EXCEPTION '活动已变化，请刷新后重新填写'; END IF;
 RETURN jsonb_build_object('ok',true);
END $$;
REVOKE ALL ON FUNCTION public.mdx_save_event_report_context(uuid,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.mdx_save_event_report_context(uuid,text,text,text) TO authenticated;
