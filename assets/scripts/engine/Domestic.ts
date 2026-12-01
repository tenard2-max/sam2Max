import { GameState } from '../core/GameState';
import { SeededRng } from '../core/SeededRng';
import { BalanceConfig } from '../data/BalanceConfig';
import { Command, CommandResult, CommandType } from './Command';
import { canSpendDomesticAction } from './DomesticBudget';
import {
  domesticEffectGain,
  domesticStatTriple,
  officerPower,
} from './OfficerPower';
import { domesticSuccessRate } from './DomesticSuccess';

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

const ROLLED_TYPES = new Set<CommandType>([
  '농업개발',
  '상업개발',
  '방어강화',
  '치수',
  '선정',
  '훈련',
  '징병',
  '포상',
  '시장거래',
  '첩보',
]);

/**
 * Domestic commands — officerPower 50/25/25 + loyalty; city action budget.
 * Optional rng: when provided, rolled commands use domesticSuccessRate.
 */
export class Domestic {
  static apply(
    state: GameState,
    cmd: Command,
    balance: BalanceConfig,
    rng?: SeededRng,
  ): CommandResult {
    if (!cmd.cityCode) {
      return { command: cmd, ok: false, message: 'cityCode required' };
    }
    const city = state.getCity(cmd.cityCode);
    if (!city) {
      return { command: cmd, ok: false, message: `unknown city ${cmd.cityCode}` };
    }
    if (city.factionId !== cmd.factionId) {
      return { command: cmd, ok: false, message: 'city not owned by faction' };
    }

    if (cmd.type === '무장보내기') {
      return this.applyMoveOfficer(state, cmd, balance);
    }
    if (cmd.type === '물자보내기') {
      return this.applyTransferGoods(state, cmd, balance);
    }

    if (!canSpendDomesticAction(city.actionsLeft)) {
      return { command: cmd, ok: false, message: 'no domestic actions left' };
    }

    const officerCode = this.resolveOfficer(state, cmd);
    if (officerCode === null) {
      return { command: cmd, ok: false, message: 'no domestic officer in city' };
    }
    const catalog = state.generalCatalog.get(officerCode);
    const officer = state.getGeneral(officerCode);
    if (!catalog || !officer) {
      return { command: cmd, ok: false, message: `officer catalog missing ${officerCode}` };
    }

    const skip = new Set([
      '부상',
      '이탈',
      '포로',
      '투옥',
      '은닉',
      '재야',
      '출진',
    ]);
    if (skip.has(officer.status)) {
      return { command: cmd, ok: false, message: `officer status blocks domestic: ${officer.status}` };
    }

    const triple = domesticStatTriple(cmd.type, catalog.stats);
    const power = triple
      ? officerPower(triple.s1, triple.s2, triple.s3, officer.loyalty, balance)
      : 0;

    // Spend action after qualification (실패 굴림도 소모).
    city.actionsLeft -= 1;

    if (ROLLED_TYPES.has(cmd.type) && rng) {
      const rate = domesticSuccessRate(power, balance);
      const roll = rng.next();
      if (roll >= rate) {
        return {
          command: cmd,
          ok: false,
          message: `${cmd.type} failed rate=${rate.toFixed(3)} roll=${roll.toFixed(3)} (actions ${city.actionsLeft}/${city.actionsMax})`,
        };
      }
    }

    const eco = balance.economy;
    const dom = balance.domestic;

    switch (cmd.type) {
      case '농업개발': {
        const gain = domesticEffectGain(cmd.type, catalog.stats, officer.loyalty, balance);
        city.food += gain;
        return {
          command: cmd,
          ok: true,
          message: `농업개발 +${gain} food (officer ${officerCode}, left ${city.actionsLeft}/${city.actionsMax})`,
        };
      }
      case '상업개발': {
        const gain = domesticEffectGain(cmd.type, catalog.stats, officer.loyalty, balance);
        city.commerce = clamp(city.commerce + gain, dom.statClampMin, dom.statClampMax);
        return {
          command: cmd,
          ok: true,
          message: `상업개발 commerce=${city.commerce} (officer ${officerCode})`,
        };
      }
      case '방어강화': {
        const gain = domesticEffectGain(cmd.type, catalog.stats, officer.loyalty, balance);
        city.defense = clamp(city.defense + gain, dom.statClampMin, dom.statClampMax);
        return {
          command: cmd,
          ok: true,
          message: `방어강화 defense=${city.defense} (officer ${officerCode})`,
        };
      }
      case '치수': {
        const gain = domesticEffectGain(cmd.type, catalog.stats, officer.loyalty, balance);
        city.flood = clamp(city.flood + gain, dom.statClampMin, dom.statClampMax);
        return {
          command: cmd,
          ok: true,
          message: `치수 flood=${city.flood} (officer ${officerCode})`,
        };
      }
      case '선정': {
        const gain = domesticEffectGain(cmd.type, catalog.stats, officer.loyalty, balance);
        city.morale = clamp(city.morale + gain, dom.moraleMin, dom.moraleMax);
        return {
          command: cmd,
          ok: true,
          message: `선정 morale=${city.morale} (officer ${officerCode})`,
        };
      }
      case '훈련': {
        const gain = domesticEffectGain(cmd.type, catalog.stats, officer.loyalty, balance);
        city.training = clamp(city.training + gain, 0, 100);
        return {
          command: cmd,
          ok: true,
          message: `훈련 training=${city.training} (officer ${officerCode})`,
        };
      }
      case '징병': {
        const amount = this.resolveConscriptAmount(cmd, balance);
        const popLoss = amount * eco.conscriptRatio;
        if (city.population < popLoss) {
          // Refund action — start failed
          city.actionsLeft += 1;
          return { command: cmd, ok: false, message: 'insufficient population for conscript' };
        }
        city.population -= popLoss;
        city.troops += amount;
        city.morale = clamp(
          city.morale - (dom.conscriptMoralePenalty ?? 2),
          dom.moraleMin,
          dom.moraleMax,
        );
        const faction = state.getFaction(cmd.factionId);
        if (faction) {
          faction.troopsTotal += amount;
        }
        return {
          command: cmd,
          ok: true,
          message: `징병 +${amount} troops, population -${popLoss}`,
        };
      }
      case '포상': {
        const rewardGold = dom.rewardGold ?? 50;
        const loyaltyGain = dom.rewardLoyaltyGain ?? 8;
        if (city.gold < rewardGold) {
          city.actionsLeft += 1;
          return { command: cmd, ok: false, message: 'insufficient city gold for reward' };
        }
        const targetCode = cmd.target ? Number(cmd.target) : officerCode;
        const target = state.getGeneral(targetCode);
        if (!target || target.factionId !== cmd.factionId || target.cityCode !== city.code) {
          city.actionsLeft += 1;
          return { command: cmd, ok: false, message: 'invalid reward target' };
        }
        city.gold -= rewardGold;
        target.loyalty = clamp(
          target.loyalty + loyaltyGain,
          balance.recruit.loyaltyMin,
          balance.recruit.loyaltyMax,
        );
        return {
          command: cmd,
          ok: true,
          message: `포상 target=${targetCode} loyalty=${target.loyalty}`,
        };
      }
      case '시장거래': {
        // Simple: buy food with gold or sell food for gold using marketSpread.
        const spread = dom.marketSpread ?? 0.1;
        const amount = cmd.amountGold ?? 0;
        if (amount > 0) {
          if (city.gold < amount) {
            city.actionsLeft += 1;
            return { command: cmd, ok: false, message: 'insufficient gold for market buy' };
          }
          city.gold -= amount;
          city.food += Math.floor(amount * (1 - spread));
        } else if (cmd.amountFood && cmd.amountFood > 0) {
          if (city.food < cmd.amountFood) {
            city.actionsLeft += 1;
            return { command: cmd, ok: false, message: 'insufficient food for market sell' };
          }
          city.food -= cmd.amountFood;
          city.gold += Math.floor(cmd.amountFood * (1 - spread));
        } else {
          city.actionsLeft += 1;
          return { command: cmd, ok: false, message: 'market requires amountGold or amountFood' };
        }
        return {
          command: cmd,
          ok: true,
          message: `시장거래 gold=${city.gold} food=${city.food}`,
        };
      }
      default:
        city.actionsLeft += 1;
        return { command: cmd, ok: false, message: `not a domestic numeric command: ${cmd.type}` };
    }
  }

