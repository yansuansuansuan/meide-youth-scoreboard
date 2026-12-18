#!/usr/bin/env python3
"""Apply versioned CloudBase PostgreSQL migrations exactly once when possible."""
from __future__ import annotations

import hashlib
import json
import os
import pathlib
import shlex
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent
MIGRATIONS = ROOT / "migrations"
TCB = shlex.split(os.environ.get("TCB_COMMAND", "tcb"))


def sql(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def execute(statement: str) -> str:
    result = subprocess.run(
        TCB + ["db", "execute", "--sql", statement, "--json"],
        text=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    if result.returncode:
        print(f"CloudBase CLI execution status={result.returncode}; sql_bytes={len(statement.encode('utf-8'))}; stdout_bytes={len(result.stdout)}; stderr_bytes={len(result.stderr)}", file=sys.stderr)
        # Report provider diagnostic metadata without printing rows or private SQL.
        try:
            payload = json.loads(result.stdout)
            error = payload.get("error") or payload.get("Error") or {}
            if isinstance(error, dict):
                for key in ("code", "Code", "requestId", "RequestId"):
                    value = error.get(key)
                    if isinstance(value, str) and len(value) < 140 and all(c.isalnum() or c in "._-" for c in value):
                        print(f"{key}={value}", file=sys.stderr)
                message = str(error.get("message") or error.get("Message") or "")
                # Only surface expected diagnostic categories, never arbitrary provider text.
                for category in ("permission denied", "syntax error", "timeout", "too long", "too large", "not supported", "multiple statements", "already exists", "does not exist", "Unexpected legacy migration baseline", "Legacy backup differs from production", "Historical data changed"):
                    if category.lower() in message.lower():
                        print(f"Provider diagnostic: {category}", file=sys.stderr)
        except (ValueError, TypeError, AttributeError):
            pass
        raise RuntimeError("CloudBase SQL execution failed")
    return result.stdout + result.stderr


def query_object(statement: str) -> dict | None:
    result = subprocess.run(
        TCB + ["db", "execute", "--sql", statement, "--json"],
        text=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    if result.returncode:
        print(result.stdout, file=sys.stderr)
        print(result.stderr, file=sys.stderr)
        raise RuntimeError("CloudBase SQL query failed")
    payload = json.loads(result.stdout)
    rows = payload.get("data", {}).get("Rows", [])
    if not rows:
        return None
    row = json.loads(rows[0])
    return json.loads(row[0])


def main() -> int:
    execute("""
        CREATE TABLE IF NOT EXISTS public.cloudbase_schema_migrations (
          version text PRIMARY KEY,
          checksum text NOT NULL,
          applied_at timestamptz NOT NULL DEFAULT now()
        );
    """)
    paths = sorted(MIGRATIONS.glob("*.sql"))
    members = [p for p in paths if p.name.startswith(("20261211", "20261216"))]
    if members:
        recorded = query_object("""
          SELECT jsonb_build_object(
            'total', count(*),
            'member', count(*) FILTER (WHERE version LIKE '20261211%' OR version LIKE '20261216%')
          ) FROM public.cloudbase_schema_migrations;
        """) or {}
        if recorded.get("member") == 0:
            if os.environ.get("MEIDE_APPROVED_CUTOVER") != "true":
                raise RuntimeError("Initial membership database migration requires explicit manual cutover approval; no membership data was changed")
            if int(recorded.get("total", -1)) != 2:
                raise RuntimeError("Unexpected legacy database baseline; do not proceed")
            from member_release_sql import transaction
            release = transaction(create_snapshot=True)
            encoded = release.encode("utf-8")
            # The provider CLI accepts SQL as one argument; reject before it can hit the kernel limit.
            if len(encoded) >= 126000:
                raise RuntimeError("Atomic release exceeds CLI input guard; use the approved CloudBase SQL console transaction")
            # Confirm that the provider can accept a multi-statement transaction before cutover.
            execute("BEGIN; SELECT 1; ROLLBACK;")
            execute(release)
            print("Initial membership migrations applied atomically with a verified private legacy snapshot")
        elif recorded.get("member") != len(members):
            raise RuntimeError("Membership migration history is incomplete; no per-file writes were attempted")
    for path in paths:
        version = path.stem
        content = path.read_text(encoding="utf-8")
        checksum = hashlib.sha256(content.encode("utf-8")).hexdigest()
        applied = query_object(
            "SELECT jsonb_build_object('version', version, 'checksum', checksum) AS payload "
            "FROM public.cloudbase_schema_migrations WHERE version = " + sql(version) + ";"
        )
        if applied:
            if applied["checksum"] != checksum:
                raise RuntimeError(f"Applied migration changed; refusing to re-run: {version}")
            print(f"Skip applied migration: {version}")
            continue
        if "seed" in path.name.lower():
            counts = query_object("""
                SELECT jsonb_build_object(
                  'children', (SELECT count(*) FROM public.md_children),
                  'activities', (SELECT count(*) FROM public.md_activities),
                  'records', (SELECT count(*) FROM public.md_records)
                ) AS payload;
            """) or {}
            if any(int(counts.get(key, 0)) > 0 for key in ("children", "activities", "records")):
                raise RuntimeError("Refusing to seed historical snapshot over existing business data")
        transaction = (
            "BEGIN;\n" + content + "\n"
            "INSERT INTO public.cloudbase_schema_migrations(version, checksum) VALUES ("
            + sql(version) + ", " + sql(checksum) + ");\nCOMMIT;"
        )
        execute(transaction)
        print(f"Applied migration: {version}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
