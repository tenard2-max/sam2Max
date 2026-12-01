/**
 * Player home city pick + start setup helpers.
 */
import { loadBalance, resetBalanceCache } from '../assets/scripts/data/BalanceConfig';
import { DataLoader, resetDataCaches } from '../assets/scripts/data/DataLoader';
import {
  assignPlayerHomeCity,
  listPlayerHomeCandidates,
} from '../assets/scripts/engine/PlayerHomeCity';
import { ScenarioLoader } from '../assets/scripts/engine/ScenarioLoader';
import { defaultPlayerFactionId } from '../assets/scripts/engine/PlayerHomeCity';
import { GameSession } from '../assets/scripts/ui/map/GameSession';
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
  await loadBalance();

  const data = new DataLoader();
  await data.loadAll();
  const loaded = await new ScenarioLoader().load(
    'scenarios/scenario_world1_default.json',
    data,
    7,
  );
  assert(!!loaded.state, 'scenario');
  if (!loaded.state) {
    process.exit(1);
  }
  const state = loaded.state;
  const fid = defaultPlayerFactionId(state);
  const candidates = listPlayerHomeCandidates(state, fid);
  assert(candidates.length >= 1, `home candidates >=1 (${candidates.length})`);

  const pick = candidates[Math.min(1, candidates.length - 1)];
  const home = assignPlayerHomeCity(state, fid, pick);
  assert(home === pick, `home assigned ${pick}`);
  assert(state.getFaction(fid)!.cities.length === 1, 'faction cities = 1');
  assert(state.getCity(pick)!.factionId === fid, 'home owned');
  for (const code of candidates) {
    if (code === pick) {
      continue;
    }
    assert(state.getCity(code)!.factionId === null, `vacated ${code}`);
  }

  // Session two-step
  const loaded2 = await new ScenarioLoader().load(
    'scenarios/scenario_world1_default.json',
    data,
    8,
  );
  const s2 = loaded2.state!;
  const engine = new TurnEngine();
  await engine.ensureRules();
  const session = new GameSession(s2, engine, '?');
  await session.init();
  session.setPlayerFaction(defaultPlayerFactionId(s2));
  session.beginStartSetup();
  assert(session.startSetupPhase() === 'city', 'phase city');
  assert(session.setupHomeCandidates().length >= 1, 'session city candidates');
  const home2 = session.setupHomeCandidates()[0].code;
  assert(session.confirmSetupCity(home2), 'confirm city');
  assert(session.startSetupPhase() === 'officers', 'phase officers');
  assert(session.officerPickSelection().has(session.playerLordCode()!), 'lord locked');
  await session.commitStartSetup([...session.officerPickSelection()]);
  assert(session.startSetupPhase() === 'done', 'phase done');
  assert(session.firstOwnedCityCode() === home2, 'home after commit');

  if (failed > 0) {
    console.error(`Home setup tests failed: ${failed}`);
    process.exit(1);
  }
  console.log('Home setup tests passed.');
}

main();
