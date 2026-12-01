# 삼2 구현 지시서 v1.0

- 기준 문서: sam2_dev_requirements.md (요건서 v1.0)
- 데이터 파일: generals_all_3000.json, cities_all.json, scenario_world1_default.json
- 엔진: Cocos Creator (TypeScript)
- 원칙: 한 번에 전체를 만들지 않는다. 작업 단위마다 빌드와 테스트를 통과한 뒤 다음 단계로 넘어간다.

---

## 0. 공통 규칙 (모든 작업 단위에 적용)

### 0.1 폴더 구조 [확정]
```
assets/
  scripts/
    core/        (게임 상태, 이벤트 버스)
    data/        (로더, 정규화, 타입)
    engine/      (턴, 내정, 등용, 전투)
    ui/          (화면 컴포넌트, 규칙 로직 금지)
    save/        (저장, 로드)
  resources/
    data/
      generals_all_3000.json
      cities_all.json
      scenarios/
        scenario_world1_default.json
tests/           (단위 테스트)
```

### 0.2 금지 사항 [확정]
- UI 스크립트에 규칙 계산 코드를 넣지 않는다.
- 무장·도시 수치를 코드에 하드코딩하지 않는다. 계수는 설정 파일(balance.json)로 분리한다.
- 데이터 필드 이름을 코드에서 직접 문자열로 여러 곳에 쓰지 않는다. 매핑 상수 파일에서만 정의한다.
- 콘솔 로그를 릴리즈 빌드에 남기지 않는다.

### 0.3 명명 규칙 [확정]
- 한국어 필드명(이름, 무력 등)은 데이터 원본에만 쓴다.
- 코드 내부는 영문 필드명으로 변환한다 (예: 무력 → force).
- 변환은 data/normalize.ts 한 곳에서만 한다.

### 0.4 설정 파일 balance.json [추정]
- 전투 계수, 수입 계수, 식량 소비 계수, 등용 기본 확률 등을 담는다.
- 1차 구현 시 임의 값으로 넣고, 주석에 [추정]을 표시한다.

---

## 1. 프로젝트 골격과 세계 선택 화면

### 목적
앱이 실행되고 세계 선택 화면이 뜨는 상태를 만든다.

### 수정 및 생성 파일
- assets/scripts/ui/WorldSelectScene.ts (신규)
- assets/scenes/WorldSelect.scene (신규)
- assets/scripts/core/EventBus.ts (신규)

### 인터페이스
```ts
export enum WorldId { History = 1, Myth = 2, Fantasy = 3, Modern = 4 }
```

### 요구사항
- 세계 1, 2, 3 버튼을 표시한다.
- 세계 4 버튼은 표시하지 않는다 (요건서 2.1절 [추정]).
- 버튼을 누르면 EventBus로 "worldSelected" 이벤트를 보낸다.

### 예외 처리
- 이벤트 리스너가 없을 때 조용히 무시한다.

### 테스트 기준
- 앱 실행 시 세계 선택 화면이 뜬다.
- 세계 1, 2, 3 버튼이 모두 있고 세계 4는 없다.

### 완료 조건
빌드 성공, 실기기 또는 에뮬레이터에서 화면 확인.

---

## 2. 데이터 로더와 정규화

### 목적
무장 3,000명과 도시 910개를 읽어 세계별로 필터링하고, 누락 필드를 기본값으로 채운다.

### 수정 및 생성 파일
- assets/scripts/data/types.ts (신규: General, City 원본 타입)
- assets/scripts/data/normalize.ts (신규: 필드 매핑, 기본값)
- assets/scripts/data/DataLoader.ts (신규)
- assets/scripts/data/worldRules.ts (신규: 무장 소속 세계 판정)

### 인터페이스
```ts
export interface GeneralRaw {
  이름: string; 성별: string; 무장코드: number; 나이: number;
  국적?: string; 출처?: string; 대륙?: string; 종족?: string; 직업?: string; 소속?: string;
  무력: number; 지력: number; 정치: number; 매력: number; 법술: number; 과학: number; 내공: number;
}

export interface General {
  code: number; name: string; gender: string; age: number;
  world: WorldId;
  origin: string;          // 국적 / 출처 / 대륙 중 값, 없으면 "미분류"
  race: string;            // 종족, 없으면 "인간"
  job: string;             // 직업, 없으면 "무장"
  stats: { force: number; intel: number; politics: number; charm: number; magic: number; science: number; stamina: number };
}

export interface City {
  code: string; name: string; region: string; country: string;
  population: number; grade: "대도시" | "중도시" | "소도시";
  industry: string; defense: number; commerce: number;
  world: WorldId;
}

export class DataLoader {
  loadGenerals(): Promise<General[]>;
  loadCities(): Promise<City[]>;
  getByWorld(world: WorldId): { generals: General[]; cities: City[] };
}
```

