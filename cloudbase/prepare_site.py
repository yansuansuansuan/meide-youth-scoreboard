#!/usr/bin/env python3
"""Build the public static-site bundle without changing the source tree."""
from __future__ import annotations

import os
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
    "public-ui.css",
    "home-card-fix.css",
    "total-head-fix.js",
    "cloud-data.js",
    "admin-live.html",
    "admin-live.js",
    "admin.html",
    "admin.js",
    "admin.css",
    "supabase-config.js",
]
DIRS = ["assets", "data"]


def main() -> int:
    publishable_key = os.environ.get("CLOUDBASE_PUBLISHABLE_KEY", "")
    if not publishable_key:
        print("CLOUDBASE_PUBLISHABLE_KEY is required", file=sys.stderr)
        return 1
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
        config_path = BUILD / "admin" / "config.js"
        config = config_path.read_text(encoding="utf-8")
        if "__CLOUDBASE_PUBLISHABLE_KEY__" not in config:
            raise RuntimeError("Admin config placeholder is missing")
        config_path.write_text(config.replace("__CLOUDBASE_PUBLISHABLE_KEY__", publishable_key), encoding="utf-8")
        copied += sum(1 for path in (BUILD / "admin").rglob("*") if path.is_file())
    member_source = ROOT / 'cloudbase' / 'member'
    if member_source.is_dir():
        from build_member import build
        sms = os.environ.get("MEIDE_PHONE_OTP_ENABLED") == "1"
        landing = BUILD / "index.html"
        html = landing.read_text(encoding="utf-8")
        if html.count('data-enrollment="staff"') != 1:
            raise RuntimeError("Missing public enrollment mode")
        if sms:
            landing.write_text(html.replace('data-enrollment="staff"', 'data-enrollment="sms"'), encoding="utf-8")
        for folder, portal in (('member', 'family'), ('member-admin', 'staff'), ('volunteer', 'volunteer')):
            entry = BUILD / folder / 'index.html'
            build(entry, portal=portal)
            rendered = entry.read_text(encoding='utf-8')
            if f'const FAMILY_SMS_ENABLED = {str(sms).lower()};' not in rendered:
                raise RuntimeError(f'Inconsistent enrollment mode: {folder}')
            if 'const DEMO = false;' not in rendered or f'const PORTAL = "{portal}";' not in rendered:
                raise RuntimeError(f'Invalid production portal mode: {folder}')
            if any(marker in rendered for marker in ('id="demoRole"', 'id="demoReset"', 'const DEMO = true;', '/preview-api.js', 'preview-parent', '虚构资料，不连接正式系统')):
                raise RuntimeError(f'Demo controls leaked into production: {folder}')
            copied += sum(1 for path in (BUILD / folder).rglob('*') if path.is_file())
    print(BUILD)
    print(f"Prepared {copied} public files in {BUILD}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
