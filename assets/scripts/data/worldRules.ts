import { WorldId } from '../core/WorldId';
import { GeneralRaw } from './types';
import { loadJson } from './JsonRepository';

export interface WorldRulesConfig {
  generalWorldPriority: Array<{ field: string; world: number }>;
  defaultGeneralWorld: number;
  cityCodePrefix: Record<string, number>;
  originFieldByWorld: Record<string, string>;
}

let rules: WorldRulesConfig | null = null;

export async function loadWorldRules(): Promise<WorldRulesConfig> {
  if (rules) {
    return rules;
  }
  rules = await loadJson<WorldRulesConfig>('world_rules.json');
  return rules;
}

export function resetWorldRulesCache(): void {
  rules = null;
}

export function resolveGeneralWorld(
  raw: GeneralRaw,
  config: WorldRulesConfig,
): WorldId {
  for (const rule of config.generalWorldPriority) {
    const value = (raw as unknown as Record<string, unknown>)[rule.field];
    if (typeof value === 'string' && value.length > 0) {
      return rule.world as WorldId;
    }
  }
  return config.defaultGeneralWorld as WorldId;
}

export function resolveCityWorld(
  cityCode: string,
  config: WorldRulesConfig,
): WorldId {
  const prefix = cityCode.split('-')[0];
  const world = config.cityCodePrefix[prefix];
  if (world === undefined) {
    return WorldId.History;
  }
  return world as WorldId;
}

export function resolveOrigin(
  raw: GeneralRaw,
  world: WorldId,
  config: WorldRulesConfig,
  unknownOrigin: string,
): string {
  const field = config.originFieldByWorld[String(world)];
  if (field) {
    const value = (raw as unknown as Record<string, unknown>)[field];
    if (typeof value === 'string' && value.length > 0) {
      return value;
    }
  }
  return unknownOrigin;
}
