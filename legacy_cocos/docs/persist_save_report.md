# 영속 세이브 보고

## 완료
- `LocalStorageSaveStorage` + `createPersistentSaveStorage`
- `save_config.json`: `keyPrefix`, `preferContinueAutosave`
- `GameBootstrap`이 영속 세이브 사용, 가능하면 autosave 이어하기
- 테스트: `tests/run_persist_save_tests.ts`

## 동작
1. 턴 종료 → autosave를 `localStorage[sam2ex.save.autosave]`에 저장
2. 이전 autosave는 `autosave_backup`으로 회전
3. 세계 재선택 시 같은 world autosave가 있으면 시나리오 대신 로드
