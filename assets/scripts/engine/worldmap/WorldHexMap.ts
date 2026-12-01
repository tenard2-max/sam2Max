import { SeededRng } from '../../core/SeededRng';
import { HexCoord, hexDistance, hexKey, hexNeighbors } from '../hex/HexGrid';
import type { CityPlacementInfo } from './OwnershipPartition';
import {
  expandCityToMinFromUnowned,
  partitionOwnedLand,
  placeSeeds,
  populationNorm,
  pyramidExpectedMean,
  pyramidSizeWeight,
  resolveGeoZone,
  sampleCityTargets,
  samplePopWeightedPyramidSize,
} from './OwnershipPartition';
import type { RoadPath } from './RoadGraph';
import {
  buildRoadGraph,
  pathMoveCost,
  roadCrossesMountain,
} from './RoadGraph';
import type { GeoZoneId, SilhouetteScope } from './SilhouetteProvider';
import {
  EAST_ASIA_DEFAULT_COLS,
  EAST_ASIA_DEFAULT_ROWS,
  WORLD_DEFAULT_COLS,
  WORLD_DEFAULT_ROWS,
  ZONE_CENTERS,
  buildSilhouette,
} from './SilhouetteProvider';
import { buildTerrainLayer } from './TerrainLayer';
import type { TerrainKind } from './TerrainMove';
import {
  terrainBlocksTravel,
  terrainIsOwnable,
  terrainMoveCost,
} from './TerrainMove';

export type { CityPlacementInfo, GeoZoneId, SilhouetteScope, TerrainKind, RoadPath };
export {
  expandCityToMinFromUnowned,
  populationNorm,
  pyramidExpectedMean,
  pyramidSizeWeight,
  resolveGeoZone,
  samplePopWeightedPyramidSize,
  pathMoveCost,
  roadCrossesMountain,
  terrainBlocksTravel,
  terrainIsOwnable,
  terrainMoveCost,
};

export interface WorldHexGenOptions {
  seed: number;
  minHexes?: number;
  maxHexes?: number;
  /** Kept for API compatibility; silhouette spacing derives from grid. */
  seedSpacing?: number;
  gridCols?: number;
  gridRows?: number;
  /**
   * `world` = World1 full-world silhouette with unowned gray land.
   * `eastAsia` = legacy myth/fantasy East Asia silhouette.
   */
  scope?: SilhouetteScope;
  /** Fraction of ownable land left unowned (World1). Default 0.38. */
  unownedFraction?: number;
  /** Player home city code — territory floor raised to homeMinHexes. */
  homeCityCode?: string | null;
  /** Absolute floor for home city only (default 5; global min stays 3). */
  homeMinHexes?: number;
}

export interface WorldHexTerritory {
  cityCode: string;
  hexes: HexCoord[];
}

export interface WorldHexMapData {
  territories: WorldHexTerritory[];
  cityToHexes: Map<string, HexCoord[]>;
  hexToCity: Map<string, string>;
  landHexes: HexCoord[];
  seaHexes: HexCoord[];
  /** Ownable (plain/desert) land not claimed by any city. */
  unownedLandHexes: HexCoord[];
  terrain: Map<string, TerrainKind>;
  moveCost: Map<string, number>;
  mountainHexes: HexCoord[];
  /** Multi-hex ridge clusters for isometric mountain sprites. */
  mountainRidges: HexCoord[][];
  desertHexes: HexCoord[];
  plainHexes: HexCoord[];
  roads: RoadPath[];
  roadHexes: HexCoord[];
  seedSpacing: number;
  cols: number;
  rows: number;
  scope: SilhouetteScope;
}

/** Absolute floor — 1~2 hex cities are forbidden. */
const ABS_MIN_HEXES = 3;
const DEFAULT_MIN = 3;
const DEFAULT_MAX = 10;
/** Player home / 내 도시 floor (global cities stay at ABS_MIN_HEXES). */
export const HOME_MIN_HEXES = 5;

