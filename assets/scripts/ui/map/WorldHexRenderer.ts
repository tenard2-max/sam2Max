import { Color, Graphics, Label, Layers, Node, UITransform } from 'cc';
import {
  HexCoord,
  externalClusterEdges,
  hexKey,
  hexNeighbors,
  perimeterHexes,
} from '../../engine/hex/HexGrid';
export { perimeterHexes } from '../../engine/hex/HexGrid';
import {
  averagePixel,
  hexCornerOffsets,
  hexToPixel,
  pixelToHex,
} from '../../engine/worldmap/WorldHexGeom';
import { WorldHexMapData } from '../../engine/worldmap/WorldHexMap';
import {
  boundsFromCityCenters,
  labelPriorityForBorder,
  resolveCityLabelPlacements,
} from './CityLabelLayout';
import {
  CITY_LABEL_FONT_DEFAULT,
  cityNamePlateSize,
} from './CityNamePlate';
export {
  CITY_LABEL_FONT_BASE,
  CITY_LABEL_FONT_DEFAULT,
  CITY_LABEL_FONT_MIN,
  cityNamePlateSize,
} from './CityNamePlate';
import {
  cityBorderColor,
  cityBorderKind,
  DEFAULT_FANTASY_BOX,
  FantasyBoxTokens,
  MapUiConfig,
} from './MapConfig';
import { MapCityMarker } from './MapLogic';
import {
  HEX_ORNAMENT_MIN_DIST,
  HEX_ORNAMENT_SIZE,
  selectNonOverlappingCityOrnaments,
} from './HexCornerOrnaments';
export {
  HEX_ORNAMENT_MIN_DIST,
  HEX_ORNAMENT_SIZE,
  collectExternalVertices,
  ornamentsRespectMinDistance,
  selectNonOverlappingCityOrnaments,
} from './HexCornerOrnaments';
export type { HexOrnamentPoint } from './HexCornerOrnaments';

/** Larger hex → wider map → city centers farther apart for name plates.
 * 72 = prior 36 ×2 so 100% zoom shows ~2× hex on screen (with scale retune). */
export const WORLD_HEX_SIZE = 72;
/** Deep teal/navy sea — distinct from land faction fills and canvas clear. */
export const SEA_FILL = new Color(18, 72, 88, 230);
/** Unowned wilderness (no city) — neutral gray. */
export const UNOWNED_FILL = new Color(128, 132, 138, 255);
/** Desert sand tone (passable, moveCost+1). */
export const DESERT_FILL = new Color(210, 178, 112, 255);
/** Mountain foothill fill under isometric peaks (blocked). */
export const MOUNTAIN_FILL = new Color(108, 96, 78, 255);
/** Thick black barrier where passable land meets mountains. */
export const MOUNTAIN_BARRIER = new Color(12, 10, 8, 255);
/** Resources paths for original World1 icons (generated PNGs). */
export const MOUNTAIN_ICON_PATH = 'textures/worldmap/mountain_icon';
export const MOUNTAIN_RIDGE_PATH = 'textures/worldmap/mountain_ridge';
export const ROAD_TILE_PATH = 'textures/worldmap/road_tile';

export interface CityRenderInfo {
  code: string;
  name: string;
  color: string;
  factionId: string | null;
  /** Perimeter / name text color (own / neutral / enemy). */
  borderColor: string;
  hexes: HexCoord[];
  /** Territory centroid (fill / pick). */
  center: { x: number; y: number };
  /** Name plate center after collision avoidance. */
  labelPos: { x: number; y: number };
}

export function paintSeaHexes(
  g: Graphics,
  seaHexes: HexCoord[],
  fill: Color = SEA_FILL,
  stroke: Color | null = null,
  hexSize = WORLD_HEX_SIZE,
): void {
  paintTerritoryHexes(g, seaHexes, fill, stroke, hexSize);
}

/** Gray unowned land (no city claim). */
export function paintUnownedLand(
  g: Graphics,
  hexes: HexCoord[],
  hexSize = WORLD_HEX_SIZE,
): void {
  paintTerritoryHexes(g, hexes, UNOWNED_FILL, null, hexSize, 1.5, 1.02);
}

