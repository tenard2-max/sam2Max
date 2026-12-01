import { SeededRng } from '../../core/SeededRng';
import { HexCoord, hexDistance, hexKey, hexNeighbors } from '../hex/HexGrid';
import { GeoZoneId } from './SilhouetteProvider';
import { TerrainKind, terrainIsOwnable } from './TerrainMove';

export interface CityPlacementInfo {
  code: string;
  country?: string;
  region?: string;
  /** Catalog/runtime population — biases territory size upward when high. */
  population?: number;
}

export interface OwnershipResult {
  cityToHexes: Map<string, HexCoord[]>;
  hexToCity: Map<string, string>;
  unownedLandHexes: HexCoord[];
  targets: Map<string, number>;
}

export interface SampleCityTargetsOptions {
  /** Keep at least this fraction of ownable land unowned (World1). */
  unownedFraction?: number;
  /** Per-city population (code → pop). */
  populations?: Map<string, number>;
  /** Per-city absolute floor (e.g. home city → 5). */
  perCityMin?: Map<string, number>;
}

/** Typical catalog pop band used to normalize size bias (소~대도시). */
export const POP_NORM_MIN = 5;
export const POP_NORM_MAX = 60;

/** Pyramid weight: size min heaviest … max lightest (∝ max+1−s). */
export function pyramidSizeWeight(size: number, minHexes: number, maxHexes: number): number {
  if (size < minHexes || size > maxHexes) {
    return 0;
  }
  return Math.max(1, maxHexes + 1 - size);
}

export function pyramidExpectedMean(minHexes: number, maxHexes: number): number {
  let wSum = 0;
  let sw = 0;
  for (let s = minHexes; s <= maxHexes; s += 1) {
    const w = pyramidSizeWeight(s, minHexes, maxHexes);
    wSum += w;
    sw += s * w;
  }
  return wSum > 0 ? sw / wSum : minHexes;
}

/**
 * Map population → 0..1 within the catalog band.
 * Formula: clamp((pop − POP_NORM_MIN) / (POP_NORM_MAX − POP_NORM_MIN), 0, 1).
 */
export function populationNorm(
  population: number,
  minPop = POP_NORM_MIN,
  maxPop = POP_NORM_MAX,
): number {
  if (!(population > 0) || maxPop <= minPop) {
    return 0;
  }
  return Math.max(0, Math.min(1, (population - minPop) / (maxPop - minPop)));
}

/**
 * Pyramid sample with population bias:
 * weight(s) = pyramid(s) × (1 + popNorm × 2 × sizeNorm)
 * → high pop favors larger clusters; low pop keeps small-heavy pyramid.
 */
export function samplePopWeightedPyramidSize(
  rng: SeededRng,
  minHexes: number,
  maxHexes: number,
  population = 0,
): number {
  const bias = populationNorm(population);
  const span = Math.max(1, maxHexes - minHexes);
  let total = 0;
  const weights: number[] = [];
  for (let s = minHexes; s <= maxHexes; s += 1) {
    const base = pyramidSizeWeight(s, minHexes, maxHexes);
    const sizeNorm = (s - minHexes) / span;
    const w = base * (1 + bias * 2 * sizeNorm);
    weights.push(w);
    total += w;
  }
  if (total <= 0) {
    return minHexes;
  }
  let roll = rng.next() * total;
  for (let i = 0; i < weights.length; i += 1) {
    if (roll < weights[i]) {
      return minHexes + i;
    }
    roll -= weights[i];
  }
  return maxHexes;
}

export function samplePyramidSize(rng: SeededRng, minHexes: number, maxHexes: number): number {
  return samplePopWeightedPyramidSize(rng, minHexes, maxHexes, 0);
}

/**
 * Sample 3..10 pyramid (+ optional pop weight) targets.
 * Does NOT fill all land — leftover stays unowned.
 * Caps total claim so ownableLand keeps a residual unowned band.
 */
