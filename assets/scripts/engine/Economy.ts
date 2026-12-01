import { GameState } from '../core/GameState';
import { BalanceConfig } from '../data/BalanceConfig';
import { TurnRules } from './Command';
import { domesticActionsMax } from './DomesticBudget';
import { Recovery } from './hex/Recovery';

export interface SettleBreakdown {
  notes: string[];
  taxByFaction: Record<string, number>;
  foodConsumedByCity: Record<string, number>;
}

/**
 * End-of-turn economy: tax → city.gold, food, morale, injury recovery.
 * Then refresh city action budgets for the next turn and re-aggregate faction totals.
 */
export class Economy {
  static settle(state: GameState, balance: BalanceConfig, rules: TurnRules): SettleBreakdown {
    const notes: string[] = [];
    const taxByFaction: Record<string, number> = {};
    const foodConsumedByCity: Record<string, number> = {};
    const eco = balance.economy;
    const dom = balance.domestic;

    if (!rules.settle.enabled) {
      notes.push('settle disabled');
      return { notes, taxByFaction, foodConsumedByCity };
    }

    if (rules.settle.applyTax) {
      for (const city of state.cities.values()) {
        if (!city.factionId) {
          continue;
        }
        const tax = Math.floor(city.commerce * city.population * eco.taxCoef);
        city.gold += tax;
        taxByFaction[city.factionId] = (taxByFaction[city.factionId] ?? 0) + tax;
      }
      notes.push('tax applied');
    } else {
      notes.push('tax deferred');
    }

    if (rules.settle.applyFood) {
      for (const city of state.cities.values()) {
        if (!city.factionId) {
          continue;
        }
        const consume = city.population * eco.foodPerCapita;
        city.food -= consume;
        foodConsumedByCity[city.code] = consume;

        if (city.food < 0 && rules.settle.applyMorale) {
          city.morale = Math.max(
            dom.moraleMin,
            city.morale - dom.foodShortageMoralePenalty,
          );
          notes.push(`morale penalty at ${city.code}`);
        }
      }
      notes.push('food applied');
    } else {
      notes.push('food deferred');
    }

    if (rules.settle.applyInjuryRecovery) {
      let recovered = 0;
      let healed = 0;
      const rate = balance.battle.recoveryRate;
      for (const [code, general] of state.generals) {
        if (general.status !== '부상') {
          continue;
        }
        const catalog = state.generalCatalog.get(code);
        const stamina = catalog?.stats.stamina ?? Math.max(1, general.hp);
        const gain = Recovery.injuryHpRecovery(stamina, rate);
        general.hp = Math.min(stamina, general.hp + gain);
        recovered += 1;
        if (general.hp >= stamina) {
          general.status = '대기';
          healed += 1;
        }
      }
      notes.push(`injury recovery applied (${recovered} injured, ${healed} healed)`);
    } else {
      notes.push('injury recovery deferred');
    }

    if (!rules.settle.applyMorale && rules.settle.applyFood) {
      // morale only via food shortage above when applyMorale true
    } else if (rules.settle.applyMorale) {
      notes.push('morale rules active');
    } else {
      notes.push('morale deferred');
    }

    this.refreshActionBudgets(state, balance);
    this.reaggregateFactionTotals(state);
    notes.push('action budgets refreshed');

    return { notes, taxByFaction, foodConsumedByCity };
  }

  /** Call at turn boundary — freeze actionsMax/Left from current governor politics. */
  static refreshActionBudgets(state: GameState, balance: BalanceConfig): void {
    for (const city of state.cities.values()) {
      if (!city.factionId) {
        city.actionsMax = balance.domestic.baseActionsPerTurn ?? 10;
        city.actionsLeft = city.actionsMax;
        continue;
      }
      let pol: number | null = null;
      if (city.governorCode != null) {
        const g = state.getGeneral(city.governorCode);
        if (g && g.factionId === city.factionId && g.cityCode === city.code) {
          pol = state.generalCatalog.get(city.governorCode)?.stats.politics ?? 0;
        }
      }
      const max = domesticActionsMax(pol, balance);
      city.actionsMax = max;
      city.actionsLeft = max;
    }
  }

  static reaggregateFactionTotals(state: GameState): void {
    for (const faction of state.factions.values()) {
      let food = 0;
      let troops = 0;
      let gold = 0;
      for (const code of faction.cities) {
        const city = state.getCity(code);
        if (!city || city.factionId !== faction.id) {
          continue;
        }
        food += city.food;
        troops += city.troops;
        gold += city.gold;
      }
      faction.food = food;
      faction.troopsTotal = troops;
      faction.gold = gold;
    }
  }
}