/** Sand-tone desert fill (still passable). */
export function paintDesertLand(
  g: Graphics,
  hexes: HexCoord[],
  hexSize = WORLD_HEX_SIZE,
): void {
  paintTerritoryHexes(g, hexes, DESERT_FILL, null, hexSize, 1.5, 1.02);
}

/**
 * Isometric mountain ridges (Civ/RTK-inspired original drawing).
 * Paints foothills, multi-peak silhouettes spanning ridge clusters, then a thick
 * black jagged barrier on mountain↔passable borders.
 */
export function paintMountainLand(
  g: Graphics,
  hexes: HexCoord[],
  hexSize = WORLD_HEX_SIZE,
  ridges?: HexCoord[][],
): void {
  if (hexes.length === 0) {
    return;
  }
  paintTerritoryHexes(g, hexes, MOUNTAIN_FILL, null, hexSize, 1.5, 1.04);
  const clusters = ridges && ridges.length > 0 ? ridges : [hexes];
  for (const ridge of clusters) {
    paintRidgePeaks(g, ridge, hexSize);
  }
  paintMountainBarrier(g, hexes, hexSize);
}

/** Procedural iso peaks — taller on ridge interiors, overlapping neighbors. */
function paintRidgePeaks(g: Graphics, ridge: HexCoord[], hexSize: number): void {
  const set = new Set(ridge.map(hexKey));
  // Paint back-to-front by pixel y so overlaps read as depth.
  const ordered = [...ridge].sort((a, b) => {
    const pa = hexToPixel(a, hexSize);
    const pb = hexToPixel(b, hexSize);
    return pa.y - pb.y || pa.x - pb.x;
  });
  for (const h of ordered) {
    const p = hexToPixel(h, hexSize);
    let mtnN = 0;
    for (const n of hexNeighbors(h)) {
      if (set.has(hexKey(n))) {
        mtnN += 1;
      }
    }
    const interior = mtnN >= 3;
    const s = hexSize * (interior ? 0.95 : 0.72);
    // Left lit face
    g.fillColor = new Color(158, 138, 112, 255);
    g.moveTo(p.x, p.y - s * 0.95);
    g.lineTo(p.x - s * 0.85, p.y + s * 0.35);
    g.lineTo(p.x, p.y + s * 0.12);
    g.close();
    g.fill();
    // Right shadow face
    g.fillColor = new Color(112, 94, 74, 255);
    g.moveTo(p.x, p.y - s * 0.95);
    g.lineTo(p.x + s * 0.85, p.y + s * 0.35);
    g.lineTo(p.x, p.y + s * 0.12);
    g.close();
    g.fill();
    // Secondary shoulder peak
    if (interior || mtnN >= 2) {
      const ox = s * 0.35;
      g.fillColor = new Color(148, 128, 104, 255);
      g.moveTo(p.x + ox, p.y - s * 0.55);
      g.lineTo(p.x + ox - s * 0.4, p.y + s * 0.25);
      g.lineTo(p.x + ox + s * 0.35, p.y + s * 0.25);
      g.close();
      g.fill();
      g.fillColor = new Color(100, 86, 68, 255);
      g.moveTo(p.x + ox, p.y - s * 0.55);
      g.lineTo(p.x + ox + s * 0.35, p.y + s * 0.25);
      g.lineTo(p.x + ox, p.y + s * 0.08);
      g.close();
      g.fill();
    }
    // Snow cap
    g.fillColor = new Color(236, 240, 244, 235);
    g.moveTo(p.x, p.y - s * 0.95);
    g.lineTo(p.x - s * 0.22, p.y - s * 0.55);
    g.lineTo(p.x + s * 0.18, p.y - s * 0.52);
    g.close();
    g.fill();
  }
}

/**
 * Thick black jagged outline on mountain cluster exterior
 * (passable ↔ mountain barrier from the Civ/RTK reference).
 */
