#!/usr/bin/env python3
"""eiketsuden-reloaded 의 초상 PNG와 매핑표를 tools/tmp_assets/portraits_src/ 로 내려받는다.

출처: https://github.com/jeiel85/eiketsuden-reloaded
  - data/base/gfx/portraits/*.png : 『增像全圖三國演義』 繡像 등 공개 도메인 원본을 가공한 초상
  - tools/assets/portraits.toml   : 초상 키 ↔ 인물, 대역(stand_in) 여부
  - CREDITS.md                    : 출처·라이선스 (함께 보관)

이미 받은 파일은 건너뛴다. 네트워크가 필요하다.
"""

from __future__ import annotations

import json
import sys
import urllib.request
from pathlib import Path

from data_paths import ROOT

REPO = "jeiel85/eiketsuden-reloaded"
BRANCH = "main"
RAW = f"https://raw.githubusercontent.com/{REPO}/{BRANCH}"
OUT_DIR = ROOT / "tools" / "tmp_assets" / "portraits_src"
SINGLE_FILES = {
    "tools/assets/portraits.toml": "portraits.toml",
    "CREDITS.md": "CREDITS.md",
    "LICENSE": "eiketsuden_LICENSE.txt",
}


def fetch(url: str) -> bytes:
    with urllib.request.urlopen(url, timeout=60) as response:  # noqa: S310 - 고정 GitHub URL
        return response.read()


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    png_dir = OUT_DIR / "png"
    png_dir.mkdir(exist_ok=True)

    for remote, local in SINGLE_FILES.items():
        target = OUT_DIR / local
        if not target.exists():
            target.write_bytes(fetch(f"{RAW}/{remote}"))
            print(f"fetched {local}")

    tree = json.loads(fetch(f"https://api.github.com/repos/{REPO}/git/trees/{BRANCH}?recursive=1"))
    names = sorted(
        item["path"]
        for item in tree["tree"]
        if item["path"].startswith("data/base/gfx/portraits/") and item["path"].endswith(".png")
    )
    fetched = 0
    for remote in names:
        target = png_dir / Path(remote).name
        if target.exists():
            continue
        target.write_bytes(fetch(f"{RAW}/{remote}"))
        fetched += 1
    print(f"OK: portraits total={len(names)} newly fetched={fetched} -> {png_dir.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
