import { GameState } from '../core/GameState';
import { SeededRng } from '../core/SeededRng';
import { BalanceConfig } from '../data/BalanceConfig';
import { Command, CommandResult } from './Command';
import { canSpendDomesticAction } from './DomesticBudget';
import { envoyScore, poachRate } from './EnvoyScore';

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Search (탐색): reveal 은닉 → 재야.
 * Poach (내응): enemy officer with loyalty ≤ poachLoyaltyMax.
 */
export class Search {
  static searchRate(
    intel: number,
    charm: number,
    morale: number,
    balance: BalanceConfig,
  ): number {
    const e = balance.envoy!;
    return clamp(
      (intel / 999) * e.searchIntelWeight
        + (charm / 999) * e.searchCharmWeight
        + (morale / 100) * e.searchMoraleWeight,
      e.searchMin,
      e.searchMax,
    );
  }

  static apply(
    state: GameState,
    cmd: Command,
    balance: BalanceConfig,
    rng: SeededRng,
  ): CommandResult {
    if (cmd.type !== '탐색') {
      return { command: cmd, ok: false, message: 'not search' };
    }
    if (!cmd.cityCode || cmd.generalCode === undefined) {
      return { command: cmd, ok: false, message: '탐색 needs cityCode, generalCode' };
    }
    const city = state.getCity(cmd.cityCode);
    if (!city || city.factionId !== cmd.factionId) {
      return { command: cmd, ok: false, message: 'invalid city' };
    }
    if (!canSpendDomesticAction(city.actionsLeft)) {
      return { command: cmd, ok: false, message: 'no domestic actions left' };
    }
    const officer = state.getGeneral(cmd.generalCode);
    const cat = state.generalCatalog.get(cmd.generalCode);
    if (!officer || !cat || officer.cityCode !== city.code || officer.status !== '대기') {
      return { command: cmd, ok: false, message: 'invalid search officer' };
    }
    const cost = balance.envoy?.searchGoldCost ?? 50;
    if (city.gold < cost) {
      return { command: cmd, ok: false, message: `insufficient gold for search (need ${cost})` };
    }
    city.gold -= cost;
    city.actionsLeft -= 1;
    const rate = this.searchRate(cat.stats.intel, cat.stats.charm, city.morale, balance);
    if (rng.next() >= rate) {
      return {
        command: cmd,
        ok: false,
        message: `탐색 failed rate=${rate.toFixed(3)}`,
      };
    }
    const hidden = [...state.generals.values()].filter(
      (g) => (g.status === '은닉' || g.hidden) && g.factionId === null,
    );
    if (hidden.length === 0) {
      return {
        command: cmd,
        ok: true,
        message: '탐색 success but no hidden officers nearby',
      };
    }
    const pick = hidden[rng.nextInt(0, hidden.length - 1)];
    pick.status = '재야';
    pick.hidden = false;
    return {
      command: cmd,
      ok: true,
      message: `탐색 revealed ${pick.code}`,
    };
  }

  static applyPoach(
    state: GameState,
    cmd: Command,
    balance: BalanceConfig,
    rng: SeededRng,
    alreadyRecruitedFaction: Set<string>,
  ): CommandResult {
    if (cmd.type !== '내응') {
      return { command: cmd, ok: false, message: 'not poach' };
    }
    if (alreadyRecruitedFaction.has(cmd.factionId)) {
      return { command: cmd, ok: false, message: 'faction already recruited this turn' };
    }
    if (!cmd.cityCode || cmd.generalCode === undefined || !cmd.target) {
      return { command: cmd, ok: false, message: '내응 needs generalCode, cityCode, target' };
    }
    const city = state.getCity(cmd.cityCode);
    if (!city || city.factionId !== cmd.factionId) {
      return { command: cmd, ok: false, message: 'invalid city' };
    }
    if (!canSpendDomesticAction(city.actionsLeft)) {
      return { command: cmd, ok: false, message: 'no domestic actions left' };
    }
    const envoy = state.generalCatalog.get(cmd.generalCode);
    const envoyState = state.getGeneral(cmd.generalCode);
    if (!envoy || !envoyState || envoyState.cityCode !== city.code) {
      return { command: cmd, ok: false, message: 'envoy not in city' };
    }
    const targetCode = Number(cmd.target);
    const target = state.getGeneral(targetCode);
    if (!target || target.factionId === null || target.factionId === cmd.factionId) {
      return { command: cmd, ok: false, message: 'invalid poach target' };
    }
    for (const f of state.factions.values()) {
      if (f.leaderCode === targetCode) {
        return { command: cmd, ok: false, message: 'cannot poach a lord' };
      }
    }
    const maxL = balance.envoy?.poachLoyaltyMax ?? 70;
    if (target.loyalty > maxL) {
      return { command: cmd, ok: false, message: `loyalty ${target.loyalty} > ${maxL}` };
    }
    const score = envoyScore(envoy.stats.charm, envoy.stats.intel, envoy.stats.politics, balance);
    const rate = poachRate(score, target.loyalty, balance);
    city.actionsLeft -= 1;
    alreadyRecruitedFaction.add(cmd.factionId);
    if (rng.next() >= rate) {
      return {
        command: cmd,
        ok: false,
        message: `내응 failed target=${targetCode} rate=${rate.toFixed(3)}`,
      };
    }
    // Remove from old city garrison
    if (target.cityCode) {
      const oldCity = state.getCity(target.cityCode);
      if (oldCity) {
        oldCity.garrison = oldCity.garrison.filter((c) => c !== targetCode);
        if (oldCity.governorCode === targetCode) {
          oldCity.governorCode = null;
        }
      }
    }
    target.factionId = cmd.factionId;
    target.cityCode = city.code;
    target.status = '대기';
    target.loyalty = balance.gameState.initialLoyalty;
    if (!city.garrison.includes(targetCode)) {
      city.garrison.push(targetCode);
    }
    return {
      command: cmd,
      ok: true,
      message: `내응 success target=${targetCode}`,
    };
  }
}
