# 완료 보고: 6단계 내정·경제

## 완료 단계
- 6단계: `Domestic` / `Economy` + `TurnEngine` 연결
- v1.2 패치의 `combatBonus` 블록을 `balance.json`에 선등록 (전투 단계에서 사용)

## 변경 파일
- `assets/resources/data/balance.json` (`domestic`, `combatBonus`)
- `assets/resources/data/turn_rules.json` (세금·식량·민심 정산 ON)
- `assets/scripts/data/BalanceConfig.ts`
- `assets/scripts/engine/Domestic.ts`
- `assets/scripts/engine/Economy.ts`
- `assets/scripts/engine/TurnEngine.ts`
- `tests/run_domestic_tests.ts`
- `package.json`
- `docs/step06_completion_report.md`

## 공식 (balance.economy)
- 농업: `floor(지력 × 정치 × farmCoef)` → 식량
- 상업: `floor(정치 × 지력 × tradeCoef)` → 상업 (0~999)
- 방어: `floor(과학 × 지력 × defenseCoef)` → 방어 (0~999)
- 징병: 인구 `−amount×conscriptRatio`, 병력 `+amount`
- 세금: `floor(상업 × 인구 × taxCoef)`
- 식량 소비: `인구 × foodPerCapita` (부족 시 민심 감소)

## 테스트 결과
- 공식 일치, 클램프, 무장 없는 도시 실패, 정산 세금/식량, 턴 엔진 통합 통과

## 남은 확인 필요 항목
- 농업/상업 증가량이 능력치 곱이라 수치가 큼 → 플레이 후 `farmCoef`/`tradeCoef` 조정 가능
- 등용은 7단계, 부상 회복 정산은 이후

## 다음 단계
- 7단계: 등용·충성도 (`Recruit`, `Loyalty`)
