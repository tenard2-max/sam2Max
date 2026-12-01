#!/usr/bin/env python3
"""Copy authoring data JSON into assets/resources/data for Cocos.

Source search (never copies from assets → assets):
  1) repository root (if present)
  2) 개발요건서/

Fails with non-zero exit if any required source is missing.
"""

from __future__ import annotations

import argparse
import shutil
import sys
from pathlib import Path

from data_paths import (
    ASSETS_DATA,
    ASSETS_SCENARIOS,
    CITIES_NAME,
    GENERALS_NAME,
    HISTORY_BIO_NAME,
    SUBSTITUTE_BIO_NAME,
    ROOT,
    SCENARIO_NAMES,
    copy_dest,
    resolve_copy_source,
)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Copy Sam2Ex data JSON into assets/")
    parser.parse_args(argv)

    ASSETS_DATA.mkdir(parents=True, exist_ok=True)
    ASSETS_SCENARIOS.mkdir(parents=True, exist_ok=True)

    jobs: list[tuple[str, bool]] = [
        (GENERALS_NAME, False),
        (CITIES_NAME, False),
        *[(name, True) for name in SCENARIO_NAMES],
    ]

    missing: list[str] = []
    copied = 0
    for name, is_scenario in jobs:
        src = resolve_copy_source(name, is_scenario=is_scenario)
        dst = copy_dest(name, is_scenario=is_scenario)
        if src is None:
            missing.append(name)
            print(f"MISSING source: {name} (looked in root / 개발요건서)")
            continue
        shutil.copy2(src, dst)
        copied += 1
        print(f"Copied {src.relative_to(ROOT)} -> {dst.relative_to(ROOT)}")

    # 선택 파일: 없으면 건너뛴다 (필수 파일이 아니므로 실패로 취급하지 않음)
    for optional_name in (HISTORY_BIO_NAME, SUBSTITUTE_BIO_NAME):
        optional_src = resolve_copy_source(optional_name, is_scenario=False)
        if optional_src is None:
            continue
        optional_dst = copy_dest(optional_name, is_scenario=False)
        shutil.copy2(optional_src, optional_dst)
        copied += 1
        print(f"Copied {optional_src.relative_to(ROOT)} -> {optional_dst.relative_to(ROOT)}")

    if missing:
        print("---")
        print(f"ERROR: {len(missing)} source file(s) missing: {', '.join(missing)}")
        print("Refusing to silently skip — fix originals then re-run.")
        return 1

    print(f"OK: copied {copied} file(s)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
