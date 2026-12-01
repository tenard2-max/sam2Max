import { CityState } from '../core/CityState';
import { Faction } from '../core/Faction';
import { GeneralState } from '../core/GeneralState';
import { WorldId } from '../core/WorldId';

export interface SaveConfig {
  version: number;
  autosaveSlot: string;
  backupSlot: string;
  keyPrefix: string;
  preferContinueAutosave: boolean;
  unsupportedVersionMessage: string;
}

export interface SerializedGameState {
  turn: number;
  world: WorldId;
  scenarioId: string;
  rngSeed: number;
  factions: Faction[];
  cities: CityState[];
  generals: GeneralState[];
}

export interface SaveData {
  version: number;
  scenarioId: string;
  savedAt: string;
  state: SerializedGameState;
}

export function isSaveData(value: unknown): value is SaveData {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const v = value as Record<string, unknown>;
  if (typeof v.version !== 'number' || typeof v.scenarioId !== 'string') {
    return false;
  }
  if (!v.state || typeof v.state !== 'object') {
    return false;
  }
  const s = v.state as Record<string, unknown>;
  return (
    typeof s.turn === 'number' &&
    typeof s.world === 'number' &&
    typeof s.rngSeed === 'number' &&
    Array.isArray(s.factions) &&
    Array.isArray(s.cities) &&
    Array.isArray(s.generals)
  );
}
