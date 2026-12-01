/**
 * Step 5: TurnEngine skeleton tests.
 */
import { DataLoader, resetDataCaches } from '../assets/scripts/data/DataLoader';
import { Command } from '../assets/scripts/engine/Command';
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
  const loaded = await scenario.load('scenarios/scenario_world1_default.json', data, 7);
  assert(loaded.state !== null, 'scenario ready');
  if (!loaded.state) {
    process.exit(1);
  }

  const engine = new TurnEngine();
  await engine.ensureRules();

  const turnBefore = loaded.state.turn;
  const emptyLog = await engine.runTurn(loaded.state, {});
  assert(emptyLog.turnAfter === turnBefore + 1, 'empty commands still increment turn');
  assert(emptyLog.endResult === '진행', 'skeleton ends with 진행');
  assert(emptyLog.results.length === 0, 'no results for empty plan');

  // Same seed + same commands → same snapshot
  const againA = await scenario.load('scenarios/scenario_world1_default.json', data, 7);
  const againB = await scenario.load('scenarios/scenario_world1_default.json', data, 7);
  if (!againA.state || !againB.state) {
    process.exit(1);
  }

  const commands: Command[] = [
    { type: '농업개발', factionId: 'f01', generalCode: 1, cityCode: 'W1-001' },
    { type: '출진', factionId: 'f01', generalCode: 13, cityCode: 'W1-002', target: 'W1-006' },
  ];

  const engA = new TurnEngine();
  const engB = new TurnEngine();
  await engA.ensureRules();
  await engB.ensureRules();

  const logA = await engA.runTurn(againA.state, { f01: commands });
  const logB = await engB.runTurn(againB.state, { f01: commands });

  assert(logA.results.length === logB.results.length, 'same command count');
  assert(
    logA.results.map((r) => `${r.ok}:${r.skipped}:${r.message}`).join('|') ===
      logB.results.map((r) => `${r.ok}:${r.skipped}:${r.message}`).join('|'),
    'same seed+commands → same execute results',
  );
  assert(againA.state.snapshotKey() === againB.state.snapshotKey(), 'same post-turn snapshot');

  // Injured general command is skipped
  const injuredLoad = await scenario.load('scenarios/scenario_world1_default.json', data, 7);
  if (!injuredLoad.state) {
    process.exit(1);
  }
  const cao = injuredLoad.state.getGeneral(1);
  assert(!!cao, '조조 present');
  if (cao) {
    cao.status = '부상';
  }
  const engC = new TurnEngine();
  await engC.ensureRules();
  const logC = await engC.runTurn(injuredLoad.state, {
    f01: [{ type: '농업개발', factionId: 'f01', generalCode: 1, cityCode: 'W1-001' }],
  });
  assert(logC.results.length === 1 && logC.results[0].skipped === true, 'injured general skipped');

  // Injury HP recovery on settle (applyInjuryRecovery=true)
  const healLoad = await scenario.load('scenarios/scenario_world1_default.json', data, 7);
  if (!healLoad.state) {
    process.exit(1);
  }
  const injured = healLoad.state.getGeneral(1)!;
  const maxHp = healLoad.state.generalCatalog.get(1)!.stats.stamina;
  injured.status = '부상';
  injured.hp = Math.max(1, Math.floor(maxHp * 0.3));
  const hpBefore = injured.hp;
  const engHeal = new TurnEngine();
  await engHeal.ensureRules();
  const healLog = await engHeal.runTurn(healLoad.state, {});
  assert(
    healLog.settleNotes.some((n) => n.startsWith('injury recovery applied')),
    'injury recovery settle note',
  );
  assert(injured.hp > hpBefore, 'injured hp increased after settle');

  // victory.mode=unify: wipe player cities → 패배; all cities one owner → 승리
  const loseLoad = await scenario.load('scenarios/scenario_world1_default.json', data, 7);
  if (!loseLoad.state) {
    process.exit(1);
  }
  for (const city of loseLoad.state.cities.values()) {
    if (city.factionId === 'f01') {
      city.factionId = 'f02';
    }
  }
  const f01 = loseLoad.state.getFaction('f01')!;
  f01.cities = [];
  const engLose = new TurnEngine();
  const loseRules = await engLose.ensureRules();
  engLose.setRules({ ...loseRules, victory: { mode: 'unify', note: 'test' } });
  engLose.setPlayerFactionId('f01');
  const loseLog = await engLose.runTurn(loseLoad.state, {});
  assert(loseLog.endResult === '패배', 'unify mode player wiped → 패배');

  const winLoad = await scenario.load('scenarios/scenario_world1_default.json', data, 7);
  if (!winLoad.state) {
    process.exit(1);
  }
  for (const city of winLoad.state.cities.values()) {
    if (city.factionId) {
      city.factionId = 'f01';
    }
  }
  const engWin = new TurnEngine();
  const winRules = await engWin.ensureRules();
  engWin.setRules({ ...winRules, victory: { mode: 'unify', note: 'test' } });
  engWin.setPlayerFactionId('f01');
  const winLog = await engWin.runTurn(winLoad.state, {});
  assert(winLog.endResult === '승리', 'unify mode all claimed cities → 승리');

  if (failed > 0) {
    console.error(`Turn tests failed: ${failed}`);
    process.exit(1);
  }
  console.log('Turn tests passed.');
}

main();
