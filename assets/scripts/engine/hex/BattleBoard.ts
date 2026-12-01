import { SeededRng } from '../../core/SeededRng';
import { BalanceConfig } from '../../data/BalanceConfig';
import { General } from '../../data/types';
import { hexDistance, hexEqual, hexInBounds, hexKey, hexStepToward, HexCoord } from './HexGrid';
import { UnitTypeDef } from './UnitType';
import { WallRule, WallState } from './WallRule';

export type BattleSide = 'attacker' | 'defender';

export interface BattleUnit {
  id: string;
  side: BattleSide;
  generalCode: number;
  unitTypeId: string;
  troops: number;
  pos: HexCoord;
  element?: string;
  moved: boolean;
  alive: boolean;
}

export interface AttackResult {
  attackerId: string;
  defenderId: string;
  damage: number;
  killed: boolean;
}

function readStat(general: General, key: string): number {
  const stats = general.stats as unknown as Record<string, number>;
  return stats[key] ?? 0;
}

export class BattleBoard {
  width: number;
  height: number;
  units: BattleUnit[] = [];
  wall: WallState;
  turn = 0;

  constructor(
    private balance: BalanceConfig,
    private unitTypes: Map<string, UnitTypeDef>,
    private generals: Map<number, General>,
    wall: WallState,
  ) {
    this.width = balance.battle.boardWidth;
    this.height = balance.battle.boardHeight;
    this.wall = wall;
  }

  place(unit: BattleUnit): boolean {
    if (!hexInBounds(unit.pos, this.width, this.height)) {
      return false;
    }
    if (this.unitAt(unit.pos)) {
      return false;
    }
    const type = this.unitTypes.get(unit.unitTypeId);
    if (!type) {
      return false;
    }
    unit.troops = Math.min(unit.troops, this.balance.battle.troopMax);
    this.units.push(unit);
    return true;
  }

  unitAt(pos: HexCoord): BattleUnit | null {
    return this.units.find((u) => u.alive && hexEqual(u.pos, pos)) ?? null;
  }

  living(side?: BattleSide): BattleUnit[] {
    return this.units.filter((u) => u.alive && (side ? u.side === side : true));
  }

  combatPower(unit: BattleUnit): number {
    const type = this.unitTypes.get(unit.unitTypeId)!;
    const general = this.generals.get(unit.generalCode)!;
    let primary = readStat(general, type.primaryStat);
    if (type.secondaryStat) {
      primary = (primary + readStat(general, type.secondaryStat)) / 2;
    }
    let power = primary * unit.troops * type.unitCoef;
    power *= WallRule.combatMultiplier(unit.pos, this.wall);
    return power;
  }

  defenseValue(unit: BattleUnit): number {
    const type = this.unitTypes.get(unit.unitTypeId)!;
    const general = this.generals.get(unit.generalCode)!;
    let def =
      type.baseDefense + general.stats.stamina * this.balance.battle.defenseFactor;
    def *= WallRule.combatMultiplier(unit.pos, this.wall);
    return def;
  }

  counterModifier(attackerTypeId: string, defenderTypeId: string): number {
    const atk = this.unitTypes.get(attackerTypeId);
    if (!atk) {
      return 0;
    }
    if (atk.strongAgainst.includes(defenderTypeId)) {
      return this.balance.battle.counterBonus;
    }
    if (atk.weakAgainst.includes(defenderTypeId)) {
      return this.balance.battle.counterPenalty;
    }
    return 0;
  }

  elementModifier(attacker: BattleUnit, defender: BattleUnit): number {
    const atkType = this.unitTypes.get(attacker.unitTypeId);
    const defType = this.unitTypes.get(defender.unitTypeId);
    if (!atkType?.usesElement || !defType?.usesElement) {
      return 0;
    }
    if (!attacker.element || !defender.element) {
      return 0;
    }
    const cycle = this.balance.battle.elementCycle;
    const ai = cycle.indexOf(attacker.element);
    const di = cycle.indexOf(defender.element);
    if (ai < 0 || di < 0) {
      return 0;
    }
    // 화>풍>지>수>화 : attacker beats next in cycle? Spec: 화 > 풍 > 지 > 수 > 화
    // So index i beats (i+1)%4
    if ((ai + 1) % cycle.length === di) {
      return this.balance.battle.counterBonus;
    }
    if ((di + 1) % cycle.length === ai) {
      return this.balance.battle.counterPenalty;
    }
    return 0;
  }

  computeDamage(attacker: BattleUnit, defender: BattleUnit, rng: SeededRng): number {
    const power = this.combatPower(attacker);
    const defense = this.defenseValue(defender);
    let raw = power - defense;
    if (raw < 0) {
      raw = 0;
    }
    const counter = this.counterModifier(attacker.unitTypeId, defender.unitTypeId);
    const element = this.elementModifier(attacker, defender);
    raw *= 1 + counter + element;
    const { randomMin, randomMax } = this.balance.battle;
    const roll = randomMin + rng.next() * (randomMax - randomMin);
    return Math.floor(raw * roll);
  }

  tryAttack(attacker: BattleUnit, defender: BattleUnit, rng: SeededRng): AttackResult | null {
    if (!attacker.alive || !defender.alive) {
      return null;
    }
    const type = this.unitTypes.get(attacker.unitTypeId)!;
    const dist = hexDistance(attacker.pos, defender.pos);
    if (dist < type.rangeMin || dist > type.rangeMax) {
      return null;
    }
    const damage = this.computeDamage(attacker, defender, rng);
    defender.troops = Math.max(0, defender.troops - damage);
    const killed = defender.troops <= 0;
    if (killed) {
      defender.alive = false;
    }
    return {
      attackerId: attacker.id,
      defenderId: defender.id,
      damage,
      killed,
    };
  }

  tryMove(unit: BattleUnit, steps: number): void {
    if (!unit.alive || steps <= 0) {
      return;
    }
    const enemies = this.living(unit.side === 'attacker' ? 'defender' : 'attacker');
    if (enemies.length === 0) {
      return;
    }
    let nearest = enemies[0];
    let best = hexDistance(unit.pos, nearest.pos);
    for (const e of enemies) {
      const d = hexDistance(unit.pos, e.pos);
      if (d < best) {
        best = d;
        nearest = e;
      }
    }
    const type = this.unitTypes.get(unit.unitTypeId)!;
    let remaining = Math.min(steps, type.move);
    while (remaining > 0) {
      const next = hexStepToward(unit.pos, nearest.pos);
      if (hexEqual(next, unit.pos)) {
        break;
      }
      if (!hexInBounds(next, this.width, this.height)) {
        break;
      }
      // Gate lock: attackers cannot enter inside until wall hp 0
      if (
        unit.side === 'attacker' &&
        this.wall.enabled &&
        this.wall.hp > 0 &&
        next.q >= this.wall.insideMinCol
      ) {
        break;
      }
      if (this.unitAt(next)) {
        break;
      }
      unit.pos = next;
      remaining -= 1;
      if (hexDistance(unit.pos, nearest.pos) <= type.rangeMax) {
        break;
      }
    }
  }

  snapshotKey(): string {
    return this.units
      .map(
        (u) =>
          `${u.id}:${u.side}:${u.alive}:${u.troops}:${hexKey(u.pos)}:${u.unitTypeId}`,
      )
      .sort()
      .join('|');
  }
}
