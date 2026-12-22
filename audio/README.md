# 나의성경 — 신약 AI 음성 낭독 (개역개정)

「나의성경」 PWA(<https://dlglehdwn-a11y.github.io/my-bible/>)가 개역개정 신약 27권 260장을
백그라운드·화면 잠금 상태에서도 스트리밍으로 들을 수 있게 만든 장별 MP3 모음입니다.
앱의 오프라인 저장 용량(60~70MB)을 늘리지 않기 위해 오디오는 이 `audio/` 폴더에서만 스트리밍으로 내려받습니다.

- 매니페스트: <https://dlglehdwn-a11y.github.io/my-bible/audio/manifest.json>
- 예: <https://dlglehdwn-a11y.github.io/my-bible/audio/mp3/Mat-01.mp3>

## 구성

- `mp3/{책코드}-{장2자리}.mp3` — 장별 MP3 260개 (예: `mp3/Mat-01.mp3`, `mp3/Rev-22.mp3`)
- `manifest.json` — 책·장·파일명·길이(초)·절 시작 시각(`vs`) 목록

| 항목 | 값 |
|---|---|
| 역본 | 개역개정 (`gkj`) · 신약 27권 |
| 장 / 절 | 260장 / 7,957절 |
| 음성 | `ko-KR-InJoonNeural` (Microsoft Edge 온라인 TTS, `edge-tts` 7.3.1) |
| 배속/화율 | 기본 1.0x (`+0%`) · 재생 시 앱에서 0.7~2.0x 조절 |
| 형식 | MP3 · 24kHz · 모노 · 48kbps CBR (`audio-24khz-48kbitrate-mono-mp3`) |
| 총 용량 | 370,386,144 바이트 (약 370 MB) |
| 총 재생 시간 | 61,731초 (약 17시간 9분) |
| 생성일 | 2026-12-22 (KST) |

## 매니페스트 형식

```json
{
  "version": 1, "translation": "gkj", "testament": "NT", "lang": "ko-KR",
  "voice": "ko-KR-InJoonNeural", "rate": "+0%",
  "books": {
    "Mat": {
      "ko": "마태복음",
      "chapters": [
        { "ch": 1, "file": "mp3/Mat-01.mp3", "dur": 176.71, "bytes": 1060272,
          "verses": 25, "vs": [2.52, 7.12, "..."] }
      ]
    }
  }
}
```

- `vs[n]` — n+1절이 시작되는 시각(초). 개역개정에 없는 절(`(없음)` 등)은 `null`.
- 각 장 첫머리에 `"마태복음 1장."`처럼 책 이름과 장 번호를 읽어 주고, 절 번호 숫자는 읽지 않습니다.
- 괄호·각주 표시(`3)`) 같은 기호는 낭독용으로 걷어 냈고 성경 본문 단어는 바꾸지 않았습니다.

## 사용처

- 앱: <https://dlglehdwn-a11y.github.io/my-bible/> (`js/bible.js` — 개역개정 신약 + 온라인일 때만 `<audio>` 스트리밍, 그 밖에는 기기 내장 TTS로 자동 전환)
- 음성 생성: 오픈소스 `edge-tts` (Microsoft Edge 읽기 음성 서비스, 무료). 상업 재배포용 라이선스가 아니라 개인 청취용입니다.
- 본문: 개역개정 © 대한성서공회. 「나의성경」 개인 사용 목적으로만 올려 둡니다.

---

# 나의성경 — 구약 AI 음성 낭독 (개역개정, v8)

구약 39권 929장(23,145절)은 GitHub **Releases 자산**으로 나눠 호스팅합니다(저장소 용량·Pages 한도 보호).
앱은 `audio/ot-manifest.json`을 읽어 개역개정 + 구약 + 온라인일 때 `<audio>`로 스트리밍합니다.

- 매니페스트: <https://dlglehdwn-a11y.github.io/my-bible/audio/ot-manifest.json>
- 주소 규칙: `https://github.com/dlglehdwn-a11y/my-bible/releases/download/{tag}/{책}_{장3자리}.mp3`
  (예: <https://github.com/dlglehdwn-a11y/my-bible/releases/download/ot-audio-v1-01-pentateuch/Gen_001.mp3>)

| 항목 | 값 |
|---|---|
| 역본 | 개역개정 (`gkj`) · 구약 39권 |
| 장 / 절 | 929장 / 23,145절 |
| 음성 | `ko-KR-InJoonNeural` (신약과 같은 목소리, `+0%`) |
| 형식 | MP3 · 24kHz · 모노 · 48kbps CBR |
| 총 용량 | 1,191,590,640 바이트 (약 1.19 GB) |
| 총 재생 시간 | 198,598초 (약 55시간 10분) |
| 생성일 | 2026-12-22 (KST) |

## Releases 묶음 (5개, 합계 929개 asset)

| 태그 | 책 | 장 수 | 용량 |
|---|---|---|---|
| `ot-audio-v1-01-pentateuch` | 창세기~신명기 (율법서 5권) | 187 | 288.2 MB |
| `ot-audio-v1-02-history` | 여호수아~에스더 (역사서 12권) | 249 | 392.5 MB |
| `ot-audio-v1-03-wisdom` | 욥기~아가 (시가서 5권) | 243 | 192.1 MB |
| `ot-audio-v1-04-major-prophets` | 이사야~다니엘 (대선지서 5권) | 183 | 258.7 MB |
| `ot-audio-v1-05-minor-prophets` | 호세아~말라기 (소선지서 12권) | 67 | 60.2 MB |

- 파일명: `{책코드}_{장3자리}.mp3` (`Gen_001.mp3` ~ `Mal_004.mp3`) — ASCII 안전 이름.
- `ot-manifest.json` 형식: 신약 `manifest.json`과 같은 `books[책].chapters[{ch,file,dur,bytes,verses,vs[]}]`에
  책별 `tag`(릴리스 태그)와 최상위 `base`(릴리스 다운로드 주소)가 더해집니다.
  예: `vs` → `ot-manifest.json`의 `books.Gen.chapters[0].vs`.
- 생성: `work/my-bible-ot-build/gen_ot.py`(병렬 12, 재시도 4회, `state.json` 재개 가능) ·
  검증: `build_ot_manifest.py`(929/929 존재·크기·절 수·단조 증가·ffprobe 전수 코덱/24kHz/48kbps/모노).
- 구약 MP3는 앱/서비스워커 캐시에 넣지 않습니다(브라우저가 Release URL을 Range 요청으로 직접 받음).
