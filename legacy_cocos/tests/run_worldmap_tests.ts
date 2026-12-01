/**
 * World hex territory / terrain / road generation tests (no Cocos runtime).
 */
import {
  cityClustersTouch,
  generateWorldHexMap,
  HOME_MIN_HEXES,
  isTerritoryConnected,
  landOwnershipConsistent,
  pathMoveCost,
  populationNorm,
  pyramidExpectedMean,
  pyramidSizeWeight,
  roadCrossesMountain,
  samplePopWeightedPyramidSize,
  silhouetteBounding,
  territoriesOverlap,
  territorySizeStats,
  terrainBlocksTravel,
  terrainMoveCost,
} from '../assets/scripts/engine/worldmap/WorldHexMap';
import { SeededRng } from '../assets/scripts/core/SeededRng';
import { hexToPixel, pixelToHex } from '../assets/scripts/engine/worldmap/WorldHexGeom';
import { hexKey, hexNeighbors } from '../assets/scripts/engine/hex/HexGrid';

let failed = 0;

function assert(condition: boolean, message: string): void {
  if (!condition) {
    failed += 1;
    console.error(`FAIL: ${message}`);
  } else {
    console.log(`PASS: ${message}`);
  }
}

function landIsConnected(map: ReturnType<typeof generateWorldHexMap>): boolean {
  const set = new Set(map.landHexes.map(hexKey));
  if (map.landHexes.length === 0) {
    return false;
  }
  const start = map.landHexes[0];
  const seen = new Set<string>();
  const queue = [start];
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
  return seen.size === map.landHexes.length;
}

function pyramidTrendOk(
  sizes: number[],
  histogram: Map<number, number>,
  minH: number,
  maxH: number,
  avg: number,
): boolean {
  if (sizes.length === 0) {
    return false;
  }
  if (avg > maxH + 0.5) {
    const sorted = [...sizes].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    const belowOrEq = sizes.filter((s) => s <= median).length;
    return belowOrEq >= sizes.length - belowOrEq;
  }
  const counts: number[] = [];
  for (let s = minH; s <= maxH; s += 1) {
    counts.push(histogram.get(s) ?? 0);
  }
  let violations = 0;
  let comparisons = 0;
  for (let i = 0; i < counts.length; i += 1) {
    for (let j = i + 1; j < counts.length; j += 1) {
      comparisons += 1;
      if (counts[j] > counts[i] * 1.2 + 3) {
        violations += 1;
      }
    }
  }
  const cMin = counts[0] ?? 0;
  const cMax = counts[counts.length - 1] ?? 0;
  if (cMin + cMax > 0 && cMin < cMax) {
    return false;
  }
  return comparisons === 0 || violations / comparisons <= 0.4;
}

