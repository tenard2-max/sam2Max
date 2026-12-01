#!/usr/bin/env python3
"""Validate Sam2Ex data files (generals, cities, scenarios).

Resolves JSON via tools/data_paths.py:
  CLI override → repo root → 개발요건서/ → assets/resources/data(/scenarios)

Exit code 1 if any ERROR is reported. Warnings do not fail the run.
"""

from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from pathlib import Path
from typing import Any

from data_paths import (
    ROOT,
    SCENARIO_NAMES,
    add_path_cli_args,
    cities_siblings,
    generals_siblings,
    hash_mismatch_warnings,
    resolve_all_from_args,
    scenario_siblings,
)

EXPECTED_GENERALS_BY_WORLD = {1: 590, 2: 100, 3: 2210, 4: 100}
EXPECTED_CITIES_BY_WORLD = {1: 300, 2: 300, 3: 300, 4: 10}
STAT_FIELDS = ("무력", "지력", "정치", "매력", "법술", "과학", "내공")
REQUIRED_GENERAL_FIELDS = ("이름", "성별", "무장코드", "나이", *STAT_FIELDS)
REQUIRED_CITY_FIELDS = (
    "도시코드",
    "이름",
    "지역",
    "국가",
    "인구",
    "등급",
    "주산업",
    "방어",
    "상업",
)


class Report:
    def __init__(self) -> None:
        self.errors: list[str] = []
        self.warnings: list[str] = []

    def error(self, msg: str) -> None:
        self.errors.append(msg)

    def warn(self, msg: str) -> None:
        self.warnings.append(msg)


def load_json(path: Path | None, report: Report, logical_name: str) -> Any | None:
    if path is None:
        report.error(f"missing file: {logical_name} (searched root / 개발요건서 / assets)")
        return None
    if not path.exists():
        report.error(f"missing file: {logical_name} (resolved {path})")
        return None
    try:
        with path.open(encoding="utf-8") as f:
            return json.load(f)
    except json.JSONDecodeError as exc:
        report.error(f"{path.name}: JSON parse error: {exc}")
        return None


def world_of_general(g: dict) -> int:
    """Master instruction 2.2 world assignment rules."""
    if g.get("소속"):
        return 4
    if g.get("출처"):
        return 2
    if g.get("대륙"):
        return 3
    if g.get("국적"):
        return 1
    return 1


def world_of_city(code: str) -> int | None:
    if not isinstance(code, str) or not code.startswith("W") or "-" not in code:
        return None
    try:
        return int(code.split("-", 1)[0][1:])
    except ValueError:
        return None


def expected_grade(population: float | int) -> str:
    # population unit: 만 명. 대도시 30만+, 중도시 10만+, 소도시 <10만
    if population >= 30:
        return "대도시"
    if population >= 10:
        return "중도시"
    return "소도시"


def validate_generals(data: Any, report: Report) -> dict[int, dict]:
    generals_by_code: dict[int, dict] = {}
    if not isinstance(data, dict) or "generals" not in data:
        report.error("generals_all_3000.json: missing 'generals' array")
        return generals_by_code

    generals = data["generals"]
    if not isinstance(generals, list):
        report.error("generals_all_3000.json: 'generals' is not an array")
        return generals_by_code

    if len(generals) != 3000:
        report.error(f"generals count: expected 3000, got {len(generals)}")

    world_counts: Counter[int] = Counter()
    names: list[str] = []

    for idx, g in enumerate(generals):
        if not isinstance(g, dict):
            report.error(f"generals[{idx}]: not an object")
            continue

        for field in REQUIRED_GENERAL_FIELDS:
            if field not in g:
                report.error(f"generals[{idx}]: missing field '{field}'")

        code = g.get("무장코드")
        if not isinstance(code, int):
            report.error(f"generals[{idx}]: 무장코드 must be int")
            continue
        if code in generals_by_code:
            report.error(f"duplicate 무장코드: {code}")
        else:
            generals_by_code[code] = g

        name = g.get("이름")
        if isinstance(name, str):
            names.append(name)

        for field in STAT_FIELDS:
            value = g.get(field)
            if value is None:
                continue
            if not isinstance(value, (int, float)):
                report.error(f"무장코드 {code}: {field} not numeric")
            elif value < 0 or value > 999:
                report.error(f"무장코드 {code}: {field}={value} out of range 0~999")

        world = world_of_general(g)
        world_counts[world] += 1

    missing_codes = [c for c in range(1, 3001) if c not in generals_by_code]
    if missing_codes:
        ranges: list[str] = []
        start = prev = missing_codes[0]
        for code in missing_codes[1:]:
            if code == prev + 1:
                prev = code
                continue
            ranges.append(f"{start}-{prev}" if start != prev else str(start))
            start = prev = code
        ranges.append(f"{start}-{prev}" if start != prev else str(start))
        report.error(
            f"missing 무장코드 ranges: {', '.join(ranges)} "
            f"(likely missing generals_batch04; count={len(missing_codes)})"
        )

    name_counts = Counter(names)
    for name, count in name_counts.items():
        if count > 1:
            report.warn(f"duplicate general name: {name} ({count})")

    for world, expected in EXPECTED_GENERALS_BY_WORLD.items():
        actual = world_counts.get(world, 0)
        if actual != expected:
            report.error(
                f"generals world {world}: expected {expected}, got {actual}"
            )

    idol_codes = [c for c in range(791, 891) if c in generals_by_code]
    if len(idol_codes) != 100:
        report.warn(f"idol code range 791~890 present count: {len(idol_codes)} (expected 100)")
    non_w4_idols = [
        c
        for c in idol_codes
        if world_of_general(generals_by_code[c]) != 4
    ]
    if non_w4_idols:
        report.error(f"idol codes not assigned to world 4: {non_w4_idols[:10]}")

    print(
        "Generals by world:",
        {w: world_counts.get(w, 0) for w in (1, 2, 3, 4)},
        f"unique={len(generals_by_code)}",
    )
    return generals_by_code