### 세계 판정 규칙 (worldRules.ts) [확정]
우선순위에 따라 무장의 세계를 정한다.
1. "소속" 필드가 있으면 세계 4 (아이돌)
2. "출처" 필드가 있으면 세계 2 (신화)
3. "대륙" 필드가 있으면 세계 3 (판타지)
4. "국적" 필드가 있으면 세계 1 (역사)
5. 위 조건에 모두 해당하지 않으면 세계 1 (기본값)

도시는 도시코드 접두사로 판정한다 (W1 → 1, W2 → 2, W3 → 3, W4 → 4).

### 기본값 (요건서 4.4절) [확정]
- 무장: origin "미분류", race "인간", job "무장", 능력치 누락은 0
- 도시: region 누락 시 country 사용, defense·commerce 누락 시 등급별 기본값 (대도시 600, 중도시 400, 소도시 250), industry 누락 시 "농업"

### 예외 처리
- JSON 파싱 실패: 오류 메시지를 반환하고 빈 배열로 처리한다. 앱을 종료하지 않는다.
- 무장코드 중복: 뒤에 나온 항목을 버리고 경고를 기록한다.
- 능력치 범위(0~999) 초과: 0~999로 잘라서 사용하고 경고를 기록한다.

### 테스트 기준
- 전체 무장 3,000명 로드, 코드 고유.
- 세계별 무장 수: 세계 1 (국적 보유 중 소속·출처·대륙 없는 항목), 세계 2 (출처 보유), 세계 3 (대륙 보유), 세계 4 (소속 보유 = 100명).
- 도시 세계별 수: 300 / 300 / 300 / 10.
- 아이돌 100명(무장코드 791~890)이 세계 1~3 목록에 없다.

### 완료 조건
단위 테스트 전부 통과.

---

## 3. 게임 데이터 모델

### 목적
세력, 도시 상태, 무장 상태의 런타임 모델을 만든다.

### 수정 및 생성 파일
- assets/scripts/core/GameState.ts (신규)
- assets/scripts/core/Faction.ts, CityState.ts, GeneralState.ts (신규)

### 인터페이스
```ts
export interface GeneralState {
  code: number; factionId: string | null; cityCode: string | null;
  loyalty: number;        // 0~100
  hp: number;             // 최대치는 stats.stamina 기반
  status: "대기" | "출진" | "부상" | "이탈";
}
export interface CityState {
  code: string; factionId: string | null;
  population: number; morale: number;      // 민심 0~100
  defense: number; commerce: number;
  garrison: number[];                      // 주둔 무장 코드
  troops: number; food: number;
}
export interface Faction {
  id: string; name: string; leaderCode: number;
  cities: string[]; gold: number; food: number; troopsTotal: number;
}
export class GameState {
  turn: number;
  factions: Map<string, Faction>;
  cities: Map<string, CityState>;
  generals: Map<number, GeneralState>;
  rngSeed: number;
}
```

### 예외 처리
- 존재하지 않는 도시 코드 접근 시 null을 반환하고 호출자가 처리한다.

### 테스트 기준
- 같은 시드면 같은 초기 상태를 만든다.
- 무장은 한 도시에만 있다 (중복 배치 금지).

### 완료 조건
단위 테스트 통과.

---

## 4. 시나리오 로드

### 목적
scenario_world1_default.json을 읽어 GameState를 초기화한다.

### 수정 및 생성 파일
- assets/scripts/engine/ScenarioLoader.ts (신규)
- assets/resources/data/scenarios/scenario_world1_default.json (복사)

### 인터페이스
```ts
export class ScenarioLoader {
  load(scenarioId: string, data: DataLoader): GameState;
}
```

### 요구사항
- factions, city_assignments를 읽어 GameState를 만든다.
- 시나리오에 없는 무장은 "자유 등용 풀"로 둔다 (factionId = null, cityCode = null).
- 자유 등용 풀 무장의 배치 규칙은 요건서 TBD이므로 이 단계에서는 배치하지 않는다.