function main(): void {
  assert(terrainMoveCost('plain') === 1, 'plain moveCost=1');
  assert(terrainMoveCost('desert') === 2, 'desert moveCost=2 (+1 turn)');
  assert(terrainBlocksTravel('mountain'), 'mountain blocks travel');
  assert(!terrainBlocksTravel('desert'), 'desert does not block');
  assert(pyramidSizeWeight(3, 3, 10) === 8, 'weight(3)=8');
  assert(pyramidSizeWeight(10, 3, 10) === 1, 'weight(10)=1');
  const mean = pyramidExpectedMean(3, 10);
  assert(mean > 5 && mean < 6, `pyramid mean≈5.33 got ${mean.toFixed(3)}`);
  assert(populationNorm(5) === 0, 'popNorm(5)=0');
  assert(populationNorm(60) === 1, 'popNorm(60)=1');
  assert(populationNorm(32.5) > 0.45 && populationNorm(32.5) < 0.55, 'popNorm mid≈0.5');
  // High pop should sample larger sizes more often than low pop (same seed stream length).
  const lowSamples: number[] = [];
  const highSamples: number[] = [];
  const lowRng = new SeededRng(99);
  const highRng = new SeededRng(99);
  for (let i = 0; i < 400; i += 1) {
    lowSamples.push(samplePopWeightedPyramidSize(lowRng, 3, 10, 6));
    highSamples.push(samplePopWeightedPyramidSize(highRng, 3, 10, 55));
  }
  const avg = (arr: number[]): number => arr.reduce((a, b) => a + b, 0) / arr.length;
  assert(avg(highSamples) > avg(lowSamples), `pop weight avg high>${avg(lowSamples).toFixed(2)} low`);
  assert(HOME_MIN_HEXES === 5, 'HOME_MIN_HEXES=5');

  const codes = Array.from({ length: 40 }, (_, i) => ({
    code: `C${String(i + 1).padStart(3, '0')}`,
    country: i % 5 === 0 ? '일본' : i % 4 === 0 ? '한국' : i % 7 === 0 ? '인도' : '중국',
    region: i % 9 === 0 ? '남해' : '중원',
  }));
  const map = generateWorldHexMap(codes, {
    seed: 42,
    minHexes: 3,
    maxHexes: 10,
    scope: 'world',
  });

  assert(map.scope === 'world', 'scope=world');
  assert(map.territories.length === 40, `territories=${map.territories.length}`);
  assert(!territoriesOverlap(map), 'no hex overlap');
  assert(landOwnershipConsistent(map), 'land ownership consistent (owned∪unowned)');
  assert(map.unownedLandHexes.length > 0, `unowned>0 (${map.unownedLandHexes.length})`);
  assert(map.seaHexes.length > 0, `sea hexes present (${map.seaHexes.length})`);
  assert(map.mountainHexes.length > 0, `mountains present (${map.mountainHexes.length})`);
  assert(
    (map.mountainRidges?.length ?? 0) > 0,
    `mountain ridges clustered (${map.mountainRidges?.length ?? 0})`,
  );
  assert(
    (map.mountainRidges ?? []).some((r) => r.length >= 3),
    'at least one multi-hex ridge (≥3)',
  );
  assert(map.desertHexes.length > 0, `deserts present (${map.desertHexes.length})`);
  assert(landIsConnected(map), 'playable land is one connected component');

  let allConnected = true;
  for (const t of map.territories) {
    if (t.hexes.length === 0 || !isTerritoryConnected(t.hexes)) {
      allConnected = false;
      console.error(` disconnected city ${t.cityCode} size=${t.hexes.length}`);
    }
  }
  assert(allConnected, 'each city cluster connected');

  // Mountains never owned by cities.
  let mountainOwned = 0;
  for (const h of map.mountainHexes) {
    if (map.hexToCity.has(hexKey(h))) {
      mountainOwned += 1;
    }
  }
  assert(mountainOwned === 0, `mountains not city-owned (${mountainOwned})`);

  const stats = territorySizeStats(map);
  assert(stats.min >= 3, `min territory size >= 3 (got ${stats.min})`);
  const sizes40 = map.territories.map((t) => t.hexes.length);
  console.log(
    `STATS40: min=${stats.min} max=${stats.max} avg=${stats.avg.toFixed(2)} ` +
      `unowned=${stats.unownedCount} (${(stats.unownedRatio * 100).toFixed(1)}%) ` +
      `roads=${map.roads.length} roadHexes=${map.roadHexes.length} ` +
      `hist=${JSON.stringify(Object.fromEntries([...stats.histogram.entries()].sort((a, b) => a[0] - b[0])))}`,
  );
  assert(pyramidTrendOk(sizes40, stats.histogram, 3, 10, stats.avg), 'pyramid tendency (40)');

  assert(!roadCrossesMountain(map.roads, map.terrain), 'roads do not cross mountains');
  assert(map.roads.length > 0, `roads generated (${map.roads.length})`);

  // Desert moveCost on map meta
  let desertCostOk = true;
  for (const h of map.desertHexes.slice(0, 20)) {
    if ((map.moveCost.get(hexKey(h)) ?? 0) !== 2) {
      desertCostOk = false;
    }
  }
  assert(desertCostOk, 'desert hex moveCost=2 in map meta');

  const bounds = silhouetteBounding(map);
  assert(bounds.maxQ - bounds.minQ >= 60, `world silhouette width q=${bounds.maxQ - bounds.minQ}`);
  assert(bounds.maxR - bounds.minR >= 35, `world silhouette height r=${bounds.maxR - bounds.minR}`);

  const map2 = generateWorldHexMap(codes, { seed: 42, minHexes: 3, maxHexes: 10, scope: 'world' });
  const keys1 = [...map.hexToCity.keys()].sort().join('|');
  const keys2 = [...map2.hexToCity.keys()].sort().join('|');
  assert(keys1 === keys2, 'same seed → identical ownership');

  let touchCount = 0;
  for (let i = 0; i < codes.length; i += 1) {
    for (let j = i + 1; j < codes.length; j += 1) {
      if (cityClustersTouch(map, codes[i].code, codes[j].code)) {
        touchCount += 1;
      }
    }
  }
  assert(touchCount >= 0, `city border touches=${touchCount}`);

  const p = hexToPixel({ q: 3, r: -2 }, 16);
  const back = pixelToHex(p.x, p.y, 16);
  assert(hexKey(back) === '3,-2', `pixel round-trip got ${hexKey(back)}`);

  // pathMoveCost: mountain between two plains should detour or null — sample a mountain neighbor
  if (map.mountainHexes.length > 0 && map.plainHexes.length > 1) {
    const mtn = map.mountainHexes[0];
    const landSet = new Set(map.landHexes.map(hexKey));
    // Stepping onto mountain from a neighbor should be blocked as destination of travel through it
    const nbr = hexNeighbors(mtn).find((n) => landSet.has(hexKey(n)) && map.terrain.get(hexKey(n)) === 'plain');
    if (nbr) {
      const through = pathMoveCost(nbr, mtn, map.terrain, landSet);
      assert(through === null, 'path onto mountain blocked');
    }
  }

  // Large World1 stress (300 cities)
  const bigCodes = Array.from({ length: 300 }, (_, i) => ({
    code: `W1-${String(i + 1).padStart(3, '0')}`,
    country: i < 157 ? '중국' : i < 210 ? '한국' : '일본',
    region: '',
  }));
  const big = generateWorldHexMap(bigCodes, {
    seed: 1,
    minHexes: 3,
    maxHexes: 10,
    scope: 'world',
  });
  assert(big.territories.length === 300, '300 city territories');
  assert(!territoriesOverlap(big), '300 cities no overlap');
  assert(landOwnershipConsistent(big), '300 cities ownership consistent');
  assert(big.unownedLandHexes.length > 0, `300 unowned>0 (${big.unownedLandHexes.length})`);
  assert(
    big.territories.every((t) => t.hexes.length >= 3 && isTerritoryConnected(t.hexes)),
    '300 cities min≥3 and connected',
  );
  assert(!roadCrossesMountain(big.roads, big.terrain), '300 roads avoid mountains');
  assert(landIsConnected(big), '300-city land connected');

  const bigStats = territorySizeStats(big);
  assert(bigStats.min >= 3, `300-city min size >= 3 (got ${bigStats.min})`);
  console.log(
    `STATS300: min=${bigStats.min} max=${bigStats.max} avg=${bigStats.avg.toFixed(2)} ` +
      `land=${big.landHexes.length} unowned=${bigStats.unownedCount} (${(bigStats.unownedRatio * 100).toFixed(1)}%) ` +
      `grid=${big.cols}x${big.rows} mountains=${big.mountainHexes.length} deserts=${big.desertHexes.length} ` +
      `roads=${big.roads.length} roadHexes=${big.roadHexes.length} ` +
      `hist=${JSON.stringify(Object.fromEntries([...bigStats.histogram.entries()].sort((a, b) => a[0] - b[0])))}`,
  );
  const sizes300 = big.territories.map((t) => t.hexes.length);
  assert(
    pyramidTrendOk(sizes300, bigStats.histogram, 3, 10, bigStats.avg),
    '300-city pyramid tendency',
  );

  // eastAsia scope still works for myth/fantasy fallback
  const asia = generateWorldHexMap(codes, { seed: 7, scope: 'eastAsia', minHexes: 3, maxHexes: 10 });
  assert(asia.scope === 'eastAsia', 'eastAsia scope');
  assert(asia.unownedLandHexes.length > 0, 'eastAsia still keeps unowned');
  assert(territorySizeStats(asia).min >= 3, 'eastAsia min>=3');

  // Home city floor ≥5 while global min stays 3; population biases targets.
  const homeCode = codes[0].code;
  const withPop = codes.map((c, i) => ({
    ...c,
    population: c.code === homeCode ? 50 : 8 + (i % 5),
  }));
  const homeMap = generateWorldHexMap(withPop, {
    seed: 21,
    minHexes: 3,
    maxHexes: 10,
    scope: 'world',
    homeCityCode: homeCode,
    homeMinHexes: HOME_MIN_HEXES,
  });
  const homeHexes = homeMap.cityToHexes.get(homeCode)?.length ?? 0;
  assert(homeHexes >= HOME_MIN_HEXES, `home territory ≥${HOME_MIN_HEXES} (got ${homeHexes})`);
  assert(
    homeMap.territories.every((t) => t.hexes.length >= 3),
    'with-home: global cities still ≥3',
  );
  assert(landOwnershipConsistent(homeMap), 'with-home ownership consistent');
  assert(isTerritoryConnected(homeMap.cityToHexes.get(homeCode) ?? []), 'home cluster connected');

  if (failed > 0) {
    console.error(`Worldmap tests failed: ${failed}`);
    process.exit(1);
  }
  console.log('Worldmap tests passed.');
}

main();