/**
 * Deterministic world hex map.
 * World1 (`scope:'world'`): full-world silhouette, pyramid(+pop) territories 3..10,
 * home city clamped 5..10, leftover land unowned (gray), mountains block, deserts +1.
 */
export function generateWorldHexMap(
  cities: Array<string | CityPlacementInfo>,
  options: WorldHexGenOptions,
): WorldHexMapData {
  const minHexes = Math.max(ABS_MIN_HEXES, options.minHexes ?? DEFAULT_MIN);
  const maxHexes = Math.max(minHexes, options.maxHexes ?? DEFAULT_MAX);
  const homeMinHexes = Math.max(
    minHexes,
    Math.min(maxHexes, options.homeMinHexes ?? HOME_MIN_HEXES),
  );
  const homeCityCode = options.homeCityCode ?? null;
  const scope: SilhouetteScope = options.scope ?? 'world';
  const baseCols =
    options.gridCols ?? (scope === 'world' ? WORLD_DEFAULT_COLS : EAST_ASIA_DEFAULT_COLS);
  const baseRows =
    options.gridRows ?? (scope === 'world' ? WORLD_DEFAULT_ROWS : EAST_ASIA_DEFAULT_ROWS);
  const unownedFraction = options.unownedFraction ?? (scope === 'world' ? 0.38 : 0.25);
  const rng = new SeededRng(options.seed >>> 0);

  const infos: CityPlacementInfo[] = cities.map((c) =>
    typeof c === 'string'
      ? { code: c }
      : {
        code: c.code,
        country: c.country,
        region: c.region,
        population: c.population,
      },
  );
  infos.sort((a, b) => a.code.localeCompare(b.code));

  const n = Math.max(1, infos.length);
  const { land, sea, landZone, cols, rows } = ensureLandCapacity(
    scope,
    n,
    minHexes,
    maxHexes,
    baseCols,
    baseRows,
    unownedFraction,
  );

  const terrainLayer = buildTerrainLayer(land, landZone, scope, cols, rows, rng);
  const codes = infos.map((i) => i.code);
  const populations = new Map<string, number>();
  for (const info of infos) {
    if (typeof info.population === 'number' && info.population > 0) {
      populations.set(info.code, info.population);
    }
  }
  const perCityMin = new Map<string, number>();
  if (homeCityCode && codes.includes(homeCityCode)) {
    perCityMin.set(homeCityCode, homeMinHexes);
  }
  const targets = sampleCityTargets(
    codes,
    terrainLayer.ownableHexes.length,
    minHexes,
    maxHexes,
    rng,
    { unownedFraction, populations, perCityMin },
  );

  const seeds = placeSeeds(infos, terrainLayer.ownableHexes, landZone, terrainLayer.terrain, rng);
  const owned = partitionOwnedLand(
    terrainLayer.ownableHexes,
    seeds,
    targets,
    terrainLayer.terrain,
    rng,
    minHexes,
  );

  // Home guarantee: expand into adjacent unowned ownable (plain preferred) if still < homeMin.
  if (homeCityCode && owned.cityToHexes.has(homeCityCode)) {
    const ownableSet = new Set(terrainLayer.ownableHexes.map(hexKey));
    expandCityToMinFromUnowned(
      homeCityCode,
      owned.cityToHexes,
      owned.hexToCity,
      ownableSet,
      terrainLayer.terrain,
      homeMinHexes,
      rng,
    );
  }

  // Rebuild unowned after optional home expansion.
  const leftoverOwnable: HexCoord[] = [];
  for (const h of terrainLayer.ownableHexes) {
    if (!owned.hexToCity.has(hexKey(h))) {
      leftoverOwnable.push(h);
    }
  }
  const unownedLandHexes = mergeUnowned(leftoverOwnable, terrainLayer.mountainHexes);

  const landSet = new Set(land.map(hexKey));
  const roadGraph = buildRoadGraph(owned.cityToHexes, terrainLayer.terrain, landSet, 2);

  const territories: WorldHexTerritory[] = infos.map((info) => ({
    cityCode: info.code,
    hexes: owned.cityToHexes.get(info.code) ?? [],
  }));

  return {
    territories,
    cityToHexes: owned.cityToHexes,
    hexToCity: owned.hexToCity,
    landHexes: land,
    seaHexes: sea,
    unownedLandHexes,
    terrain: terrainLayer.terrain,
    moveCost: terrainLayer.moveCost,
    mountainHexes: terrainLayer.mountainHexes,
    mountainRidges: terrainLayer.mountainRidges,
    desertHexes: terrainLayer.desertHexes,
    plainHexes: terrainLayer.plainHexes,
    roads: roadGraph.roads,
    roadHexes: roadGraph.roadHexes,
    seedSpacing: estimateSeedSpacing(seeds),
    cols,
    rows,
    scope,
  };
}

