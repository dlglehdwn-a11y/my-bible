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