def validate_cities(data: Any, report: Report) -> dict[str, dict]:
    cities_by_code: dict[str, dict] = {}
    if not isinstance(data, dict) or "cities" not in data:
        report.error("cities_all.json: missing 'cities' array")
        return cities_by_code

    cities = data["cities"]
    if not isinstance(cities, list):
        report.error("cities_all.json: 'cities' is not an array")
        return cities_by_code

    if len(cities) != 910:
        report.error(f"cities count: expected 910, got {len(cities)}")

    world_counts: Counter[int] = Counter()

    for idx, city in enumerate(cities):
        if not isinstance(city, dict):
            report.error(f"cities[{idx}]: not an object")
            continue

        for field in REQUIRED_CITY_FIELDS:
            if field not in city:
                report.error(f"cities[{idx}]: missing field '{field}'")

        code = city.get("도시코드")
        if not isinstance(code, str):
            report.error(f"cities[{idx}]: 도시코드 must be string")
            continue
        if code in cities_by_code:
            report.error(f"duplicate 도시코드: {code}")
        else:
            cities_by_code[code] = city

        world = world_of_city(code)
        if world is None:
            report.error(f"invalid 도시코드 format: {code}")
        else:
            world_counts[world] += 1

        for field in ("방어", "상업"):
            value = city.get(field)
            if value is None:
                continue
            if not isinstance(value, (int, float)):
                report.error(f"{code}: {field} not numeric")
            elif value < 0 or value > 999:
                report.error(f"{code}: {field}={value} out of range 0~999")

        population = city.get("인구")
        grade = city.get("등급")
        if isinstance(population, (int, float)) and isinstance(grade, str):
            expected = expected_grade(population)
            if grade != expected:
                report.warn(
                    f"{code}: grade '{grade}' mismatches population {population} "
                    f"(expected '{expected}')"
                )

    for world, expected in EXPECTED_CITIES_BY_WORLD.items():
        actual = world_counts.get(world, 0)
        if actual != expected:
            report.error(f"cities world {world}: expected {expected}, got {actual}")

    print(
        "Cities by world:",
        {w: world_counts.get(w, 0) for w in (1, 2, 3, 4)},
        f"unique={len(cities_by_code)}",
    )
    return cities_by_code


