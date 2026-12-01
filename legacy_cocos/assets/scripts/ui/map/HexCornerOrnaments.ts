import { HexCoord, externalClusterEdges } from '../../engine/hex/HexGrid';
import { hexCornerOffsets, hexToPixel } from '../../engine/worldmap/WorldHexGeom';

/** Minimum pixel distance between silver corner ornaments. */
export const HEX_ORNAMENT_MIN_DIST = 28;
/** Half-extent of the diamond filigree ornament (for paint + spacing). */
export const HEX_ORNAMENT_SIZE = 9;

export interface HexOrnamentPoint {
  x: number;
  y: number;
  cityCode: string;
}

/** Quantize vertex pixels so shared corners collapse across cities. */
export function hexVertexKey(x: number, y: number): string {
  return `${Math.round(x)},${Math.round(y)}`;
}

/**
 * External cluster corners only (from external edges). Internal / shared-same-city
 * vertices are never emitted.
 */
export function collectExternalVertices(
  hexes: HexCoord[],
  hexSize: number,
): Array<{ x: number; y: number }> {
  const corners = hexCornerOffsets(hexSize);
  const external = externalClusterEdges(hexes);
  const seen = new Set<string>();
  const out: Array<{ x: number; y: number }> = [];
  for (const item of external) {
    const p = hexToPixel(item.hex, hexSize);
    for (const ei of item.edges) {
      for (const ci of [ei, (ei + 1) % 6]) {
        const x = p.x + corners[ci].x;
        const y = p.y + corners[ci].y;
        const k = hexVertexKey(x, y);
        if (!seen.has(k)) {
          seen.add(k);
          out.push({ x, y });
        }
      }
    }
  }
  return out;
}

/**
 * Pick B3 corner ornaments across all cities:
 * - Shared city–city vertices → one owner only (lexicographically smaller code)
 * - Greedy min-distance filter so ornaments never collide
 */
export function selectNonOverlappingCityOrnaments(
  cities: Array<{ code: string; hexes: HexCoord[] }>,
  hexSize: number,
  minDist = HEX_ORNAMENT_MIN_DIST,
): HexOrnamentPoint[] {
  const claims = new Map<string, { x: number; y: number; cities: string[] }>();
  const sorted = [...cities].sort((a, b) => a.code.localeCompare(b.code));
  for (const city of sorted) {
    for (const v of collectExternalVertices(city.hexes, hexSize)) {
      const k = hexVertexKey(v.x, v.y);
      let entry = claims.get(k);
      if (!entry) {
        entry = { x: v.x, y: v.y, cities: [] };
        claims.set(k, entry);
      }
      if (entry.cities.indexOf(city.code) < 0) {
        entry.cities.push(city.code);
      }
    }
  }
  const candidates: HexOrnamentPoint[] = [];
  for (const entry of Array.from(claims.values())) {
    candidates.push({ x: entry.x, y: entry.y, cityCode: entry.cities[0] });
  }
  candidates.sort(
    (a, b) => a.y - b.y || a.x - b.x || a.cityCode.localeCompare(b.cityCode),
  );
  const kept: HexOrnamentPoint[] = [];
  const minDistSq = minDist * minDist;
  for (const c of candidates) {
    let ok = true;
    for (const k of kept) {
      const dx = k.x - c.x;
      const dy = k.y - c.y;
      if (dx * dx + dy * dy < minDistSq) {
        ok = false;
        break;
      }
    }
    if (ok) {
      kept.push(c);
    }
  }
  return kept;
}

/** True when every pair of ornaments is ≥ minDist apart. */
export function ornamentsRespectMinDistance(
  points: Array<{ x: number; y: number }>,
  minDist = HEX_ORNAMENT_MIN_DIST,
): boolean {
  const minDistSq = minDist * minDist;
  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) {
      const dx = points[i].x - points[j].x;
      const dy = points[i].y - points[j].y;
      if (dx * dx + dy * dy < minDistSq - 1e-6) {
        return false;
      }
    }
  }
  return true;
}