export function paintMountainBarrier(
  g: Graphics,
  mountainHexes: HexCoord[],
  hexSize = WORLD_HEX_SIZE,
): void {
  const corners = hexCornerOffsets(hexSize * 1.02);
  const external = externalClusterEdges(mountainHexes);
  // Outer fat black, then slight inset for jagged weight.
  const layers = [
    { color: MOUNTAIN_BARRIER, lineWidth: 7.5 },
    { color: new Color(28, 24, 20, 255), lineWidth: 4.2 },
    { color: MOUNTAIN_BARRIER, lineWidth: 2.0 },
  ];
  for (const layer of layers) {
    g.strokeColor = layer.color;
    g.lineWidth = layer.lineWidth;
    for (const item of external) {
      const p = hexToPixel(item.hex, hexSize);
      for (const ei of item.edges) {
        const a = corners[ei];
        const b = corners[(ei + 1) % 6];
        // Mild jagged offset on midpoint for hand-drawn barrier feel.
        const mx = (a.x + b.x) * 0.5 + ((ei % 2 === 0 ? 1 : -1) * hexSize * 0.04);
        const my = (a.y + b.y) * 0.5 + ((ei % 3 === 0 ? -1 : 1) * hexSize * 0.03);
        g.moveTo(p.x + a.x, p.y + a.y);
        g.lineTo(p.x + mx, p.y + my);
        g.lineTo(p.x + b.x, p.y + b.y);
        g.stroke();
      }
    }
  }
}

/**
 * Dirt-road texture along path hex centers (RTK10-inspired original).
 * Draws textured bed between consecutive road hexes + bright center guide.
 */
export function paintRoadTiles(
  g: Graphics,
  roadHexes: HexCoord[],
  hexSize = WORLD_HEX_SIZE,
  roads?: Array<{ hexes: HexCoord[] }>,
): void {
  if (roads && roads.length > 0) {
    for (const road of roads) {
      paintDirtRoadPath(g, road.hexes, hexSize);
    }
    return;
  }
  // Fallback: stamp tiles on each road hex.
  for (const h of roadHexes) {
    paintDirtRoadStamp(g, hexToPixel(h, hexSize), hexSize, 0);
  }
}

function paintDirtRoadPath(g: Graphics, hexes: HexCoord[], hexSize: number): void {
  if (hexes.length === 0) {
    return;
  }
  const pts = hexes.map((h) => hexToPixel(h, hexSize));
  // Wide dirt bed
  for (let pass = 0; pass < 2; pass += 1) {
    g.strokeColor = pass === 0 ? new Color(110, 84, 52, 230) : new Color(168, 132, 88, 245);
    g.lineWidth = pass === 0 ? hexSize * 0.55 : hexSize * 0.38;
    for (let i = 0; i < pts.length - 1; i += 1) {
      g.moveTo(pts[i].x, pts[i].y);
      g.lineTo(pts[i + 1].x, pts[i + 1].y);
      g.stroke();
    }
  }
  // Bright center guide (dashed)
  g.strokeColor = new Color(230, 210, 170, 220);
  g.lineWidth = Math.max(1.2, hexSize * 0.06);
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const steps = Math.max(2, Math.floor(len / (hexSize * 0.22)));
    for (let s = 0; s < steps; s += 2) {
      const t0 = s / steps;
      const t1 = Math.min(1, (s + 1) / steps);
      g.moveTo(a.x + dx * t0, a.y + dy * t0);
      g.lineTo(a.x + dx * t1, a.y + dy * t1);
      g.stroke();
    }
  }
  for (const p of pts) {
    paintDirtRoadStamp(g, p, hexSize, 1);
  }
}

function paintDirtRoadStamp(
  g: Graphics,
  p: { x: number; y: number },
  hexSize: number,
  mode: number,
): void {
  const half = hexSize * 0.22;
  g.fillColor = new Color(146, 112, 72, mode === 0 ? 245 : 180);
  g.roundRect(p.x - half * 1.1, p.y - half * 0.45, half * 2.2, half * 0.9, 2);
  g.fill();
  g.fillColor = new Color(190, 158, 110, 200);
  g.roundRect(p.x - half * 0.35, p.y - half * 0.12, half * 0.7, half * 0.24, 1);
  g.fill();
}

