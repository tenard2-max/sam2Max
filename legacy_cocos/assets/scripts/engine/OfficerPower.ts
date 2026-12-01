import { BalanceConfig } from '../data/BalanceConfig';
import { CommandType } from './Command';

/** Domestic-only officer contribution (not used for recruit/persuade/poach). */
export type OfficerStatTriple = {
  s1: number;
  s2: number;
  s3: number;
};

/**
 * loyaltyFactor(loyalty) = 0.5 + 0.5 * (loyalty / 100)
 * officerPower = (s1*w1 + s2*w2 + s3*w3) * loyaltyFactor
 */
export function loyaltyFactor(
  loyalty: number,
  balance?: Pick<BalanceConfig, 'officerPower'>,
): number {
  const base = balance?.officerPower?.loyaltyBase ?? 0.5;
  const scale = balance?.officerPower?.loyaltyScale ?? 0.5;
  const L = Math.max(0, Math.min(100, loyalty));
  return base + scale * (L / 100);
}

export function officerPower(
  s1: number,
  s2: number,
  s3: number,
  loyalty: number,
  balance?: Pick<BalanceConfig, 'officerPower'>,
): number {
  const w1 = balance?.officerPower?.w1 ?? 0.5;
  const w2 = balance?.officerPower?.w2 ?? 0.25;
  const w3 = balance?.officerPower?.w3 ?? 0.25;
  return (s1 * w1 + s2 * w2 + s3 * w3) * loyaltyFactor(loyalty, balance);
}

/** Primary/secondary stats for domestic effect amount (50/25/25). */
export function domesticStatTriple(
  type: CommandType,
  stats: {
    force: number;
    intel: number;
    politics: number;
    charm: number;
    magic: number;
    science: number;
    stamina: number;
  },
): OfficerStatTriple | null {
  switch (type) {
    case '농업개발':
      return { s1: stats.politics, s2: stats.intel, s3: stats.charm };
    case '상업개발':
      return { s1: stats.politics, s2: stats.charm, s3: stats.intel };
    case '방어강화':
      return { s1: stats.science, s2: stats.intel, s3: stats.politics };
    case '치수':
      return { s1: stats.intel, s2: stats.politics, s3: stats.science };
    case '선정':
      return { s1: stats.charm, s2: stats.politics, s3: stats.intel };
    case '징병':
      return { s1: stats.politics, s2: stats.force, s3: stats.charm };
    case '훈련':
      return { s1: stats.force, s2: stats.intel, s3: stats.politics };
    case '포상':
      return { s1: stats.charm, s2: stats.politics, s3: stats.intel };
    case '시장거래':
      return { s1: stats.politics, s2: stats.charm, s3: stats.intel };
    case '첩보':
      return { s1: stats.intel, s2: stats.charm, s3: stats.force };
    case '무장보내기':
    case '물자보내기':
      return { s1: stats.politics, s2: stats.intel, s3: stats.charm };
    default:
      return null;
  }
}

export function domesticEffectGain(
  type: CommandType,
  stats: {
    force: number;
    intel: number;
    politics: number;
    charm: number;
    magic: number;
    science: number;
    stamina: number;
  },
  loyalty: number,
  balance: BalanceConfig,
): number {
  const triple = domesticStatTriple(type, stats);
  if (!triple) {
    return 0;
  }
  const power = officerPower(triple.s1, triple.s2, triple.s3, loyalty, balance);
  const eco = balance.economy;
  switch (type) {
    case '농업개발':
      return Math.floor(power * eco.farmCoef);
    case '상업개발':
      return Math.floor(power * eco.tradeCoef);
    case '방어강화':
      return Math.floor(power * eco.defenseCoef);
    case '치수':
      return Math.floor(power * (eco.floodCoef ?? 0.4));
    case '선정':
      return Math.floor(power * (eco.sootheCoef ?? 0.05));
    case '훈련':
      return Math.floor(power * (eco.trainCoef ?? 0.04));
    default:
      return Math.floor(power);
  }
}
