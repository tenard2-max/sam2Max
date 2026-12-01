#!/usr/bin/env python3
"""Sanity-check (partially superseded).

Recruit/persuade/poach numbers in this script are OBSOLETE.
Use envoy_rate_sim.py (CHA 50 / INT 25 / POL 25, target loyalty, K=1, L=0.5).
Placement, search, capture, and escape remain useful. Does not modify game source.
"""
from __future__ import annotations

import json
import math
import random
from collections import Counter, defaultdict
from pathlib import Path

OUT = Path(__file__).resolve().parent
RNG_SEED = 20261116


def clamp(x: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, x))


# --- existing formula (Recruit.successRate) ---
def rate_current(charm: float, morale: float, loyalty: float) -> float:
    return clamp((charm / 999) * 0.5 + (morale / 100) * 0.3 - (loyalty / 100) * 0.2, 0, 1)


# --- proposed recruit (free / wandering) ---
def rate_recruit(
    charm: float,
    intel: float,
    morale: float,
    affinity: float,
    reputation: float,
    loyalty: float,
) -> float:
    return clamp(
        (charm / 999) * 0.40
        + (intel / 999) * 0.10
        + (morale / 100) * 0.15
        + (affinity / 100) * 0.20
        + (reputation / 100) * 0.10
        - (loyalty / 100) * 0.25,
        0,
        1,
    )


def rate_poach(base_recruit: float, loyalty: float) -> float:
    """Enemy poach: only allowed if loyalty <= 70; extra loyalty penalty."""
    if loyalty > 70:
        return 0.0
    return clamp(base_recruit * 0.7 - (loyalty / 100) * 0.15, 0, 1)


def rate_search(intel: float, charm: float, morale: float) -> float:
    return clamp((intel / 999) * 0.6 + (charm / 999) * 0.2 + (morale / 100) * 0.2, 0.05, 0.95)


def rate_capture(atk_force: float, def_force: float, injured: bool) -> float:
    return clamp(0.35 + (atk_force - def_force) / 2000 * 0.20 + (0.10 if injured else 0), 0.15, 0.85)


def rate_persuade(charm: float, affinity: float, loyalty: float, faction_fallen: bool) -> float:
    r = (
        (charm / 999) * 0.35
        + (affinity / 100) * 0.30
        + ((100 - loyalty) / 100) * 0.35
    )
    if faction_fallen:
        r += 0.20
    return clamp(r, 0.05, 0.90)


def rate_escape(force: float, intel: float, defense: float) -> float:
    return clamp(0.08 + (force / 999) * 0.15 + (intel / 999) * 0.10 - (defense / 999) * 0.10, 0.02, 0.40)


def histogram(values: list[float], edges: list[float]) -> list[tuple[str, int, float]]:
    counts = [0] * (len(edges) - 1)
    for v in values:
        for i in range(len(edges) - 1):
            if edges[i] <= v < edges[i + 1] or (i == len(edges) - 2 and v == edges[i + 1]):
                counts[i] += 1
                break
    n = max(1, len(values))
    out = []
    for i, c in enumerate(counts):
        label = f"{edges[i]:.2f}–{edges[i+1]:.2f}"
        out.append((label, c, c / n))
    return out


def mean(xs: list[float]) -> float:
    return sum(xs) / len(xs) if xs else 0.0


def percentile(xs: list[float], p: float) -> float:
    if not xs:
        return 0.0
    ys = sorted(xs)
    i = min(len(ys) - 1, max(0, int(round((p / 100) * (len(ys) - 1)))))
    return ys[i]


