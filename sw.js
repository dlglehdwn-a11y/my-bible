/* 나의성경 — 서비스 워커 (v11)
 * - VERSION('my-bible-v12') 캐시: 앱 껍데기(HTML·CSS·JS·아이콘)와 기본 데이터(meta.json)
 * - v7: AI 음성 스트리밍 audio/ 는 앱 캐시에 넣지 않는다(요청을 그대로 통과 — 브라우저가 Range 로 직접 받는다)
 * - DATA_CACHE('my-bible-data-v2') 캐시: 자동 저장 데이터 —
 *     개역한글 66권(data/krv/*.json) · 원어분해 66권(data/orig/*.json) ·
 *     원어사전(data/strongs.json) · 문법해설(data/morph-ko.json) · 사용 구절 색인(data/strong-verses.json)
 *   첫 진입 자동 설치가 OFFLINE_PRECACHE_DATA 메시지로 precacheData() 를 불러
 *   이 캐시를 한꺼번에 채운다. 오프라인에서 66권·원어사전·사용 구절 검색이 모두 이 캐시로 동작한다.
 * - 성경 5종 본문(data/versions/*.json)은 앱의 IndexedDB(my-bible-offline-v1, js/data.js)에만 저장된다 —
 *   서비스 워커 캐시에 중복 보관하지 않는다(fetch 핸들러가 그 경로를 건드리지 않는다).
 *
 * 판을 올릴 때는 반드시 VERSION과 index.html의 ?v= 번호를 함께 올린다.
 * - install: 모든 껍데기를 HTTP 캐시를 건너뛰고(cache: 'reload') 새로 받아 캐시한 뒤
 *   skipWaiting()으로 새 워커를 바로 활성화한다.
 * - activate: 이 앱의 옛 껍데기 캐시(my-bible-*)만 지우고 clients.claim()으로 열린 화면을 즉시 넘겨받는다.
 *   (같은 출처의 다른 앱 교회 사역 서재의 seojae-* 캐시는 건드리지 않는다)
 *   오프라인 패키지 데이터 캐시(DATA_CACHE)는 판을 올려도 보존한다 — 껍데기만 새로 받는다.
 * - index.html: controllerchange가 오면 한 번 새로고침해 새 판을 바로 보여 준다.
 */
