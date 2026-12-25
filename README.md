# 나의성경 (PWA)

동주 님(금천중앙교회 서동주 목사)의 **성경·원어** 앱입니다.
원래 `교회 사역 서재`(geumcheon-seojae)의 `성경·원어` 탭이던 기능을 독립 설치형 웹앱으로 옮겼습니다.

**v12 — 📤 설정에 '다른 사람에게 보내기 (공유)' 추가**: 설정(⚙) 맨 위 카드에서 나의성경 안내 문구(웹 주소 · 안드로이드 APK 링크)를 통째로 복사하거나 기기 공유 시트로 보낼 수 있습니다. 미리보기 상자, 웹 주소/APK 링크 개별 복사 버튼 포함. 클립보드 API가 막힌 구형 WebView·안드로이드에서는 숨은 textarea + `execCommand('copy')`로 대신하고, 공유 시트가 없는 기기에서는 [📤 공유하기]가 복사로 대체됩니다. 서비스 워커 껍데기 캐시는 `my-bible-v12` 입니다. (안드로이드 APK는 WebView로 이 웹앱 주소를 그대로 열므로 APK 재빌드 없이 최신 화면이 반영됩니다.)

**v10 — 🎧 백그라운드 '시간은 가는데 소리만 묵음' 수정**: 상단 알림 바는 재생 중이고 시간은 가는데 어느 순간 소리만 안 나오던 문제를 막았습니다. (1) **`pagehide` 오디오 자폭 방지** — `pagehide` 이벤트가 `ev.persisted === true`(BFCache·백그라운드 전환)일 때는 `ttsCleanup()` 을 부르지 않고 넘어가 `streamStopAudio()` 로 재생 중인 오디오를 스스로 지우지 않습니다(`pagehideSkipped` 로 셂). (2) **소리 상태 보장** — 재생 중 `muted === true` 나 `volume !== 1` 으로 바뀌면 `timeupdate`·`volumechange`·`playing`·4초 감시에서 바로 `muted = false · volume = 1` 로 되돌립니다. (3) **1배속에서 `preservesPitch` 끄기** — 배속이 1일 때는 피치 유지(시간 늘이기)를 켜지 않고, 배속을 바꿀 때는 `defaultPlaybackRate` 까지 적용하고 실제로 설정됐는지 확인합니다(Android Chrome 백그라운드 피치 시프트 묵음 버그 완화). (4) **`stalled`·`waiting` 안전 복구** — 단순 버퍼링은 기다리고, 3.5초가 지나도록 `currentTime` 이 제자리일 때만 멈춘 자리에서 한 번(12초 쿨다운) 같은 주소를 다시 받아 이어 재생합니다. (5) **4초 재생 감시 + 복귀·온라인 재연결** — `TTS.active && mode==='ai' && state==='playing'` 인데 `<audio>` 가 `paused` 이면 다시 `play()` 를 걸고, 화면으로 돌아오거나 온라인이 되면 `audio` 상태와 `msessMeta`·`msessPosition`·`playbackState` 를 맞춥니다. 사용자가 누른 일시정지(`TTS.state === 'paused'`)는 건드리지 않습니다. (6) **숨김 요소** — `ttsAudio`·`ttsPreload` 는 `display:none` 대신 화면 밖 1px 로 숨깁니다. 진단 손잡이 `SEOJAE.Bible.tts.wake()` 에 `pagehideSkipped · stalledCount · resumeCount · unmuteCount · audioMuted · audioVol · audioRate · audioPaused · audioReadyState · audioPreservesPitch` 를 더했습니다. 서비스 워커 껍데기 캐시는 `my-bible-v10` 입니다.

