# 나의성경 안드로이드 앱 (Media3 ExoPlayer)

「나의성경」 PWA(https://dlglehdwn-a11y.github.io/my-bible/)를 **진짜 안드로이드 앱(APK)** 으로 감싼 1차 프로젝트다.

- **화면·본문·검색·노트**: 기존 웹앱을 WebView 로 띄운다. 늘 최신 웹앱(v11+)이 보이고,
  서비스 워커·IndexedDB(성경 5종·원어사전·형광펜·노트)도 그대로 쓴다.
- **AI 음성 재생(MP3)**: `<audio>`(WebView) 대신 **AndroidX Media3 ExoPlayer + MediaSessionService** 로 네이티브 재생한다.
  - 포그라운드 서비스(`mediaPlayback`) + 미디어 알림 + 잠금 화면·블루투스 컨트롤(MediaSession)
  - 오디오 포커스(`handleAudioFocus=true`, `AUDIO_CONTENT_TYPE_SPEECH`), 헤드폰 뽑힘 처리(`handleAudioBecomingNoisy`),
    화면 꺼짐 대비 WakeLock(`WAKE_MODE_NETWORK`)
  - MP3 는 기존 주소를 그대로 스트리밍한다 — 신약 `https://dlglehdwn-a11y.github.io/my-bible/audio/mp3/{책}-{장}.mp3`,
    구약 GitHub Releases 자산(`ot-manifest.json` → `https://github.com/dlglehdwn-a11y/my-bible/releases/download/{tag}/{책}_{장}.mp3`)
- **APK 크기**: 수~수십 MB(웹 화면·음원은 넣지 않음). 카톡으로 누님께 그대로 보내 설치할 수 있다.

## 구조

```
android/
  settings.gradle.kts · build.gradle.kts · gradle.properties
  app/build.gradle.kts
  app/src/main/
    AndroidManifest.xml
    java/kr/seodongju/mybible/MainActivity.kt      (WebView + JS 브리지 + 상태 전달)
    java/kr/seodongju/mybible/PlaybackService.kt   (MediaSessionService + ExoPlayer)
    res/…                                          (앱 이름·테마·런처 아이콘 — 기존 PWA icon 에서 생성)
.github/workflows/android-apk.yml                  (무료 GitHub Actions 빌드 → Release 첨부)
```

## JS 브리지 (`window.MyBibleNative`, WebView 에 주입)

웹 쪽은 `js/native-bridge.js` 가 감싸 `window.MyBibleBridge` 로 노출한다(브라우저에서는 `null` → 기존 `<audio>` 경로 100% 유지).

| 메서드 | 하는 일 |
|---|---|
| `playChapter(url, title, artist, album, rate, startSec)` | ExoPlayer 에 미디어 항목 설정 + 배속 + 시작 위치(초) → prepare → play. 서비스가 없으면 시작 |
| `pause()` / `resume()` / `stop()` | 일시정지 · 재개 · 정지(서비스 내림) |
| `seekTo(sec)` | 초 단위 이동 |
| `setRate(rate)` | 배속(0.5~3.0, 피치 유지) |
| `getState()` | `{state, position, duration, buffered, rate, hasMedia, error}` JSON 스냅샷(0.3초 갱신) |
| `reload()` / `appVersion()` / `isNative()` | 오프라인 오류 화면 다시 시도 · 버전 · 네이티브 여부 |

네이티브 → 웹 이벤트는 `window.__myBibleNativeEvent(json)` 으로 온다.
`{type:'state', state:'playing'|'paused'|'buffering'|'idle'|'ended', position, duration, rate}` ·
`{type:'pos', position, duration}` · `{type:'ended'}` · `{type:'error', error}`

웹(`js/bible.js`) 쪽 후크는 모두 `if (NATIVE)` 한 줄 분기로만 들어가 있다 — 일반 웹 브라우저 동작은 그대로다.

## 빌드 (GitHub Actions)

`.github/workflows/android-apk.yml` — 무료 러너(ubuntu-latest) · JDK 17 · Gradle 8.9 · AGP 8.7.3 · Kotlin 2.0.21 · Media3 1.5.1.

- 자동: `android/**` 또는 워크플로우 파일이 바뀌어 `main` 에 푸시될 때
- 수동: Actions 탭 → "나의성경 Android APK" → Run workflow
- 결과: Artifact `my-bible-android-apk` + GitHub Release 첨부
  → v1.0.1 다운로드: https://github.com/dlglehdwn-a11y/my-bible/releases/download/android-v1.0.1/my-bible-android-1.0.1-debug.apk
  → v1.0.0(이전): https://github.com/dlglehdwn-a11y/my-bible/releases/download/android-v1.0.0/my-bible-android-1.0.0-debug.apk

## v1.0.1 — 백그라운드 재생 중 앱 종료 수정 (versionCode 2)

- `PlaybackService`: 알림 채널 `mybible_playback`("성경 낭독 재생", IMPORTANCE_LOW·무음/무진동) 직접 생성,
  `DefaultMediaNotificationProvider` 를 그 채널에 연결, `onStartCommand()` 에서 즉시
  `startForeground(1001, …, FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)` 로 승격(5초 제한 대응),
  `onDestroy()` 에서 `stopForeground(STOP_FOREGROUND_REMOVE)`.
- `MainActivity`: `startService()` 제거 → `ContextCompat.startForegroundService()`,
  `MediaController.Builder(... SessionToken ...).buildAsync()` 로 Media3 MediaSession 정식 연결
  (세션이 등록되어야 미디어 알림·잠금화면 컨트롤·포그라운드 승격이 동작), 첫 재생 때 딱 1회
  배터리 최적화 예외 안내(설정 열기)·`REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`.
- versionCode 2 / versionName 1.0.1 · v1.0.0 과 같은 debug 서명(덮어설치 가능).

## 남은 2단계

- 정식 서명 키스토어(Release APK) · 버전 코드 올리기
- 앱 아이콘 최종 적용(적응형 아이콘 다듬기, 알림용 단색 아이콘)
- 오프라인 다운로드 매니저(장·권·구약 묶음 저장 — ExoPlayer `SimpleCache`/`DownloadManager` + 웹 연동)
- 알림의 이전/다음 장 버튼(MediaSession 에 장 이동 컨트롤 연결), "최근 앱에서 지우기" 뒤에도 다음 장 자동 전환 유지
- 웹 오프라인 스캐폴드 없이 첫 실행 오프라인일 때의 안내/복구 개선
