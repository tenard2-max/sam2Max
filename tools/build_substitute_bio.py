#!/usr/bin/env python3
"""인물 정보가 연결되지 않은 무장에게 '가장 비슷한 연결 인물'을 대체원으로 배정한다.

배경
  generals_history_bio.json 에는 외부 사료로 확인된 인물(기본 인물)만 있다.
  나머지 무장은 7능력치 벡터가 가장 비슷한 기본 인물을 대체원으로 삼아 한자명·생몰년·초상을
  '대체 정보'로 보여 준다. 실제 그 인물의 정보가 아니므로 항상 대체 표시가 따라붙어야 한다.

벡터(거리)
  distance = sqrt(sum(((a_i - b_i) / 999)^2 for 7능력치))
             + region_penalty * (지역 불일치) + gender_penalty * (성별 불일치)
  region_penalty 를 크게 잡아 '같은 지역을 먼저 찾고 없으면 전체'와 같은 효과를 낸다.

재사용 상한(cap)
  한 기본 인물이 너무 많은 무장을 대표하지 않도록 상한을 둔다. 모든 (무장, 기본 인물) 쌍을
  거리 오름차순으로 훑으며 상한이 남은 인물에게 배정하는 결정적(deterministic) 탐욕 방식이다.

초상
  대체원에게 실제 초상이 있으면 그 초상을 쓴다. 없으면 초상이 있는 기본 인물 중
  가장 가까운 인물(별도 상한)의 초상을 쓴다.

출력: 개발요건서/generals_bio_substitutes.json (copy_data_to_assets.py 가 assets 로 복사)
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from datetime import date
from pathlib import Path

from data_paths import ASSETS_DATA, HISTORY_BIO_NAME, REQ_DIR, ROOT, SUBSTITUTE_BIO_NAME, resolve_generals

STAT_KEYS = ("무력", "지력", "정치", "매력", "법술", "과학", "내공")
STAT_SCALE = 999.0
REGION_FIELDS = ("국적", "대륙", "출처", "소속")
PORTRAIT_ID_PREFIX = "portrait.general."
MANIFEST_PATH = ASSETS_DATA / "assets_manifest.json"


def region_of(general: dict) -> str:
    for field in REGION_FIELDS:
        value = general.get(field)
        if value:
            return str(value)
    return ""


def stat_vector(general: dict) -> list[float]:
    return [float(general[key]) / STAT_SCALE for key in STAT_KEYS]


def distance(target: dict, reference: dict, *, region_penalty: float, gender_penalty: float) -> float:
    base = math.sqrt(sum((a - b) ** 2 for a, b in zip(stat_vector(target), stat_vector(reference))))
    if region_of(target) != region_of(reference):
        base += region_penalty
    if target.get("성별") != reference.get("성별"):
        base += gender_penalty
    return base


def assign_with_cap(
    targets: list[dict],
    references: list[dict],
    *,
    cap: int,
    region_penalty: float,
    gender_penalty: float,
) -> dict[int, tuple[int, float]]:
    """{대상 무장코드: (기준 무장코드, 거리)}. 모든 쌍을 거리순으로 훑는 결정적 탐욕 배정."""
    if cap * len(references) < len(targets):
        raise ValueError(f"cap={cap} 으로는 {len(targets)}명을 {len(references)}명에게 배정할 수 없습니다")
    pairs = [
        (distance(t, r, region_penalty=region_penalty, gender_penalty=gender_penalty), t["무장코드"], r["무장코드"])
        for t in targets
        for r in references
    ]
    pairs.sort()
    remaining = {r["무장코드"]: cap for r in references}
    assigned: dict[int, tuple[int, float]] = {}
    for dist, target_code, ref_code in pairs:
        if target_code in assigned or remaining[ref_code] <= 0:
            continue
        assigned[target_code] = (ref_code, dist)
        remaining[ref_code] -= 1
        if len(assigned) == len(targets):
            break
    return assigned


def load_portrait_codes() -> set[int]:
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    codes: set[int] = set()
    for image in manifest.get("images", []):
        image_id = image.get("id", "")
        if image_id.startswith(PORTRAIT_ID_PREFIX) and image.get("status") == "ready":
            codes.add(int(image_id[len(PORTRAIT_ID_PREFIX):]))
    return codes


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="무장별 대체 인물(대체원) 배정")
    parser.add_argument("--generals", type=Path, default=None)
    parser.add_argument("--output", type=Path, default=REQ_DIR / SUBSTITUTE_BIO_NAME)
    parser.add_argument("--cap-factor", type=float, default=1.5, help="평균 대표 인원 대비 재사용 상한 배수")
    parser.add_argument("--portrait-cap-factor", type=float, default=1.5)
    parser.add_argument("--region-penalty", type=float, default=10.0)
    parser.add_argument("--gender-penalty", type=float, default=0.5)
    args = parser.parse_args(argv)

    generals_path = resolve_generals(args.generals)
    bio_path = REQ_DIR / HISTORY_BIO_NAME
    if generals_path is None or not bio_path.exists():
        print("ERROR: generals_all_3000.json 또는 generals_history_bio.json 이 없습니다 (build_history_bio.py 먼저).")
        return 2

    generals = json.loads(generals_path.read_text(encoding="utf-8"))["generals"]
    bio = json.loads(bio_path.read_text(encoding="utf-8"))["bio"]
    by_code = {g["무장코드"]: g for g in generals}
    reference_codes = sorted(int(code) for code in bio)
    references = [by_code[code] for code in reference_codes]
    reference_set = set(reference_codes)
    targets = [g for g in generals if g["무장코드"] not in reference_set]

    cap = math.ceil(len(targets) / len(references) * args.cap_factor)
    penalties = {"region_penalty": args.region_penalty, "gender_penalty": args.gender_penalty}
    assigned = assign_with_cap(targets, references, cap=cap, **penalties)

    portrait_codes = load_portrait_codes() & reference_set
    portrait_references = [by_code[code] for code in sorted(portrait_codes)]
    needs_portrait = [t for t in targets if assigned[t["무장코드"]][0] not in portrait_codes]
    portrait_cap = 0
    portrait_assigned: dict[int, tuple[int, float]] = {}
    if portrait_references and needs_portrait:
        portrait_cap = math.ceil(len(needs_portrait) / len(portrait_references) * args.portrait_cap_factor)
        portrait_assigned = assign_with_cap(needs_portrait, portrait_references, cap=portrait_cap, **penalties)

    mapping: dict[str, dict] = {}
    for target in targets:
        code = target["무장코드"]
        source_code, dist = assigned[code]
        if source_code in portrait_codes:
            portrait_source: int | None = source_code
        elif code in portrait_assigned:
            portrait_source = portrait_assigned[code][0]
        else:
            portrait_source = None
        mapping[str(code)] = {"대체원": source_code, "거리": round(dist, 4), "초상원": portrait_source}

    usage: dict[int, int] = {}
    for item in mapping.values():
        usage[item["대체원"]] = usage.get(item["대체원"], 0) + 1
    output = {
        "meta": {
            "version": 1,
            "generated": date.today().isoformat(),
            "kind": "substitute",
            "caution": "실제 인물 정보가 아님. 능력치 벡터가 비슷한 기본 인물의 정보를 빌린 '대체 정보'이며 화면에 대체 표시가 필요하다.",
            "method": "7능력치 정규화 유클리드 거리 + 지역/성별 불일치 가산, 재사용 상한 탐욕 배정",
            "params": {
                "stat_scale": STAT_SCALE,
                "region_penalty": args.region_penalty,
                "gender_penalty": args.gender_penalty,
                "cap": cap,
                "portrait_cap": portrait_cap,
            },
            "counts": {
                "references": len(references),
                "references_with_portrait": len(portrait_codes),
                "targets": len(targets),
                "targets_with_portrait": sum(1 for m in mapping.values() if m["초상원"] is not None),
                "max_usage": max(usage.values()),
                "references_used": len(usage),
            },
        },
        "map": dict(sorted(mapping.items(), key=lambda kv: int(kv[0]))),
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    counts = output["meta"]["counts"]
    print(f"OK: 대체 {len(mapping)}명 -> {args.output.relative_to(ROOT)}")
    print(f"  기준 인물 {counts['references']}명(초상 {counts['references_with_portrait']}명), cap={cap}, 초상 cap={portrait_cap}")
    print(f"  초상 보유 대상 {counts['targets_with_portrait']}/{counts['targets']}, 최대 재사용 {counts['max_usage']}, 사용된 기준 인물 {counts['references_used']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
