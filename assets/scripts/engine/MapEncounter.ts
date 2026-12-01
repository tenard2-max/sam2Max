import { GameState } from '../core/GameState';
import { SeededRng } from '../core/SeededRng';
import { BalanceConfig } from '../data/BalanceConfig';
import { General } from '../data/types';
import { Captive } from './Captive';
import { Command, CommandResult } from './Command';
import { AutoBattle, AutoBattleResult } from './hex/AutoBattle';
import { Recovery } from './hex/Recovery';
import { loadUnitTypes, UnitTypeDef } from './hex/UnitType';

export interface EncounterResult extends CommandResult {
  battle?: AutoBattleResult;
}

/**
 * Map-level 출진 → hex auto-battle entry point.
 * target = 공격 대상 도시코드.
 */
export class MapEncounter {
  private unitTypes: UnitTypeDef[] | null = null;

  async ensureUnitTypes(): Promise<UnitTypeDef[]> {
    if (!this.unitTypes) {
      this.unitTypes = await loadUnitTypes();
    }
    return this.unitTypes;
  }

  setUnitTypes(types: UnitTypeDef[]): void {
    this.unitTypes = types;
  }

  resolve(
    state: GameState,
    cmd: Command,
    balance: BalanceConfig,
    onDefeat: (generalCode: number) => void,
  ): EncounterResult {
    const types = this.unitTypes;
    if (!types) {
      return {
        command: cmd,
        ok: false,
        message: 'unit types not loaded',
      };
    }
    if (!cmd.cityCode || !cmd.target || cmd.generalCode === undefined) {
      return {
        command: cmd,
        ok: false,
        message: '출진 requires cityCode, generalCode, target city',
      };
    }

    const from = state.getCity(cmd.cityCode);
    const to = state.getCity(cmd.target);
    if (!from || from.factionId !== cmd.factionId) {
      return { command: cmd, ok: false, message: 'invalid origin city' };
    }
    if (!to) {
      return { command: cmd, ok: false, message: `unknown target city ${cmd.target}` };
    }
    if (to.factionId === cmd.factionId) {
      return { command: cmd, ok: false, message: 'cannot attack own city' };
    }

    const officer = state.getGeneral(cmd.generalCode);
    if (!officer || officer.cityCode !== from.code) {
      return { command: cmd, ok: false, message: 'officer not in origin city' };
    }

    const defaultType = balance.battle.defaultUnitType;
    const allowed = types.filter((t) => t.worlds.includes(state.world)).map((t) => t.id);
    const unitTypeId = allowed.includes(defaultType) ? defaultType : allowed[0];

    if (to.factionId === null && to.garrison.length === 0 && to.troops <= 0) {
      this.transferCity(state, to.code, cmd.factionId, null);
      this.moveGarrison(state, from, to);
      return {
        command: cmd,
        ok: true,
        message: `occupied empty city ${to.code}`,
      };
    }

    const attackers = (from.garrison.length > 0 ? from.garrison : [cmd.generalCode]).map(
      (code) => ({
        generalCode: code,
        unitTypeId,
        troops: Math.max(
          1,
          Math.floor(from.troops / Math.max(1, from.garrison.length || 1)),
        ),
      }),
    );

    let defenders: Array<{ generalCode: number; unitTypeId: string; troops: number }>;
    if (to.garrison.length > 0) {
      defenders = to.garrison.map((code) => ({
        generalCode: code,
        unitTypeId,
        troops: Math.max(1, Math.floor(to.troops / Math.max(1, to.garrison.length))),
      }));
    } else {
      defenders = [
        {
          generalCode: -1,
          unitTypeId,
          troops: Math.max(1, to.troops),
        },
      ];
    }

    const seed = state.rngSeed + state.turn * 7919 + cmd.generalCode * 13;
    const battle = AutoBattle.run(
      {
        attackers,
        defenders,
        cityDefense: to.defense,
        hasWall: true,
      },
      balance,
      types,
      this.buildGeneralMap(state),
      seed,
    );

    officer.status = '출진';
    from.troops = battle.remainingAttackerTroops;
    to.troops = battle.remainingDefenderTroops;

    if (battle.outcome === 'attacker_win') {
      const defenderCodes = [...to.garrison];
      for (const code of defenderCodes) {
        onDefeat(code);
        const g = state.getGeneral(code);
        if (g) {
          // Soften HP before capture roll (injured bonus applies).
          g.hp = Math.max(1, Math.floor(g.hp * 0.3));
          g.status = '부상';
        }
      }
      const atkForce = attackers.reduce((sum, u) => {
        const cat = state.generalCatalog.get(u.generalCode);
        return sum + (cat?.stats.force ?? 0);
      }, 0);
      const battleRng = new SeededRng(seed);
      Captive.tryCaptureDefenders(
        state,
        defenderCodes,
        cmd.factionId,
        to.code,
        atkForce,
        battleRng,
        balance,
      );
      to.garrison = [];
      const oldOwner = to.factionId;
      this.transferCity(state, to.code, cmd.factionId, oldOwner);
      this.moveGarrison(state, from, to);
      const winnerFaction = state.getFaction(cmd.factionId);
      if (winnerFaction) {
        winnerFaction.prestige = Math.min(100, (winnerFaction.prestige ?? 50) + 1);
      }
      return {
        command: cmd,
        ok: true,
        message: `battle win ${from.code}->${to.code} turns=${battle.turns}`,
        battle,
      };
    }

    if (battle.outcome === 'defender_win') {
      for (const code of from.garrison) {
        onDefeat(code);
      }
      officer.status = '부상';
      officer.hp = Math.max(1, Math.floor(officer.hp * 0.3));
      return {
        command: cmd,
        ok: false,
        message: `battle lose ${from.code}->${to.code} turns=${battle.turns}`,
        battle,
      };
    }

    officer.status = '대기';
    return {
      command: cmd,
      ok: true,
      message: `battle draw ${from.code}->${to.code} turns=${battle.turns}`,
      battle,
    };
  }

