# assets_manifest 도입 보고

- 결정: 메인지도 단계가 아니라 **지금** 메타 JSON 도입
- 파일: `assets/resources/data/assets_manifest.json`
- 로더: `assets/scripts/data/AssetsManifest.ts`
- 현재 항목은 `status: placeholder` (실 바이너리 미배치)
- 코드에서는 경로 문자열 대신 **asset id**만 참조한다

## id 목록 (초기)

| id | 종류 |
|---|---|
| ui.world_select.bg | image |
| ui.world_select.btn | image |
| map.world1.overview | image |
| battle.hex.tile | image |
| bgm.world_select | audio |
| sfx.ui.click | audio |
| bgm.battle | audio |