### 예외 처리
- 시나리오가 참조하는 도시나 무장이 없으면 해당 항목만 건너뛰고 경고를 기록한다.
- 같은 무장을 두 도시에 배정하면 시나리오 로드를 실패로 처리하고 오류를 표시한다.

### 테스트 기준
- world1_default 로드 시 세력 4개, 도시 11개, 배정 무장 18명.
- 군주 코드 1, 2, 3, 10이 각자 소속 도시에 배치되어 있다.

### 완료 조건
테스트 통과.

---

## 5. 턴 엔진 골격 (계획, 실행, 정산, 턴 종료)

### 목적
턴 진행 순서를 만든다. 세부 규칙은 다음 단계에서 채운다.

### 수정 및 생성 파일
- assets/scripts/engine/TurnEngine.ts (신규)
- assets/scripts/engine/Command.ts (신규)

### 인터페이스
```ts
export type CommandType = "농업개발" | "상업개발" | "방어강화" | "징병" | "등용" | "출진";
export interface Command { type: CommandType; factionId: string; generalCode?: number; cityCode?: string; target?: string; }

export class TurnEngine {
  plan(state: GameState, factionId: string, commands: Command[]): void;
  execute(state: GameState): void;   // 내정 → 외교(TBD) → 이동 → 전투
  settle(state: GameState): void;    // 세금, 식량, 부상 회복, 민심
  endTurn(state: GameState): "진행" | "승리" | "패배";
}
```

### 요구사항
- 실행 순서는 내정 → 외교(메뉴만, 동작 없음) → 이동 → 전투 순서로 고정한다.
- 정산은 실행 후에 1회 수행한다.
- 턴 종료 시 turn 값을 1 증가시킨다.

### 예외 처리
- 계획된 명령의 무장이 이미 부상 또는 이탈 상태면 해당 명령을 건너뛴다.
- 명령 실행 중 오류가 나면 그 명령만 취소하고 나머지는 계속 실행한다.

### 테스트 기준
- 빈 명령으로 턴을 돌려도 turn 값이 1 증가한다.
- 같은 시드와 같은 명령이면 결과가 같다.

### 완료 조건
테스트 통과.

---

## 6. 내정 명령과 도시 운영 계산

### 목적
농업개발, 상업개발, 방어강화, 징병의 효과를 계산하고, 정산 수입과 식량 소비를 구현한다.

### 수정 및 생성 파일
- assets/scripts/engine/Domestic.ts (신규)
- assets/scripts/engine/Economy.ts (신규)
- assets/resources/data/balance.json (신규)

### 공식 (요건서 5.2, 5.3 기준) [추정]
- 농업개발 식량 증가 = 지력 × 정치 × balance.farmCoef
- 상업개발 상업 증가 = 정치 × 지력 × balance.tradeCoef
- 방어강화 방어 증가 = 과학 × 지력 × balance.defenseCoef
- 징병: 인구 감소 = 징병 수 × balance.conscriptRatio, 병력 증가 = 같은 수
- 세금 수입 = 상업 × 인구 × balance.taxCoef
- 식량 소비 = 인구 × balance.foodPerCapita

### 인구 단위 [확정: 만 명, 환산 없음]
- 도시 JSON `인구`는 **만 명** 단위다 (낙양 50 = 50만 명).
- 세금·식량·징병 공식은 인구를 명으로 환산하지 **않고** 필드 값을 그대로 곱한다.
- 예시: 상업 880, 인구 50, taxCoef 0.1 → `floor(880×50×0.1) = 4400` 금.
- 예시: 기본 징병 100 → 인구 −10 (= 실제 10만 명). `balance.json`의 `_populationUnitNote`와 동일.

### 요구사항
- 도시에 내정 가능한 무장(지력 또는 정치가 가장 높은 무장)이 있어야 명령이 성공한다.
- 명령이 성공하면 해당 도시의 값만 바뀐다.
- 식량이 0 미만으로 떨어지면 민심을 감소시킨다.

### 예외 처리
- 무장이 없는 도시에 명령을 내리면 실패 메시지를 반환한다.
- 방어·상업 값은 0~999 범위로 제한한다.

### 테스트 기준
- 각 명령의 효과 값이 공식과 일치한다.
- 수입과 식량 소비 계산이 숫자로 검증된다.

### 완료 조건
테스트 통과.

---

## 7. 등용과 충성도

### 목적
타 세력 무장을 등용하고, 턴마다 충성도를 갱신한다.