  static previewFarmGain(
    politics: number,
    intel: number,
    charm: number,
    loyalty: number,
    farmCoef: number,
    balance?: BalanceConfig,
  ): number {
    const power = officerPower(politics, intel, charm, loyalty, balance);
    return Math.floor(power * farmCoef);
  }

  static previewTradeGain(
    politics: number,
    charm: number,
    intel: number,
    loyalty: number,
    tradeCoef: number,
    balance?: BalanceConfig,
  ): number {
    const power = officerPower(politics, charm, intel, loyalty, balance);
    return Math.floor(power * tradeCoef);
  }

  static previewDefenseGain(
    science: number,
    intel: number,
    politics: number,
    loyalty: number,
    defenseCoef: number,
    balance?: BalanceConfig,
  ): number {
    const power = officerPower(science, intel, politics, loyalty, balance);
    return Math.floor(power * defenseCoef);
  }

  static previewTax(commerce: number, population: number, taxCoef: number): number {
    return Math.floor(commerce * population * taxCoef);
  }

  static previewFoodConsume(population: number, foodPerCapita: number): number {
    return population * foodPerCapita;
  }

  private static applyMoveOfficer(
    state: GameState,
    cmd: Command,
    balance: BalanceConfig,
  ): CommandResult {
    if (!cmd.cityCode || !cmd.targetCityCode || cmd.generalCode === undefined) {
      return {
        command: cmd,
        ok: false,
        message: '무장보내기 requires generalCode, cityCode, targetCityCode',
      };
    }
    const from = state.getCity(cmd.cityCode);
    const to = state.getCity(cmd.targetCityCode);
    if (!from || !to) {
      return { command: cmd, ok: false, message: 'unknown city' };
    }
    if (from.factionId !== cmd.factionId || to.factionId !== cmd.factionId) {
      return { command: cmd, ok: false, message: 'both cities must be owned' };
    }
    if (from.code === to.code) {
      return { command: cmd, ok: false, message: 'same city' };
    }
    if (!canSpendDomesticAction(from.actionsLeft)) {
      return { command: cmd, ok: false, message: 'no domestic actions left' };
    }
    const max = balance.domestic.garrisonMax ?? 12;
    if (to.garrison.length >= max) {
      return { command: cmd, ok: false, message: `destination garrison full (${max})` };
    }
    const g = state.getGeneral(cmd.generalCode);
    if (!g || g.cityCode !== from.code || g.factionId !== cmd.factionId || g.status !== '대기') {
      return { command: cmd, ok: false, message: 'officer not available to move' };
    }
    from.actionsLeft -= 1;
    from.garrison = from.garrison.filter((c) => c !== cmd.generalCode);
    to.garrison.push(cmd.generalCode!);
    g.cityCode = to.code;
    if (from.governorCode === cmd.generalCode) {
      from.governorCode = null;
    }
    return {
      command: cmd,
      ok: true,
      message: `무장보내기 ${cmd.generalCode} → ${to.code}`,
    };
  }

