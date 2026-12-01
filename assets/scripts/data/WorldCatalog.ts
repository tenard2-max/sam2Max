import { WorldId } from '../core/WorldId';
import { loadJson } from './JsonRepository';

export interface WorldDef {
  id: number;
  key: string;
  name: string;
  playable: boolean;
  note?: string;
}

interface WorldsFile {
  worlds: WorldDef[];
}

let cached: WorldDef[] | null = null;

export async function loadWorldCatalog(): Promise<WorldDef[]> {
  if (cached) {
    return cached;
  }
  const data = await loadJson<WorldsFile>('worlds.json');
  cached = data.worlds ?? [];
  return cached;
}

export function resetWorldCatalogCache(): void {
  cached = null;
}

export function playableWorlds(defs: WorldDef[]): WorldDef[] {
  return defs.filter((w) => w.playable);
}

export function worldName(defs: WorldDef[], id: WorldId): string {
  const found = defs.find((w) => w.id === id);
  return found?.name ?? `세계 ${id}`;
}
