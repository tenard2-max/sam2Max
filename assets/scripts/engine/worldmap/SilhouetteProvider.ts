import { HexCoord, hexDistance, hexKey, hexNeighbors } from '../hex/HexGrid';

/** Placement / continent zones used for city seeding and terrain. */
export type GeoZoneId =
  | 'china'
  | 'korea'
  | 'japan'
  | 'india'
  | 'indochina'
  | 'central_asia'
  | 'siberia'
  | 'middle_east'
  | 'europe'
  | 'africa'
  | 'north_america'
  | 'south_america'
  | 'oceania';

export type SilhouetteScope = 'world' | 'eastAsia';

export interface EllipseBlob {
  zone: GeoZoneId;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

export interface SilhouetteResult {
  land: HexCoord[];
  sea: HexCoord[];
  landZone: Map<string, GeoZoneId>;
  cols: number;
  rows: number;
  scope: SilhouetteScope;
}

/** Reference grid for World1 full-world silhouette (~70% recognizable). */
export const WORLD_DEFAULT_COLS = 140;
export const WORLD_DEFAULT_ROWS = 72;
export const EAST_ASIA_DEFAULT_COLS = 84;
export const EAST_ASIA_DEFAULT_ROWS = 56;

/**
 * Full-world continent ellipses in offset col/row space (World1).
 * Distortion allowed; East Asia is denser for W1 city placement.
 */
export const WORLD_SILHOUETTE_BLOBS: EllipseBlob[] = [
  // Americas
  { zone: 'north_america', cx: 22, cy: 22, rx: 18, ry: 14 },
  { zone: 'north_america', cx: 14, cy: 30, rx: 8, ry: 7 },
  { zone: 'south_america', cx: 30, cy: 48, rx: 10, ry: 16 },
  // Europe / Africa / ME
  { zone: 'europe', cx: 58, cy: 16, rx: 14, ry: 8 },
  { zone: 'africa', cx: 60, cy: 40, rx: 14, ry: 18 },
  { zone: 'middle_east', cx: 74, cy: 28, rx: 10, ry: 7 },
  // Asia core
  { zone: 'central_asia', cx: 86, cy: 22, rx: 12, ry: 8 },
  { zone: 'siberia', cx: 96, cy: 12, rx: 18, ry: 7 },
  { zone: 'india', cx: 90, cy: 38, rx: 11, ry: 11 },
  { zone: 'china', cx: 104, cy: 26, rx: 18, ry: 13 },
  { zone: 'china', cx: 112, cy: 18, rx: 10, ry: 8 },
  { zone: 'indochina', cx: 104, cy: 42, rx: 10, ry: 9 },
  { zone: 'korea', cx: 120, cy: 22, rx: 4, ry: 7 },
  { zone: 'japan', cx: 128, cy: 24, rx: 5, ry: 10 },
  { zone: 'japan', cx: 123, cy: 22, rx: 3, ry: 3 },
  // Oceania
  { zone: 'oceania', cx: 122, cy: 54, rx: 11, ry: 7 },
];

/** Legacy East / South Asia silhouette (myth / fantasy fallback). */
export const EAST_ASIA_SILHOUETTE_BLOBS: EllipseBlob[] = [
  { zone: 'china', cx: 44, cy: 26, rx: 26, ry: 16 },
  { zone: 'china', cx: 30, cy: 30, rx: 14, ry: 11 },
  { zone: 'china', cx: 54, cy: 16, rx: 12, ry: 9 },
  { zone: 'india', cx: 16, cy: 40, rx: 13, ry: 12 },
  { zone: 'indochina', cx: 38, cy: 46, rx: 11, ry: 9 },
  { zone: 'korea', cx: 62, cy: 18, rx: 5, ry: 8 },
  { zone: 'japan', cx: 72, cy: 22, rx: 6, ry: 11 },
  { zone: 'japan', cx: 67, cy: 20, rx: 4, ry: 3 },
];

export const ZONE_CENTERS: Record<GeoZoneId, { col: number; row: number }> = {
  china: { col: 104, row: 26 },
  korea: { col: 120, row: 22 },
  japan: { col: 128, row: 24 },
  india: { col: 90, row: 38 },
  indochina: { col: 104, row: 42 },
  central_asia: { col: 86, row: 22 },
  siberia: { col: 96, row: 12 },
  middle_east: { col: 74, row: 28 },
  europe: { col: 58, row: 16 },
  africa: { col: 60, row: 40 },
  north_america: { col: 22, row: 22 },
  south_america: { col: 30, row: 48 },
  oceania: { col: 122, row: 54 },
};

export function buildSilhouette(
  scope: SilhouetteScope,
  cols: number,
  rows: number,
): SilhouetteResult {
  const blobs = scope === 'world' ? WORLD_SILHOUETTE_BLOBS : EAST_ASIA_SILHOUETTE_BLOBS;
  const refCols = scope === 'world' ? WORLD_DEFAULT_COLS : EAST_ASIA_DEFAULT_COLS;
  const refRows = scope === 'world' ? WORLD_DEFAULT_ROWS : EAST_ASIA_DEFAULT_ROWS;
  const sx = cols / refCols;
  const sy = rows / refRows;

  const land: HexCoord[] = [];
  const sea: HexCoord[] = [];
  const landZone = new Map<string, GeoZoneId>();

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const h = offsetToAxial(col, row);
      const zone = zoneAt(col, row, blobs, sx, sy);
      if (zone) {
        land.push(h);
        landZone.set(hexKey(h), zone);
      } else {
        sea.push(h);
      }
    }
  }

  connectLandComponents(land, landZone, cols, rows);
  // Bridging may convert former sea cells into land — rebuild sea from land set.
  const landKeys = new Set(land.map(hexKey));
  sea.length = 0;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const h = offsetToAxial(col, row);
      if (!landKeys.has(hexKey(h))) {
        sea.push(h);
      }
    }
  }
  return { land, sea, landZone, cols, rows, scope };
}

