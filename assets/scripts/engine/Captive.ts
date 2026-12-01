import { GameState } from '../core/GameState';
import { SeededRng } from '../core/SeededRng';
import { BalanceConfig } from '../data/BalanceConfig';
import { resolveOriginLabel } from './Affinity';
import { envoyScore, persuadeRate } from './EnvoyScore';
import { Command, CommandResult } from './Command';

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * War captive flow: capture roll, persuade / release / execute / imprison, escape.
 */
export class Captive {
  static captureChance(
    atkForce: number,
    defForce: number,
    injured: boolean,
    balance: BalanceConfig,
  ): number {
    const c = balance.captive!;
    return clamp(
      c.captureBase
        + ((atkForce - defForce) / c.captureForceDiv) * c.captureForceWeight
        + (injured ? c.captureInjuredBonus : 0),
      c.captureMin,
      c.captureMax,
    );
  }

  /** After attacker victory: try capture instead of free-pool dump. */
  static tryCaptureDefenders(
    state: GameState,
    defenderCodes: number[],
    capturerFactionId: string,
    prisonCityCode: string,
    atkForce: number,
    rng: SeededRng,
    balance: BalanceConfig,
  ): { captured: number[]; releasedToFree: number[] } {
    const captured: number[] = [];
    const releasedToFree: number[] = [];
    for (const code of defenderCodes) {
      const g = state.getGeneral(code);
      const cat = state.generalCatalog.get(code);
      if (!g || !cat) {
        continue;
      }
      const injured = g.status === '부상';
      const chance = this.captureChance(atkForce, cat.stats.force, injured, balance);
      if (rng.next() < chance) {
        g.status = '포로';
        g.factionId = null;
        g.cityCode = null;
        g.capturedByFactionId = capturerFactionId;
        g.prisonCityCode = prisonCityCode;
        captured.push(code);
      } else {
        g.status = '재야';
        g.factionId = null;
        g.cityCode = null;
        g.capturedByFactionId = null;
        g.prisonCityCode = null;
        releasedToFree.push(code);
      }
    }
    return { captured, releasedToFree };
  }

  static apply(
    state: GameState,
    cmd: Command,
    balance: BalanceConfig,
    rng: SeededRng,
  ): CommandResult {
    if (!cmd.target) {
      return { command: cmd, ok: false, message: 'captive command needs target' };
    }
    const targetCode = Number(cmd.target);
    const target = state.getGeneral(targetCode);
    if (!target) {
      return { command: cmd, ok: false, message: 'unknown captive' };
    }

    switch (cmd.type) {
      case '설득':
        return this.persuade(state, cmd, targetCode, balance, rng);
      case '석방':
        return this.release(state, cmd, targetCode, balance);
      case '처형':
        return this.execute(state, cmd, targetCode, balance);
      case '투옥':
        return this.imprison(state, cmd, targetCode);
      default:
        return { command: cmd, ok: false, message: 'not a captive command' };
    }
  }

  private static persuade(
    state: GameState,
    cmd: Command,
    targetCode: number,
    balance: BalanceConfig,
    rng: SeededRng,
  ): CommandResult {
    const target = state.getGeneral(targetCode)!;
    if (target.status !== '포로' && target.status !== '투옥') {
      return { command: cmd, ok: false, message: 'target not captive' };
    }
    if (target.capturedByFactionId !== cmd.factionId) {
      return { command: cmd, ok: false, message: 'not your captive' };
    }
    const faction = state.getFaction(cmd.factionId);
    if (faction && faction.leaderCode === targetCode) {
      return { command: cmd, ok: false, message: 'cannot persuade enemy lord' };
    }
    // Check if target is some other faction's lord
    for (const f of state.factions.values()) {
      if (f.leaderCode === targetCode) {
        return { command: cmd, ok: false, message: 'cannot persuade a lord' };
      }
    }
    if (cmd.generalCode === undefined || !cmd.cityCode) {
      return { command: cmd, ok: false, message: '설득 needs generalCode and cityCode' };
    }
    const envoy = state.generalCatalog.get(cmd.generalCode);
    if (!envoy) {
      return { command: cmd, ok: false, message: 'envoy missing' };
    }
    const city = state.getCity(cmd.cityCode);
    if (!city || city.factionId !== cmd.factionId) {
      return { command: cmd, ok: false, message: 'invalid city' };
    }
    const score = envoyScore(envoy.stats.charm, envoy.stats.intel, envoy.stats.politics, balance);
    const rate = persuadeRate(score, target.loyalty, false, balance);
    if (rng.next() >= rate) {
      return {
        command: cmd,
        ok: false,
        message: `설득 failed target=${targetCode} rate=${rate.toFixed(3)}`,
      };
    }
    target.factionId = cmd.factionId;
    target.cityCode = city.code;
    target.status = '대기';
    target.loyalty = balance.gameState.initialLoyalty;
    target.capturedByFactionId = null;
    target.prisonCityCode = null;
    if (!city.garrison.includes(targetCode)) {
      city.garrison.push(targetCode);
    }
    return { command: cmd, ok: true, message: `설득 success target=${targetCode}` };
  }