# Worked examples (Cao Cao-like officer 매력 860 지력 920)
EXAMPLES = [
    ("자유풀 표준 (매력860, 민심60, 충성50, 상성70, 명성50, 지력920)", dict(kind="recruit", charm=860, intel=920, morale=60, affinity=70, reputation=50, loyalty=50)),
    ("자유풀 저매력 (매력200, 민심40, 충성50, 상성30, 명성50, 지력200)", dict(kind="recruit", charm=200, intel=200, morale=40, affinity=30, reputation=50, loyalty=50)),
    ("현재식 동일 조건 매력860/민심60/충성50", dict(kind="current", charm=860, morale=60, loyalty=50)),
    ("현재식 최상 매력999/민심100/충성0", dict(kind="current", charm=999, morale=100, loyalty=0)),
    ("현재식 최악 매력0/민심0/충성100", dict(kind="current", charm=0, morale=0, loyalty=100)),
    ("타세력 내응 충성65 상성50", dict(kind="poach", charm=860, intel=920, morale=60, affinity=50, reputation=50, loyalty=65)),
    ("타세력 내응 충성85 (거부)", dict(kind="poach", charm=860, intel=920, morale=60, affinity=50, reputation=50, loyalty=85)),
    ("포로 설득 충성70 상성80 세력잔존", dict(kind="persuade", charm=860, affinity=80, loyalty=70, fallen=False)),
    ("포로 설득 충성40 상성90 세력멸망", dict(kind="persuade", charm=860, affinity=90, loyalty=40, fallen=True)),
    ("군주 포로 설득 (비활성=0)", dict(kind="ruler",)),
    ("탐색 지력920 매력860 민심60", dict(kind="search", intel=920, charm=860, morale=60)),
    ("포획 공수 무력 동등, 부상", dict(kind="capture", atk=800, df=800, injured=True)),
    ("탈출 무력780 지력400 방어600", dict(kind="escape", force=780, intel=400, defense=600)),
]


def eval_example(ex: dict) -> float:
    k = ex["kind"]
    if k == "recruit":
        return rate_recruit(ex["charm"], ex["intel"], ex["morale"], ex["affinity"], ex["reputation"], ex["loyalty"])
    if k == "current":
        return rate_current(ex["charm"], ex["morale"], ex["loyalty"])
    if k == "poach":
        base = rate_recruit(ex["charm"], ex["intel"], ex["morale"], ex["affinity"], ex["reputation"], ex["loyalty"])
        return rate_poach(base, ex["loyalty"])
    if k == "persuade":
        return rate_persuade(ex["charm"], ex["affinity"], ex["loyalty"], ex["fallen"])
    if k == "ruler":
        return 0.0
    if k == "search":
        return rate_search(ex["intel"], ex["charm"], ex["morale"])
    if k == "capture":
        return rate_capture(ex["atk"], ex["df"], ex["injured"])
    if k == "escape":
        return rate_escape(ex["force"], ex["intel"], ex["defense"])
    raise ValueError(k)


# Monte Carlo distributions over plausible ranges
def sample_uniform(rng: random.Random, n: int) -> dict[str, list[float]]:
    rec, cur, poach, pers, search, cap, esc = [], [], [], [], [], [], []
    for _ in range(n):
        charm = rng.uniform(100, 999)
        intel = rng.uniform(100, 999)
        force = rng.uniform(100, 999)
        morale = rng.uniform(20, 100)
        affinity = rng.uniform(10, 100)
        reputation = rng.uniform(20, 90)
        loyalty_free = rng.choice([40, 50, 50, 60])  # free pool often ~50
        loyalty_enemy = rng.uniform(40, 100)
        rec.append(rate_recruit(charm, intel, morale, affinity, reputation, loyalty_free))
        cur.append(rate_current(charm, morale, loyalty_free))
        poach.append(rate_poach(rate_recruit(charm, intel, morale, affinity, reputation, loyalty_enemy), loyalty_enemy))
        pers.append(rate_persuade(charm, affinity, loyalty_enemy, rng.random() < 0.15))
        search.append(rate_search(intel, charm, morale))
        cap.append(rate_capture(force, rng.uniform(100, 999), rng.random() < 0.5))
        esc.append(rate_escape(force, intel, rng.uniform(200, 800)))
    return {
        "proposed_recruit": rec,
        "current_recruit": cur,
        "poach": poach,
        "persuade": pers,
        "search": search,
        "capture": cap,
        "escape": esc,
    }


# --- city placement sim ---
class Seeded:
    """Match project's SeededRng.next() style approximately: xorshift-ish not required;
    we document a simple numeric LCG used only for this sanity script.
    Production must use assets/scripts/core/SeededRng.ts."""

    def __init__(self, seed: int):
        self.s = seed & 0xFFFFFFFF

    def next(self) -> float:
        # numerical recipes LCG
        self.s = (1664525 * self.s + 1013904223) & 0xFFFFFFFF
        return self.s / 0x100000000

    def next_int(self, lo: int, hi: int) -> int:
        if hi < lo:
            lo, hi = hi, lo
        return lo + int(self.next() * (hi - lo + 1)) % (hi - lo + 1)