**v9 — 🎧 백그라운드 듣기 안정화**: 화면을 끄거나 다른 앱을 보다가 「나의성경」 AI 음성이 다음 장으로 넘어갈 때 소리가 멈추거나 꺼지던 문제를 고쳤습니다. (1) **끊김 없는 장 전환** — 자동 다음 장·잠금 화면 ⏭/⏮ 으로 장을 옮길 때 `<audio id="ttsAudio">` 요소를 비우지(`removeAttribute('src')`/`load()`) 않고 **같은 요소의 `src` 만 바꿔** 그 자리에서 바로 `play()` 합니다. `loadBook()`·본문 그리기·스크롤은 소리 뒤에서 따라갑니다. 백그라운드에서도 오디오 포커스와 잠금 화면 알림이 끊기지 않습니다. (2) **순간 오류 자동 재시도** — LTE 음영·터널·엘리베이터 같은 짧은 끊김에서는 곧바로 기기 음성으로 내리지 않고, 멈춘 자리(`STREAM.lastTime`)부터 같은 주소를 **최대 2번(1.2초 → 2.5초 뒤)** 다시 받아 재생합니다. 재생이 흐르면 재시도 횟수는 초기화되고, 두 번 모두 실패했을 때만 기기 음성으로 전환합니다. (3) **다음 장 음원 미리 받기** — 장이 20초 또는 25%를 지나면 숨은 `<audio id="ttsPreload" preload="auto" muted>` 로 다음 장 MP3를 미리 받아 둡니다(재생하지 않으며 서비스 워커 앱 캐시에 넣지 않습니다). (4) **가려진 화면 정리** — `document.visibilityState !== 'visible'` 일 때 따라 스크롤·본문 그리기를 미루고, 화면으로 돌아오면 `renderAll()`·`msessMeta()`·`msessPosition()` 으로 지금 위치를 맞춥니다. 장 전환 중의 `pause` 이벤트는 일시정지로 오해하지 않습니다(`STREAM.switching`). 서비스 워커 껍데기 캐시는 `my-bible-v9` 입니다.

**v8 — 🎧 구약 39권 929장 AI 음성(GitHub Releases 스트리밍)**: 개역개정 **구약 39권 929장(23,145절)**을 같은 무료 AI 자연 음성(`edge-tts` · `ko-KR-InJoonNeural`, MP3 24kHz·48kbps·모노 · 1.19GB · 55시간 10분)으로 만들어 **GitHub Releases 자산 5묶음**(`ot-audio-v1-01-pentateuch` 187장 · `-02-history` 249장 · `-03-wisdom` 243장 · `-04-major-prophets` 183장 · `-05-minor-prophets` 67장, 합계 929개)으로 호스팅합니다. 앱은 `audio/ot-manifest.json`(224KB — 책별 릴리스 태그·파일명·길이·절 시작 시각 `vs[]`)을 읽어 **개역개정 + 구약 + 온라인**일 때 `<audio src="https://github.com/dlglehdwn-a11y/my-bible/releases/download/{tag}/{책}_{장3자리}.mp3">`로 스트리밍합니다(예: `Gen_001.mp3`). 자산 파일명은 ASCII 안전 이름(`Gen_001.mp3` ~ `Mal_004.mp3`), Release 다운로드 URL은 302 리다이렉트 뒤 `Range`(206)를 지원해 절 점프·진행 막대 이동이 그대로 동작합니다.
- 구약도 신약과 같은 `<audio>` 플레이어·절 강조(`vs[]`)·절 이동·Media Session(제목 `창세기 1장` · 앨범 `구약 AI 음성 낭독`)·자동 다음 장을 씁니다. 창세기에서 🎧를 누르면 이제 AI 음성이 재생됩니다. 오프라인·오류·다른 역본이면 기기 TTS로 자동 전환합니다.
- 서비스 워커는 릴리스 자산(다른 출처 `github.com`/`release-assets.githubusercontent.com`)을 거치지 않고 그대로 통과시키며, `audio/ot-manifest.json` 은 `audio/` 경로라 앱 캐시에 넣지 않습니다(앱 용량 유지).
- 생성기·상태: `/workspace/work/my-bible-ot-build/` (`gen_ot.py`, `build_ot_manifest.py`, `state.json`, `ot-manifest.json`, `mp3/`).

