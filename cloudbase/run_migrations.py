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
        TCB + ["db", "execute", "--sql", statement],
        text=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    if result.returncode:
        print(result.stdout, file=sys.stderr)
        print(result.stderr, file=sys.stderr)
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
    for path in sorted(MIGRATIONS.glob("*.sql")):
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
