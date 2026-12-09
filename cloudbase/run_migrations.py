#!/usr/bin/env python3
"""Apply versioned CloudBase PostgreSQL migrations exactly once when possible."""
from __future__ import annotations

import hashlib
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
        output = execute("SELECT checksum FROM public.cloudbase_schema_migrations WHERE version = " + sql(version) + ";")
        if checksum in output:
            print(f"Skip applied migration: {version}")
            continue
        if version in output and output.strip():
            raise RuntimeError(f"Applied migration changed: {version}")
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
