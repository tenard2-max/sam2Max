import { SeededRng } from '../../core/SeededRng';
import { BalanceConfig } from '../../data/BalanceConfig';
import { General } from '../../data/types';
import { AttackResult, BattleBoard, BattleUnit } from './BattleBoard';
import { hexDistance } from './HexGrid';
import { UnitTypeDef } from './UnitType';
import { WallRule, WallState } from './WallRule';

export type BattleOutcome = 'attacker_win' | 'defender_win' | 'draw';

export interface AutoBattleResult {
  outcome: BattleOutcome;
  turns: number;
  boardSnapshot: string;
  attacks: AttackResult[];
  remainingAttackerTroops: number;
  remainingDefenderTroops: number;
  /** Wall HP after battle (0 if no wall / destroyed). */
  remainingWallHp: number;
}

export interface AutoBattleSetup {
  attackers: Array<{
    generalCode: number;
    unitTypeId: string;
    troops: number;
    element?: string;
  }>;
  defenders: Array<{
    generalCode: number;
    unitTypeId: string;
    troops: number;
    element?: string;
  }>;
  cityDefense: number;
  hasWall: boolean;
}

/**
 * Deterministic auto-battle on a hex board (same seed → same result).
 */
export class AutoBattle {
  static run(
    setup: AutoBattleSetup,
    balance: BalanceConfig,
    unitTypes: UnitTypeDef[],
    generals: Map<number, General>,
    seed: number,
  ): AutoBattleResult {
    const typeMap = new Map(unitTypes.map((t) => [t.id, t]));
    const wall: WallState = {
      enabled: setup.hasWall,
      hp: setup.hasWall ? setup.cityDefense : 0,
      insideMinCol: balance.battle.wallInsideMinCol,
      gateCol: balance.battle.gateCol,
      wallBonus: balance.battle.wallBonus,
    };
    const board = new BattleBoard(balance, typeMap, generals, wall);
    const rng = new SeededRng(seed);

    let row = 0;
    for (const a of setup.attackers) {
      const unit: BattleUnit = {
        id: `A${a.generalCode}`,
        side: 'attacker',
        generalCode: a.generalCode,
        unitTypeId: a.unitTypeId,
        troops: a.troops,
        pos: { q: balance.battle.attackerStartCol, r: row % balance.battle.boardHeight },
        element: a.element,
        moved: false,
        alive: true,
      };
      board.place(unit);
      row += 1;
    }
    row = 0;
    for (const d of setup.defenders) {
      const unit: BattleUnit = {
        id: `D${d.generalCode}`,
        side: 'defender',
        generalCode: d.generalCode,
        unitTypeId: d.unitTypeId,
        troops: d.troops,
        pos: {
          q: Math.min(balance.battle.defenderStartCol, balance.battle.boardWidth - 1),
          r: row % balance.battle.boardHeight,
        },
        element: d.element,
        moved: false,
        alive: true,
      };
      board.place(unit);
      row += 1;
    }

    // Tactic phase: highest intel attacker may damage one defender
    this.applyTactic(board, balance, generals, rng);

    const attacks: AttackResult[] = [];
    const maxTurns = balance.battle.maxBattleTurns;

    for (let t = 1; t <= maxTurns; t += 1) {
      board.turn = t;
      if (board.living('attacker').length === 0 || board.living('defender').length === 0) {
        break;
      }

      // Siege chip each turn while wall stands
      if (wall.enabled && wall.hp > 0) {
        const siege = board.living('attacker').reduce((sum, u) => {
          const g = generals.get(u.generalCode);
          return sum + (g?.stats.science ?? 0);
        }, 0);
        WallRule.applySiegeDamage(wall, Math.floor(siege * 0.01));
      }

      for (const side of ['attacker', 'defender'] as const) {
        for (const unit of board.living(side)) {
          const type = typeMap.get(unit.unitTypeId)!;
          board.tryMove(unit, type.move);
          const enemies = board.living(side === 'attacker' ? 'defender' : 'attacker');
          let target = enemies[0];
          let best = Infinity;
          for (const e of enemies) {
            const score = hexDistance(unit.pos, e.pos);
            if (score < best) {
              best = score;
              target = e;
            }
          }
          if (target) {
            const result = board.tryAttack(unit, target, rng);
            if (result) {
              attacks.push(result);
            }
          }
        }
      }
    }

    const atkLeft = board.living('attacker');
    const defLeft = board.living('defender');
    let outcome: BattleOutcome = 'draw';
    if (atkLeft.length > 0 && defLeft.length === 0) {
      outcome = 'attacker_win';
    } else if (defLeft.length > 0 && atkLeft.length === 0) {
      outcome = 'defender_win';
    } else if (wall.hp <= 0 && defLeft.length === 0) {
      outcome = 'attacker_win';
    }

    return {
      outcome,
      turns: board.turn,
      boardSnapshot: board.snapshotKey(),
      attacks,
      remainingAttackerTroops: atkLeft.reduce((s, u) => s + u.troops, 0),
      remainingDefenderTroops: defLeft.reduce((s, u) => s + u.troops, 0),
      remainingWallHp: wall.enabled ? Math.max(0, wall.hp) : 0,
    };
  }

  private static applyTactic(
    board: BattleBoard,
    balance: BalanceConfig,
    generals: Map<number, General>,
    rng: SeededRng,
  ): void {
    const attackers = board.living('attacker');
    if (attackers.length === 0) {
      return;
    }
    let best = attackers[0];
    let bestIntel = generals.get(best.generalCode)?.stats.intel ?? 0;
    for (const u of attackers) {
      const intel = generals.get(u.generalCode)?.stats.intel ?? 0;
      if (intel > bestIntel) {
        bestIntel = intel;
        best = u;
      }
    }
    const rate = (bestIntel / 999) * balance.battle.tacticWeight;
    if (rng.next() >= rate) {
      return;
    }
    const defenders = board.living('defender');
    if (defenders.length === 0) {
      return;
    }
    const target = defenders[Math.floor(rng.next() * defenders.length)];
    const dmg = Math.floor(target.troops * balance.battle.tacticTroopDamageRate);
    target.troops = Math.max(0, target.troops - dmg);
    if (target.troops <= 0) {
      target.alive = false;
    }
  }
}