**v7 — 🎧 AI 음성 스트리밍(백그라운드 재생)**: 개역개정 신약 27권 260장을 무료 AI 자연 음성(`edge-tts` · `ko-KR-InJoonNeural`) 장별 MP3(`audio/mp3/{책}-{장}.mp3` · 24kHz·48kbps·모노 · 370MB·17시간 9분)로 미리 만들어 `audio/` 폴더에 두고, 앱에서는 **개역개정 + 신약 + 온라인**일 때만 `<audio>`로 스트리밍합니다. `manifest.json`에 적어 둔 절 시작 시각(`vs`)으로 장별 MP3에서도 읽는 절 강조·절 이동·`🎧 여기서 듣기`가 그대로 동작합니다.
- 백그라운드·화면 잠금: `navigator.mediaSession`(제목 `마태복음 1장` · 아티스트 `나의성경 · 개역개정` · 앨범 `신약 AI 음성 낭독`)의 play/pause/이전·다음 장/±15초/seekto 와 `setPositionState`를 연결해 화면을 꺼도 라디오처럼 이어 듣습니다. `자동 다음 장`이 켜져 있으면 장 끝(`ended`)에서 다음 장으로 넘어가고 구약→신약 경계(말라기 4장 → 마태복음 1장)도 이어집니다(마지막은 요한계시록 22장 끝).
- **자동 전환(폴백)**: 오프라인 · 오디오 로드 실패 · 다른 역본(표준새번역·현대어성경·현대인의성경·우리말성경·개역한글)이면 즉시 기기 내장 TTS(`speechSynthesis`)로 넘어가고, 재생 바에 `AI 음성` / `기기 음성` 배지를 작게 보여 줍니다. 미니 재생 바에는 AI 음성 진행 막대(`#ttsProg`, 눌러서 이동)가 추가됩니다.
- 앱 용량 유지: `audio/` MP3는 서비스 워커(`sw.js`)가 **앱 캐시에 전혀 넣지 않습니다**(fetch 핸들러가 그대로 통과 — 브라우저가 Range 요청으로 직접 받음).

**v4 — 🎧 듣기(TTS) · 첫 화면 시작 위치 설정**: 상단 🎧 버튼으로 지금 장을 선택된 역본으로 소리 내어 읽고(미니 재생 바 · 배속 0.7~2.0x · 자동 다음 장), 설정에서 첫 화면 시작 위치(마지막 보던 말씀 / 항상 창세기 1장 / 현재 위치로 고정)를 고릅니다. 최초 방문 기본값은 **창세기 1장 · 개역개정**입니다.

**v3 — 로그인·비밀번호 없는 자동 저장**: 앱을 처음 열면 로그인 문도 비밀번호 입력창도 없이
곧바로 성경 본문이 열리고, 상단 얇은 진행 표시와 함께 성경 6종과 원어사전 전체를 이 기기에 자동으로 받아 저장합니다.
개역개정을 가장 먼저 받아 저장하므로 기다리지 않고 바로 개역개정 본문을 읽을 수 있고,
나머지 역본(표준새번역·현대어성경·현대인의성경·우리말성경)과 개역한글 66권·원어사전은 뒤에서 이어서 채워집니다.
이후 재방문·오프라인에서는 아무것도 묻지 않고 저장본으로 바로 열립니다.

## 화면 (성경·원어)

- **성경 본문 역본 6종**: 개역개정(기본) · 표준새번역 · 현대어성경 · 현대인의성경 · 우리말성경 · 개역한글(공개 도메인, 내장)
- 상단 역본 배지(▾)로 6종 자유 전환
- **목차 검색**: 책·장·절 3열 + 초성 키패드(`ㅅㄷㅎㅈ` → 사도행전)
- **절 클릭 하단 메뉴 (다중 선택)**: 절을 누를 때마다 선택/해제가 토글되어 여러 절(연속·비연속)을 함께 고른다. 메뉴 제목은 `사도행전 1장 9-11절` · `사도행전 1장 9, 11절`처럼 범위를 보여 주고, 형광펜 6색·지우개(기기에 저장) · 북마크 · 복사(절 번호 포함 일괄) · 노트 · 역본비교(선택 절 묶음) · 원어사전(첫 절 → 시트에서 ‹ ›로 전환) · 취소가 선택한 절 전체에 적용된다.
- **역본비교**: 1열 세로 스택 · 절 이동 바 · `모두복사`
- **Strong's 원어사전** 14,290항목 (검색: `G26`·`헤세드`·`사랑`) · 절 원어 분해(TAHOT/TAGNT) 시트
  - 상단 헤더 `‹ 책 장 절 ›` 앞뒤 절 이동 · 검색(🔍) · 닫기(✕)
  - 단어 칩 가로 스크롤 카드(한글 단어 · 스트롱 번호 · 원어 · 음역) — 탭하면 상세 전환
  - 상세: 원어 크게 · 스트롱 배지 · 음역·한글발음 · 품사 배지 · 단어뜻/핵심 뜻 · 관련구절 · 어원(`Gxxxx`/`Hxxxx` 칩 → 해당 항목 즉시 이동) · 참고 링크(영문자료)
  - `이 원어가 사용된 구절` — orig 66권 단어별 스트롱 매핑에서 뽑은 `data/strong-verses.json` 색인으로 그 원어가 쓰인 모든 구절을 보여 주고 탭 시 이동 (목록은 본문 미리보기 포함)
  - `내용복사` — 원어·품사·뜻·사용 구절·어원·정의를 한 번에 복사
  - 본문·관련구절 안의 성경 구절 참조(`눅20:42` · `행1:20` · `욥기 22:30` 등)는 누를 수 있는 링크로 파싱되어 해당 장·절로 이동
