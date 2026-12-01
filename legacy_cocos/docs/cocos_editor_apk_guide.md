# Cocos Creator 에디터·APK 연동 가이드

코어 로직/테스트는 `npm test`로 검증 완료. 아래는 에디터에서 화면을 연결하고 Android APK를 뽑는 절차다.

## 1. 프로젝트 열기
1. Cocos Creator **3.8.8**로 `D:\Cursor\Sam2Ex` 폴더를 연다.
2. 첫 실행 시 `library/`/`temp/`가 생성된다 (`.gitignore` 대상).

## 2. 시작 씬 (셸)
1. `assets/scenes/WorldSelect.scene`은 Canvas만 있는 **빈 셸**이다 (에디터 버튼 0개).
2. 런타임에 `WorldSelectScene`이 붙어 세계 버튼·확정·이어하기를 생성한다.
3. 프로젝트 설정 → 시작 씬을 `WorldSelect`로 지정한다.
4. `GameBootstrap`이 모듈 로드/씬 런치 시 시작된다.

## 3. Map 씬 (셸)
1. `assets/scenes/Map.scene`도 빈 셸이다. `MapScene`이 HUD·레일·내정·전투결과·저장 버튼을 런타임 생성한다.
2. 인스펙터의 CityPanel/CommandPanel/GeneralList `@property`는 레거시이며 보통 null — 실제 UI는 런타임 패널.
3. 세계 확정/이어하기 후 `GameBootstrap`이 `Map`을 로드하고 `GameBootstrap.session`을 `MapScene`이 수신한다.

## 4. 데이터 리소스
- JSON은 `assets/resources/data/` 아래에 둔다.
- `CocosJsonReader`가 `resources.load('data/...')`로 읽는다.
- 루트 시나리오를 수정하면 `python tools/copy_data_to_assets.py`로 동기화한다.

## 5. Android 환경 (로컬 확인값)
| 항목 | 경로 |
|------|------|
| Cocos Creator | `C:\ProgramData\cocos\editors\Creator\3.8.8\CocosCreator.exe` |
| Android SDK | `%LOCALAPPDATA%\Android\Sdk` |
| NDK | `%LOCALAPPDATA%\Android\Sdk\ndk\23.2.8568313` |
| CMake | `%LOCALAPPDATA%\Android\Sdk\cmake\3.22.1` |
| Platform | android-34 / build-tools 34.0.0 |
| JDK | Android Studio JBR (`C:\Program Files\Android\Android Studio\jbr`) |

환경 변수(빌드 스크립트가 설정): `JAVA_HOME`, `ANDROID_HOME`, `ANDROID_SDK_ROOT`, `NDK_ROOT`

## 6. PC 검증 (web-desktop, 까만 화면 방지)
씬에 Camera가 없거나 컴포넌트가 안 붙어 있으면 APK/미리보기가 까만 화면만 나온다.
현재 `WorldSelectScene` / `MapScene`은 런타임에 Camera·버튼·라벨을 직접 만든다.

**Linux:** `npm run build:web` / `build:android`는 PowerShell + 로컬 Cocos Creator가 필요하다. Linux만으로는 공식 웹/APK 빌드·에디터 미리보기를 할 수 없다. 헤드리스 검증은 `npm test`, `npm run typecheck`, `npm run validate-data`를 사용한다.

```powershell
npm run build:web
```

브라우저에서 `http://127.0.0.1:7456/` 이 열린다. 확인 항목:
1. 세계 선택 버튼이 보이고 배경이 어두운 남색(완전 검정만 아님)
2. 세계 클릭 → Map 씬, 도시 마커·턴 진행 버튼 표시

## 7. CLI APK 빌드
설정 파일: [build-config/android.json](../build-config/android.json)

```powershell
npm run build:android
# 또는
powershell -ExecutionPolicy Bypass -File tools/build_android_apk.ps1
```

단계 (`tools/build_android_apk.ps1`):
1. Cocos `stage=build` — 네이티브 Android 프로젝트 생성 (`build/android`)
2. Finished 마커 감지 후 Creator 강제 종료 (CLI가 성공 후에도 행하는 경우 대응)
3. `gradlew assembleDebug` — debug APK 생성 (`PROP_*` SDK를 설치된 34로 맞춤)

산출 APK 예:
- `build/android/proj/build/Sam2Ex/outputs/apk/debug/Sam2Ex-debug.apk`

로그: `build/logs/android-build.log`, `build/logs/gradle-assemble.log`, `temp/logs/project.log`

## 8. 에디터에서 빌드
1. 메뉴: 프로젝트 → 빌드
2. 플랫폼: Android, 가로(Landscape), 디자인 해상도 1280×720
3. SDK/NDK는 선호설정(프로그램 관리자) 또는 `build-config/android.json`의 `sdkPath`/`ndkPath`
4. 빌드 후 Make / Android Studio로 APK 생성
5. 실기기에서: 세계 선택 → 맵 → 턴 진행 3회 이상 확인

## 9. 세이브 영속화
- `SaveManager.createPersistent()` → `localStorage` (`save_config.keyPrefix`)
- 웹/미리보기/대부분 Android WebView에서 동작
- `preferContinueAutosave=true`이면 같은 세계 선택 시 autosave 이어하기
- Node 테스트 환경에는 localStorage가 없어 Memory로 폴백

## 10. 알려진 빌드 실패 / 느림 원인
| 증상 | 원인 | 조치 |
|------|------|------|
| 빌드가 수 분 돌다 타임아웃처럼 보임 | `settings/.../project.json`에 `layer`를 수동 추가해 `DEFAULT` 충돌 → asset-db 초기화 실패 | `layer` 섹션 제거 (엔진 기본 레이어 사용) |
| Creator가 Finished 후 안 끝남 | CLI `--build` 성공 후 프로세스 hang | 스크립트가 Finished 마커 보고 Creator 종료 → Gradle 직접 실행 |
| Gradle SDK/build-tools 불일치 | Creator가 `PROP_*=36` 기록, 로컬은 34만 설치 | `gradle.properties`를 34로 맞춤 |
| `android/native 插件构建配置无版本号` 경고 | packages에 `__version__` 없음 | `build-config/android.json`에 버전 필드 유지 |
| 첫 빌드가 특히 김 | `library/` 최초 생성 + 엔진 C++(~645 objs) + Gradle | 정상. 이후 증분 빌드는 짧아짐 |

로그 확인 순서:
1. `temp/logs/project.log`
2. `temp/asset-db/log/*.log`
3. `build/logs/apk-script.log` / `android-build.log` / `android-make.log`

## 11. 현재 제약
- 맵 마커는 미리보기용으로 일부만 표시 (`MapScene` 40개)
- 네이티브 파일 I/O(`jsb.fileUtils`) 전용 어댑터는 필요 시 추가
- APK 빌드는 Creator·Android SDK·NDK가 설치된 PC에서만 가능
- 씬 인스펙터 연결(버튼/패널)은 에디터에서 한 번 확인하는 것이 안전
