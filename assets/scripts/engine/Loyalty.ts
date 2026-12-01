import { GameState } from '../core/GameState';
import { BalanceConfig } from '../data/BalanceConfig';

export interface LoyaltyUpdateNote {
  code: number;
  delta: number;
  loyalty: number;
}

/**
 * Per-turn loyalty: 민심 보정 + 봉록 보정 − 패전 보정.
 * defeatCodes: generals who lost a battle this turn (filled by battle step later).
 */
export class Loyalty {
  static applyTurn(
    state: GameState,
    balance: BalanceConfig,
    defeatCodes: Set<number> = new Set(),
  ): LoyaltyUpdateNote[] {
    const r = balance.recruit;
    const notes: LoyaltyUpdateNote[] = [];

    for (const general of state.generals.values()) {
      if (general.factionId === null) {
        continue;
      }
      const faction = state.getFaction(general.factionId);
      if (!faction) {
        continue;
      }

      let moralePart = 0;
      if (general.cityCode) {
        const city = state.getCity(general.cityCode);
        if (city) {
          moralePart = city.morale * r.moraleLoyaltyCoef;
        }
      }

      const memberCount = [...state.generals.values()].filter(
        (g) => g.factionId === faction.id,
      ).length;
      const goldPer = faction.gold / Math.max(1, memberCount);
      const salaryPart =
        goldPer >= r.salaryGoldPerGeneral ? r.salaryLoyaltyCoef * 10 : 0;

      const defeatPart = defeatCodes.has(general.code) ? r.defeatLoyaltyPenalty : 0;
      const delta = Math.floor(moralePart + salaryPart - defeatPart);
      general.loyalty = Math.max(
        r.loyaltyMin,
        Math.min(r.loyaltyMax, general.loyalty + delta),
      );
      notes.push({ code: general.code, delta, loyalty: general.loyalty });
    }

    return notes;
  }
}
