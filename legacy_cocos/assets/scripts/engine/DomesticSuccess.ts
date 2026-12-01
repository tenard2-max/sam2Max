import { BalanceConfig } from '../data/BalanceConfig';

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * successRate = clamp(base + scale * power / (power + difficulty), min, max)
 * Default: 0.15 + 0.80 * p/(p+400) → power 585 ≈ 0.625
 */
export function domesticSuccessRate(power: number, balance: BalanceConfig): number {
  const d = balance.domestic;
  const difficulty = d.successDifficultyDefault ?? 400;
  const base = d.successBase ?? 0.15;
  const scale = d.successScale ?? 0.8;
  const min = d.successRateMin ?? 0.05;
  const max = d.successRateMax ?? 0.95;
  const p = Math.max(0, power);
  return clamp(base + scale * (p / (p + difficulty)), min, max);
}

/** Advisor display noise span: (999 - intel) / 999 * advisorErrorSpan */
export function advisorErrorMax(advisorIntel: number, balance: BalanceConfig): number {
  const span = balance.domestic.advisorErrorSpan ?? 0.3;
  const intel = Math.max(0, Math.min(999, advisorIntel));
  return Math.max(0, ((999 - intel) / 999) * span);
}

export function advisorShownRate(
  trueRate: number,
  advisorIntel: number,
  noise01: number,
  balance: BalanceConfig,
): number {
  const err = advisorErrorMax(advisorIntel, balance);
  const noise = (noise01 * 2 - 1) * err;
  return clamp(trueRate + noise, 0, 1);
}

export function advisorAdvice(
  shownRate: number,
  balance: BalanceConfig,
): '추천' | '보통' | '비추천' {
  const rec = balance.domestic.advisorAdviceRecommend ?? 0.5;
  const disc = balance.domestic.advisorAdviceDiscourage ?? 0.3;
  if (shownRate >= rec) {
    return '추천';
  }
  if (shownRate < disc) {
    return '비추천';
  }
  return '보통';
}