def validate_scenario(
    path: Path,
    data: Any,
    generals_by_code: dict[int, dict],
    cities_by_code: dict[str, dict],
    report: Report,
) -> None:
    label = path.name
    if not isinstance(data, dict):
        report.error(f"{label}: root must be object")
        return

    world = data.get("world")
    factions = data.get("factions")
    assignments = data.get("city_assignments")

    if not isinstance(world, int):
        report.error(f"{label}: world must be int")
        return
    if not isinstance(factions, list):
        report.error(f"{label}: factions must be array")
        return
    if not isinstance(assignments, list):
        report.error(f"{label}: city_assignments must be array")
        return

    faction_ids = set()
    faction_city_claims: dict[str, str] = {}
    for faction in factions:
        if not isinstance(faction, dict):
            report.error(f"{label}: faction entry not object")
            continue
        fid = faction.get("id")
        leader = faction.get("leader_code")
        cities = faction.get("cities")
        if fid in faction_ids:
            report.error(f"{label}: duplicate faction id {fid}")
        faction_ids.add(fid)
        if not isinstance(cities, list):
            report.error(f"{label}: faction {fid} cities not array")
            continue
        for city_code in cities:
            if city_code in faction_city_claims:
                report.error(
                    f"{label}: city {city_code} claimed by both "
                    f"{faction_city_claims[city_code]} and {fid}"
                )
            else:
                faction_city_claims[city_code] = fid
            if city_code not in cities_by_code:
                report.error(f"{label}: faction {fid} unknown city {city_code}")
            else:
                city_world = world_of_city(city_code)
                if city_world != world:
                    report.error(
                        f"{label}: city {city_code} world {city_world} "
                        f"!= scenario world {world}"
                    )
        if leader not in generals_by_code:
            report.error(f"{label}: faction {fid} unknown leader_code {leader}")

    used_cities: set[str] = set()
    used_generals: set[int] = set()
    assignment_by_city: dict[str, dict] = {}

    for entry in assignments:
        if not isinstance(entry, dict):
            report.error(f"{label}: city_assignment not object")
            continue
        city_code = entry.get("city_code")
        faction = entry.get("faction")
        generals = entry.get("generals")

        if city_code in used_cities:
            report.error(f"{label}: duplicate city assignment {city_code}")
        used_cities.add(city_code)
        assignment_by_city[city_code] = entry

        if city_code not in cities_by_code:
            report.error(f"{label}: assignment unknown city {city_code}")
        elif world_of_city(city_code) != world:
            report.error(f"{label}: assignment city {city_code} wrong world")

        if faction not in faction_ids:
            report.error(f"{label}: assignment unknown faction {faction}")

        if faction_city_claims.get(city_code) not in (None, faction):
            report.error(
                f"{label}: city {city_code} assignment faction {faction} "
                f"!= faction list owner {faction_city_claims.get(city_code)}"
            )

        if not isinstance(generals, list):
            report.error(f"{label}: {city_code} generals not array")
            continue
        for code in generals:
            if code in used_generals:
                report.error(f"{label}: general {code} assigned to multiple cities")
            used_generals.add(code)
            if code not in generals_by_code:
                report.error(f"{label}: unknown general {code} in {city_code}")
            else:
                g_world = world_of_general(generals_by_code[code])
                if g_world != world:
                    report.error(
                        f"{label}: general {code} world {g_world} "
                        f"!= scenario world {world}"
                    )

    for faction in factions:
        if not isinstance(faction, dict):
            continue
        fid = faction.get("id")
        leader = faction.get("leader_code")
        leader_city = None
        for city_code, entry in assignment_by_city.items():
            if entry.get("faction") == fid and leader in (entry.get("generals") or []):
                leader_city = city_code
                break
        if leader_city is None:
            report.error(
                f"{label}: faction {fid} leader {leader} not placed in any owned city"
            )

    for city_code, owner in faction_city_claims.items():
        if city_code not in used_cities:
            report.warn(f"{label}: faction city {city_code} has no assignment entry")

    print(
        f"{label}: factions={len(faction_ids)} assigned_cities={len(used_cities)} "
        f"assigned_generals={len(used_generals)}"
    )


def rel(path: Path) -> str:
    try:
        return str(path.relative_to(ROOT))
    except ValueError:
        return str(path)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Validate Sam2Ex generals/cities/scenarios")
    add_path_cli_args(parser)
    args = parser.parse_args(argv)

    report = Report()
    resolved = resolve_all_from_args(args)

    generals_path = resolved["generals"]
    cities_path = resolved["cities"]

    if generals_path is not None:
        print(f"Using generals: {rel(generals_path)}")
        for msg in hash_mismatch_warnings(generals_path, generals_siblings(generals_path)):
            report.warn(msg)
    if cities_path is not None:
        print(f"Using cities: {rel(cities_path)}")
        for msg in hash_mismatch_warnings(cities_path, cities_siblings(cities_path)):
            report.warn(msg)

    generals_data = load_json(generals_path, report, "generals_all_3000.json")
    cities_data = load_json(cities_path, report, "cities_all.json")

    generals_by_code: dict[int, dict] = {}
    cities_by_code: dict[str, dict] = {}

    if generals_data is not None:
        generals_by_code = validate_generals(generals_data, report)
    if cities_data is not None:
        cities_by_code = validate_cities(cities_data, report)

    for name in SCENARIO_NAMES:
        path = resolved[name]
        if path is not None:
            print(f"Using scenario: {rel(path)}")
            for msg in hash_mismatch_warnings(path, scenario_siblings(name, path)):
                report.warn(msg)
        data = load_json(path, report, name)
        if data is None or path is None:
            continue
        validate_scenario(path, data, generals_by_code, cities_by_code, report)

    print("---")
    print(f"ERRORS: {len(report.errors)}")
    for msg in report.errors:
        print(f"ERROR: {msg}")
    print(f"WARNINGS: {len(report.warnings)}")
    for msg in report.warnings:
        print(f"WARNING: {msg}")

    return 1 if report.errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