export function zoneAt(
  col: number,
  row: number,
  blobs: EllipseBlob[],
  sx: number,
  sy: number,
): GeoZoneId | null {
  let best: GeoZoneId | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const b of blobs) {
    const rx = Math.max(0.5, b.rx * sx);
    const ry = Math.max(0.5, b.ry * sy);
    const nx = (col - b.cx * sx) / rx;
    const ny = (row - b.cy * sy) / ry;
    const score = nx * nx + ny * ny;
    if (score <= 1 && score < bestScore) {
      bestScore = score;
      best = b.zone;
    }
  }
  return best;
}

export function offsetToAxial(col: number, row: number): HexCoord {
  const q = col - (row - (row & 1)) / 2;
  const r = row;
  return { q, r };
}

export function axialToOffset(h: HexCoord): { col: number; row: number } {
  const col = h.q + (h.r - (h.r & 1)) / 2;
  return { col, row: h.r };
}

function connectLandComponents(
  land: HexCoord[],
  landZone: Map<string, GeoZoneId>,
  cols: number,
  rows: number,
): void {
  if (land.length === 0) {
    return;
  }
  const set = new Set(land.map(hexKey));
  const components = floodComponents(land);
  if (components.length <= 1) {
    return;
  }
  components.sort((a, b) => b.length - a.length);
  const main = components[0];
  for (let i = 1; i < components.length; i += 1) {
    bridgeComponents(main, components[i], set, land, landZone, cols, rows);
  }
}

function floodComponents(land: HexCoord[]): HexCoord[][] {
  const set = new Set(land.map(hexKey));
  const seen = new Set<string>();
  const out: HexCoord[][] = [];
  for (const start of land) {
    const sk = hexKey(start);
    if (seen.has(sk)) {
      continue;
    }
    const comp: HexCoord[] = [];
    const q: HexCoord[] = [start];
    seen.add(sk);
    while (q.length > 0) {
      const cur = q.shift()!;
      comp.push(cur);
      for (const n of hexNeighbors(cur)) {
        const k = hexKey(n);
        if (!set.has(k) || seen.has(k)) {
          continue;
        }
        seen.add(k);
        q.push(n);
      }
    }
    out.push(comp);
  }
  return out;
}

function bridgeComponents(
  main: HexCoord[],
  island: HexCoord[],
  set: Set<string>,
  land: HexCoord[],
  landZone: Map<string, GeoZoneId>,
  cols: number,
  rows: number,
): void {
  let bestA = main[0];
  let bestB = island[0];
  let bestD = hexDistance(bestA, bestB);
  for (const a of main) {
    for (const b of island) {
      const d = hexDistance(a, b);
      if (d < bestD) {
        bestD = d;
        bestA = a;
        bestB = b;
      }
    }
  }
  let cur = { ...bestA };
  const zone = landZone.get(hexKey(bestB)) ?? landZone.get(hexKey(bestA)) ?? 'china';
  while (hexDistance(cur, bestB) > 1) {
    const step = greedyStep(cur, bestB);
    const k = hexKey(step);
    const { col } = axialToOffset(step);
    if (!set.has(k) && col >= 0 && col < cols && step.r >= 0 && step.r < rows) {
      set.add(k);
      land.push(step);
      landZone.set(k, zone);
      main.push(step);
    }
    cur = step;
    if (hexDistance(cur, bestB) >= bestD + 5) {
      break;
    }
  }
  for (const h of island) {
    main.push(h);
  }
}

function greedyStep(from: HexCoord, to: HexCoord): HexCoord {
  let best = from;
  let bestD = hexDistance(from, to);
  for (const n of hexNeighbors(from)) {
    const d = hexDistance(n, to);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}