export function sampleCityTargets(
  codes: string[],
  ownableCount: number,
  minHexes: number,
  maxHexes: number,
  rng: SeededRng,
  /** Keep at least this fraction of ownable land unowned, or full options. */
  unownedFractionOrOpts: number | SampleCityTargetsOptions = 0.35,
): Map<string, number> {
  const opts: SampleCityTargetsOptions =
    typeof unownedFractionOrOpts === 'number'
      ? { unownedFraction: unownedFractionOrOpts }
      : unownedFractionOrOpts ?? {};
  const unownedFraction = opts.unownedFraction ?? 0.35;
  const populations = opts.populations;
  const perCityMin = opts.perCityMin;

  const targets = new Map<string, number>();
  if (codes.length === 0) {
    return targets;
  }

  const cityMinOf = (code: string): number => {
    const override = perCityMin?.get(code);
    return Math.max(minHexes, override ?? minHexes);
  };

  for (const c of codes) {
    const cMin = cityMinOf(c);
    const pop = populations?.get(c) ?? 0;
    targets.set(c, samplePopWeightedPyramidSize(rng, cMin, maxHexes, pop));
  }

  let hardMin = 0;
  for (const c of codes) {
    hardMin += cityMinOf(c);
  }
  const maxClaim = Math.max(
    hardMin,
    Math.floor(ownableCount * (1 - Math.min(0.75, Math.max(0.15, unownedFraction)))),
  );

  let sum = 0;
  for (const c of codes) {
    sum += targets.get(c) ?? cityMinOf(c);
  }

  // Trim from largest if over budget (never below that city's min).
  let guard = 0;
  while (sum > maxClaim && guard < ownableCount * 4 + codes.length) {
    guard += 1;
    const overMin = codes.filter((c) => (targets.get(c) ?? 0) > cityMinOf(c));
    if (overMin.length === 0) {
      break;
    }
    const c = pickWeighted(
      overMin,
      (code) => Math.max(1, (targets.get(code) ?? 0) - cityMinOf(code) + 1),
      rng,
    );
    targets.set(c, (targets.get(c) ?? 0) - 1);
    sum -= 1;
  }

  for (const c of codes) {
    const floor = cityMinOf(c);
    const cur = targets.get(c) ?? 0;
    if (cur < floor) {
      targets.set(c, floor);
    }
  }

  return targets;
}

/**
 * Grow one city into adjacent unowned ownable land until minHexes.
 * Prefer plain, then desert; never claim mountains / owned hexes.
 * Returns final hex count for the city.
 */
export function expandCityToMinFromUnowned(
  cityCode: string,
  cityToHexes: Map<string, HexCoord[]>,
  hexToCity: Map<string, string>,
  ownableSet: Set<string>,
  terrain: Map<string, TerrainKind>,
  minHexes: number,
  rng: SeededRng,
): number {
  const owned = cityToHexes.get(cityCode);
  if (!owned || owned.length === 0) {
    return 0;
  }
  if (owned.length >= minHexes) {
    return owned.length;
  }

  const frontier: HexCoord[] = [];
  for (const h of owned) {
    pushFreeOwnableNeighbors(h, hexToCity, ownableSet, frontier);
  }

  let guard = ownableSet.size * 3;
  while (owned.length < minHexes && frontier.length > 0 && guard > 0) {
    guard -= 1;
    compactFrontier(frontier, hexToCity);
    if (frontier.length === 0) {
      break;
    }
    // Prefer plain over desert when expanding home territory.
    frontier.sort((a, b) => {
      const ta = terrain.get(hexKey(a)) ?? 'plain';
      const tb = terrain.get(hexKey(b)) ?? 'plain';
      const score = (t: TerrainKind): number => (t === 'plain' ? 0 : t === 'desert' ? 1 : 2);
      return score(ta) - score(tb);
    });
    const pickIdx = frontier[0] && (terrain.get(hexKey(frontier[0])) ?? 'plain') === 'plain'
      ? 0
      : rng.nextInt(0, frontier.length - 1);
    const pick = frontier.splice(pickIdx, 1)[0];
    const k = hexKey(pick);
    if (hexToCity.has(k) || !ownableSet.has(k) || !terrainIsOwnable(terrain.get(k) ?? 'plain')) {
      continue;
    }
    hexToCity.set(k, cityCode);
    owned.push(pick);
    pushFreeOwnableNeighbors(pick, hexToCity, ownableSet, frontier);
  }

  // Last resort: claim any remaining free ownable (not only adjacent) so home ≥ minHexes.
  if (owned.length < minHexes) {
    const free: HexCoord[] = [];
    ownableSet.forEach((k) => {
      if (!hexToCity.has(k)) {
        const [q, r] = k.split(',').map(Number);
        if (Number.isFinite(q) && Number.isFinite(r)) {
          free.push({ q, r });
        }
      }
    });
    // Prefer hexes closer to current owned centroid.
    let sx = 0;
    let sy = 0;
    for (const h of owned) {
      sx += h.q;
      sy += h.r;
    }
    const cx = sx / owned.length;
    const cy = sy / owned.length;
    free.sort((a, b) => {
      const da = (a.q - cx) * (a.q - cx) + (a.r - cy) * (a.r - cy);
      const db = (b.q - cx) * (b.q - cx) + (b.r - cy) * (b.r - cy);
      return da - db;
    });
    for (const pick of free) {
      if (owned.length >= minHexes) {
        break;
      }
      const k = hexKey(pick);
      if (hexToCity.has(k) || !terrainIsOwnable(terrain.get(k) ?? 'plain')) {
        continue;
      }
      hexToCity.set(k, cityCode);
      owned.push(pick);
    }
  }
  return owned.length;
}

