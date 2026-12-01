#!/usr/bin/env python3
"""공개 도메인 초상 PNG를 우리 무장코드에 연결하고 assets 로 복사한다.

입력 (tools/fetch_open_portraits.py 로 먼저 내려받는다)
  tools/tmp_assets/portraits_src/png/*.png
  tools/tmp_assets/portraits_src/portraits.toml   # '# 한글이름 한자이름' 주석과 stand_in 표시

규칙
  - 원본 프로젝트가 '다른 사람 그림을 대신 쓴 것(stand_in = true)'으로 표시한 초상은 가져오지 않는다.
    (잘못된 인물의 얼굴이 붙는 것을 막기 위해서)
  - 연결 대상은 generals_history_bio.json 에 연결된 무장이며, 한글 이름이 일치해야 한다.
  - 한자명이 다르면(이체자 제외) 경고만 남기고 건너뛴다.

출력
  assets/resources/textures/portraits/portrait_<무장코드>.png
  assets/resources/data/assets_manifest.json 의 images 에 portrait.general.<무장코드> 항목 추가(재실행 안전)
"""

from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
from pathlib import Path

from data_paths import ASSETS_DATA, HISTORY_BIO_NAME, ROOT

SRC_DIR = ROOT / "tools" / "tmp_assets" / "portraits_src"
DEST_DIR = ROOT / "assets" / "resources" / "textures" / "portraits"
MANIFEST_PATH = ASSETS_DATA / "assets_manifest.json"
MANIFEST_ID_PREFIX = "portrait.general."
UNKNOWN_SOURCE_NAME = "_unknown.png"
UNKNOWN_DEST_NAME = "portrait_unknown.png"
UNKNOWN_MANIFEST_ID = "portrait.unknown"
BLOCK_PATTERN = re.compile(r"^\[portraits\.(?P<key>[A-Za-z0-9_]+)\]\s*#\s*(?P<ko>\S+)\s+(?P<hanja>\S+)")


def parse_portrait_table(path: Path) -> list[dict]:
    """portraits.toml 을 줄 단위로 읽어 {key, ko, hanja, stand_in} 목록을 만든다."""
    entries: list[dict] = []
    current: dict | None = None
    for line in path.read_text(encoding="utf-8").splitlines():
        match = BLOCK_PATTERN.match(line)
        if match:
            current = {"key": match["key"], "ko": match["ko"], "hanja": match["hanja"], "stand_in": False}
            entries.append(current)
            continue
        if line.startswith("[") and not line.startswith("[portraits."):
            current = None
        elif current is not None and re.match(r"^stand_in\s*=\s*true", line):
            current["stand_in"] = True
    return entries


def normalize_hanja(text: str) -> str:
    """이체자 차이(예: 淩/凌)를 줄이기 위한 단순 비교용 정규화."""
    variants = {"淩": "凌", "羣": "群", "禕": "祎"}
    return "".join(variants.get(ch, ch) for ch in text)


def import_unknown_fallback(png_dir: Path, images: list[dict], known_ids: set[str]) -> int:
    """원본 프로젝트의 '초상 없음' 이미지(_unknown.png)를 폴백으로 가져온다. 새로 추가한 매니페스트 수를 반환."""
    source = png_dir / UNKNOWN_SOURCE_NAME
    if not source.exists():
        print(f"  경고: 폴백 이미지 없음 ({UNKNOWN_SOURCE_NAME})")
        return 0
    shutil.copy2(source, DEST_DIR / UNKNOWN_DEST_NAME)
    if UNKNOWN_MANIFEST_ID in known_ids:
        return 0
    images.append(
        {
            "id": UNKNOWN_MANIFEST_ID,
            "path": f"textures/portraits/{UNKNOWN_DEST_NAME}",
            "description": "초상 폴백 (공개 도메인 eiketsuden-reloaded _unknown.png)",
            "status": "ready",
        }
    )
    return 1


def load_manifest() -> dict:
    return json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="공개 도메인 초상을 무장코드에 연결해 assets 로 복사")
    parser.add_argument("--dry-run", action="store_true", help="복사/매니페스트 수정 없이 결과만 출력")
    args = parser.parse_args(argv)

    bio_path = ASSETS_DATA / HISTORY_BIO_NAME
    table_path = SRC_DIR / "portraits.toml"
    png_dir = SRC_DIR / "png"
    for path in (bio_path, table_path, png_dir):
        if not path.exists():
            print(f"ERROR: 없음: {path} (fetch_open_portraits.py / build_history_bio.py 를 먼저 실행)")
            return 2

    bio = json.loads(bio_path.read_text(encoding="utf-8"))["bio"]
    by_name = {entry["이름"]: (code, entry) for code, entry in bio.items()}

    linked: dict[str, str] = {}
    skipped_stand_in: list[str] = []
    hanja_warnings: list[str] = []
    for item in parse_portrait_table(table_path):
        if item["ko"] not in by_name:
            continue
        code, entry = by_name[item["ko"]]
        if item["stand_in"]:
            skipped_stand_in.append(item["ko"])
            continue
        if normalize_hanja(item["hanja"]) != normalize_hanja(entry["한자명"]):
            hanja_warnings.append(f"{item['ko']}: 초상표 {item['hanja']} != 데이터 {entry['한자명']}")
            continue
        png = png_dir / f"{item['key']}.png"
        if not png.exists():
            hanja_warnings.append(f"{item['ko']}: PNG 없음 ({png.name})")
            continue
        linked[code] = item["key"]

    print(f"연결된 인물 {len(bio)}명 중 실제 초상 {len(linked)}명, 대역 제외 {len(skipped_stand_in)}명")
    if skipped_stand_in:
        print("  대역이라 제외:", ", ".join(skipped_stand_in))
    for warning in hanja_warnings:
        print("  경고:", warning)
    if args.dry_run:
        return 0

    DEST_DIR.mkdir(parents=True, exist_ok=True)
    manifest = load_manifest()
    images: list[dict] = manifest["images"]
    known_ids = {image["id"] for image in images}
    added = 0
    for code, key in sorted(linked.items(), key=lambda kv: int(kv[0])):
        shutil.copy2(png_dir / f"{key}.png", DEST_DIR / f"portrait_{code}.png")
        manifest_id = f"{MANIFEST_ID_PREFIX}{code}"
        if manifest_id in known_ids:
            continue
        images.append(
            {
                "id": manifest_id,
                "path": f"textures/portraits/portrait_{code}.png",
                "description": f"초상 {bio[code]['이름']} (공개 도메인 繡像 가공본)",
                "status": "ready",
            }
        )
        added += 1
    added += import_unknown_fallback(png_dir, images, known_ids)
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"OK: 복사 {len(linked)}개 -> {DEST_DIR.relative_to(ROOT)}, manifest 신규 {added}개")
    return 0


if __name__ == "__main__":
    sys.exit(main())
