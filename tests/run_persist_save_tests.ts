/**
 * Persistent localStorage save adapter tests.
 */
import { DataLoader, resetDataCaches } from '../assets/scripts/data/DataLoader';
import { ScenarioLoader } from '../assets/scripts/engine/ScenarioLoader';
import {
  LocalStorageSaveStorage,
  createPersistentSaveStorage,
} from '../assets/scripts/save/LocalStorageSaveStorage';
import { SaveManager } from '../assets/scripts/save/SaveManager';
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

class FakeLocalStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

async function main(): Promise<void> {
  installNodeJsonReader();
  resetDataCaches();

  const fake = new FakeLocalStorage();
  const storage = new LocalStorageSaveStorage('sam2ex.save.', fake);
  const saves = new SaveManager(storage);
  await saves.ensureConfig();

  const data = new DataLoader();
  await data.loadAll();
  const loaded = await new ScenarioLoader().load(
    'scenarios/scenario_world1_default.json',
    data,
    9,
  );
  assert(loaded.state !== null, 'scenario ready');
  if (!loaded.state) {
    process.exit(1);
  }

  loaded.state.turn = 7;
  loaded.state.getFaction('f01')!.gold = 4242;
  saves.save(loaded.state, loaded.state.scenarioId);

  assert(
    fake.getItem('sam2ex.save.autosave') !== null,
    'autosave written with prefix',
  );

  const again = saves.load(loaded.state.generalCatalog, loaded.state.cityCatalog);
  assert(again.state !== null, 'loaded from fake localStorage');
  assert(again.state!.turn === 7, 'turn restored');
  assert(again.state!.getFaction('f01')!.gold === 4242, 'gold restored');

  // Second save rotates backup
  loaded.state.turn = 8;
  saves.save(loaded.state, loaded.state.scenarioId);
  assert(fake.getItem('sam2ex.save.autosave_backup') !== null, 'backup rotated');

  // Factory without browser localStorage falls back to memory
  const fallback = createPersistentSaveStorage('x.');
  fallback.write('a', '1');
  assert(fallback.read('a') === '1', 'memory fallback works in node');

  // createPersistent uses config prefix
  const persistent = await SaveManager.createPersistent();
  // In node this is MemorySaveStorage, but config must load
  const cfg = await persistent.ensureConfig();
  assert(cfg.keyPrefix.startsWith('sam2ex.save.'), 'config keyPrefix present');
  assert(cfg.preferContinueAutosave === true, 'preferContinueAutosave true');

  if (failed > 0) {
    console.error(`Persist save tests failed: ${failed}`);
    process.exit(1);
  }
  console.log('Persist save tests passed.');
}

main();
