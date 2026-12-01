/**
 * OfficerPower / DomesticBudget / EnvoyScore / Affinity / OfficerPick.
 */
import { affinity01, originHash00to99 } from '../assets/scripts/engine/Affinity';
import { domesticActionsMax } from '../assets/scripts/engine/DomesticBudget';
import { domesticSuccessRate } from '../assets/scripts/engine/DomesticSuccess';
import { envoyScore, recruitRate } from '../assets/scripts/engine/EnvoyScore';
import { loyaltyFactor, officerPower } from '../assets/scripts/engine/OfficerPower';
import { OfficerPick } from '../assets/scripts/engine/OfficerPick';
import { loadBalance, resetBalanceCache } from '../assets/scripts/data/BalanceConfig';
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
  resetBalanceCache();
  const balance = await loadBalance();

  assert(Math.abs(loyaltyFactor(0, balance) - 0.5) < 1e-9, 'loyalty 0 → 0.5');
  assert(Math.abs(loyaltyFactor(50, balance) - 0.75) < 1e-9, 'loyalty 50 → 0.75');
  assert(Math.abs(loyaltyFactor(100, balance) - 1.0) < 1e-9, 'loyalty 100 → 1.0');

  const power = officerPower(800, 600, 400, 80, balance);
  assert(Math.abs(power - 585) < 1e-6, `officerPower 800/600/400/80 → 585 (got ${power})`);

  assert(domesticActionsMax(90, balance) === 10, 'budget politics 90 → 10');
  assert(domesticActionsMax(200, balance) === 11, 'budget politics 200 → 11');
  assert(domesticActionsMax(0, balance) === 10, 'budget politics 0 → 10');
  assert(domesticActionsMax(null, balance) === 10, 'budget null → 10');
  assert(domesticActionsMax(999, balance) === 14, 'budget politics 999 → 14');

  const rate = domesticSuccessRate(585, balance);
  assert(Math.abs(rate - 0.625) < 0.001, `successRate 585 → ~0.625 (got ${rate})`);

  const score = envoyScore(860, 700, 650, balance);
  const r = recruitRate(score, 50, balance);
  assert(r > 0.5 && r < 0.55, `envoy recruit ~0.518 (got ${r.toFixed(3)})`);

  assert(affinity01('위', '위') === 100, 'same origin affinity 100');
  assert(originHash00to99('위') === originHash00to99('위'), 'hash stable');

  const sorted = OfficerPick.sort(
    [
      { code: 2, name: 'B', gender: '남', age: 30, world: 1, origin: '', race: '', job: '', stats: { force: 10, intel: 20, politics: 30, charm: 40, magic: 0, science: 0, stamina: 100 } },
      { code: 1, name: 'A', gender: '남', age: 40, world: 1, origin: '', race: '', job: '', stats: { force: 90, intel: 10, politics: 10, charm: 10, magic: 0, science: 0, stamina: 100 } },
    ],
    'force',
    false,
  );
  assert(sorted[0].code === 1, 'sort force desc');
  assert(OfficerPick.clampSelection([1, 2, 3], 99, balance).includes(99), 'lord locked in selection');
  assert(OfficerPick.clampSelection([...Array(30).keys()], null, balance).length === 20, 'max 20');

  if (failed > 0) {
    console.error(`Officer tests failed: ${failed}`);
    process.exit(1);
  }
  console.log('Officer tests passed.');
}

main();
