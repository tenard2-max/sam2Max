import { asGeneralStatus, GameState } from '../core/GameState';
import { WorldId } from '../core/WorldId';
import { BalanceConfig, loadBalance } from '../data/BalanceConfig';
import { DataLoader } from '../data/DataLoader';
import { loadJson } from '../data/JsonRepository';
import { City, General } from '../data/types';
import { domesticActionsMax } from './DomesticBudget';

export interface ScenarioFactionRaw {
  id: string;
  name: string;
  leader_code: number;
  cities: string[];
}

export interface ScenarioAssignmentRaw {
  city_code: string;
  faction: string;
  generals: number[];
}

export interface ScenarioRaw {
  scenario_id: string;
  title?: string;
  world: number;
  factions: ScenarioFactionRaw[];
  city_assignments: ScenarioAssignmentRaw[];
}

export interface ScenarioLoadResult {
  state: GameState | null;
  errors: string[];
  warnings: string[];
}

/**
 * Builds GameState from a scenario JSON file + loaded catalogs.
 * Unassigned world generals go to the free recruit pool (재야).
 */
export class ScenarioLoader {
  async load(
    scenarioRelativePath: string,
    data: DataLoader,
    rngSeed = 1,
  ): Promise<ScenarioLoadResult> {
    const errors: string[] = [];
    const warnings: string[] = [];

    let scenario: ScenarioRaw;
    let balance: BalanceConfig;
    try {
      scenario = await loadJson<ScenarioRaw>(scenarioRelativePath);
      balance = await loadBalance();
    } catch (err) {
      return {
        state: null,
        errors: [`scenario/config load failed: ${String(err)}`],
        warnings,
      };
    }

    return this.build(scenario, data, balance, rngSeed, errors, warnings);
  }

