/**
 * Domestic action budget, immediate apply, transfer.
 */
import { loadBalance, resetBalanceCache } from '../assets/scripts/data/BalanceConfig';
import { DataLoader, resetDataCaches } from '../assets/scripts/data/DataLoader';
import { Domestic } from '../assets/scripts/engine/Domestic';
import { domesticActionsMax } from '../assets/scripts/engine/DomesticBudget';
import { ScenarioLoader } from '../assets/scripts/engine/ScenarioLoader';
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
  const balance = await loadBalance();
  const data = new DataLoader();
  await data.loadAll();
  const scenario = new ScenarioLoader();
  const loaded = await scenario.load('scenarios/scenario_world1_default.json', data, 3);
  assert(loaded.state !== null, 'scenario loaded');
  if (!loaded.state) {
    process.exit(1);
  }
  const state = loaded.state;
  const city = state.getCity('W1-001')!;
  assert(city.actionsMax >= 10, `actionsMax set (${city.actionsMax})`);
  assert(city.actionsLeft === city.actionsMax, 'actionsLeft == actionsMax at start');
  assert(city.gold > 0, 'city has gold');
  assert(city.governorCode != null, 'governor auto-assigned');

  const left0 = city.actionsLeft;
  const food0 = city.food;
  const farm = Domestic.apply(
    state,
    { type: '농업개발', factionId: 'f01', generalCode: 1, cityCode: 'W1-001' },
    balance,
  );
  assert(farm.ok, 'immediate 농업개발 ok');
  assert(city.food > food0, 'food increased immediately');
  assert(city.actionsLeft === left0 - 1, 'actionsLeft decremented');

  city.actionsLeft = 0;
  const blocked = Domestic.apply(
    state,
    { type: '농업개발', factionId: 'f01', generalCode: 1, cityCode: 'W1-001' },
    balance,
  );
  assert(!blocked.ok && blocked.message.includes('no domestic actions'), 'blocked at 0');

  // Freeze: bump governor politics mid-turn should not change actionsMax until refresh
  const frozen = city.actionsMax;
  city.governorCode = 1;
  assert(city.actionsMax === frozen, 'actionsMax frozen mid-turn');

  assert(domesticActionsMax(200, balance) === 11, 'budget helper 200→11');
  assert(domesticActionsMax(999, balance) === 14, 'budget helper 999→14');

  // 무장보내기 needs second owned city with room
  const w2 = state.getCity('W1-002');
  if (w2 && w2.factionId === 'f01') {
    city.actionsLeft = 5;
    w2.garrison = w2.garrison ?? [];
    while (w2.garrison.length >= 12) {
      w2.garrison.pop();
    }
    // Pick a non-lord garrison officer if any extra
    const mover = city.garrison.find((c) => c !== 1) ?? city.garrison[0];
    if (mover != null && city.garrison.length > 0) {
      const move = Domestic.apply(
        state,
        {
          type: '무장보내기',
          factionId: 'f01',
          generalCode: mover,
          cityCode: 'W1-001',
          targetCityCode: 'W1-002',
        },
        balance,
      );
      assert(move.ok || move.message.includes('not available'), `무장보내기 attempted: ${move.message}`);
    }
  }

  // Full garrison blocks without consuming
  if (w2 && w2.factionId === 'f01') {
    city.actionsLeft = 3;
    const before = city.actionsLeft;
    w2.garrison = Array.from({ length: 12 }, (_, i) => 9000 + i);
    const full = Domestic.apply(
      state,
      {
        type: '무장보내기',
        factionId: 'f01',
        generalCode: city.garrison[0],
        cityCode: 'W1-001',
        targetCityCode: 'W1-002',
      },
      balance,
    );
    assert(!full.ok && full.message.includes('full'), 'garrison 12 blocks');
    assert(city.actionsLeft === before, 'full garrison does not consume action');
  }

  if (failed > 0) {
    console.error(`Domestic actions tests failed: ${failed}`);
    process.exit(1);
  }
  console.log('Domestic actions tests passed.');
}

main();
