import { GameState } from '../../assets/scripts/core/GameState';
import { WorldId } from '../../assets/scripts/core/WorldId';
import { DataLoader } from '../../assets/scripts/data/DataLoader';
import { AIController } from '../../assets/scripts/engine/AIController';
import { ScenarioLoader } from '../../assets/scripts/engine/ScenarioLoader';
import { TurnEngine } from '../../assets/scripts/engine/TurnEngine';
import { isUnified } from '../../assets/scripts/engine/Victory';
import { MemorySaveStorage, SaveManager } from '../../assets/scripts/save/SaveManager';

export interface WorldRunResult {
  state: GameState;
  turnsPlayed: number;
  unified: boolean;
  snapshot: string;
}

export async function loadWorldScenario(
  data: DataLoader,
  scenarioPath: string,
  seed: number,
): Promise<GameState> {
  const loader = new ScenarioLoader();
  const result = await loader.load(scenarioPath, data, seed);
  if (!result.state) {
    throw new Error(`failed to load ${scenarioPath}: ${result.errors.join('; ')}`);
  }
  return result.state;
}

export async function runAiTurns(
  state: GameState,
  turns: number,
  playerFactionId = 'f01',
): Promise<WorldRunResult> {
  const engine = new TurnEngine();
  engine.setAutosaveEnabled(false);
  const rules = await engine.ensureRules();
  // Keep 50-turn integration independent of play ending (default victory.mode=unify).
  engine.setRules({ ...rules, victory: { mode: 'none', note: 'integration force none' } });
  engine.setPlayerFactionId(playerFactionId);
  const ai = new AIController();
  await ai.ensureConfig();

  let unified = false;
  for (let i = 0; i < turns; i += 1) {
    if (isUnified(state)) {
      unified = true;
      break;
    }
    const plans = ai.planAll(state, playerFactionId);
    await engine.runTurn(state, { ...plans, [playerFactionId]: [] });
  }
  if (isUnified(state)) {
    unified = true;
  }

  return {
    state,
    turnsPlayed: state.turn - 1,
    unified,
    snapshot: state.snapshotKey(),
  };
}

export { isUnified };

export async function saveAndReload(state: GameState): Promise<GameState> {
  const storage = new MemorySaveStorage();
  const saves = new SaveManager(storage);
  await saves.ensureConfig();
  saves.save(state, state.scenarioId);
  const loaded = saves.load(state.generalCatalog, state.cityCatalog);
  if (!loaded.state) {
    throw new Error(`reload failed: ${loaded.error}`);
  }
  return loaded.state;
}

export function assertWorldIsolation(state: GameState, world: WorldId): string[] {
  const errors: string[] = [];
  if (state.world !== world) {
    errors.push(`state.world=${state.world} expected ${world}`);
  }
  for (const code of state.cityCatalog.keys()) {
    const prefix = `W${world}-`;
    if (!code.startsWith(prefix)) {
      errors.push(`city catalog leak: ${code}`);
    }
  }
  for (const g of state.generalCatalog.values()) {
    if (g.world !== world) {
      errors.push(`general catalog leak: ${g.code} world=${g.world}`);
    }
  }
  return errors;
}

export const SCENARIOS = {
  1: 'scenarios/scenario_world1_default.json',
  2: 'scenarios/scenario_world2_default.json',
  3: 'scenarios/scenario_world3_default.json',
} as const;
