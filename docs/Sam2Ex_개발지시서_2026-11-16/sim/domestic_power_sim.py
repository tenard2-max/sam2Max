#!/usr/bin/env python3
"""Domestic officerPower, action budget, and advisor (모사) preview accuracy.

Queue/5x2 batching has been removed. Commands execute one at a time.
Budget = 10 + floor(governor_politics / 30)  (literal raw 0-999 scale).
Advisor shown rate = trueRate + noise, |noise| <= max(0, (999-INT)/999 * 0.30).
"""
from __future__ import annotations
import json
from pathlib import Path

OUT = Path(__file__).resolve().parent


def loyalty_factor(loyalty: float) -> float:
    return 0.5 + 0.5 * (loyalty / 100.0)


def officer_power(a: float, b: float, c: float, loyalty: float) -> float:
    return (a * 0.50 + b * 0.25 + c * 0.25) * loyalty_factor(loyalty)


def action_budget(governor_politics: int | None, base: int = 10, div: int = 30) -> int:
    if governor_politics is None:
        return base
    return base + (int(governor_politics) // div)


def domestic_success(power: float, difficulty: float = 400.0) -> float:
    r = 0.15 + 0.80 * power / (power + difficulty)
    return max(0.05, min(0.95, r))


def advisor_error_max(intel: float, span: float = 0.30) -> float:
    return max(0.0, (999.0 - intel) / 999.0 * span)


def main() -> None:
    examples = [
        ("표준 문관 정치800 지력600 매력400 충성80", 800, 600, 400, 80),
        ("저충성 동일 스탯 충성20", 800, 600, 400, 20),
        ("만충 만스탯 999/999/999 충성100", 999, 999, 999, 100),
        ("무능 저충성 100/80/60 충성0", 100, 80, 60, 0),
    ]
    rows = []
    for title, a, b, c, loy in examples:
        pwr = officer_power(a, b, c, loy)
        rate = domestic_success(pwr)
        rows.append({
            "title": title,
            "power": round(pwr, 2),
            "loyalty_factor": round(loyalty_factor(loy), 3),
            "farm_gain_coef2": int(pwr * 2.0),
            "old_product_farm": int(b * a * 0.5),
            "success_rate": round(rate, 4),
        })

    budgets = []
    for label, pol in [
        ("성주 없음", None),
        ("사용자 예시 정치 90", 90),
        ("데이터 최소권 정치 150", 150),
        ("데이터 중앙값 정치 640", 640),
        ("데이터 평균 근처 정치 670", 670),
        ("데이터 최대권 정치 980", 980),
        ("상한 정치 999", 999),
    ]:
        b = action_budget(pol)
        budgets.append({
            "label": label,
            "politics": pol,
            "bonus": 0 if pol is None else pol // 30,
            "budget": b,
        })

    # Advisor accuracy at a true rate 0.625 (585 power vs difficulty 400)
    true_rate = domestic_success(585.0)
    advisor = []
    for intel in (100, 300, 600, 900, 950, 999):
        em = advisor_error_max(intel)
        advisor.append({
            "intel": intel,
            "error_max_pp": round(em * 100, 2),
            "shown_low": round(max(0, true_rate - em), 4),
            "shown_high": round(min(1, true_rate + em), 4),
            "exact": em == 0,
        })

    report = {
        "officer_examples": rows,
        "budgets": budgets,
        "true_success_example": round(true_rate, 4),
        "advisor": advisor,
        "note": "Politics is 0-999 in this project. Literal floor(pol/30) on raw values makes median officers grant +21 actions (budget 31).",
    }
    (OUT / "domestic_sim_results.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    lines = ["# 내정 수행 위력·행동 횟수·모사 정확도 시뮬레이션", ""]
    lines += ["## 수행 위력과 내정 성공률 제안", "",
              "| 사례 | 충성계수 | 위력 | 농업(coef 2.0) | 제안 성공률 (난이도 400) | 구공식(지력×정치×0.5) |",
              "|---|---:|---:|---:|---:|---:|"]
    for r in rows:
        lines.append(f"| {r['title']} | {r['loyalty_factor']:.2f} | {r['power']:.1f} | {r['farm_gain_coef2']} | {r['success_rate']:.1%} | {r['old_product_farm']:,} |")
    lines += ["", "성공률 제안: `clamp(0.15 + 0.80 * officerPower / (officerPower + 400), 0.05, 0.95)`. 기존 명령은 확정 성공이었으나, 모사가 성공률을 보여 주려면 굴림이 필요하다.", ""]
    lines += ["## 도시 행동 횟수 `10 + floor(성주 정치 / 30)` (원값 그대로)", "",
              "| 성주 | 정치 | 추가 | 턴 한도 |",
              "|---|---:|---:|---:|"]
    for b in budgets:
        pol = "—" if b["politics"] is None else b["politics"]
        lines.append(f"| {b['label']} | {pol} | {b['bonus']} | {b['budget']} |")
    lines += ["",
              "프로젝트 능력치는 0–999이다(데이터 3000명 정치 최소 150, 중앙값 640, 최대 980, 99 이하는 0명). 사용자 예시 「90이면 +3」은 수식 그대로면 맞지만, 실제 장수에게 적용하면 한 도시가 턴당 30회 안팎이 된다. 기본안은 원문 그대로 적용하고, 스케일 대안(예: `floor(정치/300)` → 900이면 +3)은 열린 질문이다.", ""]
    lines += [f"## 모사 표시 오차 (참 성공률 {true_rate:.1%} 기준, 오차 폭 ±(999−지력)/999×30%p)", "",
              "| 모사 지력 | 최대 오차 | 표시 가능 구간 | 정확 |",
              "|---:|---:|---|---|"]
    for a in advisor:
        lines.append(f"| {a['intel']} | ±{a['error_max_pp']:.1f}%p | {a['shown_low']:.1%}–{a['shown_high']:.1%} | {'예 (오차 0)' if a['exact'] else '아니오'} |")
    lines += ["", "모사 없음: 숫자를 보여 주지 않고 `?`. 지력 999면 참 확률과 동일."]
    (OUT / "domestic_sim_results.md").write_text("\n".join(lines), encoding="utf-8")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
