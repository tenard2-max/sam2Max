# 완료 보고: 0단계 + 1단계

## 완료 단계
- 0단계: 무장 배치 병합, 데이터 검증 스크립트
- 1단계: Cocos Creator TypeScript 프로젝트 골격, 세계 선택 로직/씬

## 변경 파일
- `tools/merge_generals.py`
- `tools/validate_data.py`
- `tools/copy_data_to_assets.py`
- `generals_all_3000.json` (생성, 2900명)
- `package.json`, `tsconfig.json`, `.gitignore`, `README.md`
- `settings/v2/packages/project.json`
- `assets/resources/data/balance.json`
- `assets/resources/data/generals_all_3000.json`
- `assets/resources/data/cities_all.json`
- `assets/resources/data/scenarios/*.json`
- `assets/scripts/core/EventBus.ts`
- `assets/scripts/core/WorldId.ts`
- `assets/scripts/data/fieldMap.ts`
- `assets/scripts/data/types.ts`
- `assets/scripts/ui/WorldSelectLogic.ts`
- `assets/scripts/ui/WorldSelectScene.ts`
- `assets/scenes/WorldSelect.scene`
- `tests/run_smoke.ts`

## 테스트 결과
- `python tools/merge_generals.py`: 29개 batch → 2900명 통합본 생성
- `python tools/validate_data.py`: **exit 1** (데이터 누락 ERROR 3건, 아래 참고). 도시·시나리오 핵심 무결성은 통과
- `npm test`: 스모크 테스트 전부 통과 (세계 1·2·3만 노출, 세계 4 숨김, EventBus 동작)

## 남은 확인 필요 항목
1. **`generals_batch04` 부재** → 무장코드 291~390 누락. 세계1 490/590. 원본 데이터 추가 후 merge 재실행 필요
2. `scenario_world2_default.json`의 `W2-013`, `W2-033` assignment 누락 (WARNING)
3. Cocos Creator 에디터에서 `WorldSelect.scene` 미리보기 실기기 확인 (로컬 에디터 필요)
4. 회복 보정 1.0배 / 세계4 제외 / 외교 메뉴만 — 기본값 유지
