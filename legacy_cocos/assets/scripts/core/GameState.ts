import { City, General } from '../data/types';
import { CityState } from './CityState';
import { Faction } from './Faction';
import { GeneralState, GeneralStatus } from './GeneralState';
import { WorldId } from './WorldId';

export interface GameStateDefaults {
  initialLoyalty: number;
  freePoolLoyalty: number;
  initialMorale: number;
  initialGoldPerCity: number;
  initialFoodPerPopulation: number;
  initialTroopsPerCity: number;
  generalStatuses: string[];
  defaultGeneralStatus: string;
}

export class GameState {
  turn = 1;
  world: WorldId = WorldId.History;
  scenarioId = '';
  factions = new Map<string, Faction>();
  cities = new Map<string, CityState>();
  generals = new Map<number, GeneralState>();
  /** Static catalog refs used by engines (not mutated by turn rules). */
  generalCatalog = new Map<number, General>();
  cityCatalog = new Map<string, City>();
  rngSeed = 0;

  getFaction(id: string): Faction | null {
    return this.factions.get(id) ?? null;
  }

  getCity(code: string): CityState | null {
    return this.cities.get(code) ?? null;
  }

  getGeneral(code: number): GeneralState | null {
    return this.generals.get(code) ?? null;
  }

  /** Detect duplicate garrison placements. */
  findDuplicateGeneralPlacements(): number[] {
    const seen = new Map<number, string>();
    const dupes: number[] = [];
    for (const city of this.cities.values()) {
      for (const code of city.garrison) {
        if (seen.has(code)) {
          dupes.push(code);
        } else {
          seen.set(code, city.code);
        }
      }
    }
    return dupes;
  }

  snapshotKey(): string {
    const factionPart = [...this.factions.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([id, f]) => `${id}:${f.gold}:${f.food}:${f.troopsTotal}:${f.cities.join(',')}`)
      .join('|');
    const cityPart = [...this.cities.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([code, c]) => `${code}:${c.factionId}:${c.troops}:${c.food}:${c.garrison.join(',')}`)
      .join('|');
    const generalPart = [...this.generals.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([code, g]) => `${code}:${g.factionId}:${g.cityCode}:${g.loyalty}:${g.hp}:${g.status}`)
      .join('|');
    return `${this.turn};${this.rngSeed};${factionPart};${cityPart};${generalPart}`;
  }
}

export function asGeneralStatus(
  value: string,
  defaults: GameStateDefaults,
): GeneralStatus {
  if (defaults.generalStatuses.includes(value)) {
    return value as GeneralStatus;
  }
  return defaults.defaultGeneralStatus as GeneralStatus;
}