- **☰ 기능 모음** 8종: 히스토리 · 북마크 · 형광펜만 · 마이노트 · 이어읽기 · 성경읽기표 · 주기도문 · 사도신경
- **A－ / A＋** 글자 크기(12~26px, 기기 저장)
- 맨 아래 **이전/다음 장 바** · **좌우 스와이프**로 장 넘기기
- 오른쪽 아래 **↑ 최상단 이동** 버튼
- 밝기(라이트/다크/기기 설정 따름)
- **🎧 듣기 (v4)**: 상단 헤더의 🎧 버튼(한 번 누르면 켜기/끄기) → 지금 장을 선택된 역본으로 1절부터 Web Speech API(`ko-KR`)로 차례로 읽습니다. 읽는 절은 금색으로 강조되고 화면이 따라갑니다. 절을 먼저 눌러 두었으면 그 절부터, 절 메뉴의 `🎧 여기서 듣기`로도 시작합니다.
  - 하단 **미니 재생 바**: ⏮ 이전 절 · ▶/⏸ 재생·일시정지 · ⏹ 정지 · ⏭ 다음 절 · 배속 `− / ＋`(0.1x씩, 0.7x~2.0x, 숫자를 누르면 0.8·1.0·1.2·1.5·1.8x 순환) · `자동 다음 장` 토글(기본 ON, 마지막 절이 끝나면 다음 장을 열어 이어 읽음)
  - 배속·자동 다음 장은 `mybible.tts.rate` · `mybible.tts.auto`에 저장되어 다음 낭독에도 유지되고, 재생 중 배속을 바꾸면 지금 절부터 새 속도로 바로 다시 읽습니다.
  - 다른 장·책으로 옮기면 듣기가 안전하게 멈추고, `pagehide`/`beforeunload`에서도 `speechSynthesis`를 정리합니다. 한국어 목소리가 없는 환경에서는 안내 토스트를 띄우고 화면 강조 흐름만 이어 갑니다.
- **🏠 첫 화면 시작 위치 (v4, 설정 ⚙)**: `마지막 보던 말씀`(기본) · `항상 창세기 1장` · `📍 현재 위치로 고정`(지금 보고 있는 책·장을 첫 화면으로). 저장값이 없는 첫 방문은 **창세기 1장 · 개역개정**으로 엽니다.
- **뒤로가기(안드로이드 PWA 백버튼)**: 모든 모달·바텀시트(절 메뉴·원어 시트·기능 모음·역본비교·노트·목차 검색·원어사전 상세·사용된 구절)와 장 이동이 `history.pushState` + 주소 해시(`#svN`) + `popstate`로 기록되어, 뒤로가기를 누르면 한 겹씩 되돌아가고 앱이 바로 닫히지 않는다

## 첫 진입 자동 저장 (v3)

앱을 처음 열면(이 기기에 저장본이 없으면) **로그인·비밀번호 입력 없이** 바로 성경 화면이 열리고,
상단 얇은 진행 표시(`#autoStrip` — `성경 6종·원어사전을 이 기기에 자동 저장 중 · 4/7 현대인의성경 받는 중… 57%`)와 함께
아래를 백그라운드로 자동 저장합니다. 저장이 끝나면 표시가 `성경 6종과 원어사전을 모두 저장했어요 · 100%`로 바뀌었다가 잠시 뒤 사라집니다.

1. **개역개정** → 2~5. 표준새번역 → 현대어성경 → 현대인의성경 → 우리말성경 (배포 파일 `data/versions/*.json`)
2. **내장 개역한글 66권** (`data/krv/*.json` + `data/meta.json`) → **원어분해 66권** (`data/orig/*.json`) + `strongs.json` · `morph-ko.json` · `strong-verses.json`

저장소:

