#!/usr/bin/env python3
"""Compare CloudBase database/public API data before and after deployment."""
from __future__ import annotations

import argparse
import json
import os
import pathlib
import shlex
import subprocess
import urllib.request

TCB = shlex.split(os.environ.get("TCB_COMMAND", "tcb"))
ENV_ID = os.environ.get("TCB_ENV_ID", "meidewangzhan-d9gwzs9s17998d080")
API_BASE = os.environ.get(
    "TCB_PUBLIC_API",
    f"https://{ENV_ID}-1524367078.ap-shanghai.app.tcloudbase.com/public-api",
)


def get_json(url: str) -> dict:
    with urllib.request.urlopen(url, timeout=30) as response:
        return json.loads(response.read())


def database_snapshot() -> dict:
    statement = """
        SELECT jsonb_build_object(
          'public', jsonb_build_object(
            'children', (SELECT count(*) FROM public.md_public_children),
            'activities', (SELECT count(*) FROM public.md_public_activities),
            'records', (SELECT count(*) FROM public.md_public_records),
            'totalPoints', (SELECT COALESCE(sum(delta), 0) FROM public.md_public_records),
            'zeroRecords', (SELECT count(*) FROM public.md_public_records WHERE delta = 0)
          ),
          'formal', jsonb_build_object(
            'children', (SELECT count(*) FROM public.md_children),
            'activities', (SELECT count(*) FROM public.md_activities),
            'records', (SELECT count(*) FROM public.md_records)
          )
        ) AS payload;
    """
    result = subprocess.run(
        TCB + ["db", "execute", "--sql", statement, "--json"],
        text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
    )
    if result.returncode:
        raise RuntimeError(result.stdout + result.stderr)
    rows = json.loads(result.stdout)["data"]["Rows"]
    if not rows:
        raise RuntimeError("Database snapshot query returned no row")
    return json.loads(json.loads(rows[0])[0])


def api_snapshot() -> dict:
    overview = get_json(API_BASE)
    records = []
    page = 1
    while True:
        payload = get_json(f"{API_BASE}/records?page={page}&pageSize=1000")
        batch = payload.get("data", [])
        records.extend(batch)
        if len(batch) < 1000:
            break
        page += 1
    public = {
        "children": int(overview["totals"]["children"]),
        "activities": int(overview["totals"]["activities"]),
        "records": int(overview["totals"]["records"]),
        "totalPoints": round(sum(float(row["delta"]) for row in records), 2),
        "zeroRecords": sum(1 for row in records if float(row["delta"]) == 0),
    }
    return {"public": public}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=pathlib.Path)
    parser.add_argument("--compare", type=pathlib.Path)
    args = parser.parse_args()
    database = database_snapshot()
    api = api_snapshot()
    if database["public"] != api["public"]:
        raise RuntimeError(f"Database/API mismatch: database={database['public']} api={api['public']}")
    snapshot = {"database": database, "api": api}
    if args.output:
        args.output.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if args.compare:
        before = json.loads(args.compare.read_text(encoding="utf-8"))
        if before != snapshot:
            raise RuntimeError(f"Data changed during deployment: before={before} after={snapshot}")
    print(json.dumps(snapshot, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
