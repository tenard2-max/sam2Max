#!/usr/bin/env python3
"""네 세계 팩의 글에 쓰인 한자까지 그리는 글꼴을 packs/sam2ex_core/fonts/ 에 만든다.

기본 팩 글꼴(Galmuri)은 기본 팩 글에 쓰인 한자만 채워져 있다. 엔진의 글꼴 공정
(engine/tools/assets/build_fonts.py: 빠진 한자를 Fusion Pixel Font 에서 옮겨 그림)을 그대로 쓰되,
필요한 한자를 기본 팩 + packs/ 아래 모든 팩의 글(.toml, .drama)에서 모은다.
글꼴은 가장 가까운 층의 것이 쓰이므로 공통 층(sam2ex_core)에 두면 네 세계 팩이 함께 쓴다.

순서: python tools/build_packs.py  →  python tools/build_pack_fonts.py
준비: pip install fonttools brotli,  python engine/tools/assets/fetch.py galmuri fusion_pixel_12 fusion_pixel_10
"""

from __future__ import annotations

import io
import json
import sys
from pathlib import Path

from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "engine" / "tools" / "assets"))

from assetlib import PACK_DIR, Sources, write_text  # noqa: E402
from build_fonts import FONTS, FontJob, _fusion_licences, merge, pack_hanja  # noqa: E402


def packs_hanja(packs_dir: Path) -> set[str]:
    chars: set[str] = set()
    for pack in sorted(p for p in packs_dir.iterdir() if (p / "pack.toml").is_file()):
        chars |= pack_hanja(pack)
    return chars


def unavailable_hanja(base_bytes: bytes, donor_bytes: bytes, job: FontJob, needed: set[str]) -> set[str]:
    """기본 글꼴에도, 옮겨 올 글꼴에도 없고 합성 규칙도 없는 한자."""
    base_cmap = TTFont(io.BytesIO(base_bytes)).getBestCmap()
    donor_cmap = TTFont(io.BytesIO(donor_bytes)).getBestCmap()
    return {
        c for c in needed if ord(c) not in base_cmap and ord(c) not in donor_cmap and c not in job.composed
    }


def main() -> int:
    config = json.loads((ROOT / "tools" / "packs_config.json").read_text(encoding="utf-8"))
    packs_dir = ROOT / config["packs_dir"]
    out_dir = packs_dir / config["core_pack"]["id"]
    needed = pack_hanja(PACK_DIR) | packs_hanja(packs_dir)

    src = Sources()
    # 모든 글꼴을 먼저 합친 뒤에 쓴다: 실패하면 기존 파일은 그대로 남는다.
    merged = []
    for job in FONTS:
        base_bytes = src.member("galmuri", job.member)
        donor_bytes = src.member(job.fusion, job.fusion_member)
        unavailable = unavailable_hanja(base_bytes, donor_bytes, job, needed)
        if unavailable:
            print(f"경고: {job.out} 에는 {''.join(sorted(unavailable))} 를 그릴 글리프가 없어 빈칸으로 남는다")
        merged.append((job, merge(base_bytes, donor_bytes, job, needed - unavailable)))
    for job, result in merged:
        path = out_dir / job.out
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(result.data)
        print(f"{path.relative_to(ROOT).as_posix()}: 한자 {len(result.copied)}자 추가, {len(result.composed)}자 합성")
    galmuri_licence = src.member("galmuri", "LICENSE.txt").decode("utf-8").replace("\r\n", "\n")
    write_text(out_dir / "fonts" / "OFL.txt", galmuri_licence)
    write_text(out_dir / "fonts" / "OFL-FusionPixel.txt", _fusion_licences(src))
    print(f"필요한 한자 {len(needed)}자")
    return 0


if __name__ == "__main__":
    sys.exit(main())
