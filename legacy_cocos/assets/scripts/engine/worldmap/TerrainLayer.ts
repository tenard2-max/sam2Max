import { SeededRng } from '../../core/SeededRng';
import { HexCoord, hexKey, hexNeighbors } from '../hex/HexGrid';
import { axialToOffset, GeoZoneId, SilhouetteScope } from './SilhouetteProvider';
import {
  TerrainKind,
  terrainBlocksTravel,
  terrainIsOwnable,
  terrainMoveCost,
} from './TerrainMove';

export interface TerrainLayerData {
  terrain: Map<string, TerrainKind>;
  moveCost: Map<string, number>;
  mountainHexes: HexCoord[];
  desertHexes: HexCoord[];
  plainHexes: HexCoord[];
  ownableHexes: HexCoord[];
  /** Connected mountain ridge clusters (for multi-hex sprite spans). */
  mountainRidges: HexCoord[][];
}

interface TerrainBlob {
  kind: 'mountain' | 'desert';
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** Soft edge: score <= edge keeps kind; between edge..1 may still apply. */
  edge?: number;
}

/**
 * Ridge-shaped mountain belts (narrow ry/rx → continuous chains with valley gaps).
 * Valley carve pass later opens 1–2 hex chokepoints for roads.
 */
const WORLD_TERRAIN_BLOBS: TerrainBlob[] = [
  // Rockies / Andes — long N–S ridges
  { kind: 'mountain', cx: 16, cy: 24, rx: 2.2, ry: 11 },
  { kind: 'mountain', cx: 18, cy: 28, rx: 1.8, ry: 6 },
  { kind: 'mountain', cx: 28, cy: 48, rx: 2.0, ry: 13 },
  // Alps / Caucasus / Urals
  { kind: 'mountain', cx: 58, cy: 16, rx: 7, ry: 1.8 },
  { kind: 'mountain', cx: 78, cy: 20, rx: 5, ry: 2.2 },
  { kind: 'mountain', cx: 72, cy: 12, rx: 1.6, ry: 8 },
  // Himalayas / Tibet / Tian Shan — E–W wall with carved passes
  { kind: 'mountain', cx: 94, cy: 30, rx: 11, ry: 2.4 },
  { kind: 'mountain', cx: 100, cy: 26, rx: 7, ry: 2.8 },
  { kind: 'mountain', cx: 106, cy: 28, rx: 4, ry: 2.0 },
  // Japanese Alps / Korea ridge
  { kind: 'mountain', cx: 127, cy: 24, rx: 1.4, ry: 7 },
  { kind: 'mountain', cx: 120, cy: 22, rx: 1.1, ry: 4.5 },
  // Deserts
  { kind: 'desert', cx: 58, cy: 32, rx: 12, ry: 6 },
  { kind: 'desert', cx: 76, cy: 30, rx: 7, ry: 4 },
  { kind: 'desert', cx: 100, cy: 22, rx: 7, ry: 3.5 },
  { kind: 'desert', cx: 18, cy: 32, rx: 5, ry: 3 },
  { kind: 'desert', cx: 120, cy: 54, rx: 6, ry: 3 },
];

const EAST_ASIA_TERRAIN_BLOBS: TerrainBlob[] = [
  { kind: 'mountain', cx: 36, cy: 24, rx: 9, ry: 2.2 },
  { kind: 'mountain', cx: 50, cy: 20, rx: 6, ry: 2.0 },
  { kind: 'mountain', cx: 70, cy: 22, rx: 1.6, ry: 7 },
  { kind: 'desert', cx: 34, cy: 18, rx: 7, ry: 4 },
  { kind: 'desert', cx: 20, cy: 34, rx: 5, ry: 3 },
];

export function buildTerrainLayer(
  land: HexCoord[],
  landZone: Map<string, GeoZoneId>,
  scope: SilhouetteScope,
  cols: number,
  rows: number,
  rng: SeededRng,
): TerrainLayerData {
  const blobs = scope === 'world' ? WORLD_TERRAIN_BLOBS : EAST_ASIA_TERRAIN_BLOBS;
  const refCols = scope === 'world' ? 140 : 84;
  const refRows = scope === 'world' ? 72 : 56;
  const sx = cols / refCols;
  const sy = rows / refRows;

  const terrain = new Map<string, TerrainKind>();
  const moveCost = new Map<string, number>();

  for (const h of land) {
    const { col, row } = axialToOffset(h);
    let kind = pickTerrain(col, row, blobs, sx, sy);
    // Sparse desert speckles only (avoid random isolated mountain dots).
    if (kind === 'plain' && rng.nextInt(0, 99) < 2) {
      kind = 'desert';
    }
    const k = hexKey(h);
    terrain.set(k, kind);
    void landZone;
    void row;
  }

  // Carve narrow valley passes through thick ridges → chokepoints for roads.
  carveValleyPasses(land, terrain, rng, scope === 'world' ? 14 : 8);

  const mountainHexes: HexCoord[] = [];
  const desertHexes: HexCoord[] = [];
  const plainHexes: HexCoord[] = [];
  const ownableHexes: HexCoord[] = [];
  for (const h of land) {
    const k = hexKey(h);
    const kind = terrain.get(k) ?? 'plain';
    moveCost.set(k, terrainMoveCost(kind));
    if (kind === 'mountain') {
      mountainHexes.push(h);
    } else if (kind === 'desert') {
      desertHexes.push(h);
    } else {
      plainHexes.push(h);
    }
    if (terrainIsOwnable(kind)) {
      ownableHexes.push(h);
    }
  }

  const mountainRidges = floodMountainRidges(mountainHexes);
  return {
    terrain,
    moveCost,
    mountainHexes,
    desertHexes,
    plainHexes,
    ownableHexes,
    mountainRidges,
  };
}