const VERSION = 'my-bible-v12';
// v1 (2026-12-20): 교회 사역 서재에서 성경·원어를 독립 PWA 「나의성경」으로 분리 구축
// 2026-12-20: 절 다중 선택 · 원어사전 업그레이드(사용 구절·어원·내용복사) · 뒤로가기(모달·장 이동) 기록 추가
// v2 (2026-12-20): 오프라인 패키지 — IndexedDB(my-bible-offline-v1) + DATA_CACHE(my-bible-data-v2) 일괄 프리캐시
// v3 (2026-12-21): 로그인·비밀번호 없이 첫 진입 자동 저장 — 성경 5종(data/versions/) + 개역한글 66권 + 원어사전 전체를 자동 설치
// v4 (2026-12-21): 상단 🎧 듣기(TTS 미니 재생 바·배속·자동 다음 장) · 첫 화면 시작 위치 설정 · 첫 화면 개역한글 여호수아 고정 현상 수정(첫 화면 기본 창세기 1장·개역개정)
// v5 (2026-12-21): 듣는 동안 화면이 꺼지지 않게 — Screen Wake Lock(재생 중 잡기·일시정지/정지/장 이동/화면 떠남에 놓기·화면 복귀 시 다시 잡기) + Media Session(잠금 화면 컨트롤·무음 오디오)
// v5b (2026-12-21): 같은 판 안에서 고친 껍데기(js/bible.js)가 확실히 새로 받아지도록 이 파일 내용을 바꿔 새 워커 설치를 일으킨다 — 듣기 시작 즉시 화면 깨움 요청(절 메뉴에서 시작해도 바로)
// v6 (2026-12-21): 기존 사용자 폰에 남은 개역한글(krv)·이전 위치를 한 번 되돌려 첫 화면을 개역개정 창세기 1장으로 (localStorage 마이그레이션) · 역본 자료 받기 실패 시 {cache:'reload'} 1회 자동 재시도 · tryVer 실패 시 1.5초 뒤 1회 자동 재시도
// v7 (2026-12-22): 🎧 AI 음성 스트리밍 — 개역개정 신약 260장 MP3(audio/)를 <audio>로 재생(Media Session·백그라운드), 오프라인·구약·타 역본은 기기 음성 자동 전환. audio/ MP3는 앱 캐시에 넣지 않는다.
// v7b (2026-12-22): 같은 판(v7) 안에서 고친 껍데기(js/bible.js — 개역개정 역본 해석 경쟁 조건 수정)가 확실히 새로 받아지도록 이 파일 내용을 바꿔 새 워커 설치를 일으킨다
// v8 (2026-12-22): 🎧 구약 39권 929장 AI 음성 — GitHub Releases 자산(ot-audio-v1-*)을 <audio>로 스트리밍(audio/ot-manifest.json). 릴리스 자산은 다른 출처라 SW를 거치지 않고 그대로 통과, audio/ 도 앱 캐시에 넣지 않는다. 신약(audio/)은 그대로 유지.
// v9 (2026-12-23): 🎧 백그라운드 듣기 안정화 — AI 음성 자동 다음 장이 <audio> 를 비우지 않고 같은 요소의 src 만 바꿔 곧바로 이어 재생(오디오 포커스·잠금 화면 알림 유지) · 순간 통신 오류는 기기 음성으로 내리기 전에 최대 2번 자동 재시도 · 다음 장 음원 미리 받기(ttsPreload, 앱 캐시 제외) · 가려진 화면에서는 따라 스크롤/본문 그리기를 미룬다.
// v10 (2026-12-23): 🎧 백그라운드 '시간은 가는데 소리만 묵음' 수정 — pagehide(persisted) 가드(BFCache·백그라운드 전환에서 오디오를 스스로 지우지 않음) · stalled/waiting 안전 복구(3.5초 제자리일 때만 1회) · 4초 재생 감시(muted·volume 보정, 재생 중인데 멈춰 있으면 다시 play) · 1배속에서 preservesPitch 끄기 · 복귀·온라인 시 audio 상태와 Media Session 동기화 · 진단 필드 추가.
// v11 (2026-12-23): 📱 안드로이드 앱(Media3 ExoPlayer) 브리지 — js/native-bridge.js 추가. 앱(WebView) 안에서만 window.MyBibleNative 를 감지해 AI 음성 재생을 네이티브 플레이어로 넘긴다. 일반 웹 브라우저 동작은 그대로.
// v12 (2026-12-25): 📤 설정(⚙) 맨 위에 '다른 사람에게 보내기 (공유)' 추가 — 안내 문구 통째로 복사(클립보드 API → execCommand fallback) · 공유하기(navigator.share, 미지원 시 복사 대체) · 웹 주소/APK 링크 개별 복사 · 미리보기 상자.
const DATA_CACHE = 'my-bible-data-v2';
const BOOKS = [
  'Gen', 'Exo', 'Lev', 'Num', 'Deu', 'Jos', 'Jdg', 'Rut', '1Sa', '2Sa', '1Ki', '2Ki', '1Ch', '2Ch',
  'Ezr', 'Neh', 'Est', 'Job', 'Psa', 'Pro', 'Ecc', 'Sng', 'Isa', 'Jer', 'Lam', 'Ezk', 'Dan', 'Hos',
  'Jol', 'Amo', 'Oba', 'Jon', 'Mic', 'Nam', 'Hab', 'Zep', 'Hag', 'Zec', 'Mal', 'Mat', 'Mrk', 'Luk',
  'Jhn', 'Act', 'Rom', '1Co', '2Co', 'Gal', 'Eph', 'Php', 'Col', '1Th', '2Th', '1Ti', '2Ti', 'Tit',
  'Phm', 'Heb', 'Jas', '1Pe', '2Pe', '1Jn', '2Jn', '3Jn', 'Jud', 'Rev'
];

/** 오프라인 패키지 데이터 목록 — kind: 'krv'(개역한글 66권+meta) · 'orig'(원어분해 66권+원어사전 3종) · 그 밖은 전부 */
function dataUrls(kind) {
  const out = [];
  if (!kind || kind === 'krv') {
    BOOKS.forEach((b) => out.push('./data/krv/' + b + '.json'));
    out.push('./data/meta.json');
  }
  if (!kind || kind === 'orig') {
    BOOKS.forEach((b) => out.push('./data/orig/' + b + '.json'));
    out.push('./data/strongs.json', './data/morph-ko.json', './data/strong-verses.json');
  }
  return out;
}

const SHELL = [
  './',
  './index.html',
  './config.js?v=12',
  './js/data.js?v=12',
  './js/native-bridge.js?v=12',
  './js/bible.js?v=12',
  './js/bible-tools.js?v=12',
  './js/app.js?v=12',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './offline.html',
  './data/meta.json'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSION)
      .then((c) => Promise.all(SHELL.map((u) =>
        fetch(new Request(u, { cache: 'reload' }))
          .then((res) => { if (!res.ok) throw new Error('shell ' + u + ' ' + res.status); return c.put(u, res); })
      )))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((k) => k !== VERSION && k !== DATA_CACHE && k.indexOf('my-bible-') === 0)
        .map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// ── 오프라인 패키지 데이터 일괄 프리캐시 (DATA_CACHE = my-bible-data-v2) ──
