# 완료 보고: 3단계(+4단계 시나리오 로드)

## 완료 단계
- 3단계: `Faction` / `CityState` / `GeneralState` / `GameState` / `SeededRng`
- 4단계: `ScenarioLoader` (세계1 기본 시나리오 → GameState)

## 변경 파일
- `assets/resources/data/balance.json` (`gameState` 초기값 섹션 추가)
- `assets/scripts/core/Faction.ts`
- `assets/scripts/core/CityState.ts`
- `assets/scripts/core/GeneralState.ts`
- `assets/scripts/core/GameState.ts`
- `assets/scripts/core/SeededRng.ts`
- `assets/scripts/data/BalanceConfig.ts`
- `assets/scripts/engine/ScenarioLoader.ts`
- `tests/run_gamestate_tests.ts`
- `package.json`
- `docs/step03_completion_report.md`

## 테스트 결과
- `npm test`에 GameState 테스트 포함
- world1_default: 세력 4, 배정 도시 11, 배정 무장 18, 군주 1/2/3/10 배치
- 동일 시드 → 동일 `snapshotKey`
- 무장 중복 배치 없음, 미배정 무장은 자유 등용 풀

## 남은 확인 필요 항목
- 초기 금/식량/병력/충성/민심 수치는 `balance.gameState` 추정값 → 플레이 후 조정
- 자유 등용 풀 자동 배치 규칙 [TBD] — 현재는 미배치 유지
- world2 시나리오 W2-013/W2-033 assignment WARNING (데이터)

## 다음 단계
- 5단계: 턴 엔진 골격