export function resolveGeoZone(country?: string, region?: string): GeoZoneId {
  const c = (country ?? '').trim();
  const r = (region ?? '').trim();
  if (/일본|japan/i.test(c) || /일본|규슈|간토|간사이|기내|무쓰|고슈/.test(r)) {
    return 'japan';
  }
  if (/한국|조선|고려|korea/i.test(c) || /한반도|고구려|신라|백제|충청/.test(r)) {
    return 'korea';
  }
  if (/인도|india/i.test(c) || /인도|갠지스|데칸|천축/.test(r)) {
    return 'india';
  }
  if (
    /베트남|태국|미얀마|캄보디아|말레이|인도네시아|동남아|참파|교지/i.test(c) ||
    /교지|남해|안남|참파|동남아|인도차이나|교주/.test(r)
  ) {
    return 'indochina';
  }
  if (/남해|교지|운남|광동|광서/.test(r)) {
    return 'indochina';
  }
  if (/서역|천축|인도/.test(r)) {
    return 'india';
  }
  if (/유럽|europe|로마|그리스/i.test(c) || /유럽/.test(r)) {
    return 'europe';
  }
  if (/아프리카|africa/i.test(c)) {
    return 'africa';
  }
  return 'china';
}

export function placeSeeds(
  infos: CityPlacementInfo[],
  ownable: HexCoord[],
  landZone: Map<string, GeoZoneId>,
  terrain: Map<string, TerrainKind>,
  rng: SeededRng,
): Map<string, HexCoord> {
  const byZone = new Map<GeoZoneId, HexCoord[]>();
  for (const h of ownable) {
    const k = hexKey(h);
    if (!terrainIsOwnable(terrain.get(k) ?? 'plain')) {
      continue;
    }
    const z = landZone.get(k) ?? 'china';
    const list = byZone.get(z) ?? [];
    list.push(h);
    byZone.set(z, list);
  }
  for (const list of byZone.values()) {
    shuffleInPlace(list, rng);
  }

  const used = new Set<string>();
  const seedList: HexCoord[] = [];
  const seeds = new Map<string, HexCoord>();
  const zoneCursor = new Map<GeoZoneId, number>();
  const idealSpacing = Math.max(2, Math.floor(Math.sqrt(ownable.length / Math.max(1, infos.length))));

  for (const info of infos) {
    let zone = resolveGeoZone(info.country, info.region);
    if (zone === 'china') {
      const roll = rng.nextInt(0, 99);
      if (roll < 6) {
        zone = 'india';
      } else if (roll < 12) {
        zone = 'indochina';
      }
    }
    const picked =
      pickSeedInZone(zone, byZone, zoneCursor, used, seedList, idealSpacing) ??
      pickSeedInZone(zone, byZone, zoneCursor, used, seedList, Math.max(1, idealSpacing - 1)) ??
      pickAnyFree(ownable, used, terrain);
    if (picked) {
      used.add(hexKey(picked));
      seedList.push(picked);
      seeds.set(info.code, picked);
    }
  }
  return seeds;
}

/**
 * Grow cities to pyramid targets on ownable land only.
 * Remaining ownable + all mountains stay unowned (no full partition).
 */
