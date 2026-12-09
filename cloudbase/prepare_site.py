#!/usr/bin/env python3
"""Build the public static-site bundle without changing the source tree."""
from __future__ import annotations

import pathlib
import shutil
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
BUILD = ROOT / "cloudbase" / ".site-build"

FILES = [
    "index.html",
    "app.js",
    "styles.css",
    "responsive-media.css",
    "home-card-fix.css",
    "total-head-fix.js",
    "cloud-data.js",
    "admin-live.html",
    "admin-live.js",
    "admin.html",
    "admin.js",
    "admin.css",
    "supabase-config.js",
    "scoreboard-preview.html",
]
DIRS = ["assets", "data"]


def main() -> int:
    if BUILD.exists():
        shutil.rmtree(BUILD)
    BUILD.mkdir(parents=True)
    copied = 0
    for name in FILES:
        source = ROOT / name
        if source.is_file():
            shutil.copy2(source, BUILD / name)
            copied += 1
    for name in DIRS:
        source = ROOT / name
        if source.is_dir():
            shutil.copytree(source, BUILD / name)
            copied += sum(1 for path in (BUILD / name).rglob("*") if path.is_file())
    admin_source = ROOT / "cloudbase" / "admin"
    if admin_source.is_dir():
        shutil.copytree(admin_source, BUILD / "admin")
        copied += sum(1 for path in (BUILD / "admin").rglob("*") if path.is_file())
    print(BUILD)
    print(f"Prepared {copied} public files in {BUILD}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
