/**
 * Step 9: Save / Load tests.
 */
import { DataLoader, resetDataCaches } from '../assets/scripts/data/DataLoader';
import { ScenarioLoader } from '../assets/scripts/engine/ScenarioLoader';
import { TurnEngine } from '../assets/scripts/engine/TurnEngine';
import { MemorySaveStorage, SaveManager } from '../assets/scripts/save/SaveManager';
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
  await data.loadAll();
  const scenario = new ScenarioLoader();
  const loaded = await scenario.load('scenarios/scenario_world1_default.json', data, 5);
  assert(loaded.state !== null, 'scenario ready');
  if (!loaded.state) {
    process.exit(1);
  }

  const storage = new MemorySaveStorage();
  const saves = new SaveManager(storage);
  await saves.ensureConfig();

  // Mutate then save/load roundtrip
  loaded.state.turn = 3;
  loaded.state.getFaction('f01')!.gold = 12345;
  loaded.state.getCity('W1-001')!.troops = 777;
  loaded.state.getGeneral(1)!.loyalty = 88;
  const keyBefore = loaded.state.snapshotKey();

  saves.save(loaded.state, loaded.state.scenarioId);
  const round = saves.load(loaded.state.generalCatalog, loaded.state.cityCatalog);
  assert(round.state !== null, 'load returns state');
  assert(round.error === null, 'no load error');
  assert(round.state!.snapshotKey() === keyBefore, 'save→load snapshot identical');
  assert(round.state!.getFaction('f01')!.gold === 12345, 'gold restored');
  assert(round.state!.getGeneral(1)!.loyalty === 88, 'loyalty restored');

  // Version mismatch rejected (no usable backup)
  const cfg = await saves.ensureConfig();
  storage.remove?.(cfg.backupSlot);
  storage.write(
    cfg.autosaveSlot,
    JSON.stringify({
      version: cfg.version + 99,
      scenarioId: 'x',
      savedAt: new Date().toISOString(),
      state: saves.serialize(loaded.state),
    }),
  );
  const badVer = saves.load(loaded.state.generalCatalog, loaded.state.cityCatalog);
  assert(badVer.state === null, 'unsupported version rejected');
  assert(
    !!badVer.error && badVer.error.includes('버전'),
    'version error message from JSON',
  );

  // Corrupted primary → backup recovery
  const fresh = (await scenario.load('scenarios/scenario_world1_default.json', data, 5))
    .state!;
  fresh.getFaction('f01')!.gold = 999;
  const storage2 = new MemorySaveStorage();
  const saves2 = new SaveManager(storage2);
  await saves2.ensureConfig();
  saves2.save(fresh, fresh.scenarioId); // autosave + no prior backup yet
  // Second save creates backup of first
  fresh.getFaction('f01')!.gold = 111;
  saves2.save(fresh, fresh.scenarioId);
  // Corrupt autosave
  storage2.write(cfg.autosaveSlot, '{not-json');
  const recovered = saves2.load(fresh.generalCatalog, fresh.cityCatalog);
  assert(recovered.usedBackup === true, 'used backup after corruption');
  assert(recovered.state !== null, 'backup state loaded');
  assert(recovered.state!.getFaction('f01')!.gold === 999, 'backup has previous gold');

  // Autosave on endTurn via TurnEngine
  const play = (await scenario.load('scenarios/scenario_world1_default.json', data, 5))
    .state!;
  const storage3 = new MemorySaveStorage();
  const saves3 = new SaveManager(storage3);
  await saves3.ensureConfig();
  const eng = new TurnEngine();
  eng.setSaveManager(saves3);
  await eng.ensureRules();
  await eng.runTurn(play, {});
  const auto = saves3.load(play.generalCatalog, play.cityCatalog);
  assert(auto.state !== null, 'autosave after turn');
  assert(auto.state!.turn === play.turn, 'autosaved turn matches');

  if (failed > 0) {
    console.error(`Save tests failed: ${failed}`);
    process.exit(1);
  }
  console.log('Save tests passed.');
}

main();