def place_officers(
    seed: int,
    city_codes: list[str],
    pool: list[int],
    hex_counts: dict[str, int] | None,
    per_hex: bool,
    min_n: int = 3,
    max_n: int = 12,
) -> dict:
    rng = Seeded(seed)
    remaining = list(pool)
    result: dict[str, list[int]] = {}
    shortfalls = []
    for code in sorted(city_codes):
        lo = min_n
        hi = max_n
        if per_hex and hex_counts:
            lo = max(min_n, hex_counts.get(code, min_n))
            hi = max_n
            if lo > hi:
                lo = hi  # cap 12, record shortfall vs hex rule
                shortfalls.append(code)
        want = rng.next_int(lo, hi) if lo <= hi else hi
        got = []
        for _ in range(want):
            if not remaining:
                break
            idx = rng.next_int(0, len(remaining) - 1)
            got.append(remaining.pop(idx))
        result[code] = got
    return {
        "result": result,
        "leftover": remaining,
        "hex_capped": shortfalls,
        "sizes": {c: len(v) for c, v in result.items()},
    }


def summarize_placement(tag: str, city_n: int, pool_n: int, seed: int, per_hex: bool) -> dict:
    cities = [f"C{i:03d}" for i in range(city_n)]
    pool = list(range(pool_n))
    hexes = {c: 3 + (i % 8) for i, c in enumerate(cities)}  # 3..10 like world map
    a = place_officers(seed, cities, pool, hexes, per_hex)
    b = place_officers(seed, cities, list(range(pool_n)), hexes, per_hex)
    sizes = list(a["sizes"].values())
    under3 = sum(1 for s in sizes if s < 3)
    over12 = sum(1 for s in sizes if s > 12)
    empty = sum(1 for s in sizes if s < 1)
    return {
        "tag": tag,
        "cities": city_n,
        "pool": pool_n,
        "need_min3": city_n * 3,
        "per_hex": per_hex,
        "seed_deterministic": a["sizes"] == b["sizes"] and a["result"] == b["result"],
        "size_min": min(sizes) if sizes else 0,
        "size_max": max(sizes) if sizes else 0,
        "size_mean": round(mean([float(s) for s in sizes]), 2),
        "cities_under_3": under3,
        "cities_over_12": over12,
        "cities_under_1": empty,
        "leftover": len(a["leftover"]),
        "hex_capped_cities": len(a["hex_capped"]),
        "all_owned_ok_3_12": under3 == 0 and over12 == 0,
    }