- **IndexedDB `my-bible-offline-v1`** — `versions` 스토어: 역본 5종 JSON 본문 텍스트(바이트·저장시각), `meta` 스토어: `package` 요약(총 크기·저장일·역본별 크기)
- **Cache Storage `my-bible-data-v2`** — `data/krv/`(66) · `data/orig/`(66) · `data/strongs.json` · `data/morph-ko.json` · `data/strong-verses.json` · `data/meta.json` 총 136개 파일 (서비스 워커 `precacheData()`에 `OFFLINE_PRECACHE_DATA` 메시지로 일괄 프리캐시)

- 개역개정이 저장되는 즉시(`mybible:version` 이벤트) `bible.js` 가 본문을 개역개정으로 바꿔 보여 줍니다. 그 전에는 내장 개역한글이 먼저 보입니다.
- 자동 저장 도중 다른 역본을 고르면 같은 요청을 합쳐(중복 다운로드 없음) 그 역본을 바로 보여 줍니다.
- 이미 저장돼 있으면(재방문·오프라인) `autoInstall()` 은 즉시 끝나고 진행 표시도 나타나지 않으며, 네트워크 요청 없이 IndexedDB·Cache Storage 만으로 6종 역본·역본비교·원어사전이 모두 동작합니다.
- 도중에 꺼졌다 다시 열면 이미 저장된 역본은 건너뛰고 남은 것만 이어서 받습니다.
- 설정(`⚙`)의 **「📦 성경 6종 · 원어사전 저장」** 카드: 상태(`자동 저장 중… n%` / `저장 완료 · 6종 역본 · 원어사전 · 약 57 MB (저장일)` / `미저장`), 진행률 바, `[📦 지금 다시 저장]`, `[🗑 오프라인 저장 비우기]`.
- 서비스 워커(`sw.js`)는 껍데기 캐시 `my-bible-v10`과 데이터 캐시 `my-bible-data-v2`를 나눠 두고, 판을 올릴 때(`activate`) 껍데기 캐시만 새로 받고 **`my-bible-data-v2` 와 IndexedDB 저장본은 보존**합니다. `data/versions/*.json` 은 IndexedDB 에만 저장되므로 서비스 워커 캐시에는 넣지 않습니다. (`audio/` MP3·ot-manifest.json도 캐시하지 않습니다.)

## 🎧 듣는 동안 화면 꺼짐 방지 (v5)

Web Speech API 낭독은 브라우저가 '미디어 재생'으로 보지 않아 폰 화면이 그대로 잠깁니다. 그래서 듣는 동안 화면을 깨워 둡니다.

- **Screen Wake Lock** — ▶ 재생이 시작되면 `navigator.wakeLock.request('screen')`으로 화면을 깨워 두고, ⏸ 일시정지 · ⏹ 정지 · ✕ 닫기 · 장 이동 · `pagehide`/`beforeunload`에서 `release()`합니다. 탭이 가려지면 브라우저가 스스로 놓아 버리므로, `visibilitychange`로 화면에 돌아왔을 때 아직 재생 중이면 다시 잡습니다(자동 다음 장도 새 장에서 다시 잡음).
- **Media Session + 무음 오디오(보강)** — 잠금 화면·알림창에 `창세기 1장 1절 / 개역개정 · 나의성경`이 뜨고 재생·일시정지·이전 절·다음 절·정지가 그 자리에서 동작합니다. 0.1초짜리 무음 WAV를 루프로 재생해 브라우저·OS가 재생 중임을 알게 합니다. 실패해도 낭독에는 영향이 없도록 각각 독립 `try/catch`로 처리합니다.
- wakeLock을 지원하지 않는 브라우저(구형·일부 인앱 브라우저)에서는 조용히 지나가고 낭독·화면은 그대로 동작합니다. 진단용 손잡이: `SEOJAE.Bible.tts.wake()` (supported·held·reqs·rels·mediaSession·silent).
- 배속·자동 다음 장 등 기존 듣기 기능은 v4와 같습니다.

## 원어 자료 출처

