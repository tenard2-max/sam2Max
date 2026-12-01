/**
 * Step 11: AIController tests.
 */
import { DataLoader, resetDataCaches } from '../assets/scripts/data/DataLoader';
import { AIController } from '../assets/scripts/engine/AIController';
import { ScenarioLoader } from '../assets/scripts/engine/ScenarioLoader';
import { TurnEngine } from '../assets/scripts/engine/TurnEngine';
import { installNodeJsonReader } from './nodeJsonReader';

let failed = 0;

function assert(condition: boolean, message: string): void {
  if (!condition) {
    failed += 1;
    console.error(`FAIL: ${message}`);
  } else {
    console.log(`PASS: ${message}`);
  }
}

async function main(): Promise<void> {
  installNodeJsonReader();
  resetDataCaches();

  const data = new DataLoader();
  await data.loadAll();
  const scenario = new ScenarioLoader();

  const ai = new AIController();
  await ai.ensureConfig();
  assert(ai.isAdjacent('W1-001', 'W1-005', 8), 'adjacent within distance');
  assert(!ai.isAdjacent('W1-001', 'W1-100', 8), 'not adjacent far codes');
  assert(!ai.isAdjacent('W1-001', 'W2-001', 8), 'different world prefix');

  // Same seed → same AI plans
  const a = (await scenario.load('scenarios/scenario_world1_default.json', data, 17)).state!;
  const b = (await scenario.load('scenarios/scenario_world1_default.json', data, 17)).state!;
  const plansA = ai.planAll(a, 'f01');
  const plansB = ai.planAll(b, 'f01');
  assert(!('f01' in plansA), 'player faction excluded');
  assert(Object.keys(plansA).sort().join(',') === 'f02,f03,f04', 'AI factions');
  assert(
    JSON.stringify(plansA) === JSON.stringify(plansB),
    'same state → same AI plans',
  );

  // Domestic type thresholds
  const lowDef = a.getCity('W1-006')!;
  lowDef.defense = 100;
  lowDef.food = 9999;
  const cmds = ai.planFaction(a, 'f02');
  assert(
    cmds.some((c) => c.type === '방어강화' && c.cityCode === 'W1-006'),
    'low defense → 방어강화',
  );

  // 50 turns AI-only (player issues no commands) without crash
  const play = (await scenario.load('scenarios/scenario_world1_default.json', data, 17)).state!;
  const engine = new TurnEngine();
  engine.setAutosaveEnabled(false);
  await engine.ensureRules();
  const ai2 = new AIController();
  await ai2.ensureConfig();
  for (let i = 0; i < 50; i += 1) {
    const plans = ai2.planAll(play, 'f01');
    await engine.runTurn(play, { ...plans, f01: [] });
  }
  assert(play.turn === 51, `after 50 turns turn=${play.turn}`);
  assert(play.factions.size >= 1, 'factions still present');

  // Reproducible 5-turn snapshot
  const r1 = (await scenario.load('scenarios/scenario_world1_default.json', data, 17)).state!;
  const r2 = (await scenario.load('scenarios/scenario_world1_default.json', data, 17)).state!;
  const e1 = new TurnEngine();
  const e2 = new TurnEngine();
  e1.setAutosaveEnabled(false);
  e2.setAutosaveEnabled(false);
  await e1.ensureRules();
  await e2.ensureRules();
  const aiR = new AIController();
  await aiR.ensureConfig();
  for (let i = 0; i < 5; i += 1) {
    await e1.runTurn(r1, { ...aiR.planAll(r1, 'f01'), f01: [] });
    await e2.runTurn(r2, { ...aiR.planAll(r2, 'f01'), f01: [] });
  }
  assert(r1.snapshotKey() === r2.snapshotKey(), 'same seed AI 5 turns reproducible');

  if (failed > 0) {
    console.error(`AI tests failed: ${failed}`);
    process.exit(1);
  }
  console.log('AI tests passed.');
}

main();
