import { GameState } from '../core/GameState';
import { loadJson } from '../data/JsonRepository';
import { Command, CommandType } from './Command';

export interface AIConfig {
  defenseLowThreshold: number;
  foodLowThreshold: number;
  adjacencyCodeDistance: number;
  maxDomesticCommandsPerTurn: number;
  maxAttackCommandsPerTurn: number;
  attackTroopAdvantageMin: number;
  preferAttackWhenAdvantage: number;
  note?: string;
}

function cityNumber(code: string): number {
  const match = code.match(/-(\d+)$/);
  return match ? Number(match[1]) : 0;
}

function sameWorldPrefix(a: string, b: string): boolean {
  return a.split('-')[0] === b.split('-')[0];
}

/**
 * Basic computer faction planner.
 * Thresholds and adjacency heuristic come from ai_config.json.
 */
export class AIController {
  private config: AIConfig | null = null;

  async ensureConfig(): Promise<AIConfig> {
    if (!this.config) {
      this.config = await loadJson<AIConfig>('ai_config.json');
    }
    return this.config;
  }

  setConfig(config: AIConfig): void {
    this.config = config;
  }

  /** Build plans for every faction except the player. */
  planAll(state: GameState, playerFactionId: string): Record<string, Command[]> {
    const plans: Record<string, Command[]> = {};
    for (const factionId of state.factions.keys()) {
      if (factionId === playerFactionId) {
        continue;
      }
      plans[factionId] = this.planFaction(state, factionId);
    }
    return plans;
  }

  planFaction(state: GameState, factionId: string): Command[] {
    const config = this.requireConfig();
    const commands: Command[] = [];
    const faction = state.getFaction(factionId);
    if (!faction) {
      return commands;
    }

    // Domestic per owned city
    let domesticCount = 0;
    for (const cityCode of faction.cities) {
      if (domesticCount >= config.maxDomesticCommandsPerTurn) {
        break;
      }
      const city = state.getCity(cityCode);
      if (!city || city.factionId !== factionId) {
        continue;
      }
      const officer = this.pickOfficer(state, cityCode, factionId);
      if (officer === null) {
        continue;
      }
      const type = this.pickDomesticType(city.defense, city.food, config);
      commands.push({
        type,
        factionId,
        generalCode: officer,
        cityCode,
      });
      domesticCount += 1;
    }

    // Attack: best adjacent target by troops/defense
    let attackCount = 0;
    for (const cityCode of faction.cities) {
      if (attackCount >= config.maxAttackCommandsPerTurn) {
        break;
      }
      const city = state.getCity(cityCode);
      if (!city || city.troops <= 0) {
        continue;
      }
      const officer = this.pickOfficer(state, cityCode, factionId);
      if (officer === null) {
        continue;
      }
      const target = this.pickAttackTarget(state, cityCode, factionId, city.troops, config);
      if (!target) {
        continue;
      }
      commands.push({
        type: '출진',
        factionId,
        generalCode: officer,
        cityCode,
        target,
      });
      attackCount += 1;
    }

    return commands;
  }

  isAdjacent(a: string, b: string, distance: number): boolean {
    if (!sameWorldPrefix(a, b) || a === b) {
      return false;
    }
    return Math.abs(cityNumber(a) - cityNumber(b)) <= distance;
  }

  private pickDomesticType(
    defense: number,
    food: number,
    config: AIConfig,
  ): CommandType {
    if (defense < config.defenseLowThreshold) {
      return '방어강화';
    }
    if (food < config.foodLowThreshold) {
      return '농업개발';
    }
    return '상업개발';
  }

  private pickOfficer(
    state: GameState,
    cityCode: string,
    factionId: string,
  ): number | null {
    const city = state.getCity(cityCode);
    if (!city) {
      return null;
    }
    for (const code of city.garrison) {
      const g = state.getGeneral(code);
      if (g && g.factionId === factionId && g.status === '대기') {
        return code;
      }
    }
    return null;
  }

  private pickAttackTarget(
    state: GameState,
    fromCode: string,
    factionId: string,
    troops: number,
    config: AIConfig,
  ): string | null {
    let best: string | null = null;
    let bestScore = -Infinity;
    for (const city of state.cities.values()) {
      if (city.factionId === factionId) {
        continue;
      }
      if (!this.isAdjacent(fromCode, city.code, config.adjacencyCodeDistance)) {
        continue;
      }
      const score = troops / Math.max(1, city.defense);
      if (score < config.attackTroopAdvantageMin) {
        continue;
      }
      if (score > bestScore) {
        bestScore = score;
        best = city.code;
      }
    }
    return best;
  }

  private requireConfig(): AIConfig {
    if (!this.config) {
      throw new Error('AIConfig not loaded');
    }
    return this.config;
  }
}
