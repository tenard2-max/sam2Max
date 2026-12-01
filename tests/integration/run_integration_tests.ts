/**
 * Step 12: World 1~3 integration verification.
 */
import { WorldId } from '../../assets/scripts/core/WorldId';
import { DataLoader, resetDataCaches } from '../../assets/scripts/data/DataLoader';
import { installNodeJsonReader } from '../nodeJsonReader';
import {
  assertWorldIsolation,
  loadWorldScenario,
  runAiTurns,
  saveAndReload,
  SCENARIOS,
} from './helpers';

let failed = 0;

function assert(condition: boolean, message: string): void {
  if (!condition) {
    failed += 1;
    console.error(`FAIL: ${message}`);
  } else {
    console.log(`PASS: ${message}`);
  }
}

async function verifyWorld(
  data: DataLoader,
  world: 1 | 2 | 3,
  seed: number,
  maxTurns: number,
): Promise<void> {
  const path = SCENARIOS[world];
  const state = await loadWorldScenario(data, path, seed);
  const isolation = assertWorldIsolation(state, world as WorldId);
  assert(isolation.length === 0, `world${world} isolation (${isolation.join('; ')})`);
  assert(state.factions.size >= 1, `world${world} has factions`);
  assert(state.scenarioId.includes(`world${world}`), `world${world} scenario id`);

  // Mid-run save/load after a few turns
  const mid = await runAiTurns(state, Math.min(3, maxTurns));
  const reloaded = await saveAndReload(mid.state);
  assert(reloaded.turn === mid.state.turn, `world${world} save/load turn`);
  assert(
    reloaded.snapshotKey() === mid.state.snapshotKey(),
    `world${world} save/load snapshot`,
  );

  // Continue until 50 turns or unification (from reloaded state)
  const remaining = Math.max(0, maxTurns - (reloaded.turn - 1));
  const fin = await runAiTurns(reloaded, remaining);
  assert(
    fin.unified || fin.state.turn >= maxTurns + 1,
    `world${world} reached end condition turn=${fin.state.turn} unified=${fin.unified}`,
  );
  assert(fin.state.factions.size >= 1, `world${world} still has factions at end`);
}

async function verifyWorldSwitch(data: DataLoader): Promise<void> {
  const w1 = await loadWorldScenario(data, SCENARIOS[1], 3);
  const w1Codes = new Set(w1.cityCatalog.keys());

  const w2 = await loadWorldScenario(data, SCENARIOS[2], 3);
  const w2Leak = [...w2.cityCatalog.keys()].filter((c) => w1Codes.has(c));
  assert(w2Leak.length === 0, 'no W1 cities leaked into W2');
  assert(
    [...w2.generalCatalog.values()].every((g) => g.world === WorldId.Myth),
    'W2 catalog only myth generals',
  );
  assert(
    [...w2.cityCatalog.keys()].every((c) => c.startsWith('W2-')),
    'W2 catalog only W2 cities',
  );

  const w3 = await loadWorldScenario(data, SCENARIOS[3], 3);
  assert(
    [...w3.generalCatalog.values()].every((g) => g.world === WorldId.Fantasy),
    'W3 catalog only fantasy generals',
  );
  assert(
    [...w3.cityCatalog.keys()].every((c) => c.startsWith('W3-')),
    'W3 catalog only W3 cities',
  );
  assert(
    w1.world === WorldId.History && w2.world === WorldId.Myth && w3.world === WorldId.Fantasy,
    'world ids History/Myth/Fantasy',
  );
}

async function main(): Promise<void> {
  installNodeJsonReader();
  resetDataCaches();

  const data = new DataLoader();
  const report = await data.loadAll();
  assert(report.errors.length === 0, 'catalog load');

  await verifyWorldSwitch(data);
  await verifyWorld(data, 1, 11, 50);
  await verifyWorld(data, 2, 22, 50);
  await verifyWorld(data, 3, 33, 50);

  if (failed > 0) {
    console.error(`Integration tests failed: ${failed}`);
    process.exit(1);
  }
  console.log('Integration tests passed.');
}

main();
