# generals_batch04 병합 보고

- 입력: `generals_batch04.json` (무장코드 291~390, 100명)
- 실행: `python tools/merge_generals.py` → `generals_all_3000.json` **3000명 / 30 batches**
- 검증: `python tools/validate_data.py` → **ERRORS: 0**
- 동기화: `python tools/copy_data_to_assets.py`
- 테스트: `npm test` 통과 (세계1 무장 590 포함)
