#!/usr/bin/env python3
"""Tune and document envoy-based 등용/설득/내응 rates.

User rule:
  envoyScore = (0.5*CHA + 0.25*INT + 0.25*POL) / 999
  rate = clamp(envoyScore*K - (targetLoyalty/100)*L + optional, min, max)
Optional affinity/prestige/morale default to 0.
Poach uses the same envoyScore plus a hard gate and a flat penalty.
Domestic officerPower is a separate formula and is not used here.
"""
from __future__ import annotations

import json
import random
from pathlib import Path

OUT = Path(__file__).resolve().parent
RNG_SEED = 20261116

# Chosen constants (see grid search comments in main).
K = 1.00
L = 0.50
RATE_MIN = 0.00
RATE_MAX = 0.95
POACH_LOYALTY_MAX = 70
POACH_GATE_PENALTY = 0.15
# Optional modifiers: default 0 (제안, 확인 필요)
AFFINITY_W = 0.0
PRESTIGE_W = 0.0
MORALE_W = 0.0
FALLEN_BONUS = 0.0

CHA_W, INT_W, POL_W = 0.50, 0.25, 0.25


def clamp(x: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, x))


def envoy_score(charm: float, intel: float, politics: float) -> float:
    return (CHA_W * charm + INT_W * intel + POL_W * politics) / 999.0


def optional_mods(affinity: float = 0, prestige: float = 0, morale: float = 0, fallen: bool = False) -> float:
    return (
        AFFINITY_W * (affinity / 100.0)
        + PRESTIGE_W * (prestige / 100.0)
        + MORALE_W * (morale / 100.0)
        + (FALLEN_BONUS if fallen else 0.0)
    )


def recruit_rate(charm, intel, politics, loyalty, **opts) -> float:
    s = envoy_score(charm, intel, politics)
    return clamp(s * K - (loyalty / 100.0) * L + optional_mods(**opts), RATE_MIN, RATE_MAX)


def persuade_rate(charm, intel, politics, loyalty, is_ruler=False, **opts) -> float:
    if is_ruler:
        return 0.0
    return recruit_rate(charm, intel, politics, loyalty, **opts)


def poach_rate(charm, intel, politics, loyalty, **opts) -> float:
    if loyalty > POACH_LOYALTY_MAX:
        return 0.0
    s = envoy_score(charm, intel, politics)
    return clamp(
        s * K - (loyalty / 100.0) * L - POACH_GATE_PENALTY + optional_mods(**opts),
        RATE_MIN,
        RATE_MAX,
    )


def mean(xs):
    return sum(xs) / len(xs) if xs else 0.0


def percentile(xs, p):
    if not xs:
        return 0.0
    ys = sorted(xs)
    i = min(len(ys) - 1, max(0, int(round((p / 100) * (len(ys) - 1)))))
    return ys[i]


def histogram(values, edges):
    counts = [0] * (len(edges) - 1)
    for v in values:
        for i in range(len(edges) - 1):
            if edges[i] <= v < edges[i + 1] or (i == len(edges) - 2 and v == edges[i + 1]):
                counts[i] += 1
                break
    n = max(1, len(values))
    return [{"bin": f"{edges[i]:.2f}–{edges[i+1]:.2f}", "count": c, "share": round(c / n, 4)} for i, c in enumerate(counts)]