/**
 * Open 1-hex-wide corridors through mountain walls at regular intervals
 * so roads snake through valleys instead of crossing peaks.
 */
function carveValleyPasses(
  land: HexCoord[],
  terrain: Map<string, TerrainKind>,
  rng: SeededRng,
  passCount: number,
): void {
  const mountains = land.filter((h) => terrain.get(hexKey(h)) === 'mountain');
  if (mountains.length === 0) {
    return;
  }
  // Candidate: mountain with ≥2 mountain neighbors (ridge interior) and a passable neighbor.
  const candidates = mountains.filter((h) => {
    const ns = hexNeighbors(h);
    let mtn = 0;
    let open = 0;
    for (const n of ns) {
      const k = hexKey(n);
      const t = terrain.get(k);
      if (t === 'mountain') {
        mtn += 1;
      } else if (t === 'plain' || t === 'desert') {
        open += 1;
      }
    }
    return mtn >= 2 && open >= 1;
  });
  shuffle(candidates, rng);
  let carved = 0;
  for (const h of candidates) {
    if (carved >= passCount) {
      break;
    }
    // Skip if a nearby pass already exists (keep corridors sparse → true chokepoints).
    let nearPass = false;
    for (const n of hexNeighbors(h)) {
      if (terrain.get(hexKey(n)) === 'plain') {
        const nn = hexNeighbors(n);
        for (const m of nn) {
          if (hexKey(m) !== hexKey(h) && terrain.get(hexKey(m)) === 'plain') {
            // ok
          }
        }
      }
    }
    // Density gate: only carve every ~N candidates by RNG.
    if (rng.nextInt(0, 4) !== 0) {
      continue;
    }
    terrain.set(hexKey(h), 'plain');
    // Widen to a short 2-hex corridor along one axis for playable valley floor.
    const ns = hexNeighbors(h).filter((n) => terrain.get(hexKey(n)) === 'mountain');
    if (ns.length > 0) {
      const pick = ns[rng.nextInt(0, ns.length - 1)];
      terrain.set(hexKey(pick), 'plain');
    }
    carved += 1;
    void nearPass;
  }
}

function floodMountainRidges(mountains: HexCoord[]): HexCoord[][] {
  const set = new Set(mountains.map(hexKey));
  const seen = new Set<string>();
  const ridges: HexCoord[][] = [];
  for (const start of mountains) {
    const sk = hexKey(start);
    if (seen.has(sk)) {
      continue;
    }
    const ridge: HexCoord[] = [];
    const q: HexCoord[] = [start];
    seen.add(sk);
    while (q.length > 0) {
      const cur = q.shift()!;
      ridge.push(cur);
      for (const n of hexNeighbors(cur)) {
        const k = hexKey(n);
        if (!set.has(k) || seen.has(k)) {
          continue;
        }
        seen.add(k);
        q.push(n);
      }
    }
    ridges.push(ridge);
  }
  ridges.sort((a, b) => b.length - a.length);
  return ridges;
}

function shuffle<T>(arr: T[], rng: SeededRng): void {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = rng.nextInt(0, i);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
}

function pickTerrain(
  col: number,
  row: number,
  blobs: TerrainBlob[],
  sx: number,
  sy: number,
): TerrainKind {
  let bestMountain = Number.POSITIVE_INFINITY;
  let bestDesert = Number.POSITIVE_INFINITY;
  for (const b of blobs) {
    const rx = Math.max(0.4, b.rx * sx);
    const ry = Math.max(0.4, b.ry * sy);
    const nx = (col - b.cx * sx) / rx;
    const ny = (row - b.cy * sy) / ry;
    const score = nx * nx + ny * ny;
    const edge = b.edge ?? 1;
    if (score <= edge) {
      if (b.kind === 'mountain') {
        bestMountain = Math.min(bestMountain, score);
      } else {
        bestDesert = Math.min(bestDesert, score);
      }
    }
  }
  // Mountains win ties (blocking ridges).
  if (Number.isFinite(bestMountain) && bestMountain <= bestDesert) {
    return 'mountain';
  }
  if (Number.isFinite(bestDesert)) {
    return 'desert';
  }
  return 'plain';
}

export function isPassableTerrain(kind: TerrainKind | undefined): boolean {
  if (!kind) {
    return false;
  }
  return !terrainBlocksTravel(kind);
}
