import { BalanceConfig } from '../data/BalanceConfig';

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export type EnvoyKind = 'recruit' | 'persuade' | 'poach';

/**
 * Envoy score for recruit / persuade / poach (NOT domestic officerPower).
 * envoyScore = (0.50*charm + 0.25*intel + 0.25*politics) / 999
 * baseRate = clamp(envoyScore*K - (targetLoyalty/100)*L + mods, min, max)
 */
export function envoyScore(
  charm: number,
  intel: number,
  politics: number,
  balance: BalanceConfig,
): number {
  const e = balance.envoy ?? defaultEnvoy();
  const div = e.scoreDivisor || 999;
  return (
    (e.charmWeight * charm + e.intelWeight * intel + e.politicsWeight * politics) / div
  );
}

export function recruitRate(
  score: number,
  targetLoyalty: number,
  balance: BalanceConfig,
  optionalMods = 0,
): number {
  const e = balance.envoy ?? defaultEnvoy();
  return clamp(
    score * e.K - (targetLoyalty / 100) * e.L + optionalMods,
    e.rateMin,
    e.rateMax,
  );
}

export function persuadeRate(
  score: number,
  targetLoyalty: number,
  isLord: boolean,
  balance: BalanceConfig,
  optionalMods = 0,
): number {
  if (isLord) {
    return 0;
  }
  return recruitRate(score, targetLoyalty, balance, optionalMods);
}

export function poachRate(
  score: number,
  targetLoyalty: number,
  balance: BalanceConfig,
  optionalMods = 0,
): number {
  const e = balance.envoy ?? defaultEnvoy();
  if (targetLoyalty > e.poachLoyaltyMax) {
    return 0;
  }
  return clamp(
    score * e.K - (targetLoyalty / 100) * e.L - e.poachGatePenalty + optionalMods,
    e.rateMin,
    e.rateMax,
  );
}

export function previewEnvoyRate(
  kind: EnvoyKind,
  charm: number,
  intel: number,
  politics: number,
  targetLoyalty: number,
  balance: BalanceConfig,
  opts?: { isLord?: boolean; optionalMods?: number },
): number {
  const score = envoyScore(charm, intel, politics, balance);
  const mods = opts?.optionalMods ?? 0;
  if (kind === 'persuade') {
    return persuadeRate(score, targetLoyalty, !!opts?.isLord, balance, mods);
  }
  if (kind === 'poach') {
    return poachRate(score, targetLoyalty, balance, mods);
  }
  return recruitRate(score, targetLoyalty, balance, mods);
}

export function recruitGoldCost(
  targetCharm: number,
  targetForce: number,
  balance: BalanceConfig,
): number {
  const e = balance.envoy ?? defaultEnvoy();
  return Math.floor(e.recruitGoldBase + (targetCharm + targetForce) / e.recruitGoldStatDiv);
}

function defaultEnvoy(): NonNullable<BalanceConfig['envoy']> {
  return {
    charmWeight: 0.5,
    intelWeight: 0.25,
    politicsWeight: 0.25,
    scoreDivisor: 999,
    K: 1,
    L: 0.5,
    rateMin: 0,
    rateMax: 0.95,
    affinityWeight: 0,
    prestigeWeight: 0,
    moraleWeight: 0,
    fallenBonus: 0,
    poachLoyaltyMax: 70,
    poachGatePenalty: 0.15,
    failLoyaltyGain: 5,
    loyaltyMin: 0,
    loyaltyMax: 100,
    searchIntelWeight: 0.6,
    searchCharmWeight: 0.2,
    searchMoraleWeight: 0.2,
    searchMin: 0.05,
    searchMax: 0.95,
    searchGoldCost: 50,
    recruitGoldBase: 20,
    recruitGoldStatDiv: 20,
    oneRecruitPerFactionPerTurn: true,
  };
}
