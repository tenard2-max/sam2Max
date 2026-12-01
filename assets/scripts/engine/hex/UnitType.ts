import { WorldId } from '../../core/WorldId';
import { loadJson } from '../../data/JsonRepository';

export type PrimaryStat = 'force' | 'intel' | 'politics' | 'charm' | 'magic' | 'science' | 'stamina';

export interface UnitTypeDef {
  id: string;
  name: string;
  primaryStat: PrimaryStat;
  secondaryStat?: PrimaryStat;
  rangeMin: number;
  rangeMax: number;
  move: number;
  baseDefense: number;
  unitCoef: number;
  worlds: number[];
  strongAgainst: string[];
  weakAgainst: string[];
  usesElement?: boolean;
}

interface UnitTypesFile {
  types: UnitTypeDef[];
}

let cached: UnitTypeDef[] | null = null;

export async function loadUnitTypes(): Promise<UnitTypeDef[]> {
  if (cached) {
    return cached;
  }
  const data = await loadJson<UnitTypesFile>('unit_types.json');
  cached = data.types ?? [];
  return cached;
}

export function resetUnitTypesCache(): void {
  cached = null;
}

export function getUnitType(types: UnitTypeDef[], id: string): UnitTypeDef | null {
  return types.find((t) => t.id === id) ?? null;
}

export function isUnitAllowedInWorld(type: UnitTypeDef, world: WorldId): boolean {
  return type.worlds.includes(world);
}

export function listUnitsForWorld(types: UnitTypeDef[], world: WorldId): UnitTypeDef[] {
  return types.filter((t) => isUnitAllowedInWorld(t, world));
}
