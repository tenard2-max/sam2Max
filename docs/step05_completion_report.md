# 완료 보고: 5단계 턴 엔진 골격

## 완료 단계
- 5단계: `Command` / `TurnEngine` (계획 → 실행 → 정산 → 턴 종료)
- 실행 순서: 내정 → 외교(무동작) → 이동 → 전투(해석 보류) — `turn_rules.json`

## 변경 파일
- `assets/resources/data/turn_rules.json`
- `assets/scripts/engine/Command.ts`
- `assets/scripts/engine/TurnEngine.ts`
- `tests/run_turn_tests.ts`
- `package.json`
- `docs/step05_completion_report.md`

## 테스트 결과
- 빈 명령 턴: `turn` +1, 결과 `진행`
- 동일 시드+동일 명령: 실행 로그·스냅샷 일치
- 부상 무장 명령: skip

## 남은 확인 필요 항목
- 승패 조건 `victory.mode=none` [TBD]
- 정산 수치 적용은 6단계(`settle.apply*=false`)
- 출진의 이동/전투 분리는 8단계에서 구체화

## 다음 단계
- 6단계: 내정·경제 (`Domestic`, `Economy`)
