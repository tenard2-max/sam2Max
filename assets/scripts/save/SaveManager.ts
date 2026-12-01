import { GameState } from '../core/GameState';
import { City } from '../data/types';
import { General } from '../data/types';
import { loadJson } from '../data/JsonRepository';
import { createPersistentSaveStorage } from './LocalStorageSaveStorage';
import {
  isSaveData,
  SaveConfig,
  SaveData,
  SerializedGameState,
} from './SaveSchema';

export interface SaveStorage {
  write(slot: string, raw: string): void;
  read(slot: string): string | null;
  remove?(slot: string): void;
}

/** In-memory storage for tests / editor preview. */
export class MemorySaveStorage implements SaveStorage {
  private store = new Map<string, string>();

  write(slot: string, raw: string): void {
    this.store.set(slot, raw);
  }

  read(slot: string): string | null {
    return this.store.get(slot) ?? null;
  }

  remove(slot: string): void {
    this.store.delete(slot);
  }
}

export interface LoadResult {
  state: GameState | null;
  error: string | null;
  usedBackup: boolean;
}

/**
 * Serialize runtime GameState to JSON slots.
 * Catalogs are reattached on load from the provided maps (not embedded in save).
 */
export class SaveManager {
  private config: SaveConfig | null = null;

  constructor(private storage: SaveStorage = new MemorySaveStorage()) {}

  /** Build SaveManager with localStorage when available. */
  static async createPersistent(): Promise<SaveManager> {
    const config = await loadJson<SaveConfig>('save_config.json');
    const storage = createPersistentSaveStorage(config.keyPrefix ?? 'sam2ex.save.');
    const manager = new SaveManager(storage);
    manager.setConfig(config);
    return manager;
  }

  async ensureConfig(): Promise<SaveConfig> {
    if (!this.config) {
      this.config = await loadJson<SaveConfig>('save_config.json');
    }
    return this.config;
  }

  getStorage(): SaveStorage {
    return this.storage;
  }

  setConfig(config: SaveConfig): void {
    this.config = config;
  }

  serialize(state: GameState): SerializedGameState {
    return {
      turn: state.turn,
      world: state.world,
      scenarioId: state.scenarioId,
      rngSeed: state.rngSeed,
      factions: Array.from(state.factions.values()).map((f) => ({
        ...f,
        cities: f.cities.slice(),
      })),
      cities: Array.from(state.cities.values()).map((c) => ({
        ...c,
        garrison: c.garrison.slice(),
      })),
      generals: Array.from(state.generals.values()).map((g) => ({ ...g })),
    };
  }

  deserialize(
    data: SerializedGameState,
    generalCatalog: Map<number, General>,
    cityCatalog: Map<string, City>,
  ): GameState {
    const state = new GameState();
    state.turn = data.turn;
    state.world = data.world;
    state.scenarioId = data.scenarioId;
    state.rngSeed = data.rngSeed;
    state.generalCatalog = generalCatalog;
    state.cityCatalog = cityCatalog;
    state.factions = new Map(
      data.factions.map((f) => [
        f.id,
        {
          ...f,
          cities: [...f.cities],
          prestige: f.prestige ?? 50,
          advisorCode: f.advisorCode ?? null,
        },
      ]),
    );
    state.cities = new Map(
      data.cities.map((c) => {
        const city = { ...c, garrison: [...c.garrison] };
        if (city.gold === undefined) {
          city.gold = 0;
        }
        city.flood = city.flood ?? 200;
        city.training = city.training ?? 50;
        city.disaster = city.disaster ?? null;
        city.governorCode = city.governorCode ?? null;
        city.actionsMax = city.actionsMax ?? 10;
        city.actionsLeft = city.actionsLeft ?? city.actionsMax;
        return [c.code, city] as const;
      }),
    );
    // If cities have no gold but faction has treasury, distribute once.
    for (const faction of state.factions.values()) {
      const owned = faction.cities
        .map((code) => state.cities.get(code))
        .filter((c): c is NonNullable<typeof c> => !!c && c.factionId === faction.id);
      const cityGoldSum = owned.reduce((s, c) => s + (c.gold ?? 0), 0);
      if (cityGoldSum === 0 && faction.gold > 0 && owned.length > 0) {
        const each = Math.floor(faction.gold / owned.length);
        const rem = faction.gold - each * owned.length;
        owned.forEach((c, i) => {
          c.gold = each + (i === 0 ? rem : 0);
        });
      }
    }
    state.generals = new Map(
      data.generals.map((g) => {
        const general = { ...g };
        if (general.factionId === null && general.status === '대기') {
          general.status = '재야';
        }
        general.capturedByFactionId = general.capturedByFactionId ?? null;
        general.prisonCityCode = general.prisonCityCode ?? null;
        general.hidden = general.hidden ?? false;
        return [g.code, general] as const;
      }),
    );
    return state;
  }