/** Fast sea fill: one rect covering hex bounds (avoids thousands of sea draw calls). */
export function paintSeaBackdrop(
  g: Graphics,
  hexes: HexCoord[],
  fill: Color = SEA_FILL,
  hexSize = WORLD_HEX_SIZE,
  pad = 64,
): void {
  if (hexes.length === 0) {
    return;
  }
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const h of hexes) {
    const p = hexToPixel(h, hexSize);
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  g.fillColor = fill;
  g.rect(minX - pad, minY - pad, maxX - minX + pad * 2, maxY - minY + pad * 2);
  g.fill();
}

/** Sea cells that touch land — coastline ring for silhouette edge. */
export function coastalSeaHexes(
  seaHexes: HexCoord[],
  landHexes: HexCoord[],
): HexCoord[] {
  const land = new Set(landHexes.map(hexKey));
  const out: HexCoord[] = [];
  for (const h of seaHexes) {
    let touch = false;
    for (const n of hexNeighbors(h)) {
      if (land.has(hexKey(n))) {
        touch = true;
        break;
      }
    }
    if (touch) {
      out.push(h);
    }
  }
  return out;
}

export function buildCityRenderList(
  map: WorldHexMapData,
  markers: MapCityMarker[],
  config: MapUiConfig,
  playerFactionId: string,
  hexSize = WORLD_HEX_SIZE,
  fontSize = CITY_LABEL_FONT_DEFAULT,
): CityRenderInfo[] {
  const byCode = new Map(markers.map((m) => [m.code, m]));
  const list: CityRenderInfo[] = [];
  for (const t of map.territories) {
    const marker = byCode.get(t.cityCode);
    if (!marker || t.hexes.length === 0) {
      continue;
    }
    const kind = cityBorderKind(marker.factionId, playerFactionId);
    const border = cityBorderColor(config, kind);
    const center = averagePixel(t.hexes, hexSize);
    list.push({
      code: t.cityCode,
      name: marker.name,
      // Interior fill: raw faction / neutral orange (mahogany B3 fill removed).
      color: marker.color,
      factionId: marker.factionId,
      borderColor: border,
      hexes: t.hexes,
      center,
      labelPos: { ...center },
    });
  }
  applyCityLabelLayout(list, playerFactionId, fontSize);
  return list;
}

/** Mutates labelPos so name plates do not overlap. */
export function applyCityLabelLayout(
  cities: CityRenderInfo[],
  playerFactionId: string,
  fontSize: number,
): void {
  const bounds = boundsFromCityCenters(
    cities.map((c) => c.center),
    fontSize,
  );
  // Hex×2: larger pad + priority ordering keep plates clear around dense clusters.
  const pad = Math.max(8, Math.round(fontSize * 0.5));
  const placements = resolveCityLabelPlacements(
    cities.map((c) => ({
      code: c.code,
      name: c.name,
      center: c.center,
      priority: labelPriorityForBorder(
        cityBorderKind(c.factionId, playerFactionId),
      ),
    })),
    fontSize,
    pad,
    bounds,
  );
  const byCode = new Map(placements.map((p) => [p.code, p]));
  for (const city of cities) {
    const p = byCode.get(city.code);
    if (p) {
      city.labelPos = { x: p.x, y: p.y };
    }
  }
}

/**
 * City territory fill overscale.
 * Slightly >1 closes AA seams between opaque hexes so one city reads as a single blob.
 * Keep fill opaque (CITY_FILL_ALPHA=255): semi-transparent fills darken on overlap and
 * look like an internal hex lattice even when stroke is null.
 */
export const CITY_FILL_SCALE = 1.08;
/** Opaque city fill — overlaps must not composite into a grid. */
export const CITY_FILL_ALPHA = 255;

/**
 * Paint hex fills/strokes.
 * Prefer paintClusterOutline for city borders — full hex stroke draws internal edges too.
 * Default fillScale is exact size; city blobs pass CITY_FILL_SCALE.
 */