export function partitionOwnedLand(
  ownable: HexCoord[],
  seeds: Map<string, HexCoord>,
  targets: Map<string, number>,
  terrain: Map<string, TerrainKind>,
  rng: SeededRng,
  minHexes: number,
): OwnershipResult {
  const ownableSet = new Set(ownable.map(hexKey));
  const cityToHexes = new Map<string, HexCoord[]>();
  const hexToCity = new Map<string, string>();
  const frontier = new Map<string, HexCoord[]>();

  for (const [code, seed] of seeds) {
    cityToHexes.set(code, [seed]);
    hexToCity.set(hexKey(seed), code);
    frontier.set(code, []);
    pushFreeOwnableNeighbors(seed, hexToCity, ownableSet, frontier.get(code)!);
  }

  const codes = Array.from(seeds.keys());

  growCitiesToward(codes, cityToHexes, hexToCity, frontier, ownableSet, rng, (code, owned) =>
    owned.length < Math.min(minHexes, targets.get(code) ?? minHexes),
  );
  growCitiesToward(codes, cityToHexes, hexToCity, frontier, ownableSet, rng, (code, owned) =>
    owned.length < (targets.get(code) ?? owned.length),
  );

  // Prefer claiming adjacent unowned before stealing from neighbors.
  claimUnownedToMin(cityToHexes, hexToCity, frontier, ownableSet, minHexes, rng);
  enforceMinTerritorySize(cityToHexes, hexToCity, ownableSet, minHexes);
  claimUnownedToMin(cityToHexes, hexToCity, frontier, ownableSet, minHexes, rng);
  // Last resort: relocate trapped seeds onto free clusters that can host minHexes.
  relocateUndersizedCities(
    cityToHexes,
    hexToCity,
    frontier,
    ownable,
    ownableSet,
    minHexes,
    rng,
  );
  claimUnownedToMin(cityToHexes, hexToCity, frontier, ownableSet, minHexes, rng);
  enforceMinTerritorySize(cityToHexes, hexToCity, ownableSet, minHexes);

  const unownedLandHexes: HexCoord[] = [];
  // Caller merges mountains into unowned; here only leftover ownable.
  for (const h of ownable) {
    if (!hexToCity.has(hexKey(h))) {
      unownedLandHexes.push(h);
    }
  }

  void terrain;
  return { cityToHexes, hexToCity, unownedLandHexes, targets };
}

/**
 * Move cities that cannot reach minHexes to a free ownable pocket with room.
 */
function relocateUndersizedCities(
  cityToHexes: Map<string, HexCoord[]>,
  hexToCity: Map<string, string>,
  frontier: Map<string, HexCoord[]>,
  ownable: HexCoord[],
  ownableSet: Set<string>,
  minHexes: number,
  rng: SeededRng,
): void {
  const needy = Array.from(cityToHexes.entries()).filter(
    ([, hexes]) => hexes.length > 0 && hexes.length < minHexes,
  );
  if (needy.length === 0) {
    return;
  }

  for (const [code, hexes] of needy) {
    // Free current hexes.
    for (const h of hexes) {
      hexToCity.delete(hexKey(h));
    }
    cityToHexes.set(code, []);
    frontier.set(code, []);

    const pocket = findFreePocket(ownable, hexToCity, ownableSet, minHexes, rng);
    if (!pocket) {
      // Restore seed if nowhere to go (should be rare).
      if (hexes[0] && !hexToCity.has(hexKey(hexes[0]))) {
        cityToHexes.set(code, [hexes[0]]);
        hexToCity.set(hexKey(hexes[0]), code);
      }
      continue;
    }
    cityToHexes.set(code, [...pocket]);
    for (const h of pocket) {
      hexToCity.set(hexKey(h), code);
    }
    const front: HexCoord[] = [];
    for (const h of pocket) {
      pushFreeOwnableNeighbors(h, hexToCity, ownableSet, front);
    }
    frontier.set(code, front);
  }
}

function findFreePocket(
  ownable: HexCoord[],
  hexToCity: Map<string, string>,
  ownableSet: Set<string>,
  minHexes: number,
  rng: SeededRng,
): HexCoord[] | null {
  const free = ownable.filter((h) => !hexToCity.has(hexKey(h)));
  shuffleInPlace(free, rng);
  for (const start of free) {
    const pocket: HexCoord[] = [];
    const seen = new Set<string>();
    const q: HexCoord[] = [start];
    seen.add(hexKey(start));
    while (q.length > 0 && pocket.length < minHexes) {
      const cur = q.shift()!;
      if (hexToCity.has(hexKey(cur))) {
        continue;
      }
      pocket.push(cur);
      for (const n of hexNeighbors(cur)) {
        const k = hexKey(n);
        if (!ownableSet.has(k) || hexToCity.has(k) || seen.has(k)) {
          continue;
        }
        seen.add(k);
        q.push(n);
      }
    }
    if (pocket.length >= minHexes) {
      return pocket.slice(0, minHexes);
    }
  }
  return null;
}

