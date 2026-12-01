import { HexCoord } from './HexGrid';

export interface WallState {
  enabled: boolean;
  hp: number;
  insideMinCol: number;
  gateCol: number;
  wallBonus: number;
}

export class WallRule {
  static isInside(pos: HexCoord, wall: WallState): boolean {
    if (!wall.enabled || wall.hp <= 0) {
      return false;
    }
    return pos.q >= wall.insideMinCol;
  }

  /** Attack/defense multiplier for a unit standing inside intact walls. */
  static combatMultiplier(pos: HexCoord, wall: WallState): number {
    return this.isInside(pos, wall) ? 1 + wall.wallBonus : 1;
  }

  static applySiegeDamage(wall: WallState, damage: number): void {
    if (!wall.enabled) {
      return;
    }
    wall.hp = Math.max(0, wall.hp - Math.max(0, damage));
  }
}