  static applyCityRecovery(state: GameState, balance: BalanceConfig): string[] {
    const notes: string[] = [];
    for (const city of state.cities.values()) {
      if (!city.factionId) {
        continue;
      }
      const gain = Recovery.troopRecoveryAmount(
        city.morale,
        balance.battle.troopMax,
        balance.battle.troopRecoveryBase,
        balance.battle.recoveryRate,
      );
      if (gain > 0) {
        city.troops = Math.min(balance.battle.troopMax, city.troops + gain);
        notes.push(`recovery ${city.code} +${gain}`);
      }
    }
    return notes;
  }

  private transferCity(
    state: GameState,
    cityCode: string,
    winnerId: string,
    loserId: string | null,
  ): void {
    const city = state.getCity(cityCode)!;
    city.factionId = winnerId;
    const winner = state.getFaction(winnerId);
    if (winner && !winner.cities.includes(cityCode)) {
      winner.cities.push(cityCode);
    }
    if (loserId) {
      const loser = state.getFaction(loserId);
      if (loser) {
        loser.cities = loser.cities.filter((c) => c !== cityCode);
      }
    }
  }

  private moveGarrison(
    state: GameState,
    from: { code: string; garrison: number[] },
    to: { code: string; garrison: number[] },
  ): void {
    const moving = [...from.garrison];
    for (const code of moving) {
      const g = state.getGeneral(code);
      if (!g) {
        continue;
      }
      g.cityCode = to.code;
      g.status = '대기';
    }
    to.garrison = moving;
    from.garrison = [];
  }

  private buildGeneralMap(state: GameState): Map<number, General> {
    const map = new Map(state.generalCatalog);
    if (!map.has(-1)) {
      map.set(-1, {
        code: -1,
        name: '수비병',
        gender: '남',
        age: 20,
        world: state.world,
        origin: '미분류',
        race: '인간',
        job: '무장',
        stats: {
          force: 400,
          intel: 300,
          politics: 300,
          charm: 300,
          magic: 200,
          science: 200,
          stamina: 400,
        },
      });
    }
    return map;
  }
}
