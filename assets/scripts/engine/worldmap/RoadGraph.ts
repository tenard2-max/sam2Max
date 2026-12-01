import { HexCoord, hexDistance, hexKey, hexNeighbors } from '../hex/HexGrid';
import { TerrainKind, terrainBlocksTravel, terrainMoveCost } from './TerrainMove';

export interface RoadPath {
  fromCity: string;
  toCity: string;
  hexes: HexCoord[];
  cost: number;
}

export interface RoadGraphData {
  roads: RoadPath[];
  /** Unique hexes that carry a road (for tile sprites). Mountains never included. */
  roadHexes: HexCoord[];
}

/**
 * Build stone/dirt roads between nearby cities.
 * Mountains block; desert is passable at moveCost 2.
 */
export function buildRoadGraph(
  cityToHexes: Map<string, HexCoord[]>,
  terrain: Map<string, TerrainKind>,
  landSet: Set<string>,
  nearest = 2,
): RoadGraphData {
  const seeds = new Map<string, HexCoord>();
  for (const [code, hexes] of cityToHexes) {
    if (hexes.length > 0) {
      seeds.set(code, hexes[0]);
    }
  }
  const codes = Array.from(seeds.keys()).sort((a, b) => a.localeCompare(b));
  const roads: RoadPath[] = [];
  const roadKeySet = new Set<string>();
  const linked = new Set<string>();

  for (const a of codes) {
    const sa = seeds.get(a)!;
    const neighbors = codes
      .filter((b) => b !== a)
      .map((b) => ({ b, d: hexDistance(sa, seeds.get(b)!) }))
      .sort((x, y) => x.d - y.d || x.b.localeCompare(y.b))
      .slice(0, nearest);

    for (const { b } of neighbors) {
      const edgeKey = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (linked.has(edgeKey)) {
        continue;
      }
      const path = findPath(sa, seeds.get(b)!, terrain, landSet);
      if (!path) {
        continue;
      }
      linked.add(edgeKey);
      roads.push({ fromCity: a, toCity: b, hexes: path.hexes, cost: path.cost });
      for (const h of path.hexes) {
        const k = hexKey(h);
        const kind = terrain.get(k) ?? 'plain';
        if (terrainBlocksTravel(kind)) {
          continue;
        }
        roadKeySet.add(k);
      }
    }
  }

  const roadHexes: HexCoord[] = [];
  const seen = new Set<string>();
  for (const r of roads) {
    for (const h of r.hexes) {
      const k = hexKey(h);
      if (seen.has(k) || !roadKeySet.has(k)) {
        continue;
      }
      seen.add(k);
      roadHexes.push(h);
    }
  }

  return { roads, roadHexes };
}

/**
 * Hex path cost between two cells (for Move/Road logic).
 * Returns null if blocked (no path avoiding mountains).
 */
export function pathMoveCost(
  from: HexCoord,
  to: HexCoord,
  terrain: Map<string, TerrainKind>,
  landSet: Set<string>,
): number | null {
  const path = findPath(from, to, terrain, landSet);
  return path ? path.cost : null;
}

function findPath(
  start: HexCoord,
  goal: HexCoord,
  terrain: Map<string, TerrainKind>,
  landSet: Set<string>,
): { hexes: HexCoord[]; cost: number } | null {
  const startKey = hexKey(start);
  const goalKey = hexKey(goal);
  if (startKey === goalKey) {
    return { hexes: [start], cost: 0 };
  }

  const dist = new Map<string, number>();
  const cameFrom = new Map<string, HexCoord>();
  const open: Array<{ h: HexCoord; k: string; d: number }> = [{ h: start, k: startKey, d: 0 }];
  dist.set(startKey, 0);

  let guard = landSet.size * 4 + 8;
  while (open.length > 0 && guard > 0) {
    guard -= 1;
    let bestIdx = 0;
    for (let i = 1; i < open.length; i += 1) {
      if (open[i].d < open[bestIdx].d) {
        bestIdx = i;
      }
    }
    const cur = open.splice(bestIdx, 1)[0];
    if (cur.k === goalKey) {
      break;
    }
    if ((dist.get(cur.k) ?? Number.POSITIVE_INFINITY) < cur.d) {
      continue;
    }
    for (const n of hexNeighbors(cur.h)) {
      const nk = hexKey(n);
      if (!landSet.has(nk)) {
        continue;
      }
      const kind = terrain.get(nk) ?? 'plain';
      if (terrainBlocksTravel(kind)) {
        continue;
      }
      const step = terrainMoveCost(kind);
      const nd = cur.d + step;
      if (nd < (dist.get(nk) ?? Number.POSITIVE_INFINITY)) {
        dist.set(nk, nd);
        cameFrom.set(nk, cur.h);
        open.push({ h: n, k: nk, d: nd });
      }
    }
  }

  if (!dist.has(goalKey)) {
    return null;
  }

  const hexes: HexCoord[] = [];
  let cur: HexCoord | undefined = goal;
  const seen = new Set<string>();
  while (cur && !seen.has(hexKey(cur))) {
    const ck = hexKey(cur);
    seen.add(ck);
    hexes.push(cur);
    if (ck === startKey) {
      break;
    }
    cur = cameFrom.get(ck);
  }
  hexes.reverse();
  if (hexes.length === 0 || hexKey(hexes[0]) !== startKey) {
    return null;
  }
  return { hexes, cost: dist.get(goalKey) ?? 0 };
}

/** True if any road hex sits on a mountain (should be false after pathfinding). */
export function roadCrossesMountain(roads: RoadPath[], terrain: Map<string, TerrainKind>): boolean {
  for (const r of roads) {
    for (const h of r.hexes) {
      if (terrainBlocksTravel(terrain.get(hexKey(h)) ?? 'plain')) {
        return true;
      }
    }
  }
  return false;
}
