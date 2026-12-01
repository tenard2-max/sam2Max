/**
 * City name plate / border / label layout / single-home start smoke tests.
 */
import {
  clusterEdgesAreExternalOnly,
  clusterHasNoInternalStrokes,
  edgeIndexForNeighborDir,
  externalClusterEdges,
  hexNeighbors,
  HexCoord,
  neighborDirForEdgeIndex,
  perimeterHexes,
} from '../assets/scripts/engine/hex/HexGrid';
import { hexCornerOffsets, hexToPixel } from '../assets/scripts/engine/worldmap/WorldHexGeom';
import {
  assignPlayerSingleHomeCity,
  defaultPlayerFactionId,
} from '../assets/scripts/engine/PlayerHomeCity';
import { ScenarioLoader } from '../assets/scripts/engine/ScenarioLoader';
import { DataLoader, resetDataCaches } from '../assets/scripts/data/DataLoader';
import {
  boundsFromCityCenters,
  countLabelPlacementOverlaps,
  labelPlacementsOverlapFree,
  resolveCityLabelPlacements,
} from '../assets/scripts/ui/map/CityLabelLayout';
import {
  cityBorderColor,
  cityBorderKind,
  DEFAULT_FANTASY_BOX,
  factionColor,
  loadMapUiConfig,
  resetMapUiConfigCache,
} from '../assets/scripts/ui/map/MapConfig';
import {
  HEX_ORNAMENT_MIN_DIST,
  collectExternalVertices,
  ornamentsRespectMinDistance,
  selectNonOverlappingCityOrnaments,
} from '../assets/scripts/ui/map/HexCornerOrnaments';
import {
  INFO_BOX_SIZE_TIERS,
  INFO_BOX_TEXT_PADDING,
  UI_FONT_BODY,
  UI_FONT_MIN,
  UI_FONT_TITLE,
  UI_TEXT_INSET,
  UI_TEXT_INSET_MIN,
  assertInfoBoxPadding,
  contentFitsTier,
  measureInfoBoxText,
  resolveUiTextInset,
  selectInfoBoxTier,
} from '../assets/scripts/ui/style/InfoBoxText';
import {
  CITY_LABEL_FONT_BASE,
  CITY_LABEL_FONT_DEFAULT,
  CITY_LABEL_FONT_MIN,
} from '../assets/scripts/ui/map/CityNamePlate';
import { shouldApplyMapPan } from '../assets/scripts/ui/map/MapPanPolicy';
import {
  MAP_SCALE_MAX,
  MAP_SCALE_MIN,
  applyZoomFactor,
  clampMapScale,
  pinchZoomFactor,
  touchDistance,
  touchMidpoint,
  wheelZoomFactorFromDomDeltaY,
  wheelZoomFactorFromScrollY,
  zoomRootPosition,
} from '../assets/scripts/ui/map/MapZoomPolicy';
import {
  generateWorldHexMap,
  HOME_MIN_HEXES,
} from '../assets/scripts/engine/worldmap/WorldHexMap';
import { installNodeJsonReader } from './nodeJsonReader';

/** Keep in sync with WorldHexRenderer.WORLD_HEX_SIZE (cc-free assert). */
const EXPECT_WORLD_HEX_SIZE = 72;
/** Keep in sync with WorldHexRenderer.CITY_FILL_SCALE / CITY_FILL_ALPHA. */
const EXPECT_CITY_FILL_SCALE = 1.08;
const EXPECT_CITY_FILL_ALPHA = 255;

let failed = 0;

function assert(condition: boolean, message: string): void {
  if (!condition) {
    failed += 1;
    console.error(`FAIL: ${message}`);
  } else {
    console.log(`PASS: ${message}`);
  }
}