/** Grow undersized cities into free ownable neighbors until minHexes. */
function claimUnownedToMin(
  cityToHexes: Map<string, HexCoord[]>,
  hexToCity: Map<string, string>,
  frontier: Map<string, HexCoord[]>,
  ownableSet: Set<string>,
  minHexes: number,
  rng: SeededRng,
): void {
  const codes = Array.from(cityToHexes.keys());
  let guard = ownableSet.size * 3;
  while (guard > 0) {
    guard -= 1;
    let progressed = false;
    shuffleInPlace(codes, rng);
    for (const code of codes) {
      const owned = cityToHexes.get(code)!;
      if (owned.length >= minHexes) {
        continue;
      }
      let front = frontier.get(code);
      if (!front) {
        front = [];
        frontier.set(code, front);
        for (const h of owned) {
          pushFreeOwnableNeighbors(h, hexToCity, ownableSet, front);
        }
      }
      compactFrontier(front, hexToCity);
      if (front.length === 0) {
        for (const h of owned) {
          pushFreeOwnableNeighbors(h, hexToCity, ownableSet, front);
        }
        compactFrontier(front, hexToCity);
      }
      if (front.length === 0) {
        continue;
      }
      const pick = front.splice(rng.nextInt(0, front.length - 1), 1)[0];
      const k = hexKey(pick);
      if (hexToCity.has(k) || !ownableSet.has(k)) {
        continue;
      }
      hexToCity.set(k, code);
      owned.push(pick);
      pushFreeOwnableNeighbors(pick, hexToCity, ownableSet, front);
      progressed = true;
    }
    if (!progressed) {
      break;
    }
  }
}

function growCitiesToward(
  codes: string[],
  cityToHexes: Map<string, HexCoord[]>,
  hexToCity: Map<string, string>,
  frontier: Map<string, HexCoord[]>,
  ownableSet: Set<string>,
  rng: SeededRng,
  needsMore: (code: string, owned: HexCoord[]) => boolean,
): void {
  let guard = ownableSet.size * 4;
  while (guard > 0) {
    guard -= 1;
    let progressed = false;
    shuffleInPlace(codes, rng);
    for (const code of codes) {
      const owned = cityToHexes.get(code)!;
      if (!needsMore(code, owned)) {
        continue;
      }
      const front = frontier.get(code)!;
      compactFrontier(front, hexToCity);
      if (front.length === 0) {
        continue;
      }
      const pick = front.splice(rng.nextInt(0, front.length - 1), 1)[0];
      const k = hexKey(pick);
      if (hexToCity.has(k) || !ownableSet.has(k)) {
        continue;
      }
      hexToCity.set(k, code);
      owned.push(pick);
      pushFreeOwnableNeighbors(pick, hexToCity, ownableSet, front);
      progressed = true;
    }
    if (!progressed) {
      break;
    }
  }
}

function enforceMinTerritorySize(
  cityToHexes: Map<string, HexCoord[]>,
  hexToCity: Map<string, string>,
  ownableSet: Set<string>,
  minHexes: number,
): void {
  let guard = ownableSet.size * 6;
  while (guard > 0) {
    guard -= 1;
    const needy = Array.from(cityToHexes.entries())
      .filter(([, hexes]) => hexes.length > 0 && hexes.length < minHexes)
      .sort((a, b) => a[1].length - b[1].length);
    if (needy.length === 0) {
      return;
    }
    let transferred = false;
    for (const [code, hexes] of needy) {
      const donor = findStealCandidate(code, hexes, cityToHexes, hexToCity, minHexes);
      if (!donor) {
        continue;
      }
      const { hex, fromCode } = donor;
      const k = hexKey(hex);
      const fromList = cityToHexes.get(fromCode)!;
      const idx = fromList.findIndex((h) => hexKey(h) === k);
      if (idx < 0) {
        continue;
      }
      fromList.splice(idx, 1);
      hexes.push(hex);
      hexToCity.set(k, code);
      transferred = true;
      break;
    }
    if (!transferred) {
      break;
    }
  }
}

function findStealCandidate(
  needyCode: string,
  needyHexes: HexCoord[],
  cityToHexes: Map<string, HexCoord[]>,
  hexToCity: Map<string, string>,
  minHexes: number,
): { hex: HexCoord; fromCode: string } | null {
  type Cand = { hex: HexCoord; fromCode: string; donorSize: number };
  const cands: Cand[] = [];
  for (const h of needyHexes) {
    for (const n of hexNeighbors(h)) {
      const k = hexKey(n);
      const fromCode = hexToCity.get(k);
      if (!fromCode || fromCode === needyCode) {
        continue;
      }
      const donorHexes = cityToHexes.get(fromCode) ?? [];
      if (donorHexes.length <= minHexes) {
        continue;
      }
      if (!wouldRemainConnected(donorHexes, k)) {
        continue;
      }
      cands.push({ hex: n, fromCode, donorSize: donorHexes.length });
    }
  }
  if (cands.length === 0) {
    return null;
  }
  cands.sort((a, b) => b.donorSize - a.donorSize);
  return { hex: cands[0].hex, fromCode: cands[0].fromCode };
}

