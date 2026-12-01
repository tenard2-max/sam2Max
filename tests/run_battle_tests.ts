/**
 * Step 8: Hex battle + map encounter tests.
 */
import { loadBalance, resetBalanceCache } from '../assets/scripts/data/BalanceConfig';
import { DataLoader, resetDataCaches } from '../assets/scripts/data/DataLoader';
import { AutoBattle } from '../assets/scripts/engine/hex/AutoBattle';
import { BattleBoard } from '../assets/scripts/engine/hex/BattleBoard';
import { hexDistance } from '../assets/scripts/engine/hex/HexGrid';
import { Recovery } from '../assets/scripts/engine/hex/Recovery';
import {
  listUnitsForWorld,
  loadUnitTypes,
  resetUnitTypesCache,
} from '../assets/scripts/engine/hex/UnitType';
import { WallRule } from '../assets/scripts/engine/hex/WallRule';
import { ScenarioLoader } from '../assets/scripts/engine/ScenarioLoader';
import { TurnEngine } from '../assets/scripts/engine/TurnEngine';
import { WorldId } from '../assets/scripts/core/WorldId';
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
  resetBalanceCache();
  resetUnitTypesCache();

  const balance = await loadBalance();
  const types = await loadUnitTypes();

  // Hex distance symmetry
  const a = { q: 2, r: 3 };
  const b = { q: 7, r: 1 };
  assert(hexDistance(a, b) === hexDistance(b, a), 'hex distance symmetric');
  assert(hexDistance(a, a) === 0, 'hex distance zero');

  // World 1 excludes mage/monster/spirit
  const w1 = listUnitsForWorld(types, WorldId.History).map((t) => t.id);
  assert(!w1.includes('mage'), 'world1 no mage');
  assert(!w1.includes('monster'), 'world1 no monster');
  assert(!w1.includes('spirit'), 'world1 no spirit');
  assert(w1.includes('infantry'), 'world1 has infantry');

  // Wall bonus 1.5x
  const wall = {
    enabled: true,
    hp: 100,
    insideMinCol: 6,
    gateCol: 6,
    wallBonus: balance.battle.wallBonus,
  };
  assert(WallRule.combatMultiplier({ q: 7, r: 0 }, wall) === 1.5, 'inside wall 1.5x');
  assert(WallRule.combatMultiplier({ q: 2, r: 0 }, wall) === 1, 'outside wall 1x');

  // Recovery formula
  const rec = Recovery.troopRecoveryAmount(60, 1000, 0.05, 1.0);
  assert(rec === Math.floor((60 / 100) * 1000 * 0.05 * 1.0), 'recovery formula');

  // Wall multiplier on combat power
  const data = new DataLoader();
  await data.loadAll();
  const scenario = new ScenarioLoader();
  const loaded = await scenario.load('scenarios/scenario_world1_default.json', data, 21);
  assert(loaded.state !== null, 'scenario loaded');
  if (!loaded.state) {
    process.exit(1);
  }

  const typeMap = new Map(types.map((t) => [t.id, t]));
  const board = new BattleBoard(balance, typeMap, loaded.state.generalCatalog, { ...wall });
  board.place({
    id: 'D1',
    side: 'defender',
    generalCode: 1,
    unitTypeId: 'infantry',
    troops: 100,
    pos: { q: 7, r: 0 },
    moved: false,
    alive: true,
  });
  const insidePower = board.combatPower(board.units[0]);
  board.units[0].pos = { q: 2, r: 0 };
  const outsidePower = board.combatPower(board.units[0]);
  assert(
    Math.abs(insidePower / outsidePower - 1.5) < 1e-9,
    `inside/outside power ratio ~1.5 (${insidePower}/${outsidePower})`,
  );

  // Same seed auto-battle reproducible
  const setup = {
    attackers: [{ generalCode: 1, unitTypeId: 'infantry', troops: 500 }],
    defenders: [{ generalCode: 2, unitTypeId: 'infantry', troops: 500 }],
    cityDefense: 500,
    hasWall: true,
  };
  const r1 = AutoBattle.run(setup, balance, types, loaded.state.generalCatalog, 99);
  const r2 = AutoBattle.run(setup, balance, types, loaded.state.generalCatalog, 99);
  assert(r1.boardSnapshot === r2.boardSnapshot, 'same seed → same auto battle');
  assert(r1.outcome === r2.outcome, 'same outcome');

  // Map encounter via TurnEngine 출진
  const atkState = (await scenario.load('scenarios/scenario_world1_default.json', data, 21))
    .state!;
  // Attack 군벌 city W1-013 from Wei W1-001
  const eng = new TurnEngine();
  await eng.ensureRules();
  const beforeOwner = atkState.getCity('W1-013')!.factionId;
  const log = await eng.runTurn(atkState, {
    f01: [
      {
        type: '출진',
        factionId: 'f01',
        generalCode: 1,
        cityCode: 'W1-001',
        target: 'W1-013',
      },
    ],
  });
  assert(log.results.length === 1, '출진 executed');
  assert(log.results[0].message.includes('battle') || log.results[0].message.includes('occupied'), 'battle message');
  assert(beforeOwner === 'f04', 'target was 군벌');

  if (failed > 0) {
    console.error(`Battle tests failed: ${failed}`);
    process.exit(1);
  }
  console.log('Battle tests passed.');
}

main();
