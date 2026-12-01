/**
 * Step 2: DataLoader / normalize / worldRules tests.
 */
import { WorldId } from '../assets/scripts/core/WorldId';
import { DataLoader, resetDataCaches } from '../assets/scripts/data/DataLoader';
import { resetWorldCatalogCache } from '../assets/scripts/data/WorldCatalog';
import { resetUiStringsCache } from '../assets/scripts/data/UiStrings';
import { installNodeJsonReader } from './nodeJsonReader';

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
  resetWorldCatalogCache();
  resetUiStringsCache();

  const loader = new DataLoader();
  const report = await loader.loadAll();

  assert(report.errors.length === 0, `no load errors (${report.errors.join('; ')})`);

  const generals = loader.getAllGenerals();
  const cities = loader.getAllCities();
  const codes = new Set(generals.map((g) => g.code));

  assert(generals.length === codes.size, 'general codes are unique');
  assert(generals.length === 3000, `loaded ${generals.length} generals`);
  assert(cities.length === 910, `loaded ${cities.length} cities`);

  const w1 = loader.getByWorld(WorldId.History);
  const w2 = loader.getByWorld(WorldId.Myth);
  const w3 = loader.getByWorld(WorldId.Fantasy);
  const w4 = loader.getByWorld(WorldId.Modern);

  assert(w1.generals.length === 590, `world1 generals=${w1.generals.length}`);
  assert(w2.generals.length === 100, `world2 generals=${w2.generals.length}`);
  assert(w3.generals.length === 2210, `world3 generals=${w3.generals.length}`);
  assert(w4.generals.length === 100, `world4 generals=${w4.generals.length}`);

  assert(w1.cities.length === 300, 'world1 cities 300');
  assert(w2.cities.length === 300, 'world2 cities 300');
  assert(w3.cities.length === 300, 'world3 cities 300');
  assert(w4.cities.length === 10, 'world4 cities 10');

  const idolsInPlayable = [...w1.generals, ...w2.generals, ...w3.generals].filter(
    (g) => g.code >= 791 && g.code <= 890,
  );
  assert(idolsInPlayable.length === 0, 'idols 791~890 absent from worlds 1~3');

  const sample = generals.find((g) => g.code === 1);
  assert(!!sample && sample.name === '조조', 'normalize maps 이름 → name');
  assert(!!sample && sample.stats.force > 0, 'normalize maps 무력 → force');
  assert(!!sample && sample.world === WorldId.History, '조조 world=History via world_rules.json');

  if (failed > 0) {
    console.error(`DataLoader tests failed: ${failed}`);
    process.exit(1);
  }
  console.log('DataLoader tests passed.');
}

main();
