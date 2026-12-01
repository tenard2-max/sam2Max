/**
 * Hex move-cost rules for world map terrain.
 * Desert is passable but costs +1 turn vs plain (moveCost 2).
 * Mountain blocks travel entirely.
 */

export type TerrainKind = 'plain' | 'mountain' | 'desert';

/** Base move cost on plain land (1 turn). */
export const PLAIN_MOVE_COST = 1;
/** Desert surcharge on top of plain. */
export const DESERT_EXTRA_TURN = 1;

export function terrainMoveCost(kind: TerrainKind): number {
  switch (kind) {
    case 'plain':
      return PLAIN_MOVE_COST;
    case 'desert':
      return PLAIN_MOVE_COST + DESERT_EXTRA_TURN;
    case 'mountain':
      return Number.POSITIVE_INFINITY;
    default:
      return PLAIN_MOVE_COST;
  }
}

export function terrainBlocksTravel(kind: TerrainKind): boolean {
  return !Number.isFinite(terrainMoveCost(kind));
}

export function terrainIsOwnable(kind: TerrainKind): boolean {
  // Cities may claim plain/desert; mountains stay wilderness.
  return kind === 'plain' || kind === 'desert';
}