export function paintTerritoryHexes(
  g: Graphics,
  hexes: HexCoord[],
  fill: Color | null,
  stroke: Color | null,
  hexSize = WORLD_HEX_SIZE,
  lineWidth = 1.5,
  fillScale = 1,
): void {
  const fillCorners = hexCornerOffsets(hexSize * fillScale);
  const strokeCorners = hexCornerOffsets(hexSize);
  for (const h of hexes) {
    const p = hexToPixel(h, hexSize);
    if (fill) {
      g.fillColor = fill;
      g.moveTo(p.x + fillCorners[0].x, p.y + fillCorners[0].y);
      for (let i = 1; i < fillCorners.length; i += 1) {
        g.lineTo(p.x + fillCorners[i].x, p.y + fillCorners[i].y);
      }
      g.close();
      g.fill();
    }
    if (stroke) {
      g.strokeColor = stroke;
      g.lineWidth = lineWidth;
      g.moveTo(p.x + strokeCorners[0].x, p.y + strokeCorners[0].y);
      for (let i = 1; i < strokeCorners.length; i += 1) {
        g.lineTo(p.x + strokeCorners[i].x, p.y + strokeCorners[i].y);
      }
      g.close();
      g.stroke();
    }
  }
}

/**
 * B3 Fantasy UI Box silver filigree silhouette:
 * bright silver → recessed steel → bright silver (replaces legacy W/B/W).
 * Defaults match ui_map.json fantasyBox / Rtk14UiTheme.
 */
export const CLUSTER_OUTLINE_TRIPLE: ReadonlyArray<{ color: Color; lineWidth: number }> = [
  { color: hexColorToColor(DEFAULT_FANTASY_BOX.borderOuter, 255), lineWidth: 6.5 },
  { color: hexColorToColor(DEFAULT_FANTASY_BOX.borderMid, 255), lineWidth: 3.8 },
  { color: hexColorToColor(DEFAULT_FANTASY_BOX.borderInner, 255), lineWidth: 1.6 },
];

/** Selected city — brighter / thicker silver rim emphasis. */
export const CLUSTER_OUTLINE_SELECTED: ReadonlyArray<{ color: Color; lineWidth: number }> = [
  { color: hexColorToColor(DEFAULT_FANTASY_BOX.selectedOuter, 255), lineWidth: 8.2 },
  { color: hexColorToColor(DEFAULT_FANTASY_BOX.selectedMid, 255), lineWidth: 4.6 },
  { color: hexColorToColor(DEFAULT_FANTASY_BOX.selectedInner, 255), lineWidth: 2.2 },
];

/** Build silver triple layers from fantasyBox tokens (runtime override). */
export function clusterOutlineFromTokens(
  tokens: FantasyBoxTokens,
  selected = false,
): Array<{ color: Color; lineWidth: number }> {
  if (selected) {
    return [
      { color: hexColorToColor(tokens.selectedOuter, 255), lineWidth: 8.2 },
      { color: hexColorToColor(tokens.selectedMid, 255), lineWidth: 4.6 },
      { color: hexColorToColor(tokens.selectedInner, 255), lineWidth: 2.2 },
    ];
  }
  return [
    { color: hexColorToColor(tokens.borderOuter, 255), lineWidth: 6.5 },
    { color: hexColorToColor(tokens.borderMid, 255), lineWidth: 3.8 },
    { color: hexColorToColor(tokens.borderInner, 255), lineWidth: 1.6 },
  ];
}

/**
 * Stroke only geometric edges that leave the cluster (city–city / coast).
 * Uses externalClusterEdges (y-up neighbor→edge remap) — shared same-city edges
 * are never stroked. Do NOT stroke full hex polygons here.
 */