function wouldRemainConnected(hexes: HexCoord[], removeKey: string): boolean {
  if (hexes.length <= 1) {
    return false;
  }
  const remaining = hexes.filter((h) => hexKey(h) !== removeKey);
  if (remaining.length === 0) {
    return false;
  }
  const set = new Set(remaining.map(hexKey));
  const seen = new Set<string>();
  const q: HexCoord[] = [remaining[0]];
  seen.add(hexKey(remaining[0]));
  while (q.length > 0) {
    const cur = q.shift()!;
    for (const n of hexNeighbors(cur)) {
      const k = hexKey(n);
      if (!set.has(k) || seen.has(k)) {
        continue;
      }
      seen.add(k);
      q.push(n);
    }
  }
  return seen.size === remaining.length;
}

function pickSeedInZone(
  zone: GeoZoneId,
  byZone: Map<GeoZoneId, HexCoord[]>,
  zoneCursor: Map<GeoZoneId, number>,
  used: Set<string>,
  existingSeeds: HexCoord[],
  minSpacing: number,
): HexCoord | null {
  const order: GeoZoneId[] = [
    zone,
    'china',
    'indochina',
    'india',
    'korea',
    'japan',
    'central_asia',
    'middle_east',
  ];
  for (const z of order) {
    const list = byZone.get(z) ?? [];
    const start = zoneCursor.get(z) ?? 0;
    for (let pass = 0; pass < 2; pass += 1) {
      const from = pass === 0 ? start : 0;
      const to = pass === 0 ? list.length : start;
      for (let i = from; i < to; i += 1) {
        const cand = list[i];
        if (used.has(hexKey(cand))) {
          continue;
        }
        if (minSpacing > 1 && !seedsFarEnough(cand, existingSeeds, minSpacing)) {
          continue;
        }
        zoneCursor.set(z, i + 1);
        return cand;
      }
    }
  }
  return null;
}

function seedsFarEnough(cand: HexCoord, existing: HexCoord[], minSpacing: number): boolean {
  for (const s of existing) {
    if (hexDistance(cand, s) < minSpacing) {
      return false;
    }
  }
  return true;
}

function pickAnyFree(
  land: HexCoord[],
  used: Set<string>,
  terrain: Map<string, TerrainKind>,
): HexCoord | null {
  for (const h of land) {
    const k = hexKey(h);
    if (used.has(k)) {
      continue;
    }
    if (!terrainIsOwnable(terrain.get(k) ?? 'plain')) {
      continue;
    }
    return h;
  }
  return null;
}

function pushFreeOwnableNeighbors(
  h: HexCoord,
  occupied: Map<string, string>,
  ownableSet: Set<string>,
  frontier: HexCoord[],
): void {
  const existing = new Set(frontier.map(hexKey));
  for (const n of hexNeighbors(h)) {
    const k = hexKey(n);
    if (!ownableSet.has(k) || occupied.has(k) || existing.has(k)) {
      continue;
    }
    frontier.push(n);
    existing.add(k);
  }
}

function compactFrontier(front: HexCoord[], occupied: Map<string, string>): void {
  for (let i = front.length - 1; i >= 0; i -= 1) {
    if (occupied.has(hexKey(front[i]))) {
      front.splice(i, 1);
    }
  }
}

function pickWeighted(
  codes: string[],
  weightOf: (code: string) => number,
  rng: SeededRng,
): string {
  let total = 0;
  const weights: number[] = [];
  for (const c of codes) {
    const w = Math.max(0, weightOf(c));
    weights.push(w);
    total += w;
  }
  if (total <= 0) {
    return codes[rng.nextInt(0, codes.length - 1)];
  }
  let roll = rng.nextInt(0, total - 1);
  for (let i = 0; i < codes.length; i += 1) {
    if (roll < weights[i]) {
      return codes[i];
    }
    roll -= weights[i];
  }
  return codes[codes.length - 1];
}

function shuffleInPlace<T>(arr: T[], rng: SeededRng): void {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = rng.nextInt(0, i);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
}
