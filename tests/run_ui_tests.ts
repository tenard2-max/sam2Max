/**
 * Step 10: Map/City/General/Command UI logic tests (no Cocos runtime).
 */
import { WorldId } from '../assets/scripts/core/WorldId';
import { loadBalance, resetBalanceCache } from '../assets/scripts/data/BalanceConfig';
import { DataLoader, resetDataCaches } from '../assets/scripts/data/DataLoader';
import { loadUiStrings, resetUiStringsCache } from '../assets/scripts/data/UiStrings';
import { ScenarioLoader } from '../assets/scripts/engine/ScenarioLoader';
import { TurnEngine } from '../assets/scripts/engine/TurnEngine';
import { MemorySaveStorage, SaveManager } from '../assets/scripts/save/SaveManager';
import { GameSession } from '../assets/scripts/ui/map/GameSession';
import { resetMapUiConfigCache } from '../assets/scripts/ui/map/MapConfig';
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
  resetUiStringsCache();
  resetMapUiConfigCache();

  const data = new DataLoader();
  await data.loadAll();
  const scenario = new ScenarioLoader();
  const loaded = await scenario.load('scenarios/scenario_world1_default.json', data, 8);
  assert(loaded.state !== null, 'scenario ready');
  if (!loaded.state) {
    process.exit(1);
  }

  const strings = await loadUiStrings();
  const balance = await loadBalance();
  const engine = new TurnEngine();
  const saves = new SaveManager(new MemorySaveStorage());
  await saves.ensureConfig();
  engine.setSaveManager(saves);

  const session = new GameSession(
    loaded.state,
    engine,
    strings.generalList.unknown || balance.defaults.unknownOrigin,
  );
  await session.init();

  const markers = session.cityMarkers();
  assert(markers.length === 300, `world1 markers=${markers.length}`);
  const beforeHome = markers.filter((m) => m.factionId === 'f01');
  assert(beforeHome.length === 5, 'scenario 위 cities before home assign');
  const home = session.assignRandomStartingCity(8);
  assert(!!home, `random home=${home}`);
  const owned = session.cityMarkers().filter((m) => m.factionId === 'f01');
  assert(owned.length === 1, `player owns exactly 1 city (${owned.length})`);
  assert(owned[0].code === home, 'marker matches home');
  assert(owned.every((m) => m.color === '#c0392b'), 'faction color from ui_map.json');
  assert(session.getPlayerFaction() === 'f01', 'default player faction f01');
  const mapCfg = session.getMapUiConfig();
  assert(!!mapCfg && mapCfg.ownBorder === '#2ecc71', 'ownBorder from ui_map');
  assert(!!mapCfg && mapCfg.namePlateBg === '#f3e6c8', 'namePlateBg parchment from ui_map');
  assert(!!mapCfg && mapCfg.neutralFill === '#e67e22', 'neutralFill orange');
  assert(!!mapCfg && mapCfg.neutralBorder === '#d4af37', 'neutralBorder yellow-gold');
  assert(
    !!mapCfg && mapCfg.neutralFill !== mapCfg.neutralBorder,
    'unowned fill ≠ outline',
  );

  session.selectCity(home!);
  const panel = session.cityPanelView();
  assert(!panel.empty && panel.code === home, 'city panel home city');
  assert(panel.garrison.length >= 1, 'garrison listed');
  assert(!!panel.ownerName || panel.ownerId === null, 'ownerName resolved or unsettled');
  assert(typeof panel.gold === 'number', 'gold field present');
  assert(session.commandTypes().includes('농업개발'), 'commandTypes from ui_map');
  const domesticTypes = session.domesticCommandTypes();
  assert(domesticTypes.length >= 13, `domestic menu count=${domesticTypes.length}`);
  assert(domesticTypes.includes('농업개발'), 'domestic includes 농업개발');
  assert(domesticTypes.includes('무장보내기'), 'domestic includes 무장보내기');
  assert(domesticTypes.includes('물자보내기'), 'domestic includes 물자보내기');
  assert(domesticTypes.includes('탐색'), 'domestic includes 탐색');
  assert(session.isCityOwnedByPlayer(home!), 'home owned by player');
  assert(session.isSelectedCityOwnedByPlayer(), 'selected owned');
  assert(!session.isCityOwnedByPlayer('W1-001') || home === 'W1-001', 'non-home vacated unless chosen');

  session.selectCity('NOPE');
  assert(session.cityPanelView().empty, 'missing city → empty panel');
  assert(!session.isCityOwnedByPlayer('NOPE'), 'missing city not owned');

  // Filter counts
  session.setFilter({ world: WorldId.History, origin: null, job: null });
  const allW1 = session.filteredGenerals();
  assert(allW1.length === 590, `filter world1 count=${allW1.length}`);

  const origins = session.filterOptions().origins;
  assert(origins.includes('중국'), 'origin options include 중국');
  session.setFilter({ world: WorldId.History, origin: '중국', job: null });
  const china = session.filteredGenerals();
  assert(china.length > 0 && china.every((g) => g.origin === '중국'), 'origin filter');
  assert(china.length < allW1.length, 'origin filter reduces set');

  // Ownership gate: enemy / vacant city rejects addCommand
  const afterMarkers = session.cityMarkers();
  const enemyOrVacant = afterMarkers.find((m) => m.factionId !== 'f01');
  assert(!!enemyOrVacant, 'non-player city exists');
  if (enemyOrVacant) {
    assert(
      !session.addCommand({
        type: '농업개발',
        generalCode: 1,
        cityCode: enemyOrVacant.code,
      }),
      'reject domestic on non-owned city',
    );
  }
  const vacated = beforeHome.find((c) => c.code !== home);
  if (vacated) {
    assert(!session.isCityOwnedByPlayer(vacated.code), `vacated ${vacated.code} not owned`);
  }

  // Commands: duplicates allowed on owned city + officer field
  session.selectCity(home!);
  const officer = session.cityOfficers(home!)[0]?.code ?? 1;
  assert(
    session.addCommand({
      type: '농업개발',
      generalCode: officer,
      cityCode: home!,
    }),
    'draft 농업개발',
  );
  assert(
    session.addCommand({
      type: '농업개발',
      generalCode: officer,
      cityCode: home!,
    }),
    'duplicate 농업개발 allowed',
  );
  assert(
    session.addCommand({
      type: '징병',
      generalCode: officer,
      cityCode: home!,
    }),
    'draft 징병 with officer',
  );
  assert(session.plannedDomesticForCity(home!).length === 3, 'domestic queue length 3');
  assert(
    session.plannedCommands().every((c) => c.generalCode === officer),
    'officer attached to drafts',
  );

  const turn0 = session.getTurn();
  await session.endTurn();
  await session.endTurn();
  await session.endTurn();
  assert(session.getTurn() === turn0 + 3, `turn advanced by 3 (${session.getTurn()})`);
  assert(session.plannedCommands().length === 0, 'drafts cleared after turn');

  if (failed > 0) {
    console.error(`UI tests failed: ${failed}`);
    process.exit(1);
  }
  console.log('UI tests passed.');
}

main();