  /** True when an autosave (or backup) payload exists in storage. */
  hasAutosave(): boolean {
    const config = this.config;
    if (!config) {
      return false;
    }
    const primary = this.storage.read(config.autosaveSlot);
    const backup = this.storage.read(config.backupSlot);
    return !!(primary && primary.length > 0) || !!(backup && backup.length > 0);
  }

  /** Drop autosave + backup (새 캠페인 시작 시). */
  clearAutosave(): void {
    const config = this.config;
    if (!config) {
      return;
    }
    this.storage.remove?.(config.autosaveSlot);
    this.storage.remove?.(config.backupSlot);
    // MemorySaveStorage / localStorage wrappers that lack remove: overwrite empty
    if (!this.storage.remove) {
      this.storage.write(config.autosaveSlot, '');
      this.storage.write(config.backupSlot, '');
    }
  }

  save(state: GameState, scenarioId: string): void {
    const config = this.requireConfig();
    const payload: SaveData = {
      version: config.version,
      scenarioId,
      savedAt: new Date().toISOString(),
      state: this.serialize(state),
    };
    const raw = JSON.stringify(payload);

    // Rotate: current autosave → backup, then write new autosave
    const current = this.storage.read(config.autosaveSlot);
    if (current) {
      this.storage.write(config.backupSlot, current);
    }
    this.storage.write(config.autosaveSlot, raw);
  }

  load(
    generalCatalog: Map<number, General>,
    cityCatalog: Map<string, City>,
  ): LoadResult {
    const config = this.requireConfig();
    const primary = this.tryLoadSlot(
      config.autosaveSlot,
      config,
      generalCatalog,
      cityCatalog,
    );
    if (primary.state) {
      return { ...primary, usedBackup: false };
    }

    const backup = this.tryLoadSlot(
      config.backupSlot,
      config,
      generalCatalog,
      cityCatalog,
    );
    if (backup.state) {
      return { ...backup, usedBackup: true };
    }

    return {
      state: null,
      error: primary.error ?? backup.error ?? 'no save',
      usedBackup: false,
    };
  }

  private tryLoadSlot(
    slot: string,
    config: SaveConfig,
    generalCatalog: Map<number, General>,
    cityCatalog: Map<string, City>,
  ): { state: GameState | null; error: string | null } {
    const raw = this.storage.read(slot);
    if (!raw) {
      return { state: null, error: null };
    }
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!isSaveData(parsed)) {
        return { state: null, error: `corrupted save: ${slot}` };
      }
      if (parsed.version !== config.version) {
        return {
          state: null,
          error: config.unsupportedVersionMessage,
        };
      }
      return {
        state: this.deserialize(parsed.state, generalCatalog, cityCatalog),
        error: null,
      };
    } catch {
      return { state: null, error: `corrupted save: ${slot}` };
    }
  }

  private requireConfig(): SaveConfig {
    if (!this.config) {
      throw new Error('SaveConfig not loaded');
    }
    return this.config;
  }
}