export function paintClusterOutline(
  g: Graphics,
  hexes: HexCoord[],
  stroke: Color,
  hexSize = WORLD_HEX_SIZE,
  lineWidth = 3.2,
): void {
  const corners = hexCornerOffsets(hexSize);
  const external = externalClusterEdges(hexes);
  g.strokeColor = stroke;
  g.lineWidth = lineWidth;
  for (const item of external) {
    const p = hexToPixel(item.hex, hexSize);
    for (const ei of item.edges) {
      const a = corners[ei];
      const b = corners[(ei + 1) % 6];
      g.moveTo(p.x + a.x, p.y + a.y);
      g.lineTo(p.x + b.x, p.y + b.y);
      g.stroke();
    }
  }
}

/**
 * Triple silver external outline for every city (ownership color stays on labels).
 * Draws thick→thin so the recessed mid ring reads as B3 metal filigree.
 */
export function paintClusterOutlineTriple(
  g: Graphics,
  hexes: HexCoord[],
  hexSize = WORLD_HEX_SIZE,
  layers: ReadonlyArray<{ color: Color; lineWidth: number }> = CLUSTER_OUTLINE_TRIPLE,
): void {
  for (const layer of layers) {
    paintClusterOutline(g, hexes, layer.color, hexSize, layer.lineWidth);
  }
}

/**
 * Fill city territory as one blob; B3 silver silhouette on exterior only.
 * Alias: paintCityCluster.
 */
export function paintCityTerritory(
  g: Graphics,
  city: CityRenderInfo,
  fillAlpha = CITY_FILL_ALPHA,
  hexSize = WORLD_HEX_SIZE,
): void {
  paintCityCluster(g, city.hexes, city.color, fillAlpha, hexSize, city.borderColor);
}

/**
 * One-city render: opaque faction/neutral fill (no per-hex stroke) + silver triple
 * exterior outline + soft ownership accent. Corner ornaments are painted globally
 * via paintCityCornerOrnaments so shared vertices never double-draw.
 */
export function paintCityCluster(
  g: Graphics,
  hexes: HexCoord[],
  colorHex: string,
  fillAlpha = CITY_FILL_ALPHA,
  hexSize = WORLD_HEX_SIZE,
  ownershipBorderHex?: string,
): void {
  const fill = hexColorToColor(colorHex, fillAlpha);
  // Fill only — never pass a stroke (full hex stroke = internal grid).
  paintTerritoryHexes(g, hexes, fill, null, hexSize, 1.5, CITY_FILL_SCALE);
  paintClusterOutlineTriple(g, hexes, hexSize);
  if (ownershipBorderHex) {
    // Soft ownership ring — weaker than silver filigree so B3 rim stays primary.
    paintClusterOutline(
      g,
      hexes,
      hexColorToColor(ownershipBorderHex, 90),
      hexSize,
      4.2,
    );
    paintClusterOutline(
      g,
      hexes,
      hexColorToColor(ownershipBorderHex, 170),
      hexSize,
      2.0,
    );
  }
}

/** B3-style silver filigree diamond at a hex corner (Graphics, no PNG stretch). */
export function paintSilverCornerOrnament(
  g: Graphics,
  x: number,
  y: number,
  size = HEX_ORNAMENT_SIZE,
): void {
  const s = size;
  g.fillColor = hexColorToColor(DEFAULT_FANTASY_BOX.borderOuter, 230);
  g.moveTo(x, y + s);
  g.lineTo(x + s * 0.72, y);
  g.lineTo(x, y - s);
  g.lineTo(x - s * 0.72, y);
  g.close();
  g.fill();
  g.strokeColor = hexColorToColor(DEFAULT_FANTASY_BOX.borderMid, 255);
  g.lineWidth = 1.6;
  g.moveTo(x, y + s * 0.72);
  g.lineTo(x + s * 0.5, y);
  g.lineTo(x, y - s * 0.72);
  g.lineTo(x - s * 0.5, y);
  g.close();
  g.stroke();
  g.fillColor = hexColorToColor(DEFAULT_FANTASY_BOX.borderInner, 255);
  g.circle(x, y, s * 0.22);
  g.fill();
  g.strokeColor = hexColorToColor(DEFAULT_FANTASY_BOX.borderOuter, 200);
  g.lineWidth = 1.1;
  g.moveTo(x - s * 0.45, y);
  g.lineTo(x + s * 0.45, y);
  g.stroke();
  g.moveTo(x, y - s * 0.45);
  g.lineTo(x, y + s * 0.45);
  g.stroke();
}

