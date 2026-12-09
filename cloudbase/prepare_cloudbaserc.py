#!/usr/bin/env python3
"""Generate the ignored runtime CloudBase config from CI environment variables."""
from __future__ import annotations

import json
import os
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent
OUTPUT = ROOT / "cloudbaserc.local.json"


def main() -> int:
    env_id = os.environ.get("TCB_ENV_ID", "meidewangzhan-d9gwzs9s17998d080")
    publishable_key = os.environ.get("CLOUDBASE_PUBLISHABLE_KEY", "")
    if not publishable_key:
        print("CLOUDBASE_PUBLISHABLE_KEY is required", file=sys.stderr)
        return 1
    config = {
        "$schema": "https://static.cloudbase.net/cli/cloudbaserc.schema.json",
        "envId": env_id,
        "region": os.environ.get("TCB_REGION", "ap-shanghai"),
        "functionRoot": "functions",
        "functions": [{
            "name": "public-api",
            "timeout": 15,
            "memorySize": 256,
            "runtime": "Nodejs20.19",
            "handler": "index.main",
            "envVariables": {
                "CLOUDBASE_ENV_ID": env_id,
                "CLOUDBASE_PUBLISHABLE_KEY": publishable_key,
            },
        }],
    }
    OUTPUT.write_text(json.dumps(config, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Generated {OUTPUT} (credentials omitted)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