  build(
    scenario: ScenarioRaw,
    data: DataLoader,
    balance: BalanceConfig,
    rngSeed: number,
    errors: string[] = [],
    warnings: string[] = [],
  ): ScenarioLoadResult {
    const gs = balance.gameState;
    const world = scenario.world as WorldId;
    const { generals: worldGenerals, cities: worldCities } = data.getByWorld(world);

    const generalCatalog = new Map<number, General>();
    for (const g of worldGenerals) {
      generalCatalog.set(g.code, g);
    }
    const cityCatalog = new Map<string, City>();
    for (const c of worldCities) {
      cityCatalog.set(c.code, c);
    }

    const placedGenerals = new Map<number, string>();
    const state = new GameState();
    state.turn = 1;
    state.world = world;
    state.scenarioId = scenario.scenario_id;
    state.rngSeed = rngSeed;
    state.generalCatalog = generalCatalog;
    state.cityCatalog = cityCatalog;

    const initialPrestige = gs.initialPrestige ?? 50;

    for (const faction of scenario.factions ?? []) {
      const ownedCities: string[] = [];
      for (const cityCode of faction.cities ?? []) {
        if (!cityCatalog.has(cityCode)) {
          warnings.push(`faction ${faction.id}: unknown city ${cityCode}`);
          continue;
        }
        ownedCities.push(cityCode);
      }
      state.factions.set(faction.id, {
        id: faction.id,
        name: faction.name,
        leaderCode: faction.leader_code,
        cities: ownedCities,
        gold: 0,
        food: 0,
        troopsTotal: 0,
        prestige: initialPrestige,
        advisorCode: null,
      });
    }

    const initialFlood = balance.domestic.initialFlood ?? 200;
    const initialTraining = balance.domestic.initialTraining ?? 50;

    for (const city of worldCities) {
      state.cities.set(city.code, {
        code: city.code,
        factionId: null,
        population: city.population,
        morale: gs.initialMorale,
        defense: city.defense,
        commerce: city.commerce,
        garrison: [],
        troops: 0,
        food: Math.floor(city.population * gs.initialFoodPerPopulation),
        gold: 0,
        flood: initialFlood,
        training: initialTraining,
        disaster: null,
        governorCode: null,
        actionsMax: balance.domestic.baseActionsPerTurn ?? 10,
        actionsLeft: balance.domestic.baseActionsPerTurn ?? 10,
      });
    }

    for (const assignment of scenario.city_assignments ?? []) {
      const city = state.cities.get(assignment.city_code);
      if (!city) {
        warnings.push(`assignment: unknown city ${assignment.city_code}`);
        continue;
      }
      if (!state.factions.has(assignment.faction)) {
        warnings.push(
          `assignment ${assignment.city_code}: unknown faction ${assignment.faction}`,
        );
        continue;
      }

      city.factionId = assignment.faction;
      city.troops = gs.initialTroopsPerCity;
      city.gold = gs.initialGoldPerCity;
      city.garrison = [];

      for (const code of assignment.generals ?? []) {
        if (!generalCatalog.has(code)) {
          warnings.push(`assignment ${assignment.city_code}: unknown general ${code}`);
          continue;
        }
        if (placedGenerals.has(code)) {
          errors.push(
            `duplicate general ${code} in ${placedGenerals.get(code)} and ${assignment.city_code}`,
          );
          continue;
        }
        placedGenerals.set(code, assignment.city_code);
        city.garrison.push(code);
        state.generals.set(code, {
          code,
          factionId: assignment.faction,
          cityCode: assignment.city_code,
          loyalty: gs.initialLoyalty,
          hp: generalCatalog.get(code)!.stats.stamina,
          status: asGeneralStatus(gs.defaultGeneralStatus, gs),
          capturedByFactionId: null,
          prisonCityCode: null,
          hidden: false,
        });
      }
    }

    if (errors.length > 0) {
      return { state: null, errors, warnings };
    }

    const freeStatus = (gs.freePoolStatus ?? '재야') as ReturnType<typeof asGeneralStatus>;
    for (const general of worldGenerals) {
      if (state.generals.has(general.code)) {
        continue;
      }
      state.generals.set(general.code, {
        code: general.code,
        factionId: null,
        cityCode: null,
        loyalty: gs.freePoolLoyalty,
        hp: general.stats.stamina,
        status: asGeneralStatus(freeStatus, {
          ...gs,
          generalStatuses: gs.generalStatuses,
          defaultGeneralStatus: freeStatus,
        }),
        capturedByFactionId: null,
        prisonCityCode: null,
        hidden: false,
      });
    }

    for (const faction of state.factions.values()) {
      for (const cityCode of faction.cities) {
        const city = state.cities.get(cityCode);
        if (!city) {
          continue;
        }
        if (city.factionId === null) {
          city.factionId = faction.id;
          city.troops = gs.initialTroopsPerCity;
          city.gold = gs.initialGoldPerCity;
          warnings.push(`city ${cityCode} owned by ${faction.id} without assignment entry`);
        }
      }
    }

    // Auto governor: lord if garrisoned, else highest politics.
    for (const city of state.cities.values()) {
      if (!city.factionId || city.garrison.length === 0) {
        continue;
      }
      const faction = state.getFaction(city.factionId);
      let gov: number | null = null;
      if (faction && city.garrison.includes(faction.leaderCode)) {
        gov = faction.leaderCode;
      } else {
        let best = -1;
        for (const code of city.garrison) {
          const pol = state.generalCatalog.get(code)?.stats.politics ?? 0;
          if (pol > best) {
            best = pol;
            gov = code;
          }
        }
      }
      city.governorCode = gov;
      const pol = gov != null ? state.generalCatalog.get(gov)?.stats.politics ?? 0 : null;
      const max = domesticActionsMax(pol, balance);
      city.actionsMax = max;
      city.actionsLeft = max;
    }

    // Auto advisor: highest intel in faction.
    for (const faction of state.factions.values()) {
      let bestCode: number | null = null;
      let bestIntel = -1;
      for (const g of state.generals.values()) {
        if (g.factionId !== faction.id || g.status !== '대기') {
          continue;
        }
        const intel = state.generalCatalog.get(g.code)?.stats.intel ?? 0;
        if (intel > bestIntel) {
          bestIntel = intel;
          bestCode = g.code;
        }
      }
      faction.advisorCode = bestCode;
    }

    for (const faction of state.factions.values()) {
      let food = 0;
      let troops = 0;
      let gold = 0;
      for (const cityCode of faction.cities) {
        const city = state.cities.get(cityCode);
        if (!city || city.factionId !== faction.id) {
          continue;
        }
        food += city.food;
        troops += city.troops;
        gold += city.gold;
      }
      faction.food = food;
      faction.troopsTotal = troops;
      faction.gold = gold;
    }

    return { state, errors, warnings };
  }
}