### 수정 및 생성 파일
- assets/scripts/engine/Recruit.ts (신규)
- assets/scripts/engine/Loyalty.ts (신규)

### 공식 (요건서 5.6 기준) [추정]
- 등용 성공률 = clamp(매력 / 999 × balance.recruitWeight + 도시 민심 / 100 × balance.moraleWeight − 충성도 / 100 × balance.loyaltyWeight, 0, 1)
- 충성도 변화 = 민심 보정 + 봉록 보정 − 패전 보정

### 요구사항
- 등용은 한 턴에 무장 1명을 대상으로 한다.
- 성공하면 무장의 factionId와 cityCode를 바꾼다.
- 실패하면 무장의 충성도가 소폭 증가한다.

### 예외 처리
- 자유 등용 풀 무장은 등용 대상으로 허용하되, 등용 비용 계산은 기본값으로 처리한다 [추정].
- 이미 소속 세력이 있는 무장에게 등용을 시도하면 실패 메시지를 반환한다.

### 테스트 기준
- 같은 시드에서 등용 결과가 재현된다.
- 확률 값이 0~1 범위를 벗어나지 않는다.

### 완료 조건
테스트 통과.

---

## 8. 전투 시스템

### 목적
도시 공격을 계산하고 결과를 적용한다.

### 수정 및 생성 파일
- assets/scripts/engine/Battle.ts (신규)
- assets/scripts/engine/BattleResult.ts (신규)

### 공식 (요건서 5.5 기준) [추정]
- 공격력 = Σ(출진 무장의 force) × troops × balance.attackCoef
- 수비력 = defense + Σ(수비 무장의 intel) × balance.defendCoef
- 계략 보정: 출진 무장 중 intel이 가장 높은 무장이 수비 측 intel의 일부를 깎는다 (balance.strategyCoef)
- 법술 보너스: 세계 2, 3에서만 적용. 출진 무장의 magic 최댓값 × balance.magicCoef를 공격력에 더한다.
- 과학 보너스: 세계 1, 4에서만 적용. 출진 무장의 science 최댓값 × balance.siegeCoef를 공격력에 더한다.
- 결과: 공격력 > 수비력이면 도시 점령. 병력은 수비력 비율로 손실.
- 부상: 패배 측 무장의 stamina 기반 확률로 부상 상태 전환.

### 요구사항
- 전투는 도시 단위로 발생한다.
- 승리 측이 도시의 factionId를 바꾼다.
- 부상 무장은 다음 턴 출진이 불가하다.

### 예외 처리
- 출진 무장이 없으면 전투를 시작하지 않는다.
- 수비 측에 병력이 0이면 자동 점령 처리한다.

### 테스트 기준
- 같은 시드와 같은 입력에서 결과가 재현된다.
- 세계별 보너스 분기가 맞다 (세계 1에서 법술 보너스 0, 세계 3에서 과학 보너스 0).

### 완료 조건
테스트 통과.

---

## 9. 세이브와 로드

### 목적
턴 종료 시 자동 저장하고, 로드 시 같은 상태를 복원한다.

### 수정 및 생성 파일
- assets/scripts/save/SaveManager.ts (신규)
- assets/scripts/save/SaveSchema.ts (신규)

### 인터페이스
```ts
export interface SaveData { version: number; scenarioId: string; state: SerializedGameState; }
export class SaveManager {
  save(state: GameState, scenarioId: string): void;
  load(): GameState | null;
}
```

### 요구사항
- 자동 저장은 턴 종료 시 1회 수행한다.
- version 필드가 맞지 않으면 로드를 거부하고 알림을 표시한다.

### 예외 처리
- 손상된 세이브는 마지막 정상 자동 세이브로 복구한다 (요건서 9절).
- 세이브 파일이 없으면 null을 반환한다.

### 테스트 기준
- 저장 후 로드한 상태가 원래 상태와 같다 (직렬화 후 비교).
- 손상 데이터 입력 시 크래시 없이 백업 세이브를 사용한다.

### 완료 조건
테스트 통과.

---

## 10. 메인 지도와 도시·무장 화면

### 목적
플레이어가 턴을 진행하고 도시와 무장 정보를 보는 화면을 만든다.

### 수정 및 생성 파일
- assets/scripts/ui/MapScene.ts (신규)
- assets/scripts/ui/CityPanel.ts (신규)
- assets/scripts/ui/GeneralList.ts (신규)
- assets/scripts/ui/CommandPanel.ts (신규)

