/**
 * Step 7: Recruit + Loyalty tests.
 */
import { SeededRng } from '../assets/scripts/core/SeededRng';
import { loadBalance, resetBalanceCache } from '../assets/scripts/data/BalanceConfig';
import { DataLoader, resetDataCaches } from '../assets/scripts/data/DataLoader';
import { Loyalty } from '../assets/scripts/engine/Loyalty';
import { Recruit } from '../assets/scripts/engine/Recruit';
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
  resetBalanceCache();

  const balance = await loadBalance();
  const rate = Recruit.previewRate(999, 999, 999, 0, balance);
  assert(rate >= 0 && rate <= 0.95, `rate in 0~0.95 (${rate})`);
  const rateLow = Recruit.previewRate(0, 0, 0, 100, balance);
  assert(rateLow >= 0 && rateLow <= 1, `low rate in 0~1 (${rateLow})`);

  const data = new DataLoader();
  await data.loadAll();
  const scenario = new ScenarioLoader();

  // Find a free-pool general in world 1
  const base = await scenario.load('scenarios/scenario_world1_default.json', data, 11);
  assert(base.state !== null, 'scenario loaded');
  if (!base.state) {
    process.exit(1);
  }
  const free = [...base.state.generals.values()].find(
    (g) => g.factionId === null && g.cityCode === null,
  );
  assert(!!free, 'free pool general exists');
  if (!free) {
    process.exit(1);
  }

  // Same seed → same recruit outcome
  const a = (await scenario.load('scenarios/scenario_world1_default.json', data, 11)).state!;
  const b = (await scenario.load('scenarios/scenario_world1_default.json', data, 11)).state!;
  const cmd = {
    type: '등용' as const,
    factionId: 'f01',
    generalCode: 1,
    cityCode: 'W1-001',
    target: String(free.code),
  };

  const engA = new TurnEngine();
  const engB = new TurnEngine();
  await engA.ensureRules();
  await engB.ensureRules();
  const logA = await engA.runTurn(a, { f01: [cmd] });
  const logB = await engB.runTurn(b, { f01: [cmd] });
  assert(logA.results[0].message === logB.results[0].message, 'same seed → same recruit result');
  assert(a.getGeneral(free.code)!.factionId === b.getGeneral(free.code)!.factionId, 'same affiliation');

  // Already-factioned general fails
  const c = (await scenario.load('scenarios/scenario_world1_default.json', data, 11)).state!;
  const fail = Recruit.apply(
    c,
    {
      type: '등용',
      factionId: 'f01',
      generalCode: 1,
      cityCode: 'W1-001',
      target: '2', // 유비, 촉 소속
    },
    balance,
    new SeededRng(1),
    new Set(),
  );
  assert(!fail.ok && fail.message.includes('faction'), 'affiliated target rejected');

  // Loyalty turn updates affiliated generals only
  const d = (await scenario.load('scenarios/scenario_world1_default.json', data, 11)).state!;
  const before = d.getGeneral(1)!.loyalty;
  const notes = Loyalty.applyTurn(d, balance, new Set());
  assert(notes.some((n) => n.code === 1), 'loyalty note for 조조');
  assert(d.getGeneral(1)!.loyalty !== before || notes.find((n) => n.code === 1)!.delta === 0, 'loyalty applied');
  assert(
    [...d.generals.values()].filter((g) => g.factionId === null).every((g) => {
      const n = notes.find((x) => x.code === g.code);
      return !n;
    }),
    'free pool skipped in loyalty',
  );

  // One recruit per faction per turn
  const e = (await scenario.load('scenarios/scenario_world1_default.json', data, 11)).state!;
  const free2 = [...e.generals.values()].filter((g) => g.factionId === null).slice(0, 2);
  const engE = new TurnEngine();
  await engE.ensureRules();
  const logE = await engE.runTurn(e, {
    f01: [
      {
        type: '등용',
        factionId: 'f01',
        generalCode: 1,
        cityCode: 'W1-001',
        target: String(free2[0].code),
      },
      {
        type: '등용',
        factionId: 'f01',
        generalCode: 1,
        cityCode: 'W1-001',
        target: String(free2[1].code),
      },
    ],
  });
  assert(logE.results.length === 2, 'two recruit attempts');
  assert(
    logE.results.filter((r) => r.message.includes('already recruited')).length === 1,
    'second recruit blocked',
  );

  if (failed > 0) {
    console.error(`Recruit tests failed: ${failed}`);
    process.exit(1);
  }
  console.log('Recruit tests passed.');
}

main();
