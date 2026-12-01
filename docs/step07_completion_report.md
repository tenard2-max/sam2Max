# 완료 보고: 7단계 등용·충성도

## 완료 단계
- 7단계: `Recruit` / `Loyalty` + `TurnEngine` 연결

## 변경 파일
- `assets/resources/data/balance.json` (`recruit` 확장)
- `assets/scripts/data/BalanceConfig.ts`
- `assets/scripts/engine/Recruit.ts`
- `assets/scripts/engine/Loyalty.ts`
- `assets/scripts/engine/TurnEngine.ts`
- `tests/run_recruit_tests.ts`
- `package.json`
- `docs/step07_completion_report.md`

## 규칙 요약
- 등용 성공률 = clamp(매력/999×recruitWeight + 민심/100×moraleWeight − 충성/100×loyaltyWeight, 0, 1)
- 대상: **자유 등용 풀만** (소속 세력 있으면 실패) — 지시서 예외 조항
- 세력당 턴 1회 등용
- 실패 시 대상 충성도 +failLoyaltyGain
- 정산 시 소속 무장 충성도 = 민심보정 + 봉록보정 − 패전보정

## 테스트 결과
- 확률 0~1, 동일 시드 재현, 소속 무장 거부, 턴당 1회 제한, 충성도 갱신

## 남은 확인 필요 항목
- 타 세력 무장 설득(빼오기)은 현재 미구현 — 필요 시 별도 명령/규칙 JSON으로 확장
- 패전 보정은 8단계 전투에서 `markDefeat` 연동

## 다음 단계
- 8단계: 육각 세부전투 + 맵 교전 진입점
