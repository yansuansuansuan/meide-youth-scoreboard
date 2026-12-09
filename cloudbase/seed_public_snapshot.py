#!/usr/bin/env python3
"""Generate an idempotent SQL seed from the reviewed public CloudBase snapshot.

This script never contacts CloudBase and never writes credentials. It only reads
data/cloudbase-public.json and prints SQL to stdout.
"""
from __future__ import annotations

import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
SOURCE = ROOT / "data" / "cloudbase-public.json"


def sql_literal(value: object) -> str:
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "TRUE" if value else "FALSE"
    if isinstance(value, (int, float)):
        return str(value)
    return "'" + str(value).replace("'", "''") + "'"


def main() -> int:
    payload = json.loads(SOURCE.read_text(encoding="utf-8"))
    children = payload.get("children")
    activities = payload.get("activities")
    records = payload.get("records")
    if not all(isinstance(rows, list) for rows in (children, activities, records)):
        raise SystemExit("Snapshot must contain children, activities and records arrays")
    totals = payload.get("totals", {})
    for key, rows in (("children", children), ("activities", activities), ("records", records)):
        if key in totals and int(totals[key]) != len(rows):
            raise SystemExit(f"Snapshot total mismatch for {key}: {totals[key]} != {len(rows)}")

    child_ids = {str(row.get("childId") or row.get("id")) for row in children}
    activity_ids = {str(row.get("activityId") or row.get("id")) for row in activities}
    if "" in child_ids or "" in activity_ids:
        raise SystemExit("Snapshot contains missing child/activity identifiers")
    for row in records:
        if str(row.get("childId")) not in child_ids:
            raise SystemExit(f"Record references unknown child: {row.get('recordId')}")
        if str(row.get("activityId")) not in activity_ids:
            raise SystemExit(f"Record references unknown activity: {row.get('recordId')}")

    snapshot_ms = int(payload.get("lastUpdatedAt") or 0)
    snapshot_time = f"to_timestamp({snapshot_ms} / 1000.0)" if snapshot_ms > 0 else "now()"
    out: list[str] = [
        "-- Generated from data/cloudbase-public.json by cloudbase/seed_public_snapshot.py",
        "-- Idempotent: safe to re-run without duplicating the reviewed snapshot.",
        "-- Historical participation records may legitimately contain zero points.",
        "ALTER TABLE public.md_records DROP CONSTRAINT IF EXISTS md_records_delta_check;",
        "ALTER TABLE public.md_records ADD CONSTRAINT md_records_delta_check CHECK (delta BETWEEN -10000 AND 10000);",
        "",
    ]
    for row in children:
        internal_id = row.get("childId") or row.get("id")
        legacy_id = row.get("legacyId") or internal_id
        out.append(
            "INSERT INTO public.md_children(id, legacy_id, name, is_test, active, created_at) VALUES ("
            + ", ".join([
                sql_literal(internal_id), sql_literal(legacy_id), sql_literal(row["name"]),
                "FALSE", "TRUE", snapshot_time,
            ])
            + ") ON CONFLICT (id) DO UPDATE SET legacy_id=EXCLUDED.legacy_id, "
              "name=EXCLUDED.name, is_test=EXCLUDED.is_test, active=EXCLUDED.active;"
        )
    out.append("")
    for row in activities:
        internal_id = row.get("activityId") or row.get("id")
        legacy_id = row.get("legacyId") or internal_id
        status = row.get("status") or "ongoing"
        if status not in ("upcoming", "ongoing", "finished"):
            status = "ongoing"
        out.append(
            "INSERT INTO public.md_activities(id, legacy_id, name, date, location, status, created_at) VALUES ("
            + ", ".join([
                sql_literal(internal_id), sql_literal(legacy_id), sql_literal(row["name"]),
                sql_literal(row["date"]), "NULL", sql_literal(status), snapshot_time,
            ])
            + ") ON CONFLICT (id) DO UPDATE SET legacy_id=EXCLUDED.legacy_id, "
              "name=EXCLUDED.name, date=EXCLUDED.date, status=EXCLUDED.status;"
        )
    out.append("")
    for row in records:
        record_id = row.get("recordId") or row.get("id")
        legacy_id = row.get("legacyId") or record_id
        created_value = row.get("createdAt")
        if isinstance(created_value, (int, float)) or (isinstance(created_value, str) and created_value.isdigit()):
            created_ms = int(created_value)
            created_time = f"to_timestamp({created_ms} / 1000.0)" if created_ms > 0 else snapshot_time
        elif created_value:
            # The reviewed snapshot also contains ISO-8601 timestamptz strings.
            created_time = sql_literal(str(created_value)) + "::timestamptz"
        else:
            created_time = snapshot_time
        out.append(
            "INSERT INTO public.md_records(id, legacy_id, child_id, activity_id, delta, note, "
            "operator_uid, operator_name, idem_key, created_at) VALUES ("
            + ", ".join([
                sql_literal(record_id), sql_literal(legacy_id), sql_literal(row["childId"]),
                sql_literal(row["activityId"]), sql_literal(row["delta"]), sql_literal("历史数据迁移"),
                "NULL", sql_literal("历史数据迁移"), sql_literal("seed:" + str(record_id)), created_time,
            ])
            + ") ON CONFLICT (id) DO UPDATE SET legacy_id=EXCLUDED.legacy_id, "
              "child_id=EXCLUDED.child_id, activity_id=EXCLUDED.activity_id, delta=EXCLUDED.delta, "
              "created_at=EXCLUDED.created_at;"
        )
    out.append("")
    sys.stdout.write("\n".join(out))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
