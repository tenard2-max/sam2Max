# 완료 보고: 8단계 육각 전투·맵 교전

## 완료 단계
- 육각 코어: `HexGrid`, `UnitType`, `WallRule`, `Recovery`, `BattleBoard`, `AutoBattle`
- 맵 진입: `MapEncounter` (출진 → 자동 육각전)
- `TurnEngine` 출진/정산 회복 연동

## 변경 파일
- `assets/resources/data/unit_types.json`
- `assets/resources/data/balance.json` (`battle` 확장)
- `assets/scripts/engine/hex/*`
- `assets/scripts/engine/MapEncounter.ts`
- `assets/scripts/engine/TurnEngine.ts`
- `assets/scripts/data/BalanceConfig.ts`
- `tests/run_battle_tests.ts`
- `docs/step08_completion_report.md`

## 테스트 결과
- 육각 거리 대칭
- 세계1에 마법/몬스터/정령 병종 없음
- 성벽 안쪽 공방 1.5배
- 회복 공식 일치
- 동일 시드 자동전투 재현
- 출진 명령 전투 메시지 생성

## 남은 확인 필요 항목
- 수동 전투 UI [TBD]
- 병종은 출진 시 기본 `infantry` (세계 허용 목록 내) — 병종 선택 UI는 이후
- 인접 도시만 공격 가능한 맵 거리 규칙은 메인지도 단계에서 강화
- 회복 1.0배 해석 유지 (`recoveryRate`)

## 다음 단계
- 9단계: 세이브/로드
