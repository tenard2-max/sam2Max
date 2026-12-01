/**
 * Step 0–1 smoke checks (no Cocos runtime).
 * Run: npm test
 */
import { EventBus, GameEvents } from '../assets/scripts/core/EventBus';
import { WorldId } from '../assets/scripts/core/WorldId';
import {
  findAudio,
  findImage,
  loadAssetsManifest,
  resetAssetsManifestCache,
} from '../assets/scripts/data/AssetsManifest';
import { resetUiStringsCache, loadUiStrings } from '../assets/scripts/data/UiStrings';
import {
  loadWorldCatalog,
  resetWorldCatalogCache,
} from '../assets/scripts/data/WorldCatalog';
import { WorldSelectLogic } from '../assets/scripts/ui/WorldSelectLogic';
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

function testEventBus(): void {
  EventBus.clear();
  let received: WorldId | null = null;
  EventBus.on(GameEvents.WorldSelected, (payload) => {
    received = payload as WorldId;
  });
  EventBus.emit(GameEvents.WorldSelected, WorldId.History);
  assert(received === WorldId.History, 'EventBus emits worldSelected');

  EventBus.clear();
  EventBus.emit(GameEvents.WorldSelected, WorldId.Myth);
  assert(true, 'EventBus ignores missing listeners');
}

async function testWorldSelectFromJson(): Promise<void> {
  installNodeJsonReader();
  resetWorldCatalogCache();
  resetUiStringsCache();
  resetAssetsManifestCache();
  EventBus.clear();

  const worlds = await loadWorldCatalog();
  const strings = await loadUiStrings();
  const manifest = await loadAssetsManifest();
  assert(strings.appTitle.length > 0, 'ui_strings.json loaded (single file)');
  assert(worlds.length === 4, 'worlds.json has 4 worlds');
  assert(manifest.version >= 1, 'assets_manifest.json loaded');
  assert(!!findImage(manifest, 'ui.world_select.bg'), 'manifest has world select bg id');
  assert(!!findAudio(manifest, 'sfx.ui.click'), 'manifest has ui click sfx id');

  const logic = new WorldSelectLogic();
  logic.setWorldDefs(worlds);
  const buttons = logic.listButtons();
  assert(buttons.length === 3, 'world select shows exactly 3 playable worlds');
  assert(!logic.includesModernWorld(), 'world 4 (Modern) is hidden');
  assert(
    buttons.map((b) => b.world).join(',') === '1,2,3',
    'world buttons are History/Myth/Fantasy from JSON',
  );
  assert(buttons[0].label === '역사 세계', 'labels come from worlds.json');

  let emitted: WorldId | null = null;
  EventBus.on(GameEvents.WorldSelected, (payload) => {
    emitted = payload as WorldId;
  });

  // World phase: select only — never emit, confirm blocked.
  assert(logic.getPhase() === 'world', 'starts in world phase');
  logic.selectWorld(WorldId.History);
  assert(logic.getSelectedWorld() === WorldId.History, 'History selected');
  assert(emitted === null, 'selectWorld does not emit');
  assert(logic.confirmSelection() === false, 'confirm blocked in world phase');
  assert(emitted === null, 'no emit before mode phase');

  // Wrong click order must not stick Myth over History until user picks Myth.
  logic.selectWorld(WorldId.Myth);
  assert(logic.getSelectedWorld() === WorldId.Myth, 'Myth selected after click');
  logic.selectWorld(WorldId.History);
  assert(logic.getSelectedWorld() === WorldId.History, 'History re-selected');

  assert(logic.goModePhase() === true, 'goModePhase with selection');
  assert(logic.getPhase() === 'mode', 'mode phase after next');
  assert(logic.confirmSelection() === true, 'confirmSelection in mode phase');
  assert(emitted === WorldId.History, 'confirm emits History payload');

  EventBus.clear();
  emitted = null;
  EventBus.on(GameEvents.WorldSelected, (payload) => {
    emitted = payload as WorldId;
  });
  logic.backToWorldPhase();
  logic.selectWorld(WorldId.Fantasy);
  assert(logic.confirmSelection() === false, 'confirm blocked after back to world');
  assert(logic.goModePhase() === true, 'mode again for Fantasy');
  assert(logic.confirmSelection() === true, 'Fantasy confirm ok');
  assert(emitted === WorldId.Fantasy, 'confirm emits Fantasy');

  logic.selectWorld(WorldId.Modern);
  assert(logic.getSelectedWorld() === WorldId.Fantasy, 'Modern selection rejected');
}

async function main(): Promise<void> {
  testEventBus();
  await testWorldSelectFromJson();
  if (failed > 0) {
    console.error(`Smoke tests failed: ${failed}`);
    process.exit(1);
  }
  console.log('Smoke tests passed.');
}

main();