function ensureLandCapacity(
  scope: SilhouetteScope,
  cityCount: number,
  minHexes: number,
  maxHexes: number,
  baseCols: number,
  baseRows: number,
  unownedFraction: number,
): ReturnType<typeof buildSilhouette> {
  // Claim budget ≈ cities × pyramid mean; land must also leave unowned residual.
  const claimNeed = Math.ceil(cityCount * pyramidExpectedMean(minHexes, maxHexes));
  const hardMinOwnable = Math.ceil(claimNeed / Math.max(0.2, 1 - unownedFraction));
  const hardMinLand = Math.max(cityCount * minHexes, hardMinOwnable);

  let cols = Math.max(1, baseCols);
  let rows = Math.max(1, baseRows);
  let built = buildSilhouette(scope, cols, rows);

  let guard = 0;
  while (built.land.length < hardMinLand && guard < 40) {
    guard += 1;
    const need = hardMinLand / Math.max(1, built.land.length);
    const factor = Math.min(1.25, Math.max(1.06, Math.sqrt(need)));
    cols = Math.max(cols + 1, Math.ceil(cols * factor));
    rows = Math.max(rows + 1, Math.ceil(rows * factor));
    built = buildSilhouette(scope, cols, rows);
  }

  if (built.land.length < cityCount * minHexes) {
    throw new Error(
      `WorldHexMap: land=${built.land.length} < cities×min (${cityCount * minHexes}); grid ${cols}x${rows}`,
    );
  }
  return built;
}

function mergeUnowned(ownableLeft: HexCoord[], mountains: HexCoord[]): HexCoord[] {
  const seen = new Set<string>();
  const out: HexCoord[] = [];
  for (const h of ownableLeft.concat(mountains)) {
    const k = hexKey(h);
    if (seen.has(k)) {
      continue;
    }
    seen.add(k);
    out.push(h);
  }
  return out;
}

export function isTerritoryConnected(hexes: HexCoord[]): boolean {
  if (hexes.length === 0) {
    return false;
  }
  const set = new Set(hexes.map(hexKey));
  const start = hexes[0];
  const seen = new Set<string>();
  const queue: HexCoord[] = [start];
  seen.add(hexKey(start));
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const n of hexNeighbors(cur)) {
      const k = hexKey(n);
      if (!set.has(k) || seen.has(k)) {
        continue;
      }
      seen.add(k);
      queue.push(n);
    }
  }
  return seen.size === hexes.length;
}

export function territoriesOverlap(map: WorldHexMapData): boolean {
  const seen = new Set<string>();
  for (const [key] of map.hexToCity) {
    if (seen.has(key)) {
      return true;
    }
    seen.add(key);
  }
  let count = 0;
  for (const t of map.territories) {
    for (const h of t.hexes) {
      count += 1;
      if (map.hexToCity.get(hexKey(h)) !== t.cityCode) {
        return true;
      }
    }
  }
  return count !== map.hexToCity.size;
}

