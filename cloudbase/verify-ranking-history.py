from pathlib import Path
import json,subprocess
raw=json.loads(Path('v2/data/cloudbase-public.json').read_text())
def lit(v):return "'"+str(v).replace("'","''")+"'"
def vals(rows,keys):return ','.join('('+','.join(lit(r[k]) for k in keys)+')' for r in rows)
children=vals(raw['children'],['childId','legacyId'])
activities=vals(raw['activities'],['activityId','legacyId'])
records=','.join('('+','.join([lit(r[k]) for k in ['recordId','legacyId','childId','activityId']]+[str(float(r['delta']))])+')' for r in raw['records'])
sql=f"""
WITH expected_children(id,legacy_id) AS (VALUES {children}),
expected_activities(id,legacy_id) AS (VALUES {activities}),
expected_records(id,legacy_id,child_id,activity_id,delta) AS (VALUES {records}),
matched_children AS (SELECT e.id FROM expected_children e JOIN public.md_children c ON c.id=e.id OR c.legacy_id=e.legacy_id),
matched_activities AS (SELECT e.id FROM expected_activities e JOIN public.md_activities a ON a.id=e.id OR a.legacy_id=e.legacy_id),
matched_records AS (
 SELECT e.id,r.delta AS actual_delta,e.delta AS expected_delta,r.child_id=e.child_id AS child_matches,r.activity_id=e.activity_id AS activity_matches
 FROM expected_records e JOIN public.md_records r ON r.id=e.id OR r.legacy_id=e.legacy_id
),
visible_history AS (
 SELECT e.id, p.delta FROM expected_records e JOIN public.md_public_records p
 ON p."recordId"=e.id OR p."legacyId"=e.legacy_id
)
SELECT jsonb_build_object(
 'historical_expected_children',(SELECT count(*) FROM expected_children),
 'historical_matched_children',(SELECT count(DISTINCT id) FROM matched_children),
 'historical_expected_activities',(SELECT count(*) FROM expected_activities),
 'historical_matched_activities',(SELECT count(DISTINCT id) FROM matched_activities),
 'historical_expected_records',(SELECT count(*) FROM expected_records),
 'historical_matched_records',(SELECT count(DISTINCT id) FROM matched_records),
 'historical_exact_records',(SELECT count(DISTINCT id) FROM matched_records WHERE actual_delta=expected_delta AND child_matches AND activity_matches),
 'historical_visible_records',(SELECT count(DISTINCT id) FROM visible_history),
 'historical_expected_points',(SELECT COALESCE(sum(delta),0) FROM expected_records),
 'historical_matched_points',(SELECT COALESCE(sum(actual_delta),0) FROM matched_records),
 'historical_visible_points',(SELECT COALESCE(sum(delta),0) FROM visible_history),
 'production_visible_children',(SELECT count(*) FROM public.md_public_children),
 'production_visible_activities',(SELECT count(*) FROM public.md_public_activities),
 'production_visible_records',(SELECT count(*) FROM public.md_public_records),
 'production_visible_points',(SELECT COALESCE(sum(delta),0) FROM public.md_public_records)
) AS payload;
"""
assert sql.strip().startswith('WITH') and all(w not in sql.upper() for w in ['INSERT INTO','UPDATE ','DELETE FROM','DROP TABLE','ALTER TABLE'])
r=subprocess.run(['node_modules/.bin/tcb','db','execute','--sql',sql,'--json'],capture_output=True,text=True)
if r.returncode:raise SystemExit(f'Read-only query failed status {r.returncode}; no row data printed')
rows=json.loads(r.stdout)['data']['Rows']
payload=json.loads(json.loads(rows[0])[0])
print(json.dumps(payload,ensure_ascii=False,sort_keys=True))
if payload['historical_expected_records'] != payload['historical_exact_records'] or payload['historical_expected_records'] != payload['historical_visible_records']:
 print('Historical source differs; no writes were attempted')
