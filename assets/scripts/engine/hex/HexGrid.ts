/** Axial hex coordinates (q, r). */

export interface HexCoord {
  q: number;
  r: number;
}

/**
 * Axial neighbor deltas (Red Blob Games pointy-top order).
 * With y-up pixel space (`hexToPixel`), visual bearings are:
 * 0=E, 1=SE, 2=SW, 3=W, 4=NW, 5=NE — NOT the y-down "NE/NW/…" labels.
 */
const AXIAL_DIRS: HexCoord[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

/**
 * Map AXIAL_DIRS index → pointy-top geometric edge index (corner i → i+1)
 * for y-up `hexCornerOffsets` (edge 0=E, 1=NE, 2=NW, 3=W, 4=SW, 5=SE).
 * Without this remap, diagonal shared edges are stroked as if external (city grid bug).
 */
const NEIGHBOR_DIR_TO_EDGE: readonly number[] = [0, 5, 4, 3, 2, 1];

/** Geometric edge index facing AXIAL_DIRS[dir] in y-up pixel space. */
export function edgeIndexForNeighborDir(dir: number): number {
  return NEIGHBOR_DIR_TO_EDGE[((dir % 6) + 6) % 6];
}

/** Inverse of edgeIndexForNeighborDir (same involution). */
export function neighborDirForEdgeIndex(edge: number): number {
  return NEIGHBOR_DIR_TO_EDGE[((edge % 6) + 6) % 6];
}

export function hexKey(h: HexCoord): string {
  return `${h.q},${h.r}`;
}

export function hexEqual(a: HexCoord, b: HexCoord): boolean {
  return a.q === b.q && a.r === b.r;
}

export function hexDistance(a: HexCoord, b: HexCoord): number {
  // Cube distance: x=q, z=r, y=-q-r
  const aq = a.q;
  const ar = a.r;
  const bq = b.q;
  const br = b.r;
  return (
    (Math.abs(aq - bq) + Math.abs(aq + ar - bq - br) + Math.abs(ar - br)) / 2
  );
}

export function hexNeighbors(h: HexCoord): HexCoord[] {
  return AXIAL_DIRS.map((d) => ({ q: h.q + d.q, r: h.r + d.r }));
}

/** Hexes on the cluster edge (at least one neighbor outside the set). */
export function perimeterHexes(hexes: HexCoord[]): HexCoord[] {
  if (hexes.length === 0) {
    return [];
  }
  const set = new Set(hexes.map(hexKey));
  return hexes.filter((h) => hexNeighbors(h).some((n) => !set.has(hexKey(n))));
}

/**
 * External geometric edge indices (0..5) per hex — only faces toward a neighbor
 * outside the cluster. Indices are pointy-top corner edges (i → i+1), remapped
 * from AXIAL_DIRS via edgeIndexForNeighborDir (y-up safe).
 */
export function externalClusterEdges(
  hexes: HexCoord[],
): Array<{ hex: HexCoord; edges: number[] }> {
  if (hexes.length === 0) {
    return [];
  }
  const set = new Set(hexes.map(hexKey));
  const out: Array<{ hex: HexCoord; edges: number[] }> = [];
  for (const h of hexes) {
    const neighbors = hexNeighbors(h);
    const edges: number[] = [];
    for (let i = 0; i < neighbors.length; i += 1) {
      if (!set.has(hexKey(neighbors[i]))) {
        edges.push(edgeIndexForNeighborDir(i));
      }
    }
    if (edges.length > 0) {
      // Stable ascending order for tests / deterministic stroke.
      edges.sort((a, b) => a - b);
      out.push({ hex: h, edges });
    }
  }
  return out;
}

/**
 * True when every stroked geometric edge faces outside the set (no internal grid).
 * `stroked.edges` are geometric edge indices (as from externalClusterEdges).
 */
export function clusterEdgesAreExternalOnly(
  hexes: HexCoord[],
  stroked: Array<{ hex: HexCoord; edges: number[] }>,
): boolean {
  const set = new Set(hexes.map(hexKey));
  for (const item of stroked) {
    if (!set.has(hexKey(item.hex))) {
      return false;
    }
    const neighbors = hexNeighbors(item.hex);
    for (const ei of item.edges) {
      const dir = neighborDirForEdgeIndex(ei);
      const n = neighbors[dir];
      if (!n || set.has(hexKey(n))) {
        return false;
      }
    }
  }
  return true;
}

/**
 * True when no stroked geometric edge is shared with another hex in the cluster.
 * Stronger guard than clusterEdgesAreExternalOnly for “no city-internal grid”.
 */
export function clusterHasNoInternalStrokes(
  hexes: HexCoord[],
  stroked: Array<{ hex: HexCoord; edges: number[] }>,
): boolean {
  return clusterEdgesAreExternalOnly(hexes, stroked);
}

export function hexInBounds(
  h: HexCoord,
  width: number,
  height: number,
): boolean {
  return h.q >= 0 && h.q < width && h.r >= 0 && h.r < height;
}

/** Step one hex from `from` toward `to` (greedy). */
export function hexStepToward(from: HexCoord, to: HexCoord): HexCoord {
  if (hexEqual(from, to)) {
    return { ...from };
  }
  let best = from;
  let bestDist = hexDistance(from, to);
  for (const n of hexNeighbors(from)) {
    const d = hexDistance(n, to);
    if (d < bestDist) {
      bestDist = d;
      best = n;
    }
  }
  return best;
}