- **STEPBible TAHOT·TAGNT** (단어별 원어·형태소·스트롱 번호) — Tyndale House / STEPBible.org, **CC BY 4.0** (https://github.com/STEPBible/STEPBible-Data)
- **STEPBible TBESG·TBESH / TEGMC·TEHMC** (품사·형태소 코드 해설) — STEPBible.org, **CC BY 4.0**
- **OpenScriptures Strong's Greek/Hebrew Dictionary** — James Strong(1890/1894), Open Scriptures, **CC BY-SA**
- 한국어 뜻·한글 음역 — 위 영어 원문을 바탕으로 정리(앱 `data/strongs.json`)
- **개역한글(1961)** — 대한성서공회 저작재산권 기간 만료(공개 도메인), 디지털 본문 thiagobodruk/bible `ko_krv.json`(MIT 구조)
- **개역개정** · **표준새번역** · **현대어성경** · **현대인의성경** · **우리말성경** — 대한성서공회 등 역본 권리자의 저작물입니다. v3에서 로그인 없이 열자마자 자동으로 받도록 동주 님 결정에 따라 `data/versions/{gkj,rnksv,modern,klb,kb}.json` 으로 이 저장소에 함께 배포합니다(개인 사용 목적, 내용 무수정).

## 구조

```
index.html   화면(HTML·CSS) — 로그인 문·비밀번호 입력 없음, 상단 자동 저장 진행 표시(#autoStrip)·상단 🎧 버튼·미니 재생 바(#ttsBar)·첫 화면 시작 위치 설정
config.js    공개 설정 — 자동 저장할 역본 5종 목록(파일 이름만). 비밀값 없음
js/data.js   자료층 — IndexedDB(my-bible-offline-v1) · data/versions/ 배포 파일 → 로컬 저장 · autoInstall() 자동 설치 · DATA_CACHE 프리캐시
js/bible.js  성경·원어 화면 (본문·원어 분해 시트·목차 검색·원어사전 검색·상세·역본비교·형광펜·노트·스와이프·🎧 듣기 TTS·첫 화면 시작 위치)
js/bible-tools.js  ☰ 기능 모음 바텀시트 (히스토리·북마크·형광펜만·마이노트·이어읽기·성경읽기표·주기도문·사도신경)
js/app.js    껍데기 (뒤로가기 히스토리·테마·최상단 이동·설정[첫 화면 시작 위치 포함]·자동 저장 진행 표시·시작)
sw.js        서비스 워커(껍데기 캐시 my-bible-v12 · 데이터 캐시 my-bible-data-v2 · precacheData · VERSION을 올리면 새 판이 바로 적용 · audio/ 통과 · 외부 Releases 자산 통과)
audio/       AI 음성 — manifest.json(신약 260장) · ot-manifest.json(구약 929장 — 책별 Releases 태그·파일·길이·절 시작 시각) · mp3/ 신약 260개(24kHz·48kbps 모노, 370MB) · README.md  (구약 929개 MP3 1.19GB는 GitHub Releases `ot-audio-v1-*` 5묶음)
data/        meta.json · strongs.json(원어사전 14,290항목) · morph-ko.json(문법 해설) · strong-verses.json(스트롱→사용 구절 색인) · orig/(권별 원어 분해) · krv/(권별 개역한글) · versions/(성경 5종 JSON)
manifest.json / icons/  설치 아이콘(성경책 위 십자가)
```

기기 저장 키(localStorage):
- 내용 데이터 — 형광펜(`seojae.bibhl`)·북마크(`seojae.bibbm`)·노트(`seojae.bibnote`)·읽기표(`seojae.bibplan`)·히스토리(`seojae.bibhist`)는 `교회 사역 서재`와 같은 `seojae.*` 이름을 그대로 써서, 같은 출처(https://dlglehdwn-a11y.github.io)의 옛 `성경·원어` 탭에 저장해 둔 기록이 이어집니다.
- 화면 상태 — 읽던 위치(`mybible.bib.book`·`mybible.bib.ch`)·역본(`mybible.bib.ver`)·글자 크기(`mybible.bib.font`)·첫 화면 시작 위치(`mybible.start`)·듣기 배속(`mybible.tts.rate`)·자동 다음 장(`mybible.tts.auto`)은 v4부터 `mybible.*`에 따로 저장합니다. 「교회 사역 서재」 쪽에 남아 있던 `seojae.bib.book`/`seojae.bib.ver`(예: 여호수아·개역한글)이 나의성경 첫 화면으로 새어 나와, 기본값이 사도행전(개역개정)인데도 폰에서 `개역한글 여호수아`로 보이던 원인을 막습니다. 첫 화면 기본 책도 `Act`에서 `Gen`(창세기 1장)으로 바꿨습니다.

## 설치

- **안드로이드 크롬**: 주소를 연 뒤 메뉴 → `앱 설치`
- **아이패드 사파리**: 공유 → `홈 화면에 추가` (주소창 없는 전체화면)
