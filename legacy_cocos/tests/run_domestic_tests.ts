/**
 * Step 6: Domestic + Economy formula tests (officerPower era).
 */
import { loadBalance, resetBalanceCache } from '../assets/scripts/data/BalanceConfig';
import { DataLoader, resetDataCaches } from '../assets/scripts/data/DataLoader';
import { Domestic } from '../assets/scripts/engine/Domestic';
import { Economy } from '../assets/scripts/engine/Economy';
import { ScenarioLoader } from '../assets/scripts/engine/ScenarioLoader';
import { TurnEngine } from '../assets/scripts/engine/TurnEngine';
import { TurnRules } from '../assets/scripts/engine/Command';
import { loadJson } from '../assets/scripts/data/JsonRepository';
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
  const eco = balance.economy;

  assert(
    Domestic.previewFarmGain(800, 600, 400, 80, eco.farmCoef, balance) === Math.floor(585 * eco.farmCoef),
    'farm formula officerPower',
  );
  assert(
    Domestic.previewTradeGain(800, 400, 600, 80, eco.tradeCoef, balance) === Math.floor(585 * eco.tradeCoef),
    'trade formula officerPower',
  );
  assert(
    Domestic.previewTax(100, 50, eco.taxCoef) === Math.floor(100 * 50 * eco.taxCoef),
    'tax formula',
  );
  assert(
    Domestic.previewFoodConsume(50, eco.foodPerCapita) === 50 * eco.foodPerCapita,
    'food consume formula',
  );

  const data = new DataLoader();
  await data.loadAll();
  const scenario = new ScenarioLoader();
  const loaded = await scenario.load('scenarios/scenario_world1_default.json', data, 3);
  assert(loaded.state !== null, 'scenario loaded');
  if (!loaded.state) {
    process.exit(1);
  }

  const cao = loaded.state.generalCatalog.get(1)!;
  const caoState = loaded.state.getGeneral(1)!;
  const city = loaded.state.getCity('W1-001')!;
  const foodBefore = city.food;
  const commerceBefore = city.commerce;
  const defenseBefore = city.defense;
  const farmGain = Domestic.previewFarmGain(
    cao.stats.politics,
    cao.stats.intel,
    cao.stats.charm,
    caoState.loyalty,
    eco.farmCoef,
    balance,
  );
  const tradeGain = Domestic.previewTradeGain(
    cao.stats.politics,
    cao.stats.charm,
    cao.stats.intel,
    caoState.loyalty,
    eco.tradeCoef,
    balance,
  );
  const defGain = Domestic.previewDefenseGain(
    cao.stats.science,
    cao.stats.intel,
    cao.stats.politics,
    caoState.loyalty,
    eco.defenseCoef,
    balance,
  );

  const farmResult = Domestic.apply(
    loaded.state,
    { type: '농업개발', factionId: 'f01', generalCode: 1, cityCode: 'W1-001' },
    balance,
  );
  assert(farmResult.ok, '농업개발 ok');
  assert(city.food === foodBefore + farmGain, `food +${farmGain}`);

  const tradeResult = Domestic.apply(
    loaded.state,
    { type: '상업개발', factionId: 'f01', generalCode: 1, cityCode: 'W1-001' },
    balance,
  );
  assert(tradeResult.ok, '상업개발 ok');
  const expectedCommerce = Math.min(
    balance.domestic.statClampMax,
    commerceBefore + tradeGain,
  );
  assert(city.commerce === expectedCommerce, 'commerce matches formula+clamp');

  const defResult = Domestic.apply(
    loaded.state,
    { type: '방어강화', factionId: 'f01', generalCode: 1, cityCode: 'W1-001' },
    balance,
  );
  assert(defResult.ok, '방어강화 ok');
  const expectedDefense = Math.min(balance.domestic.statClampMax, defenseBefore + defGain);
  assert(city.defense === expectedDefense, 'defense matches formula+clamp');

  const popBefore = city.population;
  const troopsBefore = city.troops;
  const conscript = Domestic.apply(
    loaded.state,
    { type: '징병', factionId: 'f01', generalCode: 1, cityCode: 'W1-001', target: '100' },
    balance,
  );
  assert(conscript.ok, '징병 ok');
  assert(
    city.population === popBefore - 100 * eco.conscriptRatio,
    'conscript population loss',
  );
  assert(city.troops === troopsBefore + 100, 'conscript troops gain');

  const emptyCity = loaded.state.getCity('W1-002')!;
  emptyCity.garrison = [];
  const fail = Domestic.apply(
    loaded.state,
    { type: '농업개발', factionId: 'f01', cityCode: 'W1-002' },
    balance,
  );
  assert(!fail.ok, 'no officer → fail');

  const settleState = (await scenario.load('scenarios/scenario_world1_default.json', data, 3))
    .state!;
  const faction = settleState.getFaction('f01')!;
  const goldBefore = faction.gold;
  const rules = await loadJson<TurnRules>('turn_rules.json');
  const breakdown = Economy.settle(settleState, balance, rules);
  assert(breakdown.notes.includes('tax applied'), 'tax applied note');
  assert(breakdown.notes.includes('food applied'), 'food applied note');
  assert((breakdown.taxByFaction.f01 ?? 0) > 0, 'faction tax > 0');
  assert(faction.gold === goldBefore + breakdown.taxByFaction.f01, 'gold increased by tax');

  const turnState = (await scenario.load('scenarios/scenario_world1_default.json', data, 3)).state!;
  const engine = new TurnEngine();
  await engine.ensureRules();
  const food0 = turnState.getCity('W1-001')!.food;
  const log = await engine.runTurn(turnState, {
    f01: [{ type: '농업개발', factionId: 'f01', generalCode: 1, cityCode: 'W1-001' }],
  });
  assert(log.results[0]?.ok === true, 'turn domestic applied');
  assert(turnState.getCity('W1-001')!.food !== food0, 'city food changed through turn');

  if (failed > 0) {
    console.error(`Domestic tests failed: ${failed}`);
    process.exit(1);
  }
  console.log('Domestic tests passed.');
}

main();
