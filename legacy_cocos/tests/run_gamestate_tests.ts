/**
 * Step 3–4: GameState + ScenarioLoader tests.
 */
import { WorldId } from '../assets/scripts/core/WorldId';
import { DataLoader, resetDataCaches } from '../assets/scripts/data/DataLoader';
import { ScenarioLoader } from '../assets/scripts/engine/ScenarioLoader';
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

  const data = new DataLoader();
  const loadReport = await data.loadAll();
  assert(loadReport.errors.length === 0, 'catalog load ok');

  const loader = new ScenarioLoader();
  const a = await loader.load('scenarios/scenario_world1_default.json', data, 42);
  const b = await loader.load('scenarios/scenario_world1_default.json', data, 42);
  const c = await loader.load('scenarios/scenario_world1_default.json', data, 99);

  assert(a.state !== null, 'scenario load produces state');
  assert(b.state !== null, 'second load produces state');
  assert(c.state !== null, 'third load produces state');
  if (!a.state || !b.state || !c.state) {
    process.exit(1);
  }

  assert(a.errors.length === 0, `no scenario errors (${a.errors.join('; ')})`);
  assert(a.state.factions.size === 4, `factions=${a.state.factions.size}`);
  assert(a.state.world === WorldId.History, 'world is History');

  const assignedCities = [...a.state.cities.values()].filter((city) => city.factionId !== null);
  assert(assignedCities.length === 11, `assigned cities=${assignedCities.length}`);

  const assignedGenerals = [...a.state.generals.values()].filter((g) => g.cityCode !== null);
  assert(assignedGenerals.length === 18, `assigned generals=${assignedGenerals.length}`);

  const leaders = [1, 2, 3, 10];
  for (const code of leaders) {
    const g = a.state.getGeneral(code);
    assert(!!g && g.cityCode !== null && g.factionId !== null, `leader ${code} placed`);
  }

  assert(
    a.state.findDuplicateGeneralPlacements().length === 0,
    'no duplicate general placements',
  );
  assert(a.state.snapshotKey() === b.state.snapshotKey(), 'same seed → same initial state');
  assert(a.state.rngSeed === 42 && c.state.rngSeed === 99, 'rngSeed stored on state');

  const freePool = [...a.state.generals.values()].filter(
    (g) => g.factionId === null && g.cityCode === null,
  );
  assert(freePool.length === 590 - 18, `free pool size=${freePool.length}`);

  // Missing city access returns null.
  assert(a.state.getCity('NO-SUCH') === null, 'missing city → null');

  if (failed > 0) {
    console.error(`GameState tests failed: ${failed}`);
    process.exit(1);
  }
  console.log('GameState tests passed.');
}

main();
