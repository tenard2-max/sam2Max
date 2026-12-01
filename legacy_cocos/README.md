# 삼국지2EX (Sam2Ex)

Cocos Creator 3.x (TypeScript) 기반 턴제 전략. Android 가로 모드(1280×720) 목표.

## 문서 우선순위

1. `sam2_master_dev_instructions.md`
2. `sam2_battle_spec.md`
3. `sam2_implementation_guide.md`
4. `sam2_dev_requirements.md`

## 데이터·문서 규칙

- 게임 수치·목록·문구·시나리오는 **JSON만** (`assets/resources/data/`). 코드에 하드코딩하지 않는다.
- 진행·결정·보고는 **MD** (`docs/`). 정책: [docs/data_management_policy.md](docs/data_management_policy.md)

## 도구

```bash
python tools/merge_generals.py
python tools/validate_data.py
python tools/copy_data_to_assets.py
npm run typecheck
npm test
```

- `generals_batch*.json` → `generals_all_3000.json` 병합
- 무장/도시/시나리오 무결성 검증 (`validate_data`는 루트 → `개발요건서/` → `assets/resources/data/` 순으로 파일을 찾음)
- `copy_data`는 루트/`개발요건서` 원본만 `assets/resources/data/`로 복사(원본 없으면 실패)
- `npm run typecheck`: Creator/`temp/` 없이 엔진·테스트 TS 검사 (`tsconfig.typecheck.json`, `typescript` devDependency). Cocos UI 씬 스크립트는 에디터 `tsconfig.json` 경로.
- 단위 테스트 + 세계1~3 통합 테스트 (Cocos 에디터 불필요)
- 통합만: `npx tsx tests/integration/run_integration_tests.ts`

데이터 위치: 원본은 `개발요건서/`(세계 1–3 기본 시나리오·통합 JSON), 런타임은 `assets/resources/data/`(+ `scenarios/`). 루트에 동일 파일이 있으면 검증·복사가 루트를 우선한다.

## Cocos Creator에서 열기

상세: [docs/cocos_editor_apk_guide.md](docs/cocos_editor_apk_guide.md)

1. Cocos Creator 3.8.x로 이 폴더를 연다.
2. 시작 씬: `WorldSelect` → 세계 선택 후 `Map`으로 전환 (`GameBootstrap`).
3. JSON은 `assets/resources/data/`에서 로드한다.

웹/안드로이드 빌드(`npm run build:web` / `build:android`)는 **PowerShell 전용**이다. Linux 박스에서는 Cocos Creator 미리보기·공식 웹/APK 빌드를 실행할 수 없고, `npm test` / `npm run typecheck` / `validate-data`만 헤드리스로 가능하다(Windows + Creator 3.8.x 필요).

## UI·씬 구조

- `WorldSelect.scene` / `Map.scene`은 **빈 셸**(에디터 cc.Button 0개). 모든 버튼·패널은 `WorldSelectScene` / `MapScene` / StrategyHud가 **런타임 생성**.
- 세계 선택: 세계 클릭=하이라이트 → **[확정]**으로 새 게임, **[이어하기]**로 오토세이브 복귀.
- 맵: **[저장]** 수동 오토세이브, 턴 종료 시 출진 **전투 결과 패널**(AutoBattle, 전술 조작 UI 없음), `victory.mode=unify` 시 **승리/패배** 패널.
- 진형·스킬·아이템·상점: 요건서만 존재, **런타임 미구현**(슬롯 예약). 허위 메뉴 없음.
- `MapScene`의 `@property` CityPanel/CommandPanel/GeneralList는 레거시·항상 null — 실제 UI는 런타임 HUD/내정.

## 알려진 데이터 이슈

- 무장 통합본 **3000명** 검증 통과 (세계 590/100/2210/100).
- `scenario_world2_default.json`의 `W2-013`/`W2-033` 배정 누락은 **해결됨**(아르고스·발할라 배정 존재).
