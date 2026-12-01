import { loadJson } from './JsonRepository';

export interface BalanceConfig {
  economy: {
    taxCoef: number;
    foodPerCapita: number;
    farmCoef: number;
    tradeCoef: number;
    defenseCoef: number;
    floodCoef?: number;
    sootheCoef?: number;
    trainCoef?: number;
    conscriptRatio: number;
  };
  domestic: {
    statClampMin: number;
    statClampMax: number;
    defaultConscriptAmount: number;
    foodShortageMoralePenalty: number;
    moraleMin: number;
    moraleMax: number;
    baseActionsPerTurn?: number;
    politicsDivisor?: number;
    budgetScope?: string;
    budgetFrozenAtTurnStart?: boolean;
    successDifficultyDefault?: number;
    successRateMin?: number;
    successRateMax?: number;
    successBase?: number;
    successScale?: number;
    advisorScope?: string;
    advisorErrorSpan?: number;
    advisorAdviceRecommend?: number;
    advisorAdviceDiscourage?: number;
    rewardGold?: number;
    rewardLoyaltyGain?: number;
    marketSpread?: number;
    transferAdjacentLoss?: number;
    transferRemoteLoss?: number;
    garrisonMax?: number;
    garrisonMin?: number;
    initialFlood?: number;
    initialTraining?: number;
    conscriptMoralePenalty?: number;
  };
  officerPower?: {
    w1: number;
    w2: number;
    w3: number;
    loyaltyBase: number;
    loyaltyScale: number;
  };
  envoy?: {
    charmWeight: number;
    intelWeight: number;
    politicsWeight: number;
    scoreDivisor: number;
    K: number;
    L: number;
    rateMin: number;
    rateMax: number;
    affinityWeight: number;
    prestigeWeight: number;
    moraleWeight: number;
    fallenBonus: number;
    poachLoyaltyMax: number;
    poachGatePenalty: number;
    failLoyaltyGain: number;
    loyaltyMin: number;
    loyaltyMax: number;
    searchIntelWeight: number;
    searchCharmWeight: number;
    searchMoraleWeight: number;
    searchMin: number;
    searchMax: number;
    searchGoldCost: number;
    recruitGoldBase: number;
    recruitGoldStatDiv: number;
    oneRecruitPerFactionPerTurn: boolean;
  };
  captive?: {
    captureBase: number;
    captureForceDiv: number;
    captureForceWeight: number;
    captureInjuredBonus: number;
    captureMin: number;
    captureMax: number;
    executePrestigePenalty: number;
    executeSameOriginLoyaltyPenalty: number;
    escapeBase: number;
    escapeForce: number;
    escapeIntel: number;
    escapeDefense: number;
    escapeMin: number;
    escapeMax: number;
  };
  placement?: {
    min: number;
    max: number;
    scope: string;
    gridRule: string;
    seedXor: number;
    generateGenericOfficers: boolean;
    strictPlacement: boolean;
  };
  officerPick?: {
    maxSelect: number;
    homeGarrisonCap: number;
    lordLocked: boolean;
  };
  combatBonus: {
    combinedBonusCap: number | null;
    sources: Record<string, { type: string; max: number }>;
    itemSlots: unknown[];
    skillSlots: unknown[];
    formationSlots: unknown[];
  };
  /** Legacy keys kept for older recruit tests / fallback. Prefer envoy. */
  recruit: {
    recruitWeight: number;
    moraleWeight: number;
    loyaltyWeight: number;
    failLoyaltyGain: number;
    loyaltyMin: number;
    loyaltyMax: number;
    moraleLoyaltyCoef: number;
    salaryLoyaltyCoef: number;
    salaryGoldPerGeneral: number;
    defeatLoyaltyPenalty: number;
  };
  battle: {
    troopMax: number;
    counterBonus: number;
    counterPenalty: number;
    wallBonus: number;
    recoveryRate: number;
    defenseFactor: number;
    tacticWeight: number;
    maxBattleTurns: number;
    elementCycle: string[];
    boardWidth: number;
    boardHeight: number;
    randomMin: number;
    randomMax: number;
    troopRecoveryBase: number;
    defaultUnitType: string;
    attackerStartCol: number;
    defenderStartCol: number;
    wallInsideMinCol: number;
    gateCol: number;
    tacticTroopDamageRate: number;
  };
  defaults: {
    cityDefense: Record<string, number>;
    cityIndustry: string;
    unknownOrigin: string;
    unknownRace: string;
    unknownJob: string;
  };
  gameState: {
    initialLoyalty: number;
    freePoolLoyalty: number;
    initialMorale: number;
    initialGoldPerCity: number;
    initialFoodPerPopulation: number;
    initialTroopsPerCity: number;
    initialPrestige?: number;
    generalStatuses: string[];
    defaultGeneralStatus: string;
    freePoolStatus?: string;
  };
}

let cached: BalanceConfig | null = null;

export async function loadBalance(): Promise<BalanceConfig> {
  if (cached) {
    return cached;
  }
  cached = await loadJson<BalanceConfig>('balance.json');
  return cached;
}

export function getBalanceCached(): BalanceConfig | null {
  return cached;
}

/** Test helper. */
export function resetBalanceCache(): void {
  cached = null;
}
