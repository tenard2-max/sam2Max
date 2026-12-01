/**
 * AdvisorPreview + DomesticSuccess advisor noise.
 */
import {
  advisorPreviewSeed,
  formatShownRateLine,
  previewCommand,
} from '../assets/scripts/engine/AdvisorPreview';
import {
  advisorErrorMax,
  advisorShownRate,
} from '../assets/scripts/engine/DomesticSuccess';
import { loadBalance, resetBalanceCache } from '../assets/scripts/data/BalanceConfig';
import { DataLoader, resetDataCaches } from '../assets/scripts/data/DataLoader';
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

  assert(advisorErrorMax(100, balance) > advisorErrorMax(600, balance), 'error shrinks with intel');
  assert(advisorErrorMax(900, balance) > advisorErrorMax(999, balance), '900 > 999 error');
  assert(Math.abs(advisorErrorMax(999, balance)) < 1e-9, 'INT 999 exact');

  const trueRate = 0.625;
  const shownExact = advisorShownRate(trueRate, 999, 0.5, balance);
  assert(Math.abs(shownExact - trueRate) < 1e-9, 'INT 999 shown === true');

  const seedA = advisorPreviewSeed(1, 1, 'W1-001', '농업개발', 1, '');
  const seedB = advisorPreviewSeed(1, 1, 'W1-001', '농업개발', 1, '');
  const seedC = advisorPreviewSeed(1, 1, 'W1-001', '상업개발', 1, '');
  assert(seedA === seedB, 'preview seed stable');
  assert(seedA !== seedC, 'preview seed differs by command');

  const data = new DataLoader();
  await data.loadAll();
  const loaded = await new ScenarioLoader().load(
    'scenarios/scenario_world1_default.json',
    data,
    3,
  );
  assert(!!loaded.state, 'scenario');
  if (!loaded.state) {
    process.exit(1);
  }

  // Clear advisor → shown null
  const faction = loaded.state.getFaction('f01')!;
  faction.advisorCode = null;
  const noAdv = previewCommand(loaded.state, balance, {
    type: '농업개발',
    factionId: 'f01',
    cityCode: 'W1-001',
    generalCode: 1,
  });
  assert(noAdv.shownRate === null, 'no advisor → shown null');
  assert(formatShownRateLine(noAdv).includes('?'), 'format shows ?');

  // Restore advisor
  faction.advisorCode = 1;
  const withAdv = previewCommand(loaded.state, balance, {
    type: '농업개발',
    factionId: 'f01',
    cityCode: 'W1-001',
    generalCode: 1,
  });
  assert(withAdv.shownRate != null, 'advisor → shown rate');
  assert(withAdv.advice != null, 'advisor → advice');

  const again = previewCommand(loaded.state, balance, {
    type: '농업개발',
    factionId: 'f01',
    cityCode: 'W1-001',
    generalCode: 1,
  });
  assert(again.shownRate === withAdv.shownRate, 'same preview seed → same shown');

  const move = previewCommand(loaded.state, balance, {
    type: '무장보내기',
    factionId: 'f01',
    cityCode: 'W1-001',
    generalCode: 1,
  });
  assert(move.alwaysSucceeds && move.trueRate === 1, '무장보내기 100%');

  if (failed > 0) {
    console.error(`Advisor tests failed: ${failed}`);
    process.exit(1);
  }
  console.log('Advisor tests passed.');
}

main();
