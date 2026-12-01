# 완료 보고: 9단계 세이브/로드

## 완료 단계
- `SaveSchema` / `SaveManager` / `MemorySaveStorage`
- `save_config.json` (version, 슬롯명, 오류 문구)
- `TurnEngine.endTurn` 자동 저장 연동

## 변경 파일
- `assets/resources/data/save_config.json`
- `assets/scripts/save/SaveSchema.ts`
- `assets/scripts/save/SaveManager.ts`
- `assets/scripts/engine/TurnEngine.ts`
- `tests/run_save_tests.ts`
- `package.json`
- `docs/step09_completion_report.md`

## 동작 요약
- 저장: 런타임 세력/도시/무장 상태만 JSON 직렬화 (카탈로그는 저장하지 않음)
- 로드: version 불일치 거부, 손상 시 `autosave_backup`으로 복구
- 턴 종료 시 autosave 1회 (이전 autosave → backup 회전)

## 테스트 결과
- 저장↔로드 스냅샷 동일
- 버전 불일치 거부
- 손상 데이터 → 백업 복구
- 턴 진행 후 자동 저장

## 남은 확인 필요 항목
- Cocos 실제 파일 시스템 어댑터(`localStorage`/`jsb.fileUtils`)는 에디터 연동 시 추가
- 수동 슬롯(슬롯1~3) UI는 메인지도 단계

## 다음 단계
- 10단계: 메인 지도·도시·무장 UI
