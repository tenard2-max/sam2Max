import { GameState } from '../core/GameState';
import { SeededRng } from '../core/SeededRng';
import { BalanceConfig } from '../data/BalanceConfig';
import { Command, CommandResult } from './Command';
import { canSpendDomesticAction } from './DomesticBudget';
import { envoyScore, recruitGoldCost, recruitRate } from './EnvoyScore';

/**
 * Recruit (등용): 재야 (free pool) only.
 * Rate = envoyScore * K - (targetLoyalty/100)*L  (charm 50 / intel 25 / politics 25).
 */
export class Recruit {
  /** @deprecated Prefer previewRate / EnvoyScore. Kept for transitional tests. */
  static successRate(
    charm: number,
    _cityMorale: number,
    targetLoyalty: number,
    balance: BalanceConfig,
    intel = 0,
    politics = 0,
  ): number {
    const score = envoyScore(charm, intel, politics, balance);
    return recruitRate(score, targetLoyalty, balance);
  }

  static previewRate(
    charm: number,
    intel: number,
    politics: number,
    targetLoyalty: number,
    balance: BalanceConfig,
  ): number {
    return recruitRate(envoyScore(charm, intel, politics, balance), targetLoyalty, balance);
  }

  static apply(
    state: GameState,
    cmd: Command,
    balance: BalanceConfig,
    rng: SeededRng,
    alreadyRecruitedFaction: Set<string>,
  ): CommandResult {
    if (cmd.type !== '등용') {
      return { command: cmd, ok: false, message: 'not recruit command' };
    }
    if (alreadyRecruitedFaction.has(cmd.factionId)) {
      return { command: cmd, ok: false, message: 'faction already recruited this turn' };
    }
    if (!cmd.cityCode || cmd.generalCode === undefined || !cmd.target) {
      return {
        command: cmd,
        ok: false,
        message: '등용 requires generalCode, cityCode, target',
      };
    }

    const city = state.getCity(cmd.cityCode);
    if (!city || city.factionId !== cmd.factionId) {
      return { command: cmd, ok: false, message: 'invalid recruit city' };
    }
    if (!canSpendDomesticAction(city.actionsLeft)) {
      return { command: cmd, ok: false, message: 'no domestic actions left' };
    }

    const officer = state.getGeneral(cmd.generalCode);
    const officerCat = state.generalCatalog.get(cmd.generalCode);
    if (!officer || !officerCat || officer.cityCode !== city.code) {
      return { command: cmd, ok: false, message: 'officer not in city' };
    }
    if (officer.status !== '대기') {
      return { command: cmd, ok: false, message: 'officer status blocks recruit' };
    }

    const targetCode = Number(cmd.target);
    if (Number.isNaN(targetCode)) {
      return { command: cmd, ok: false, message: 'invalid target general code' };
    }
    const target = state.getGeneral(targetCode);
    const targetCat = state.generalCatalog.get(targetCode);
    if (!target || !targetCat) {
      return { command: cmd, ok: false, message: `unknown target ${targetCode}` };
    }
    if (target.factionId !== null) {
      return {
        command: cmd,
        ok: false,
        message: 'target already has a faction (free pool only)',
      };
    }
    if (target.status === '은닉' || target.hidden) {
      return { command: cmd, ok: false, message: 'target is hidden; search first' };
    }
    if (target.status !== '재야' && target.status !== '대기') {
      return {
        command: cmd,
        ok: false,
        message: 'target not in free pool (재야)',
      };
    }

    const cost = recruitGoldCost(targetCat.stats.charm, targetCat.stats.force, balance);
    if (city.gold < cost) {
      return { command: cmd, ok: false, message: `insufficient gold for recruit (need ${cost})` };
    }

    const rate = this.previewRate(
      officerCat.stats.charm,
      officerCat.stats.intel,
      officerCat.stats.politics,
      target.loyalty,
      balance,
    );
    city.gold -= cost;
    city.actionsLeft -= 1;
    alreadyRecruitedFaction.add(cmd.factionId);
    const roll = rng.next();

    if (roll < rate) {
      target.factionId = cmd.factionId;
      target.cityCode = city.code;
      target.loyalty = balance.gameState.initialLoyalty;
      target.status = '대기';
      target.hidden = false;
      if (!city.garrison.includes(targetCode)) {
        city.garrison.push(targetCode);
      }
      return {
        command: cmd,
        ok: true,
        message: `등용 success target=${targetCode} rate=${rate.toFixed(3)} roll=${roll.toFixed(3)} cost=${cost}`,
      };
    }

    const failGain = balance.envoy?.failLoyaltyGain ?? balance.recruit.failLoyaltyGain;
    const loyaltyMax = balance.envoy?.loyaltyMax ?? balance.recruit.loyaltyMax;
    target.loyalty = Math.min(loyaltyMax, target.loyalty + failGain);
    return {
      command: cmd,
      ok: false,
      message: `등용 failed target=${targetCode} rate=${rate.toFixed(3)} roll=${roll.toFixed(3)} loyalty=${target.loyalty}`,
    };
  }
}