export function cityClustersTouch(
  map: WorldHexMapData,
  a: string,
  b: string,
): boolean {
  const ha = map.cityToHexes.get(a) ?? [];
  const setB = new Set((map.cityToHexes.get(b) ?? []).map(hexKey));
  for (const h of ha) {
    for (const n of hexNeighbors(h)) {
      if (setB.has(hexKey(n))) {
        return true;
      }
    }
  }
  return false;
}

/** Every land hex is either city-owned or listed unowned; sea never owned. */
export function landOwnershipConsistent(map: WorldHexMapData): boolean {
  if (map.landHexes.length === 0) {
    return false;
  }
  const ownedOrUnowned = new Set<string>();
  for (const [k] of map.hexToCity) {
    ownedOrUnowned.add(k);
  }
  for (const h of map.unownedLandHexes) {
    const k = hexKey(h);
    if (map.hexToCity.has(k)) {
      return false;
    }
    ownedOrUnowned.add(k);
  }
  if (ownedOrUnowned.size !== map.landHexes.length) {
    return false;
  }
  for (const h of map.landHexes) {
    if (!ownedOrUnowned.has(hexKey(h))) {
      return false;
    }
  }
  for (const h of map.seaHexes) {
    if (map.hexToCity.has(hexKey(h))) {
      return false;
    }
  }
  return true;
}

/** @deprecated Full partition is no longer required (unowned land is intentional). */
export function landFullyPartitioned(map: WorldHexMapData): boolean {
  return map.unownedLandHexes.length === 0 && landOwnershipConsistent(map);
}

export function silhouetteBounding(map: WorldHexMapData): {
  minQ: number;
  maxQ: number;
  minR: number;
  maxR: number;
} {
  let minQ = Number.POSITIVE_INFINITY;
  let maxQ = Number.NEGATIVE_INFINITY;
  let minR = Number.POSITIVE_INFINITY;
  let maxR = Number.NEGATIVE_INFINITY;
  for (const h of map.landHexes) {
    minQ = Math.min(minQ, h.q);
    maxQ = Math.max(maxQ, h.q);
    minR = Math.min(minR, h.r);
    maxR = Math.max(maxR, h.r);
  }
  return { minQ, maxQ, minR, maxR };
}

export function territorySizeStats(map: WorldHexMapData): {
  min: number;
  max: number;
  avg: number;
  histogram: Map<number, number>;
  unownedCount: number;
  unownedRatio: number;
} {
  const histogram = new Map<number, number>();
  let min = Number.POSITIVE_INFINITY;
  let max = 0;
  let sum = 0;
  for (const t of map.territories) {
    const s = t.hexes.length;
    min = Math.min(min, s);
    max = Math.max(max, s);
    sum += s;
    histogram.set(s, (histogram.get(s) ?? 0) + 1);
  }
  const unownedCount = map.unownedLandHexes.length;
  return {
    min: map.territories.length === 0 ? 0 : min,
    max,
    avg: map.territories.length === 0 ? 0 : sum / map.territories.length,
    histogram,
    unownedCount,
    unownedRatio: map.landHexes.length === 0 ? 0 : unownedCount / map.landHexes.length,
  };
}

function estimateSeedSpacing(seeds: Map<string, HexCoord>): number {
  const list = Array.from(seeds.values());
  if (list.length < 2) {
    return 8;
  }
  let total = 0;
  let count = 0;
  for (let i = 0; i < list.length; i += 1) {
    let best = Number.POSITIVE_INFINITY;
    for (let j = 0; j < list.length; j += 1) {
      if (i === j) {
        continue;
      }
      best = Math.min(best, hexDistance(list[i], list[j]));
    }
    if (Number.isFinite(best)) {
      total += best;
      count += 1;
    }
  }
  return count > 0 ? Math.max(3, total / count) : 8;
}

// Keep ZONE_CENTERS referenced for tooling / docs.
void ZONE_CENTERS;