### 요구사항
- 도시 점령 상태를 세력 색으로 표시한다.
- 도시 패널: 인구, 민심, 방어, 상업, 주둔 무장 목록을 표시한다.
- 무장 목록: 능력치를 게이지와 숫자로 표시한다 (0~999).
- 필터: 세계, 국적/대륙/출처, 직업. 필드가 없는 무장은 "미분류"로 묶는다.
- 명령 패널: 내정, 출진, 등용을 선택하고 TurnEngine.plan으로 전달한다.
- 턴 진행 버튼은 TurnEngine.execute와 settle, endTurn을 호출한다.

### 예외 처리
- 데이터가 없는 도시를 누르면 빈 패널을 표시한다.

### 테스트 기준
- 화면에 규칙 계산 코드가 없다 (코드 리뷰 체크리스트 기준).
- 필터 결과가 데이터 개수와 맞다.

### 완료 조건
에뮬레이터에서 턴 3회 진행이 오류 없이 된다.

---

## 11. AI 기본 구현

### 목적
컴퓨터 세력이 내정과 공격을 자동으로 선택한다.

### 수정 및 생성 파일
- assets/scripts/engine/AIController.ts (신규)

### 요구사항 [추정]
- 내정: 도시마다 방어가 낮으면 방어강화, 식량이 적으면 농업개발, 그 외 상업개발.
- 공격: 인접 도시 중 방어 대비 병력이 가장 유리한 도시를 선택한다.
- AI 명령은 플레이어 명령과 같은 TurnEngine.plan을 통과한다.

### 예외 처리
- 가능한 명령이 없으면 대기한다.

### 테스트 기준
- AI 세력만으로 50턴을 돌려도 오류 없이 끝난다.
- 같은 시드에서 AI 결과가 재현된다.

### 완료 조건
테스트 통과.

---

## 12. 전체 검증

### 목적
세계 1, 2, 3 각각에서 시작부터 종료까지 진행을 확인한다.

### 수정 및 생성 파일
- tests/integration/world1.test.ts (신규)
- tests/integration/world2.test.ts (신규, 세계 2 시나리오 준비 후)
- tests/integration/world3.test.ts (신규, 세계 3 시나리오 준비 후)

### 요구사항
- 세계 1 시나리오 시작부터 한 세력 통일 또는 50턴 종료까지 진행한다.
- 세이브 후 로드하여 턴 번호와 도시 상태가 같은지 확인한다.
- 세계 전환 시 이전 세계 데이터가 남아 있지 않다.

### 완료 조건
통합 테스트 통과, 실기기 APK 빌드 성공.

---

## 13. 작업 순서 요약

| 순서 | 작업 단위 | 선행 조건 |
|---|---|---|
| 1 | 골격, 세계 선택 화면 | 없음 |
| 2 | 데이터 로더와 정규화 | 1 |
| 3 | 게임 데이터 모델 | 2 |
| 4 | 시나리오 로드 | 3 |
| 5 | 턴 엔진 골격 | 4 |
| 6 | 내정과 도시 운영 | 5 |
| 7 | 등용과 충성도 | 6 |
| 8 | 전투 시스템 | 7 |
| 9 | 세이브와 로드 | 8 |
| 10 | 메인 지도와 UI | 9 |
| 11 | AI 기본 구현 | 10 |
| 12 | 전체 검증 | 11 |

---

## 14. 미결정 사항 (구현 시 확인 필요)

| 항목 | 현재 처리 |
|---|---|
| 자유 등용 풀의 초기 배치 규칙 | 배치하지 않음 (4단계) |
| 세계 4 시나리오 | 구현 제외 |
| 세계 2, 3 시나리오 파일 | 구현 후 추가 |
| 외교 명령 | 메뉴만 표시 (단계 슬롯만, 명령 없음) |
| 공식 계수 값 | balance.json의 임의 값, 밸런스 조정 필요 |
| 가로 모드 해상도 | 1280×720 [추정] |
| 승리/패배 | `victory.mode=unify` 기본 + 맵 엔딩 패널. 통합 테스트는 none 주입 |
| 부상 회복 | settle.applyInjuryRecovery=true, 내공 비례 HP 회복 |
| 전술 전투 UI | 없음 — AutoBattle 결과 패널만 (전술 조작 TBD) |
| 진형·스킬·아이템 | 요건서만, 런타임 JSON/UI 미구현 (슬롯 예약) |
| 세이브 UI | 맵 [저장] + 세계선택 [이어하기], 턴 오토세이브 |