/** Draw deconflicted silver corner ornaments for every city cluster. */
export function paintCityCornerOrnaments(
  g: Graphics,
  cities: Array<{ code: string; hexes: HexCoord[] }>,
  hexSize = WORLD_HEX_SIZE,
  minDist = HEX_ORNAMENT_MIN_DIST,
): void {
  const points = selectNonOverlappingCityOrnaments(cities, hexSize, minDist);
  for (const p of points) {
    paintSilverCornerOrnament(g, p.x, p.y);
  }
}

export interface CityLabelStyle {
  fontSize?: number;
  textColor: string;
}

/**
 * Draw all city name plates into one LabelLayer Graphics node
 * (avoids per-label UITransform clipping + keeps map hits free).
 */
export function paintCityNamePlates(
  g: Graphics,
  cities: CityRenderInfo[],
  plateBg: string,
  fontSize: number,
): void {
  g.clear();
  for (const city of cities) {
    const { width, height } = cityNamePlateSize(city.name, fontSize);
    const rx = city.labelPos.x - width / 2;
    const ry = city.labelPos.y - height / 2;
    const radius = Math.min(7, height / 2);
    // Soft drop shadow
    g.fillColor = new Color(10, 8, 4, 90);
    g.roundRect(rx + 1.5, ry - 1.5, width, height, radius);
    g.fill();
    // Parchment plate
    g.fillColor = hexColorToColor(plateBg, 240);
    g.roundRect(rx, ry, width, height, radius);
    g.fill();
    // Gold trim (original chrome — not KOEI sprites)
    g.strokeColor = new Color(201, 162, 39, 230);
    g.lineWidth = 1.6;
    g.roundRect(rx, ry, width, height, radius);
    g.stroke();
    g.strokeColor = new Color(26, 18, 8, 90);
    g.lineWidth = 0.8;
    g.roundRect(rx + 1.5, ry + 1.5, width - 3, height - 3, Math.max(2, radius - 1));
    g.stroke();
  }
}

/**
 * City name Label on LabelLayer — independent from hex Graphics.
 * HIT is tiny (SceneUiUtil pattern) so map pan/select is not blocked.
 */
export function ensureCityLabel(
  parent: Node,
  city: CityRenderInfo,
  style: CityLabelStyle,
): Label {
  const fontSize = style.fontSize ?? CITY_LABEL_FONT_DEFAULT;
  const name = `CityName_${city.code}`;
  let node = parent.getChildByName(name);
  if (!node) {
    node = new Node(name);
    parent.addChild(node);
  }
  node.layer = Layers.Enum.UI_2D;
  node.setPosition(city.labelPos.x, city.labelPos.y, 0);
  let ut = node.getComponent(UITransform);
  if (!ut) {
    ut = node.addComponent(UITransform);
  }
  // Tiny hit box so the Label does not steal map pan / city select.
  ut.setContentSize(2, 2);
  let label = node.getComponent(Label);
  if (!label) {
    label = node.addComponent(Label);
  }
  label.string = city.name;
  label.fontSize = fontSize;
  label.color = hexColorToColor(style.textColor, 255);
  label.horizontalAlign = Label.HorizontalAlign.CENTER;
  label.verticalAlign = Label.VerticalAlign.CENTER;
  label.overflow = Label.Overflow.NONE;
  return label;
}

export function hexColorToColor(hex: string, alpha = 255): Color {
  const raw = hex.replace('#', '');
  const n = parseInt(raw, 16);
  return new Color((n >> 16) & 255, (n >> 8) & 255, n & 255, alpha);
}

export function lookupCityAtPixel(
  map: WorldHexMapData,
  localX: number,
  localY: number,
  hexSize = WORLD_HEX_SIZE,
): string | null {
  const h = pixelToHex(localX, localY, hexSize);
  return map.hexToCity.get(hexKey(h)) ?? null;
}