// 화면이 OFFLINE_PRECACHE_DATA 메시지(urls 또는 kind)를 보내면 한꺼번에 받아 DATA_CACHE에 넣는다.
// 실패한 파일은 한 번 더 시도하고, 진행 상황을 OFFLINE_PRECACHE_PROGRESS / _DONE 으로 돌려준다.
function precachePass(cache, list, st, onProgress) {
  let idx = 0;
  function one() {
    if (idx >= list.length) return Promise.resolve();
    const u = list[idx++];
    return fetch(new Request(u, { cache: 'reload' }))
      .then((res) => {
        if (!res || !res.ok) throw new Error('status ' + (res && res.status));
        const ct = res.headers.get('content-type') || 'application/json; charset=utf-8';
        return res.arrayBuffer().then((buf) => {
          st.bytes += buf.byteLength;
          return cache.put(u, new Response(buf, { status: 200, statusText: 'OK', headers: { 'Content-Type': ct } }));
        });
      })
      .then(() => { st.ok += 1; })
      .catch(() => { st.failed.push(u); })
      .then(() => {
        if (onProgress) onProgress(st.ok, st.total, st.bytes);
        return one();
      });
  }
  const ws = [];
  for (let i = 0; i < Math.min(5, list.length); i++) ws.push(one());
  return Promise.all(ws);
}

function precacheData(urls, onProgress) {
  const list = (urls && urls.length) ? urls.slice() : dataUrls('all');
  const st = { ok: 0, total: list.length, bytes: 0, failed: [] };
  return caches.open(DATA_CACHE).then((cache) => {
    return precachePass(cache, list, st, onProgress).then(() => {
      if (!st.failed.length) return;
      const retry = st.failed.slice();
      st.failed = [];
      return precachePass(cache, retry, st, onProgress);
    });
  }).then(() => ({ done: st.ok, total: st.total, bytes: st.bytes, failed: st.failed }));
}

// 페이지가 새 판에게 바로 넘어가 달라고 요청할 때 · 오프라인 패키지 데이터 프리캐시 요청
self.addEventListener('message', (e) => {
  const d = e.data;
  if (d === 'SKIP_WAITING') { self.skipWaiting(); return; }
  if (!d || d.type !== 'OFFLINE_PRECACHE_DATA') return;
  const id = d.id;
  const port = (e.ports && e.ports[0]) || null;
  const send = (m) => {
    const msg = Object.assign({ id: id }, m);
    try {
      if (port) port.postMessage(msg);
      else if (e.source && e.source.postMessage) e.source.postMessage(msg);
    } catch (err) {}
  };
  const urls = (d.urls && d.urls.length) ? d.urls : dataUrls(d.kind || 'all');
  send({ type: 'OFFLINE_PRECACHE_START', total: urls.length });
  let last = 0;
  precacheData(urls, (done, total, bytes) => {
    const now = Date.now();
    if (done >= total || now - last > 150) {
      last = now;
      send({ type: 'OFFLINE_PRECACHE_PROGRESS', done: done, total: total, bytes: bytes });
    }
  }).then((r) => {
    send({ type: 'OFFLINE_PRECACHE_DONE', done: r.done, total: r.total, failed: r.failed, bytes: r.bytes });
  }).catch((err) => {
    send({ type: 'OFFLINE_PRECACHE_ERROR', message: String((err && err.message) || err) });
  });
});

function isShell(url) {
  return url.origin === self.location.origin;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (!isShell(url)) return;                       // 구글 API 요청은 손대지 않는다

  // 화면(HTML)은 네트워크 우선 — HTTP 캐시도 건너뛰어 새 판 HTML을 바로 받는다
  // 오프라인이면 껍데기 캐시(주소의 ?src=pwa 같은 검색어는 무시) → index.html → offline.html
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').indexOf('text/html') >= 0) {
    e.respondWith(
      fetch(req.url, { cache: 'no-store', credentials: 'same-origin' })
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true })
          .then((r) => r || caches.match('./index.html'))
          .then((r) => r || caches.match('./offline.html')))
    );
    return;
  }

  // AI 음성 스트리밍(audio/) — 장별 MP3는 앱 캐시에 절대 넣지 않는다(앱 용량 60~70MB 유지). 요청을 그대로 통과시켜 브라우저가 Range 로 직접 받는다
  if (/\/audio(\/|$)/.test(url.pathname)) return;

  // 성경 5종 자동 저장 자료(data/versions/) — IndexedDB 에 저장되므로 SW 캐시에 중복 보관하지 않는다(브라우저가 직접 받는다)
  if (url.pathname.indexOf('/data/versions/') >= 0) return;

  // 오프라인 패키지 데이터(data/) — DATA_CACHE(my-bible-data-v2) 먼저 → 껍데기 캐시 → 네트워크
  if (url.pathname.indexOf('/data/') >= 0) {
    e.respondWith(
      caches.open(DATA_CACHE)
        .then((c) => c.match(req, { ignoreSearch: true }))
        .then((hit) => {
          if (hit) return hit;
          return caches.match(req, { ignoreSearch: true }).then((hit2) => {
            if (hit2) return hit2;
            return fetch(req).then((res) => {
              if (res && res.status === 200) {
                const copy = res.clone();
                caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
              }
              return res;
            });
          });
        })
    );
    return;
  }

  // 정적 파일(내장 성경 데이터 포함)은 캐시 먼저, 뒤에서 조용히 갱신
  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => hit);
      return hit || net;
    })
  );
});
