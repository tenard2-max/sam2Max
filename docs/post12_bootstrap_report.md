# 후속 작업 보고: world2 보강 + Cocos 부트스트랩

## 완료
1. `scenario_world2_default.json`에 `W2-013`(무장 591), `W2-033`(무장 621) assignment 추가
2. `python tools/validate_data.py` → **ERRORS 0 / WARNINGS 0**
3. `GameBootstrap` + `CocosJsonReader` + `scenarios_index.json` + `Map.scene`
4. 에디터/APK 절차: [docs/cocos_editor_apk_guide.md](cocos_editor_apk_guide.md)

## 흐름
WorldSelect → `worldSelected` → 시나리오 로드 → `GameSession` → Map 씬
