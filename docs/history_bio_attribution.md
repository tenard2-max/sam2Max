# 세계 1(역사) 인물 사실 정보 출처 (Sam2Ex)

`assets/resources/data/generals_history_bio.json`에 들어간 외부 인물 정보의 출처·라이선스·한계를 기록한다.
원본 `generals_all_3000.json`은 수정하지 않았고, 인물 정보는 별도 파일로 `무장코드`에 연결한다.

## 범위

- 세계 1(역사) 중 `국적 = 중국`인 무장 197명이 대상이다.
- 가져오는 필드: `한자명`, `생년`, `몰년`, `출처`, `출처ID`, `매칭`.
- **능력치·기술·초상·전기 원문은 가져오지 않는다.** 우리 7능력치 체계와 맞지 않고 저작권 위험도 가장 크다.
- 세계 2·3·4와 세계 1의 비중국 무장(한국, 일본, 로마 등)은 이번 범위가 아니다.

## 출처

| 출처 | 파일 | 라이선스 | 사용한 정보 |
|---|---|---|---|
| [CtxPilot/Late-Eastern-Han-Dynasty](https://github.com/CtxPilot/Late-Eastern-Han-Dynasty) | `server/src/data/officers.json` | MIT (Copyright (c) 2026 CtxPilot) | 이름(간체), 생년, 몰년 |
| PyPI `hanja` 0.15.1 | `table.yml` (한자→한글 독음 표) | MIT (PyPI 메타데이터 표기) | 독음 변환용 도구 데이터. 결과 JSON에는 포함되지 않음 |
| `opencc-python-reimplemented` | 라이브러리 | MIT | 간체→번체 변환 도구. 결과 JSON에는 포함되지 않음 |

CtxPilot 저장소 `CREDITS.md`에 따르면 인물 생평은 『삼국지』 등 공개 도메인 사료를 참고한 것이다.
원본 입력 스냅샷과 MIT 전문은 `tools/tmp_assets/history_bio/`에 보관한다(`ctxpilot_officers.json`, `ctxpilot_LICENSE.txt`).

### MIT 고지 (재배포 시 유지)

```
MIT License
Copyright (c) 2026 CtxPilot
Permission is hereby granted, free of charge, to any person obtaining a copy of this software
and associated documentation files (the "Software"), to deal in the Software without restriction ...
The above copyright notice and this permission notice shall be included in all copies or
substantial portions of the Software.
```

전문은 `tools/tmp_assets/history_bio/ctxpilot_LICENSE.txt` 참조.

## 생성 방법

```
pip install opencc-python-reimplemented
python tools/build_history_bio.py          # 개발요건서/generals_history_bio.json 생성
python tools/copy_data_to_assets.py        # assets/resources/data/ 로 복사
npx tsx tests/run_history_bio_tests.ts     # 무결성 검증
```

매칭은 이름 일치 기반이다: 외부 간체 이름 → 번체 → 한글 독음(두음법칙) → 우리 `이름`과 비교하고,
후보가 정확히 1명일 때만 채택한다. 사람이 확인한 예외는 `tools/tmp_assets/history_bio/manual_overrides.json`에 둔다.

## 현재 결과 (2026-12-01)

- 대상 197명 중 96명에 생몰년과 한자명을 연결했다(수동 지정 3명 포함).
- 미매칭 92명은 대부분 초한·당·송·명·청 등 후한 말~삼국 시대 밖 인물이라 외부 데이터에 없다.
- 모호해서 제외한 이름: 서성, 손강, 손소, 장수, 장제, 주태 (동음이인 후보가 여러 명이거나 외부 중복 항목의 생몰년이 서로 다름).
- 동음이인 오매칭이 확인되어 수동 제외한 이름: 유방, 장량, 왕릉 (초한 인물이 위·황건 인물과 독음이 같음).

## 알려진 한계

- 이름 일치만으로 같은 인물임을 보장할 수 없다. 표시용 참고 정보로만 쓰고 게임 규칙에는 쓰지 않는다.
- CtxPilot 일부 생몰년은 추정치(예: 180-250처럼 끊어진 값)이고 허구 인물(주창 등)도 섞여 있다. 정확한 학술 자료가 아니다.
- 한자명은 간체를 OpenCC로 변환한 번체이므로 이체자 표기가 다를 수 있다.

## 초상 (공개 도메인 繡像 가공본)

`assets/resources/textures/portraits/portrait_<무장코드>.png` 34장.

| 출처 | 라이선스 | 내용 |
|---|---|---|
| [jeiel85/eiketsuden-reloaded](https://github.com/jeiel85/eiketsuden-reloaded) `data/base/gfx/portraits/` | 매체는 각 원본의 라이선스(CREDITS.md), 이 초상들의 원본은 공개 도메인 | 가공(머리·어깨 크롭, 레벨 보정, 잉크 톤, 테두리) |
| 『增像全圖三國演義』 繡像 쪽 (Wikimedia Commons, PD-old; CADAL 07015122 스캔) | 공개 도메인 | 대부분의 초상 원본 |
| 『三才圖會』 漢昭烈帝像 (1609, 일본 국회도서관 소장본) | 공개 도메인 | 유비 |
| 明人畫張飛像軸 (북경 고궁박물원) | 공개 도메인 | 장비 |

- 원본 프로젝트가 '책에 그림이 없어 다른 사람 그림을 대신 쓴 것(stand_in)'으로 표시한 초상은 가져오지 않았다
  (주창, 이엄, 진식, 왕평, 능통, 우금, 이전, 악진, 정욱 등 9명). 틀린 인물의 얼굴이 붙는 것을 막기 위해서다.
- 원본 크레딧 전문은 `tools/tmp_assets/portraits_src/CREDITS.md`, 매핑표는 `portraits.toml`에 보관한다.
- 갱신: `python tools/fetch_open_portraits.py` → `python tools/import_open_portraits.py`
  (Cocos 에디터가 새 PNG의 `.meta`를 만들도록 에디터를 한 번 열어야 한다).

## 무장 상세 카드 레이아웃 (오픈소스 화면 구성 참고)

내정 화면에서 선택된 장수를 한 번 더 누르면 `OfficerDetailCard` 가 도시 현황 본문 자리에 열린다
(닫기: 카드 우상단 ×, 같은 장수 재클릭, [맵으로]).

- 배치·색은 [jeiel85/eiketsuden-reloaded](https://github.com/jeiel85/eiketsuden-reloaded) 의
  `officers.rs`(장수 상세), `window.rs`(창·3중 테두리), `art.rs`(초상 카드), `theme.rs`(색상표), `bars.rs`(게이지)를 보고
  **수치와 색만** 옮겼다. 원본 코드는 GPL-3.0 이므로 복사하지 않았고, 구현은 Cocos 용으로 새로 작성했다.
- 옮긴 값: 초상 카드 96×120 @(8,8), 이름 y+124, 한자 줄 y+158, 정보 열 x+108 폭 150, 능력치 줄 간격 14,
  막대 높이 5(좌우 28 안쪽), 창 그라데이션 `0x131c4a→0x0a1033`, 테두리 `0x03061a/0xe6ecff/0x8d9bd8/0x0a1140`,
  초상 안쪽 `0x2a3668→0x10163a`, 막대 색(50%/25% 기준 초록·노랑·빨강). 좌표 정의: `OfficerDetailLayout.ts`.
- 원본과 달라진 점: 화면 확대율 1.3(글자 최소 15px 확보), 막대 최대치 999, HP/MP/직업 레벨 블록 대신
  직업·출신·나이 머리 줄과 7능력치 줄, 초상 없음 폴백은 원본의 `_unknown.png`(`portrait.unknown`)와 실루엣.
- 초상은 대체 인물이면 `초상원`의 그림을 쓰고, 카드에 `[대체]` 안내 줄을 항상 표시한다.

## 대체 정보 (generals_bio_substitutes.json)

연결되지 않은 무장 2,904명(세계 1~4 전체)이 **능력치 벡터가 가장 비슷한 연결 인물**의 한자명·생몰년·초상을 빌려 쓴다.
**실제 그 인물의 정보가 아니므로** 화면에는 항상 `[대체]` 표시가 붙는다.

- 거리 = 7능력치(0~999를 0~1로 정규화) 유클리드 거리 + 지역 불일치 가산(10) + 성별 불일치 가산(0.5).
  지역 가산이 커서 '같은 지역을 먼저, 없으면 전체' 효과를 낸다. 지역은 `국적`, `대륙`, `출처`, `소속` 순으로 있는 값을 쓴다.
- 한 인물이 대표하는 인원 상한(cap)을 두고, 모든 (무장, 기준 인물) 쌍을 거리순으로 훑는 결정적 탐욕 배정을 한다.
- 초상은 대체원에게 실제 초상이 있으면 그것을, 없으면 초상이 있는 기본 인물 중 가장 가까운 인물(별도 상한)의 것을 쓴다.
- 생성: `python tools/build_substitute_bio.py` → `python tools/copy_data_to_assets.py`
- 알려진 한계: 세계 2·3·4 무장에게도 역사 인물의 한자명·생몰년이 붙는다(사용자 결정). 학습자가 오해하지 않도록
  화면의 `[대체]` 표시를 반드시 유지해야 한다.

## 라이선스 방침 (교육용)

- 현재는 공개 도메인/CC0/MIT 출처만 사용한다.
- 교육용 프로젝트이므로 CC BY-SA 등 상호 공유 조건 자료를 추가할 가능성은 열어 둔다. 추가할 때는 이 문서의
  출처 표에 라이선스와 공유 조건을 기록하고, 해당 데이터가 섞인 JSON이 같은 조건을 따르는지 먼저 확인한다.
- KOEI·남코 등 상용 게임에서 나온 데이터는 사용하지 않는다.
