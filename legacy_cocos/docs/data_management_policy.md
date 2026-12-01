# 삼2 데이터·문서 관리 정책

## 원칙 [확정: 사용자 지시]

1. **게임 자료와 데이터는 JSON으로만 관리한다.**
2. **실행 파일이나 코드 안에 게임 수치·목록·문구·시나리오를 넣지 않는다.**
3. **개발 진행·결정·완료 보고는 MD 문서로 남긴다.**
4. **추가 확인이 필요하면 질문을 남기고, 답변 후 JSON/MD를 갱신한다.**

## 허용 / 금지

| 구분 | 위치 | 예시 |
|---|---|---|
| 허용 | `assets/resources/data/**/*.json` | 무장, 도시, 시나리오, balance, 세계 정의, UI 문구, 에셋 메타 |
| 허용 | `docs/**/*.md`, 루트 `*.md` | 요건, 사양, 완료 보고, 정책, 결정 로그 |
| 허용 | `assets/scripts/**/*.ts` | 규칙 **로직**만 (계수·목록·문구 하드코딩 금지) |
| 금지 | TypeScript/씬에 상수 테이블 | `force: 780`, `"낙양"`, 병종 계수 배열 등 |
| 금지 | 빌드 산출물에만 존재하는 데이터 | APK 전용 바이너리 DB |

## 데이터 경로

```
assets/resources/data/
  balance.json            # 경제·전투·등용 계수, 기본값
  worlds.json             # 세계 id, 이름, playable 여부
  world_rules.json        # 무장 세계 판정 우선순위
  ui_strings.json         # UI 표시 문구 (단일 파일) [확정]
  assets_manifest.json    # 이미지·사운드 메타 [확정: 지금 도입]
  generals_all_3000.json
  generals_history_bio.json  # 세계 1 인물 사실 정보(선택). 출처: docs/history_bio_attribution.md
  generals_bio_substitutes.json  # 연결 안 된 무장의 대체 인물 매핑(선택, 화면에 [대체] 표시 필수)
  cities_all.json
  scenarios/*.json
```

원본 배치 JSON(`generals_batch*.json` 등)은 루트에 두고, `tools/merge_generals.py` / `tools/copy_data_to_assets.py`로 통합·복사한다. **원본 내용 수정은 검증 보고 후에만** 한다.

세계 1–3 기본 시나리오(`scenario_world*_default.json`)와 통합본(`generals_all_3000.json`, `cities_all.json`)의 **작성 원본은 `개발요건서/`**, 런타임 사본은 `assets/resources/data/`(+ `scenarios/`). `copy_data_to_assets.py`가 원본→assets로 복사한다. 루트에 같은 이름이 있으면 검증·복사가 루트를 우선한다.

## 코드 규칙

- 한국어 JSON 필드명 → 영문 모델 변환은 `normalize` / `fieldMap`에서만 수행한다.
- 계수는 반드시 `balance.json`에서 읽는다.
- UI 문구는 `ui_strings.json`만 사용한다. 화면별 JSON으로 나누지 않는다.
- 이미지·사운드는 바이너리 파일을 두고, 코드에서는 `assets_manifest.json`의 **id**만 참조한다.
- JSON 로드 실패 시 앱을 강제 종료하지 않고, 오류 메시지와 빈 데이터로 복구 가능하게 한다.

## 바이너리 에셋 (이미지·사운드)

- 메타: `assets/resources/data/assets_manifest.json`
- 실파일: `assets/resources/` 아래 `textures/`, `audio/` (manifest의 `path`)
- `status`: `ready` | `placeholder` | `missing`
- 실파일이 아직 없으면 `placeholder`로 두고 id 체계만 유지한다.

## 확정된 결정

상세: [docs/decisions_log.md](decisions_log.md)

- UI 문구: `ui_strings.json` 한 파일
- 에셋 메타: 지금 도입
- batch04: 제공·병합 완료
