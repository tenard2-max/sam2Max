/**
 * Headless handler/feature tests for Sam2Ex 2026-11-16.
 * Lives outside the project tree; does not modify source.
 */
import { WorldId } from '../../../../sam2ex_1116/assets/scripts/core/WorldId';
import { EventBus, GameEvents } from '../../../../sam2ex_1116/assets/scripts/core/EventBus';
import { evaluateUnifyEnd, isUnified } from '../../../../sam2ex_1116/assets/scripts/engine/Victory';
import { WorldSelectLogic } from '../../../../sam2ex_1116/assets/scripts/ui/WorldSelectLogic';
import { loadWorldCatalog, resetWorldCatalogCache } from '../../../../sam2ex_1116/assets/scripts/data/WorldCatalog';
import { loadUiStrings, resetUiStringsCache } from '../../../../sam2ex_1116/assets/scripts/data/UiStrings';
import { loadBalance, resetBalanceCache } from '../../../../sam2ex_1116/assets/scripts/data/BalanceConfig';
import { DataLoader, resetDataCaches } from '../../../../sam2ex_1116/assets/scripts/data/DataLoader';
import { ScenarioLoader } from '../../../../sam2ex_1116/assets/scripts/engine/ScenarioLoader';
import { TurnEngine } from '../../../../sam2ex_1116/assets/scripts/engine/TurnEngine';
import { Recruit } from '../../../../sam2ex_1116/assets/scripts/engine/Recruit';
import { MemorySaveStorage, SaveManager } from '../../../../sam2ex_1116/assets/scripts/save/SaveManager';
import { GameSession } from '../../../../sam2ex_1116/assets/scripts/ui/map/GameSession';
import { resetMapUiConfigCache } from '../../../../sam2ex_1116/assets/scripts/ui/map/MapConfig';
import { installNodeJsonReader } from '../../../../sam2ex_1116/tests/nodeJsonReader';
import { existsSync } from 'fs';
import { resolve } from 'path';

let failed = 0;
function assert(cond: boolean, msg: string): void {
  if (!cond) {
    failed += 1;
    console.error(`FAIL: ${msg}`);
  } else {
    console.log(`PASS: ${msg}`);
  }
}

async function main(): Promise<void> {
  installNodeJsonReader();
  resetDataCaches();
  resetBalanceCache();
  resetUiStringsCache();
  resetMapUiConfigCache();
  resetWorldCatalogCache();

  const worlds = await loadWorldCatalog();
  const logic = new WorldSelectLogic();
  logic.setWorldDefs(worlds);
  const buttons = logic.listButtons();
  assert(buttons.length === 3, `playable world buttons=${buttons.length}`);
  assert(
    buttons.map((b) => b.world).join(',') === '1,2,3',
    `world button ids=${buttons.map((b) => b.world)}`,
  );
  assert(!logic.includesModernWorld(), '현세 button hidden');
  logic.selectWorld(WorldId.Modern);
  assert(logic.getSelectedWorld() === null, '현세 select rejected');

  let emitted: number | null = null;
  EventBus.on(GameEvents.WorldSelected, (w) => {
    emitted = w as number;
  });
  logic.selectWorld(WorldId.Myth);
  assert(logic.getSelectedWorld() === WorldId.Myth, '신화 선택 저장');
  assert(emitted === WorldId.Myth, 'WorldSelected event fired (GameBootstrap would load Map)');

  const strings = await loadUiStrings();
  assert(!!strings.worldSelect.help.includes('확정'), 'help mentions 확정 (no separate confirm button in scene)');
  assert(!!strings.map.foreignStub.diplomacyTitle, 'diplomacy stub title');
  assert(strings.map.foreignStub.recruitBody.includes('내정'), 'recruit stub points to domestic 등용');
  assert(strings.map.endTurn === '진행', 'end turn label 진행');

  const data = new DataLoader();
  await data.loadAll();
  const scenario = new ScenarioLoader();
  const loaded = await scenario.load('scenarios/scenario_world2_default.json', data, 11);
  assert(loaded.state !== null, 'world2 scenario load');
  if (!loaded.state) process.exit(1);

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
  const home = session.assignRandomStartingCity(11);
  assert(!!home && home.startsWith('W2-'), `world2 home=${home}`);
  session.setPlayerFaction(session.getPlayerFaction());

  // 임면 path: only owned city
  session.selectCity(home!);
  assert(session.isSelectedCityOwnedByPlayer(), '임면 가능: 아군 선택');
  const foreign = [...loaded.state.cities.values()].find(
    (c) => c.factionId && c.factionId !== session.getPlayerFaction(),
  );
  assert(!!foreign, '외국 도시 존재');
  session.selectCity(foreign!.code);
  assert(!session.isSelectedCityOwnedByPlayer(), '타 세력 선택: 임면 불가');

  // 계략/출진 queue from home (onForeignCityAction march)
  const officers = session.cityOfficers(home!);
  assert(officers.length >= 1, `home officers=${officers.length}`);
  const queued = session.addCommand({
    type: '출진',
    cityCode: home!,
    generalCode: officers[0].code,
    target: foreign!.code,
  });
  assert(queued, '계략 전행: 출진 명령 대기열 등록');
  assert(session.plannedCommands().some((c) => c.type === '출진'), 'pending has 출진');

  // 내정 5종
  assert(
    session.domesticCommandTypes().join(',') === '농업개발,상업개발,방어강화,징병,등용',
    '내정 버튼 5종',
  );

  // 등용: 타 세력 거부 (핸들러/엔진)
  const otherFactionGen = [...loaded.state.generals.values()].find(
    (g) => g.factionId && g.factionId !== session.getPlayerFaction(),
  );
  assert(!!otherFactionGen, '타 세력 무장 존재');
  const recruitOther = Recruit.apply(
    loaded.state,
    {
      type: '등용',
      factionId: session.getPlayerFaction(),
      cityCode: home!,
      generalCode: officers[0].code,
      target: String(otherFactionGen!.code),
    },
    balance,
    loaded.state.rng,
    new Set(),
  );
  assert(recruitOther.ok === false, `타 세력 등용 거부: ${recruitOther.message}`);

  // 기본 victory.mode=none → 통일해도 진행
  const rules = await engine.ensureRules();
  assert(rules.victory.mode === 'none', 'shipped victory.mode=none');
  assert(rules.settle.applyInjuryRecovery === true, '부상 회복 켜짐');
  for (const city of loaded.state.cities.values()) {
    if (city.factionId) city.factionId = session.getPlayerFaction();
  }
  assert(isUnified(loaded.state), 'isUnified true after assigning all cities');
  const noneLog = await engine.runTurn(loaded.state, {});
  assert(noneLog.endResult === '진행', `default mode none stays 진행 (got ${noneLog.endResult})`);

  // unify evaluation helper
  assert(evaluateUnifyEnd(loaded.state, session.getPlayerFaction()) === '승리', 'helper 승리 when unified');

  const root = resolve('/workspace/vmtest/sam2ex_1116');
  assert(!existsSync(resolve(root, 'assets/resources/data/skills.json')), 'no runtime skills.json');
  assert(!existsSync(resolve(root, 'assets/resources/data/formations.json')), 'no runtime formations.json');
  assert(!existsSync(resolve(root, 'assets/resources/data/items.json')), 'no runtime items.json');
  assert(!existsSync(resolve(root, 'build')), 'no web/native build output');

  if (failed > 0) {
    console.error(`Handler tests failed: ${failed}`);
    process.exit(1);
  }
  console.log(`Handler tests passed (${failed} failed).`);
}

main();