  private static release(
    state: GameState,
    cmd: Command,
    targetCode: number,
    _balance: BalanceConfig,
  ): CommandResult {
    const target = state.getGeneral(targetCode)!;
    if (target.capturedByFactionId !== cmd.factionId) {
      return { command: cmd, ok: false, message: 'not your captive' };
    }
    // Prefer original faction home city if any city still owned — else 재야
    let homeFaction: string | null = null;
    for (const f of state.factions.values()) {
      if (f.leaderCode === targetCode) {
        homeFaction = f.id;
        break;
      }
    }
    // Find any city of a residual same-origin faction is too heavy; send to 재야
    void homeFaction;
    target.status = '재야';
    target.factionId = null;
    target.cityCode = null;
    target.capturedByFactionId = null;
    target.prisonCityCode = null;
    return { command: cmd, ok: true, message: `석방 target=${targetCode}` };
  }

  private static execute(
    state: GameState,
    cmd: Command,
    targetCode: number,
    balance: BalanceConfig,
  ): CommandResult {
    const target = state.getGeneral(targetCode)!;
    if (target.capturedByFactionId !== cmd.factionId) {
      return { command: cmd, ok: false, message: 'not your captive' };
    }
    const faction = state.getFaction(cmd.factionId);
    if (faction) {
      faction.prestige = Math.max(
        0,
        faction.prestige - (balance.captive?.executePrestigePenalty ?? 10),
      );
      const originT = resolveOriginLabel(state.generalCatalog.get(targetCode) ?? {});
      for (const g of state.generals.values()) {
        if (g.factionId !== cmd.factionId) {
          continue;
        }
        const originG = resolveOriginLabel(state.generalCatalog.get(g.code) ?? {});
        if (originG === originT && originT) {
          g.loyalty = Math.max(
            0,
            g.loyalty - (balance.captive?.executeSameOriginLoyaltyPenalty ?? 5),
          );
        }
      }
    }
    // Remove from maps / prison
    if (target.prisonCityCode) {
      const city = state.getCity(target.prisonCityCode);
      if (city) {
        city.garrison = city.garrison.filter((c) => c !== targetCode);
      }
    }
    state.generals.delete(targetCode);
    return { command: cmd, ok: true, message: `처형 target=${targetCode}` };
  }

  private static imprison(
    state: GameState,
    cmd: Command,
    targetCode: number,
  ): CommandResult {
    const target = state.getGeneral(targetCode)!;
    if (target.capturedByFactionId !== cmd.factionId) {
      return { command: cmd, ok: false, message: 'not your captive' };
    }
    if (!cmd.cityCode) {
      return { command: cmd, ok: false, message: '투옥 needs cityCode' };
    }
    const city = state.getCity(cmd.cityCode);
    if (!city || city.factionId !== cmd.factionId) {
      return { command: cmd, ok: false, message: 'invalid prison city' };
    }
    target.status = '투옥';
    target.prisonCityCode = city.code;
    target.cityCode = null;
    return { command: cmd, ok: true, message: `투옥 target=${targetCode} at ${city.code}` };
  }

  static escapeChance(
    force: number,
    intel: number,
    defense: number,
    balance: BalanceConfig,
  ): number {
    const c = balance.captive!;
    return clamp(
      c.escapeBase
        + (force / 999) * c.escapeForce
        + (intel / 999) * c.escapeIntel
        - (defense / 999) * c.escapeDefense,
      c.escapeMin,
      c.escapeMax,
    );
  }
}