def main() -> None:
    rng = random.Random(RNG_SEED)
    examples = []
    for title, ex in EXAMPLES:
        examples.append({"title": title, "rate": round(eval_example(ex), 4)})

    dist = sample_uniform(rng, 10000)
    edges = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0001]
    dist_summary = {}
    for name, xs in dist.items():
        dist_summary[name] = {
            "n": len(xs),
            "mean": round(mean(xs), 4),
            "p10": round(percentile(xs, 10), 4),
            "p50": round(percentile(xs, 50), 4),
            "p90": round(percentile(xs, 90), 4),
            "min": round(min(xs), 4),
            "max": round(max(xs), 4),
            "histogram": [
                {"bin": lab, "count": c, "share": round(sh, 4)}
                for lab, c, sh in histogram(xs, edges)
            ],
            "zero_share": round(sum(1 for v in xs if v == 0) / len(xs), 4),
        }

    placements = [
        summarize_placement("owned_cities_w1_like", city_n=7, pool_n=572, seed=0xC1A7B340, per_hex=False),
        summarize_placement("owned_cities_w1_per_hex", city_n=7, pool_n=572, seed=0xC1A7B340, per_hex=True),
        summarize_placement("all_300_w1_insufficient", city_n=300, pool_n=590, seed=0xC1A7B340, per_hex=False),
        summarize_placement("all_300_w2_insufficient", city_n=300, pool_n=100, seed=0xC1A7B340, per_hex=False),
        summarize_placement("all_300_w3_ok", city_n=300, pool_n=2210, seed=0xC1A7B340, per_hex=False),
        summarize_placement("all_300_w3_per_hex", city_n=300, pool_n=2210, seed=0xC1A7B340, per_hex=True),
    ]
    # two-seed equality extra check
    p1 = place_officers(42, [f"C{i:03d}" for i in range(7)], list(range(40)), None, False)
    p2 = place_officers(42, [f"C{i:03d}" for i in range(7)], list(range(40)), None, False)
    p3 = place_officers(43, [f"C{i:03d}" for i in range(7)], list(range(40)), None, False)

    report = {
        "seed": RNG_SEED,
        "examples": examples,
        "distributions_n": 10000,
        "distributions": dist_summary,
        "placements": placements,
        "seed_determinism_same_seed": p1["result"] == p2["result"],
        "seed_determinism_diff_seed": p1["result"] != p3["result"],
        "notes": {
            "current_vs_proposed": "기존식은 상성·명성·지력 없음. 제안식은 평균이 비슷하거나 조금 낮고, 상성·명성으로 분산이 커진다.",
            "poach_zero": "충성>70이면 내응 확률 0.",
            "world_pool": "세계1 590명/300성, 세계2 100명/300성은 전 도시 최소 3명(900) 불가. 세계3 2210명은 가능.",
        },
    }
    (OUT / "sim_results.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    # markdown snippet
    lines = ["# 인재 시스템 공식 시뮬레이션 결과", "", f"- 난수 시드: {RNG_SEED}", f"- 표본: 분포 {10000}회 (능력치·민심·상성·충성을 그럴듯한 구간에 균등 추출)", ""]
    lines.append("## 1. 예시 계산")
    lines.append("")
    lines.append("| 사례 | 확률 |")
    lines.append("|---|---:|")
    for e in examples:
        lines.append(f"| {e['title']} | {e['rate']:.1%} |")
    lines.append("")
    lines.append("## 2. 분포 요약")
    lines.append("")
    lines.append("| 공식 | 평균 | P10 | P50 | P90 | 최소 | 최대 | 0인 비율 |")
    lines.append("|---|---:|---:|---:|---:|---:|---:|---:|")
    labels = {
        "proposed_recruit": "제안 등용(재야)",
        "current_recruit": "현행 등용",
        "poach": "타세력 내응",
        "persuade": "포로 설득",
        "search": "탐색(은닉)",
        "capture": "전투 포획",
        "escape": "투옥 탈출",
    }
    for key, lab in labels.items():
        d = dist_summary[key]
        lines.append(
            f"| {lab} | {d['mean']:.1%} | {d['p10']:.1%} | {d['p50']:.1%} | {d['p90']:.1%} | {d['min']:.1%} | {d['max']:.1%} | {d['zero_share']:.1%} |"
        )
    lines.append("")
    lines.append("### 제안 등용(재야) 히스토그램")
    lines.append("")
    lines.append("| 구간 | 건수 | 비율 |")
    lines.append("|---|---:|---:|")
    for h in dist_summary["proposed_recruit"]["histogram"]:
        bar = "█" * int(h["share"] * 40)
        lines.append(f"| {h['bin']} | {h['count']} | {h['share']:.1%} {bar} |")
    lines.append("")
    lines.append("## 3. 도시 배치(3–12명) 시뮬레이션")
    lines.append("")
    lines.append("| 시나리오 | 도시 | 풀 | 최소3 필요 | 격자해석 | 시드재현 | 인원 min–max (평균) | 3미만 | 12초과 | 0명 | 잔여 풀 | 충족 |")
    lines.append("|---|---:|---:|---:|---|---|---|---:|---:|---:|---:|---|")
    for p in placements:
        lines.append(
            f"| {p['tag']} | {p['cities']} | {p['pool']} | {p['need_min3']} | "
            f"{'영토헥스≥1' if p['per_hex'] else '도시당'} | "
            f"{'Y' if p['seed_deterministic'] else 'N'} | "
            f"{p['size_min']}–{p['size_max']} ({p['size_mean']}) | "
            f"{p['cities_under_3']} | {p['cities_over_12']} | {p['cities_under_1']} | {p['leftover']} | "
            f"{'OK' if p['all_owned_ok_3_12'] else '부족'} |"
        )
    lines.append("")
    lines.append(f"- 동일 시드 재현: {p1['result'] == p2['result']}")
    lines.append(f"- 다른 시드는 결과 상이: {p1['result'] != p3['result']}")
    lines.append("")
    lines.append("세계 1·2는 카탈로그 도시 300개 × 3명 = 900명이 필요하나 무장이 590/100명뿐이라 **전 도시 최소 3명 배치는 불가능**하다. 점유 도시만 채우면(세계1 시작 후 약 7성) 풀이 충분하다.")
    (OUT / "sim_results.md").write_text("\n".join(lines), encoding="utf-8")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