def main() -> None:
    # --- grid search memo: K,L candidates vs typical envoy (860,700,650) ---
    typ = (860, 700, 650)
    typ_score = envoy_score(*typ)
    grid = []
    for k in (0.9, 1.0, 1.1, 1.2):
        for l in (0.4, 0.5, 0.6, 0.7):
            r50 = clamp(typ_score * k - 0.50 * l, 0, 0.95)
            r70 = clamp(typ_score * k - 0.70 * l, 0, 0.95)
            r100 = clamp(typ_score * k - 1.00 * l, 0, 0.95)
            mid50 = clamp(envoy_score(500, 500, 500) * k - 0.50 * l, 0, 0.95)
            weak50 = clamp(envoy_score(200, 200, 200) * k - 0.50 * l, 0, 0.95)
            grid.append({
                "K": k, "L": l,
                "typ_loy50": round(r50, 4),
                "typ_loy70": round(r70, 4),
                "typ_loy100": round(r100, 4),
                "mid_loy50": round(mid50, 4),
                "weak_loy50": round(weak50, 4),
                "loy_monotonic": r50 > r70 > r100,
                "typical_ok": 0.45 <= r50 <= 0.65,
            })

    chosen = [g for g in grid if g["K"] == K and g["L"] == L][0]

    examples = [
        ("등용 전형 사신(매력860 지력700 정치650) vs 재야 충성50", recruit_rate(860, 700, 650, 50)),
        ("등용 같은 사신 vs 충성70", recruit_rate(860, 700, 650, 70)),
        ("등용 같은 사신 vs 충성100", recruit_rate(860, 700, 650, 100)),
        ("등용 같은 사신 vs 충성0", recruit_rate(860, 700, 650, 0)),
        ("등용 중간 사신(500/500/500) vs 충성50", recruit_rate(500, 500, 500, 50)),
        ("등용 약한 사신(200/200/200) vs 충성50", recruit_rate(200, 200, 200, 50)),
        ("등용 만스탯(999/999/999) vs 충성50", recruit_rate(999, 999, 999, 50)),
        ("설득 전형 사신 vs 포로 충성70", persuade_rate(860, 700, 650, 70)),
        ("설득 전형 사신 vs 포로 충성40", persuade_rate(860, 700, 650, 40)),
        ("설득 군주 포로 (항상 0)", persuade_rate(860, 700, 650, 40, is_ruler=True)),
        ("내응 전형 사신 vs 충성50 (게이트 통과, 페널티 0.15)", poach_rate(860, 700, 650, 50)),
        ("내응 전형 사신 vs 충성65", poach_rate(860, 700, 650, 65)),
        ("내응 전형 사신 vs 충성85 (게이트 거부)", poach_rate(860, 700, 650, 85)),
    ]

    # Weight identity: +100 charm should move rate twice as much as +100 intel or politics.
    base = recruit_rate(600, 600, 600, 50)
    d_cha = recruit_rate(700, 600, 600, 50) - base
    d_int = recruit_rate(600, 700, 600, 50) - base
    d_pol = recruit_rate(600, 600, 700, 50) - base
    # loyalty monotonic
    loy_rates = [recruit_rate(860, 700, 650, loy) for loy in range(0, 101, 10)]
    loy_decreasing = all(loy_rates[i] >= loy_rates[i + 1] for i in range(len(loy_rates) - 1))

    # optional modifiers at default 0: affinity change does nothing
    aff_same = recruit_rate(860, 700, 650, 50, affinity=0) == recruit_rate(860, 700, 650, 50, affinity=100)

    rng = random.Random(RNG_SEED)
    rec, pers, poach = [], [], []
    for _ in range(10000):
        ch, it, po = rng.uniform(100, 999), rng.uniform(100, 999), rng.uniform(100, 999)
        loy_free = rng.choice([40, 50, 50, 60])
        loy_any = rng.uniform(20, 100)
        rec.append(recruit_rate(ch, it, po, loy_free))
        pers.append(persuade_rate(ch, it, po, loy_any, is_ruler=False))
        poach.append(poach_rate(ch, it, po, loy_any))

    edges = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0001]

    def dist(xs):
        return {
            "n": len(xs),
            "mean": round(mean(xs), 4),
            "p10": round(percentile(xs, 10), 4),
            "p50": round(percentile(xs, 50), 4),
            "p90": round(percentile(xs, 90), 4),
            "min": round(min(xs), 4),
            "max": round(max(xs), 4),
            "zero_share": round(sum(1 for v in xs if v == 0) / len(xs), 4),
            "histogram": histogram(xs, edges),
        }

    report = {
        "constants": {
            "envoyScore": " (0.50*매력 + 0.25*지력 + 0.25*정치) / 999",
            "K": K, "L": L, "rateMin": RATE_MIN, "rateMax": RATE_MAX,
            "poachLoyaltyMax": POACH_LOYALTY_MAX, "poachGatePenalty": POACH_GATE_PENALTY,
            "affinityWeight": AFFINITY_W, "prestigeWeight": PRESTIGE_W,
            "moraleWeight": MORALE_W, "fallenBonus": FALLEN_BONUS,
        },
        "typical_envoy_score": round(typ_score, 4),
        "grid_chosen": chosen,
        "grid": grid,
        "examples": [{"title": t, "rate": round(r, 4)} for t, r in examples],
        "weight_check": {
            "base_600s_loy50": round(base, 4),
            "delta_charm_plus100": round(d_cha, 6),
            "delta_intel_plus100": round(d_int, 6),
            "delta_politics_plus100": round(d_pol, 6),
            "charm_is_double_intel": abs(d_cha - 2 * d_int) < 1e-9,
            "intel_equals_politics": abs(d_int - d_pol) < 1e-9,
        },
        "loyalty_decreasing": loy_decreasing,
        "loyalty_curve": [{"loyalty": loy, "rate": round(r, 4)} for loy, r in zip(range(0, 101, 10), loy_rates)],
        "optional_default_zero": aff_same,
        "distributions": {"recruit_freeish": dist(rec), "persuade": dist(pers), "poach": dist(poach)},
    }
    (OUT / "envoy_sim_results.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    lines = [
        "# 등용·설득·내응 사신(envoy) 공식 시뮬레이션",
        "",
        f"- 난수 시드: {RNG_SEED}",
        f"- envoyScore = (0.50×매력 + 0.25×지력 + 0.25×정치) / 999",
        f"- rate = clamp(envoyScore×K − (대상충성/100)×L, {RATE_MIN}, {RATE_MAX})",
        f"- 채택 상수: K={K:.2f}, L={L:.2f}, 내응 게이트 충성>{POACH_LOYALTY_MAX} → 0, 내응 추가 페널티={POACH_GATE_PENALTY}",
        f"- 상성·명성·민심·멸망 보정 가중치 기본 0 (제안, 확인 필요)",
        f"- 전형 사신(860/700/650) envoyScore = {typ_score:.4f}",
        "",
        "## 예시",
        "",
        "| 사례 | 확률 |",
        "|---|---:|",
    ]
    for t, r in examples:
        lines.append(f"| {t} | {r:.1%} |")
    lines += [
        "",
        f"가중치 검증: 600/600/600 충성50 기준, 매력+100 → {d_cha:+.4f}, 지력+100 → {d_int:+.4f}, 정치+100 → {d_pol:+.4f} (매력 효과가 지력·정치의 2배: {abs(d_cha-2*d_int)<1e-9 and abs(d_int-d_pol)<1e-9}).",
        f"대상 충성이 높을수록 등용률 감소: {loy_decreasing}. 상성 기본 가중 0이라 상성 0과 100의 확률이 같음: {aff_same}.",
        "",
        "## 분포 (10,000회)",
        "",
        "| 공식 | 평균 | P10 | P50 | P90 | 최소 | 최대 | 0인 비율 |",
        "|---|---:|---:|---:|---:|---:|---:|---:|",
    ]
    labels = {"recruit_freeish": "등용(재야 충성 40–60)", "persuade": "설득(충성 20–100)", "poach": "내응(게이트+페널티)"}
    for key, lab in labels.items():
        d = report["distributions"][key]
        lines.append(f"| {lab} | {d['mean']:.1%} | {d['p10']:.1%} | {d['p50']:.1%} | {d['p90']:.1%} | {d['min']:.1%} | {d['max']:.1%} | {d['zero_share']:.1%} |")
    lines += ["", "### 등용 히스토그램", "", "| 구간 | 건수 | 비율 |", "|---|---:|---:|"]
    for h in report["distributions"]["recruit_freeish"]["histogram"]:
        bar = "█" * int(h["share"] * 40)
        lines.append(f"| {h['bin']} | {h['count']} | {h['share']:.1%} {bar} |")
    (OUT / "envoy_sim_results.md").write_text("\n".join(lines), encoding="utf-8")
    print("\n".join(lines))
    print("\n--- grid (typical_ok) ---")
    for g in grid:
        mark = " <<<" if g["K"] == K and g["L"] == L else ""
        print(g, mark)


if __name__ == "__main__":
    main()