  private static applyTransferGoods(
    state: GameState,
    cmd: Command,
    balance: BalanceConfig,
  ): CommandResult {
    if (!cmd.cityCode || !cmd.targetCityCode) {
      return {
        command: cmd,
        ok: false,
        message: '물자보내기 requires cityCode, targetCityCode',
      };
    }
    const from = state.getCity(cmd.cityCode);
    const to = state.getCity(cmd.targetCityCode);
    if (!from || !to) {
      return { command: cmd, ok: false, message: 'unknown city' };
    }
    if (from.factionId !== cmd.factionId || to.factionId !== cmd.factionId) {
      return { command: cmd, ok: false, message: 'both cities must be owned' };
    }
    if (!canSpendDomesticAction(from.actionsLeft)) {
      return { command: cmd, ok: false, message: 'no domestic actions left' };
    }
    const gold = Math.max(0, cmd.amountGold ?? 0);
    const food = Math.max(0, cmd.amountFood ?? 0);
    const troops = Math.max(0, cmd.amountTroops ?? 0);
    if (gold + food + troops <= 0) {
      return { command: cmd, ok: false, message: 'transfer amounts all zero' };
    }
    if (from.gold < gold || from.food < food || from.troops < troops) {
      return { command: cmd, ok: false, message: 'insufficient resources' };
    }
    const officerCode = this.resolveOfficer(state, cmd);
    if (officerCode === null) {
      return { command: cmd, ok: false, message: 'no domestic officer in city' };
    }

    from.actionsLeft -= 1;
    const lossRate = balance.domestic.transferRemoteLoss ?? 0.05;
    from.gold -= gold;
    from.food -= food;
    from.troops -= troops;
    const arriveGold = Math.floor(gold * (1 - lossRate));
    const arriveFood = Math.floor(food * (1 - lossRate));
    const arriveTroops = Math.floor(troops * (1 - lossRate));
    to.gold += arriveGold;
    to.food += arriveFood;
    to.troops += arriveTroops;
    return {
      command: cmd,
      ok: true,
      message: `물자보내기 → ${to.code} gold+${arriveGold} food+${arriveFood} troops+${arriveTroops}`,
    };
  }

  private static resolveConscriptAmount(cmd: Command, balance: BalanceConfig): number {
    if (cmd.target !== undefined && cmd.target !== '') {
      const parsed = Number(cmd.target);
      if (!Number.isNaN(parsed) && parsed > 0) {
        return parsed;
      }
    }
    return balance.domestic.defaultConscriptAmount;
  }

  private static resolveOfficer(state: GameState, cmd: Command): number | null {
    const city = state.getCity(cmd.cityCode!);
    if (!city) {
      return null;
    }

    if (cmd.generalCode !== undefined) {
      const g = state.getGeneral(cmd.generalCode);
      if (!g || g.cityCode !== city.code || g.factionId !== cmd.factionId) {
        return null;
      }
      return cmd.generalCode;
    }

    // Highest primary (s1) for this command among garrison.
    let bestCode: number | null = null;
    let bestScore = -1;
    for (const code of city.garrison) {
      const cat = state.generalCatalog.get(code);
      const st = state.getGeneral(code);
      if (!cat || !st || st.factionId !== cmd.factionId) {
        continue;
      }
      if (st.status !== '대기') {
        continue;
      }
      const triple = domesticStatTriple(cmd.type, cat.stats);
      const score = triple ? triple.s1 : Math.max(cat.stats.intel, cat.stats.politics);
      if (score > bestScore) {
        bestScore = score;
        bestCode = code;
      }
    }
    return bestCode;
  }
}