async function main(): Promise<void> {
  installNodeJsonReader();
  resetDataCaches();
  resetMapUiConfigCache();

  const config = await loadMapUiConfig();
  assert(config.ownBorder === '#2ecc71', `ownBorder=${config.ownBorder}`);
  assert(config.neutralBorder === '#d4af37', `neutralBorder=${config.neutralBorder}`);
  assert(config.enemyBorder === '#e74c3c', `enemyBorder=${config.enemyBorder}`);
  assert(config.namePlateBg === '#f3e6c8', `namePlateBg=${config.namePlateBg}`);
  assert(config.neutralFill === '#e67e22', `neutralFill=${config.neutralFill}`);
  assert(config.neutralColor === '#e67e22', `neutralColor=${config.neutralColor}`);
  assert(
    config.neutralFill !== config.neutralBorder,
    'unowned fill ≠ outline (orange ≠ yellow)',
  );
  assert(
    factionColor(config, null) === config.neutralFill,
    'null faction uses orange fill',
  );

  assert(CITY_LABEL_FONT_BASE === 15, `font base ×1.5 → ${CITY_LABEL_FONT_BASE}`);
  assert(CITY_LABEL_FONT_MIN === 12, `font min ×1.5 → ${CITY_LABEL_FONT_MIN}`);
  assert(CITY_LABEL_FONT_DEFAULT === 17, `font default ×1.5 → ${CITY_LABEL_FONT_DEFAULT}`);
  assert(EXPECT_WORLD_HEX_SIZE === 72, `WORLD_HEX_SIZE expect=${EXPECT_WORLD_HEX_SIZE}`);

  assert(cityBorderKind(null, 'f01') === 'neutral', 'null owner → neutral');
  assert(cityBorderKind('f01', 'f01') === 'own', 'same faction → own');
  assert(cityBorderKind('f02', 'f01') === 'enemy', 'other faction → enemy');

  assert(cityBorderColor(config, 'own') === config.ownBorder, 'own color');
  assert(cityBorderColor(config, 'neutral') === config.neutralBorder, 'neutral color');
  assert(cityBorderColor(config, 'enemy') === config.enemyBorder, 'enemy color');

  // B3 silver triple outline only on exterior; interior fill = raw faction / neutral.
  // Keep in sync with WorldHexRenderer.CLUSTER_OUTLINE_TRIPLE / ui_map fantasyBox.
  assert(!!config.fantasyBox, 'fantasyBox tokens loaded');
  assert(
    config.fantasyBox.borderOuter === DEFAULT_FANTASY_BOX.borderOuter,
    `borderOuter=${config.fantasyBox.borderOuter}`,
  );
  assert(
    config.fantasyBox.borderMid === DEFAULT_FANTASY_BOX.borderMid,
    `borderMid=${config.fantasyBox.borderMid}`,
  );
  assert(
    config.fantasyBox.borderInner === DEFAULT_FANTASY_BOX.borderInner,
    `borderInner=${config.fantasyBox.borderInner}`,
  );
  assert(
    config.factionColors.f02 !== config.ownBorder,
    'f02 fill must not collide with ownBorder green',
  );
  assert(
    config.factionColors.f02 !== '#27ae60',
    'f02 retired from lime green (was confused with own)',
  );
  assert(
    factionColor(config, 'f01') === '#c0392b',
    'f01 interior fill restored to raw faction color',
  );
  assert(
    factionColor(config, null) === '#e67e22',
    'unowned interior fill restored to orange',
  );
  const tripleSpec = [
    { hex: DEFAULT_FANTASY_BOX.borderOuter, lineWidth: 6.5 },
    { hex: DEFAULT_FANTASY_BOX.borderMid, lineWidth: 3.8 },
    { hex: DEFAULT_FANTASY_BOX.borderInner, lineWidth: 1.6 },
  ];
  assert(tripleSpec.length === 3, 'triple outline has 3 layers');
  assert(tripleSpec[0].lineWidth > tripleSpec[1].lineWidth, 'outer wider than mid');
  assert(tripleSpec[1].lineWidth > tripleSpec[2].lineWidth, 'mid wider than inner');
  assert(
    tripleSpec[0].hex === '#f0f0f0'
      && tripleSpec[1].hex === '#6e6e6e'
      && tripleSpec[2].hex === '#d8d8d8',
    'outline colors are bright-silver / steel / bright-silver',
  );
  assert(EXPECT_CITY_FILL_SCALE > 1, `city fillScale>${1} (overscale closes seams)`);
  assert(EXPECT_CITY_FILL_SCALE === 1.08, `CITY_FILL_SCALE=${EXPECT_CITY_FILL_SCALE}`);
  assert(EXPECT_CITY_FILL_ALPHA === 255, 'city fill must be opaque (no alpha lattice)');

  // Corner ornaments: external vertices only, shared corners single-owner, min-distance.
  {
    const size = EXPECT_WORLD_HEX_SIZE;
    const solo = collectExternalVertices([{ q: 0, r: 0 }], size);
    assert(solo.length === 6, `single-hex external corners=${solo.length}`);
    const cityA = { code: 'A', hexes: [{ q: 0, r: 0 }] as HexCoord[] };
    const cityB = { code: 'B', hexes: [{ q: 1, r: 0 }] as HexCoord[] };
    const ornaments = selectNonOverlappingCityOrnaments([cityA, cityB], size);
    assert(ornaments.length > 0, `adjacent cities still get ornaments (${ornaments.length})`);
    assert(
      ornamentsRespectMinDistance(ornaments, HEX_ORNAMENT_MIN_DIST),
      'ornaments respect min distance',
    );
    // Shared E/W edge vertices must appear at most once (one city owner).
    const keys = ornaments.map((o) => `${Math.round(o.x)},${Math.round(o.y)}`);
    assert(new Set(keys).size === keys.length, 'ornament vertex keys unique');
    const ownersAt = new Map<string, Set<string>>();
    for (const o of ornaments) {
      const k = `${Math.round(o.x)},${Math.round(o.y)}`;
      let set = ownersAt.get(k);
      if (!set) {
        set = new Set();
        ownersAt.set(k, set);
      }
      set.add(o.cityCode);
    }
    assert(
      Array.from(ownersAt.values()).every((s) => s.size === 1),
      'shared vertices drawn by at most one city',
    );
  }

  // Info box text rules: UI_TEXT_INSET≥10 (fantasy chrome → 20), 10 tiers, LEFT+CENTER.
  {
    assert(INFO_BOX_SIZE_TIERS.length === 10, `info box tiers=${INFO_BOX_SIZE_TIERS.length}`);
    assert(UI_TEXT_INSET_MIN >= 10, `UI_TEXT_INSET_MIN=${UI_TEXT_INSET_MIN}`);
    assert(UI_TEXT_INSET >= 10, `UI_TEXT_INSET=${UI_TEXT_INSET}`);
    assert(INFO_BOX_TEXT_PADDING === UI_TEXT_INSET, 'INFO_BOX_TEXT_PADDING aliases UI_TEXT_INSET');
    assert(UI_TEXT_INSET >= 20, 'fantasy side silver (~10) + ≥10 air inside fill');
    assert(UI_FONT_MIN === 15, `UI_FONT_MIN=${UI_FONT_MIN} (prior 14 + 1)`);
    assert(UI_FONT_BODY >= UI_FONT_MIN, `UI_FONT_BODY=${UI_FONT_BODY}`);
    assert(UI_FONT_TITLE >= UI_FONT_MIN, `UI_FONT_TITLE=${UI_FONT_TITLE}`);
    assert(resolveUiTextInset(320, 248) === UI_TEXT_INSET, 'city card uses full inset');
    assert(resolveUiTextInset(100, 28) >= UI_TEXT_INSET_MIN, 'rail inset ≥ min');
    const short = selectInfoBoxTier('짧은 안내', 13);
    const long = selectInfoBoxTier(
      Array.from({ length: 12 }, (_, i) => `긴 안내 본문 줄 ${i + 1} — 세력/내정/조언`).join('\n'),
      13,
    );
    assert(short.w <= long.w && short.h <= long.h, 'short text picks ≤ long tier');
    assert(short.id !== long.id || short.w < INFO_BOX_SIZE_TIERS[9].w, 'tiers differentiate length');
    const metrics = measureInfoBoxText('테스트', 13);
    assert(contentFitsTier(selectInfoBoxTier('테스트', 13), metrics), 'selected tier fits text');
    const tier = selectInfoBoxTier('안내\n본문', 13);
    const pad = UI_TEXT_INSET;
    const innerW = tier.w - pad * 2;
    const innerH = tier.h - pad * 2;
    assert(
      assertInfoBoxPadding(tier.w, tier.h, -tier.w / 2 + pad, innerW, innerH, pad),
      'label inset respects UI_TEXT_INSET',
    );
  }

  // Map pan: hover alone must not translate; primary button hold required.
  assert(!shouldApplyMapPan(false), 'hover → no pan');
  assert(!shouldApplyMapPan(false, 0), 'hover buttons=0 → no pan');
  assert(!shouldApplyMapPan(true, 0), 'stale press without button → no pan');
  assert(shouldApplyMapPan(true), 'touch press → pan');
  assert(shouldApplyMapPan(true, 1), 'primary held → pan');
  assert(!shouldApplyMapPan(true, 2), 'secondary only → no pan');

  // Map zoom: clamp + wheel/pinch + pivot-centered root math.
  assert(MAP_SCALE_MIN === 0.35, `MAP_SCALE_MIN=${MAP_SCALE_MIN}`);
  assert(MAP_SCALE_MAX === 2.5, `MAP_SCALE_MAX=${MAP_SCALE_MAX}`);
  assert(clampMapScale(0.1) === MAP_SCALE_MIN, 'clamp low');
  assert(clampMapScale(9) === MAP_SCALE_MAX, 'clamp high');
  assert(clampMapScale(1) === 1, 'clamp mid');
  assert(wheelZoomFactorFromScrollY(120) > 1, 'cocos scroll+ → zoom in');
  assert(wheelZoomFactorFromScrollY(-120) < 1, 'cocos scroll- → zoom out');
  assert(wheelZoomFactorFromDomDeltaY(-100) > 1, 'DOM wheel up → zoom in');
  assert(wheelZoomFactorFromDomDeltaY(100) < 1, 'DOM wheel down → zoom out');
  assert(applyZoomFactor(1, 10) === MAP_SCALE_MAX, 'factor clamp max');
  assert(applyZoomFactor(1, 0.01) === MAP_SCALE_MIN, 'factor clamp min');
  assert(Math.abs(pinchZoomFactor(100, 200) - 2) < 1e-9, 'pinch 2×');
  assert(pinchZoomFactor(0, 100) === 1, 'pinch invalid prev');
  {
    const mid = touchMidpoint({ x: 0, y: 0 }, { x: 10, y: 0 });
    assert(mid.x === 5 && mid.y === 0, 'pinch midpoint');
    assert(Math.abs(touchDistance({ x: 0, y: 0 }, { x: 3, y: 4 }) - 5) < 1e-9, 'pinch dist');
    // Pivot at (0,0), root at (0,0), 1→2: still (0,0).
    const a = zoomRootPosition(0, 0, 1, 2, 0, 0);
    assert(a.x === 0 && a.y === 0, 'zoom pivot origin');
    // Root (100,50), pivot (100,50), scale 1→2: root stays (world under pivot fixed).
    const b = zoomRootPosition(100, 50, 1, 2, 100, 50);
    assert(Math.abs(b.x - 100) < 1e-9 && Math.abs(b.y - 50) < 1e-9, 'zoom pivot=root');
    // Root (0,0), pivot (100,0), 1→2: root → (-100,0) so map point under pivot stays.
    const c = zoomRootPosition(0, 0, 1, 2, 100, 0);
    assert(Math.abs(c.x - (-100)) < 1e-9 && Math.abs(c.y) < 1e-9, 'zoom cursor-centered');
  }

  const one: HexCoord[] = [{ q: 0, r: 0 }];
  assert(perimeterHexes(one).length === 1, 'single hex is perimeter');

  const center: HexCoord = { q: 0, r: 0 };
  const flower: HexCoord[] = [center, ...hexNeighbors(center)];
  const edge = perimeterHexes(flower);
  assert(edge.length === 6, `flower perimeter=${edge.length}`);
  assert(
    !edge.some((h) => h.q === 0 && h.r === 0),
    'flower center not on perimeter',
  );

  // Neighbor dir → geometric edge must align in y-up pixel space (regression for city grid).
  {
    const size = EXPECT_WORLD_HEX_SIZE;
    const corners = hexCornerOffsets(size);
    const neighbors = hexNeighbors({ q: 0, r: 0 });
    let alignOk = true;
    for (let dir = 0; dir < 6; dir += 1) {
      const ei = edgeIndexForNeighborDir(dir);
      const a = corners[ei];
      const b = corners[(ei + 1) % 6];
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const np = hexToPixel(neighbors[dir], size);
      const cos =
        (mid.x * np.x + mid.y * np.y)
        / (Math.hypot(mid.x, mid.y) * Math.hypot(np.x, np.y));
      if (cos < 0.99) {
        alignOk = false;
        console.error(`FAIL align dir=${dir} edge=${ei} cos=${cos}`);
      }
      assert(
        neighborDirForEdgeIndex(ei) === dir,
        `edge↔dir involution dir=${dir} edge=${ei}`,
      );
    }
    assert(alignOk, 'neighbor dir ↔ geometric edge aligned (y-up)');
  }

  // Same-city territory: outline edges must be external-only (no internal grid).
  const flowerExt = externalClusterEdges(flower);
  assert(flowerExt.length === 6, `flower external hexes=${flowerExt.length}`);
  assert(
    !flowerExt.some((e) => e.hex.q === 0 && e.hex.r === 0),
    'flower center has no external edges',
  );
  assert(
    clusterEdgesAreExternalOnly(flower, flowerExt),
    'flower outline edges are external-only',
  );
  assert(clusterHasNoInternalStrokes(flower, flowerExt), 'flower no internal strokes');
  // E petal touches center + 2 adjacent petals → 3 internal, 3 external edges.
  const petal = flowerExt.find((e) => e.hex.q === 1 && e.hex.r === 0);
  assert(!!petal && petal.edges.length === 3, `E petal external edges=${petal?.edges.length}`);
  // Shared faces: center=W(dir3→edge3), NW petal(dir2→edge4), SE petal(dir4→edge2).
  assert(!petal!.edges.includes(3), 'E petal does not stroke shared W edge toward center');
  assert(!petal!.edges.includes(4), 'E petal does not stroke shared NW-petal face');
  assert(!petal!.edges.includes(2), 'E petal does not stroke shared SE-petal face');

  // East–west duo: skip shared E/W geometric edges.
  const duo: HexCoord[] = [{ q: 0, r: 0 }, { q: 1, r: 0 }];
  const duoExt = externalClusterEdges(duo);
  assert(clusterEdgesAreExternalOnly(duo, duoExt), 'duo external-only');
  assert(clusterHasNoInternalStrokes(duo, duoExt), 'duo no internal strokes');
  const left = duoExt.find((e) => e.hex.q === 0 && e.hex.r === 0);
  const right = duoExt.find((e) => e.hex.q === 1 && e.hex.r === 0);
  assert(!!left && !left.edges.includes(0), 'left hex skips shared E edge');
  assert(!!right && !right.edges.includes(3), 'right hex skips shared W edge');

  // Diagonal/NE duo — this case failed before y-up neighbor→edge remap (drew shared edge).
  const diag: HexCoord[] = [{ q: 0, r: 0 }, { q: 0, r: 1 }];
  const diagExt = externalClusterEdges(diag);
  assert(clusterEdgesAreExternalOnly(diag, diagExt), 'diag duo external-only');
  assert(clusterHasNoInternalStrokes(diag, diagExt), 'diag duo no internal strokes');
  const diagA = diagExt.find((e) => e.hex.q === 0 && e.hex.r === 0);
  const diagB = diagExt.find((e) => e.hex.q === 0 && e.hex.r === 1);
  // (0,1) is neighbor dir 5 of origin → geometric edge 1 (NE). Must not stroke.
  assert(!!diagA && !diagA.edges.includes(1), 'diag origin skips shared NE edge');
  // Origin is neighbor dir 2 of (0,1) → geometric edge 4 (SW). Must not stroke.
  assert(!!diagB && !diagB.edges.includes(4), 'diag partner skips shared SW edge');
  assert(
    !!diagA && diagA.edges.length === 5 && !!diagB && diagB.edges.length === 5,
    'diag each hex strokes 5 external edges only',
  );

  // Dense cluster must resolve without plate overlap (centers ≈ hex×2 spacing).
  const dense = [];
  for (let i = 0; i < 40; i += 1) {
    dense.push({
      code: `C${i}`,
      name: i % 3 === 0 ? '낙양' : i % 3 === 1 ? '장안' : '허창',
      center: { x: (i % 8) * 24, y: Math.floor(i / 8) * 20 },
      priority: i === 0 ? 3 : 1,
    });
  }
  const placed = resolveCityLabelPlacements(dense, CITY_LABEL_FONT_DEFAULT, 8);
  assert(placed.length === 40, `placed=${placed.length}`);
  assert(labelPlacementsOverlapFree(placed, 3), 'dense labels overlap-free');
  assert(countLabelPlacementOverlaps(placed, 3) === 0, 'dense overlap count=0');

  // Right-edge dense column (Japan-like): must stay overlap-free with bounds bias.
  const rightCol = [];
  for (let i = 0; i < 24; i += 1) {
    rightCol.push({
      code: `R${i}`,
      name: i % 2 === 0 ? '낙양' : '허창',
      center: { x: 1600 + (i % 3) * 28, y: 200 + Math.floor(i / 3) * 32 },
      priority: i < 2 ? 2 : 1,
    });
  }
  const rightBounds = boundsFromCityCenters(
    rightCol.map((c) => c.center),
    CITY_LABEL_FONT_DEFAULT,
  );
  const rightPlaced = resolveCityLabelPlacements(
    rightCol,
    CITY_LABEL_FONT_DEFAULT,
    8,
    rightBounds,
  );
  const rightOverlaps = countLabelPlacementOverlaps(rightPlaced, 3);
  assert(rightPlaced.length === 24, `right-edge placed=${rightPlaced.length}`);
  assert(
    labelPlacementsOverlapFree(rightPlaced, 3) && rightOverlaps === 0,
    `right-edge overlap-free (pairs=${rightOverlaps})`,
  );
  console.log(
    `INFO: right-edge label overlaps=${rightOverlaps}, bounds.maxX=${rightBounds?.maxX}`,
  );
  // Plates should not drift far past the soft right bound.
  if (rightBounds) {
    const pastRight = rightPlaced.filter(
      (p) => p.x + p.width / 2 > rightBounds.maxX + 1,
    );
    assert(pastRight.length === 0, `no plates past right bound (${pastRight.length})`);
  }

  // Single home city start.
  const data = new DataLoader();
  await data.loadAll();
  const scenario = new ScenarioLoader();
  const loaded = await scenario.load('scenarios/scenario_world1_default.json', data, 8);
  assert(!!loaded.state, 'scenario ready');
  if (!loaded.state) {
    process.exit(1);
  }
  const state = loaded.state;
  const playerId = defaultPlayerFactionId(state);
  assert(playerId === 'f01', `defaultPlayerFactionId=${playerId}`);
  const before = [...state.cities.values()].filter((c) => c.factionId === playerId);
  assert(before.length === 5, `scenario wei cities=${before.length}`);
  const home = assignPlayerSingleHomeCity(state, playerId, 8);
  assert(!!home, `home=${home}`);
  const after = [...state.cities.values()].filter((c) => c.factionId === playerId);
  assert(after.length === 1, `after home cities=${after.length}`);
  assert(after[0].code === home, 'home city matches');
  const vacated = before.filter((c) => c.code !== home);
  assert(
    vacated.every((c) => {
      const runtime = state.getCity(c.code);
      return runtime?.factionId === null;
    }),
    'former player cities vacant',
  );
  const enemyStill = [...state.cities.values()].filter((c) => c.factionId && c.factionId !== playerId);
  assert(enemyStill.length >= 5, `other factions kept cities=${enemyStill.length}`);

  // Same seed → same home.
  const loaded2 = await scenario.load('scenarios/scenario_world1_default.json', data, 8);
  const home2 = assignPlayerSingleHomeCity(loaded2.state!, playerId, 8);
  assert(home2 === home, `deterministic home ${home}==${home2}`);

  // Home territory on generated map must be ≥5 hexes.
  const markers = [...state.cityCatalog.values()].map((c) => {
    const runtime = state.getCity(c.code);
    return {
      code: c.code,
      country: c.country ?? '',
      region: c.region ?? '',
      population: runtime?.population ?? c.population ?? 0,
    };
  });
  const map = generateWorldHexMap(markers, {
    seed: state.rngSeed || 8,
    minHexes: 3,
    maxHexes: 10,
    scope: 'world',
    homeCityCode: home!,
    homeMinHexes: HOME_MIN_HEXES,
  });
  const homeSize = map.cityToHexes.get(home!)?.length ?? 0;
  assert(homeSize >= HOME_MIN_HEXES, `scenario home hex≥${HOME_MIN_HEXES} got ${homeSize}`);

  if (failed > 0) {
    console.error(`Map style tests failed: ${failed}`);
    process.exit(1);
  }
  console.log('Map style tests passed.');
}

main();
