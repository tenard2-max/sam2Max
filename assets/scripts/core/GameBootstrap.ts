import { director, Director } from 'cc';
import { installCocosJsonReader } from '../data/CocosJsonReader';
import { DataLoader } from '../data/DataLoader';
import { loadJson } from '../data/JsonRepository';
import { loadUiStrings } from '../data/UiStrings';
import { defaultPlayerFactionId } from '../engine/PlayerHomeCity';
import { ScenarioLoader } from '../engine/ScenarioLoader';
import { TurnEngine } from '../engine/TurnEngine';
import { SaveManager } from '../save/SaveManager';
import { GameSession } from '../ui/map/GameSession';
import { EventBus, GameEvents } from './EventBus';
import { GameState } from './GameState';
import { WorldId } from './WorldId';

interface ScenariosIndex {
  defaultByWorld: Record<string, string>;
}

const PLAYABLE_WORLDS = new Set<WorldId>([
  WorldId.History,
  WorldId.Myth,
  WorldId.Fantasy,
]);

/**
 * App entry wiring for Cocos.
 * WorldSelect mode-phase confirm → new scenario → Map (city+officer setup).
 * ContinueAutosave → load autosave → Map (no new seed).
 */
export class GameBootstrap {
  static session: GameSession | null = null;
  static saveManager: SaveManager | null = null;
  private static started = false;
  /** Prevent duplicate Map opens from double-emitted events. */
  private static openingMap = false;

  static resetOpenGuard(): void {
    this.openingMap = false;
  }

  static async start(): Promise<void> {
    if (this.started) {
      return;
    }
    this.started = true;
    installCocosJsonReader();
    this.saveManager = await SaveManager.createPersistent();
    EventBus.on(GameEvents.WorldSelected, (payload) => {
      void this.onWorldSelected(payload as WorldId);
    });
    EventBus.on(GameEvents.ContinueAutosave, () => {
      void this.onContinueAutosave();
    });
  }

  private static async onWorldSelected(world: WorldId): Promise<void> {
    if (this.openingMap) {
      return;
    }
    if (!PLAYABLE_WORLDS.has(world)) {
      console.warn('[GameBootstrap] reject non-playable world:', world);
      EventBus.emit(GameEvents.MapOpenFailed, '선택할 수 없는 세계입니다.');
      return;
    }

    const index = await loadJson<ScenariosIndex>('scenarios_index.json');
    const scenarioPath = index.defaultByWorld[String(world)];
    if (!scenarioPath) {
      console.warn('[GameBootstrap] no scenario for world:', world);
      EventBus.emit(GameEvents.MapOpenFailed, '해당 세계 시나리오가 없습니다.');
      return;
    }

    this.openingMap = true;
    try {
      const data = new DataLoader();
      await data.loadAll();

      const saves = this.saveManager ?? (await SaveManager.createPersistent());
      this.saveManager = saves;
      await saves.ensureConfig();

      const loader = new ScenarioLoader();
      const seed = (Date.now() % 2147483646) + 1;
      const loaded = await loader.load(scenarioPath, data, seed);
      if (!loaded.state) {
        console.error(loaded.errors.join('; '));
        this.openingMap = false;
        EventBus.emit(GameEvents.MapOpenFailed, loaded.errors[0] ?? '시나리오 로드 실패');
        return;
      }
      // Clear autosave only after a successful new scenario load.
      saves.clearAutosave();
      await this.openMapWithState(loaded.state, saves, true);
    } catch (err) {
      console.error('[GameBootstrap] onWorldSelected failed', err);
      this.openingMap = false;
      EventBus.emit(GameEvents.MapOpenFailed, '새 게임을 시작하지 못했습니다.');
    }
  }

  private static async onContinueAutosave(): Promise<void> {
    if (this.openingMap) {
      return;
    }
    this.openingMap = true;
    try {
      const data = new DataLoader();
      await data.loadAll();
      const saves = this.saveManager ?? (await SaveManager.createPersistent());
      this.saveManager = saves;
      await saves.ensureConfig();
      if (!saves.hasAutosave()) {
        this.openingMap = false;
        EventBus.emit(GameEvents.MapOpenFailed, '불러올 저장 데이터가 없습니다.');
        return;
      }
      const generalCatalog = new Map(data.getAllGenerals().map((g) => [g.code, g]));
      const cityCatalog = new Map(data.getAllCities().map((c) => [c.code, c]));
      const loaded = saves.load(generalCatalog, cityCatalog);
      if (!loaded.state) {
        console.warn('[GameBootstrap] continue failed:', loaded.error ?? 'no save');
        this.openingMap = false;
        EventBus.emit(
          GameEvents.MapOpenFailed,
          loaded.error ?? '저장 데이터를 읽지 못했습니다.',
        );
        return;
      }
      await this.openMapWithState(loaded.state, saves, false);
    } catch (err) {
      console.error('[GameBootstrap] onContinueAutosave failed', err);
      this.openingMap = false;
      EventBus.emit(GameEvents.MapOpenFailed, '불러오기에 실패했습니다.');
    }
  }

  private static async openMapWithState(
    state: GameState,
    saves: SaveManager,
    assignHome: boolean,
  ): Promise<void> {
    const strings = await loadUiStrings();
    const engine = new TurnEngine();
    engine.setSaveManager(saves);

    const session = new GameSession(state, engine, strings.generalList.unknown);
    await session.init();
    const playerFactionId = defaultPlayerFactionId(state);
    session.setPlayerFaction(playerFactionId);
    if (assignHome) {
      // Auto home + lord placement so Map opens playable (StartSetup overlay was blocking).
      session.beginStartSetup();
      await session.skipStartSetup();
    }
    this.session = session;

    console.log(
      '[GameBootstrap] open Map',
      'world=',
      state.world,
      'scenario=',
      state.scenarioId,
      'faction=',
      playerFactionId,
      'assignHome=',
      assignHome,
    );

    director.loadScene('Map', (err) => {
      if (err) {
        console.error(err);
        this.openingMap = false;
        EventBus.emit(GameEvents.MapOpenFailed, '맵 씬을 열지 못했습니다.');
        return;
      }
      this.openingMap = false;
    });
  }
}

director.once(Director.EVENT_AFTER_SCENE_LAUNCH, () => {
  void GameBootstrap.start();
});
director.on(Director.EVENT_AFTER_SCENE_LAUNCH, (scene) => {
  if (scene && (scene as { name?: string }).name === 'Map') {
    GameBootstrap.resetOpenGuard();
  }
});
const runningInEditor =
  typeof globalThis !== 'undefined' &&
  Boolean((globalThis as { CC_EDITOR?: boolean }).CC_EDITOR);
if (!runningInEditor) {
  void GameBootstrap.start();
}
