import { BalanceConfig } from '../data/BalanceConfig';

/**
 * actionsMax = baseActionsPerTurn + floor(governorPolitics / politicsDivisor)
 * Default divisor 200 (e.g. politics 400 → +2, 999 → +4). No governor → base only.
 */
export function domesticActionsMax(
  governorPolitics: number | null | undefined,
  balance: BalanceConfig,
): number {
  const base = balance.domestic.baseActionsPerTurn ?? 10;
  const div = balance.domestic.politicsDivisor ?? 200;
  if (governorPolitics == null || !Number.isFinite(governorPolitics)) {
    return base;
  }
  const p = Math.max(0, Math.floor(governorPolitics));
  return base + Math.floor(p / div);
}

export function canSpendDomesticAction(actionsLeft: number): boolean {
  return actionsLeft > 0;
}
