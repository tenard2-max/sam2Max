#!/usr/bin/env python3
"""세계 1(역사) 무장에 외부 인물 사실 정보(한자명·생몰년)를 붙인 별도 JSON을 만든다.

원본 ``generals_all_3000.json``은 수정하지 않는다(data_management_policy.md).
결과는 ``개발요건서/generals_history_bio.json``(작성 원본)에 쓰고,
``copy_data_to_assets.py``가 ``assets/resources/data/``로 복사한다.

입력 (기본 위치: tools/tmp_assets/history_bio/)
  - ctxpilot_officers.json : CtxPilot/Late-Eastern-Han-Dynasty ``server/src/data/officers.json`` (MIT)
  - hanja_table.yml        : PyPI ``hanja`` 패키지의 한자→한글 독음 표 (MIT 메타데이터)

매칭 방식 (이름 일치 기반, 동음이인 위험이 있으므로 보수적으로 동작)
  1) 외부 이름(간체)을 OpenCC로 번체로 변환한다.
  2) 한자 독음을 한글로 바꾼 뒤 첫 글자에 두음법칙을 적용한다.
  3) 우리 쪽은 '국적 == 중국' 인 세계 1 무장만 대상으로 한다.
  4) 후보가 정확히 1명일 때만 채택한다. 0명/2명 이상은 건너뛰고 보고서에 남긴다.

의존성: ``pip install opencc-python-reimplemented``
외부 능력치(stats 등)는 우리 7능력치 체계와 달라 가져오지 않는다.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from collections import defaultdict
from datetime import date
from pathlib import Path

from data_paths import REQ_DIR, ROOT, add_path_cli_args, resolve_generals

DEFAULT_INPUT_DIR = ROOT / "tools" / "tmp_assets" / "history_bio"
DEFAULT_OUTPUT = REQ_DIR / "generals_history_bio.json"
SOURCE_ID = "ctxpilot"

# hanja 표가 글자당 독음 하나만 갖기 때문에 인명에서 자주 쓰이는 다음자는 보충한다.
# 형식: 한자 -> 추가로 시도할 독음 목록 (표의 독음은 항상 먼저 시도한다)
EXTRA_READINGS: dict[str, tuple[str, ...]] = {
    "樂": ("악", "락"),
    "寧": ("녕",),
    "沈": ("심", "침"),
    "單": ("선", "단"),
    "費": ("비", "미"),
    "糜": ("미", "마"),
    "區": ("구", "우"),
    "禕": ("의", "위"),
}

SOURCES_META = [
    {
        "id": SOURCE_ID,
        "name": "CtxPilot/Late-Eastern-Han-Dynasty",
        "url": "https://github.com/CtxPilot/Late-Eastern-Han-Dynasty",
        "file": "server/src/data/officers.json",
        "license": "MIT",
        "copyright": "Copyright (c) 2026 CtxPilot",
        "note": "생몰년·이름만 사용. 능력치·기술·초상은 사용하지 않음.",
    }
]


def load_hanja_table(path: Path) -> dict[str, str]:
    table: dict[str, str] = {}
    pattern = re.compile(r'^"\\u([0-9A-Fa-f]{4,5})":\s*"\\u([0-9A-Fa-f]{4})"')
    for line in path.read_text(encoding="utf-8").splitlines():
        match = pattern.match(line)
        if match:
            table[chr(int(match.group(1), 16))] = chr(int(match.group(2), 16))
    return table


def apply_initial_sound_law(syllable: str) -> str:
    """두음법칙: 첫 음절의 ㄹ/ㄴ을 ㅇ 또는 ㄴ으로 바꾼다 (예: 劉 류→유, 呂 려→여)."""
    code = ord(syllable) - 0xAC00
    if not 0 <= code <= 11171:
        return syllable
    initial, vowel, final = code // 588, (code % 588) // 28, code % 28
    initial_rieul, initial_nieun, initial_ieung = 5, 2, 11
    # ㅑ ㅒ ㅕ ㅖ ㅛ ㅠ ㅣ 계열 모음 인덱스
    i_like_vowels = {2, 3, 6, 7, 12, 17, 20}
    new_initial = initial
    if initial == initial_rieul:
        new_initial = initial_ieung if vowel in i_like_vowels else initial_nieun
    elif initial == initial_nieun and vowel in i_like_vowels:
        new_initial = initial_ieung
    if new_initial == initial:
        return syllable
    return chr(0xAC00 + new_initial * 588 + vowel * 28 + final)


def candidate_readings(traditional_name: str, table: dict[str, str]) -> set[str]:
    """이름 한자열이 가질 수 있는 한글 독음 후보(다음자 보충 포함)."""
    per_char: list[list[str]] = []
    for char in traditional_name:
        options: list[str] = []
        base = table.get(char)
        if base:
            options.append(base)
        options.extend(EXTRA_READINGS.get(char, ()))
        if not options:
            return set()
        per_char.append(list(dict.fromkeys(options)))
    combos = [""]
    for options in per_char:
        combos = [prefix + option for prefix in combos for option in options]
    return {apply_initial_sound_law(c[0]) + c[1:] for c in combos}


def load_json(path: Path) -> object:
    with path.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def load_overrides(path: Path) -> tuple[dict[str, int], dict[str, str]]:
    """사람이 확인한 수동 지정 파일을 읽는다. 파일이 없으면 빈 값.

    반환: ({한글이름: 외부 id}, {한글이름: 제외 사유})
    """
    if not path.exists():
        return {}, {}
    raw = load_json(path)
    forced = {name: int(ext_id) for name, ext_id in raw.get("overrides", {}).items()}
    excluded = {name: str(reason) for name, reason in raw.get("exclude", {}).items()}
    return forced, excluded


def has_valid_years(officer: dict) -> bool:
    birth, death = officer.get("birthYear"), officer.get("deathYear")
    return isinstance(birth, int) and isinstance(death, int) and 0 < birth < death


def pick_unique_match(matches: list[dict]) -> dict | None:
    """후보에서 한 명을 고른다. 한자명이 서로 다르면(동음이인) None.

    같은 한자명이 외부 데이터에 중복돼 있으면 생몰년이 유효한 항목들이 서로 일치할 때만
    가장 작은 id를 채택한다.
    """
    hanja_names = {m["traditional"] for m in matches}
    if len(hanja_names) != 1:
        return None
    valid = [m for m in matches if has_valid_years(m["officer"])]
    if not valid:
        return matches[0]
    years = {(m["officer"]["birthYear"], m["officer"]["deathYear"]) for m in valid}
    if len(years) != 1:
        return None
    return min(valid, key=lambda m: m["officer"]["id"])


def build(args: argparse.Namespace) -> int:
    try:
        from opencc import OpenCC  # type: ignore[import-not-found]
    except ImportError:
        print("ERROR: pip install opencc-python-reimplemented 가 필요합니다.")
        return 2

    generals_path = resolve_generals(args.generals)
    if generals_path is None:
        print("ERROR: generals_all_3000.json 을 찾을 수 없습니다.")
        return 2
    officers_path = args.input_dir / "ctxpilot_officers.json"
    table_path = args.input_dir / "hanja_table.yml"
    for path in (officers_path, table_path):
        if not path.exists():
            print(f"ERROR: 입력 파일 없음: {path}")
            return 2

    generals = load_json(generals_path)["generals"]  # type: ignore[index]
    external = load_json(officers_path)
    table = load_hanja_table(table_path)
    to_traditional = OpenCC("s2t")

    # 세계 1 판정: 소속/출처/대륙 필드가 없는 무장 (world_rules.json 우선순위와 동일)
    history_chinese = [
        g
        for g in generals
        if not g.get("소속") and not g.get("출처") and not g.get("대륙") and g.get("국적") == "중국"
    ]
    ours_by_name: dict[str, list[dict]] = defaultdict(list)
    for general in history_chinese:
        ours_by_name[general["이름"]].append(general)

    # 한글 이름 -> 외부 후보 목록
    candidates: dict[str, list[dict]] = defaultdict(list)
    for officer in external:
        traditional = to_traditional.convert(officer["name"])
        for reading in candidate_readings(traditional, table):
            if reading in ours_by_name:
                candidates[reading].append({"officer": officer, "traditional": traditional})

    overrides, excluded = load_overrides(args.input_dir / "manual_overrides.json")
    external_by_id = {officer["id"]: officer for officer in external}

    entries: dict[str, dict] = {}
    ambiguous: list[str] = []
    for name, matches in sorted(candidates.items()):
        if name in excluded:
            ambiguous.append(f"{name} (수동 제외: {excluded[name]})")
            continue
        if len(ours_by_name[name]) != 1:
            ambiguous.append(f"{name} (우리 쪽 동명 {len(ours_by_name[name])}명)")
            continue

        override_id = overrides.get(name)
        if override_id is not None:
            officer = external_by_id.get(override_id)
            if officer is None:
                ambiguous.append(f"{name} (수동 지정 id {override_id} 없음)")
                continue
            chosen = {"officer": officer, "traditional": to_traditional.convert(officer["name"])}
            match_kind = "manual"
        else:
            chosen = pick_unique_match(matches)
            match_kind = "auto"
            if chosen is None:
                hanja_names = sorted({m["traditional"] for m in matches})
                ambiguous.append(f"{name} (후보 {', '.join(hanja_names)})")
                continue

        officer = chosen["officer"]
        birth, death = officer.get("birthYear"), officer.get("deathYear")
        if not has_valid_years(officer):
            ambiguous.append(f"{name} (생몰년 이상: {birth}~{death})")
            continue
        code = ours_by_name[name][0]["무장코드"]
        entries[str(code)] = {
            "이름": name,
            "한자명": chosen["traditional"],
            "생년": birth,
            "몰년": death,
            "출처": SOURCE_ID,
            "출처ID": officer["id"],
            "매칭": match_kind,
        }

    unmatched = sorted(n for n in ours_by_name if n not in candidates)
    output = {
        "meta": {
            "version": 1,
            "generated": date.today().isoformat(),
            "scope": "세계 1(역사) 중 국적=중국 무장의 인물 사실 정보",
            "match_method": "한자명→한글 독음(두음법칙) 이름 일치, 후보 1명일 때만 채택",
            "caution": "동음이인 가능성이 있으므로 이름 일치만으로 확정하지 않는다. 표시용 참고 정보.",
            "sources": SOURCES_META,
            "counts": {
                "history_chinese_total": len(history_chinese),
                "matched": len(entries),
                "matched_manual": sum(1 for e in entries.values() if e["매칭"] == "manual"),
                "ambiguous_or_rejected": len(ambiguous),
                "unmatched": len(unmatched),
            },
        },
        "bio": dict(sorted(entries.items(), key=lambda kv: int(kv[0]))),
    }

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print(f"OK: {len(entries)}명 -> {args.output.relative_to(ROOT)}")
    print(f"  세계1 중국 무장 {len(history_chinese)}명 / 미매칭 {len(unmatched)}명 / 모호·제외 {len(ambiguous)}건")
    if ambiguous:
        print("  모호·제외:", "; ".join(ambiguous))
    if args.show_unmatched:
        print("  미매칭:", ", ".join(unmatched))
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="세계1 무장 인물 사실 정보(generals_history_bio.json) 생성")
    add_path_cli_args(parser)
    parser.add_argument("--input-dir", type=Path, default=DEFAULT_INPUT_DIR)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument("--show-unmatched", action="store_true", help="매칭되지 않은 우리 무장 이름 출력")
    return build(parser.parse_args(argv))


if __name__ == "__main__":
    sys.exit(main())
