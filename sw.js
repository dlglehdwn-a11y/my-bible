/* 나의성경 — 서비스 워커
 * 앱 껍데기(HTML·CSS·JS·아이콘)와 내장 성경 데이터(개역한글·원어)만 캐시한다.
 * 드라이브 비공개 성경 본문 5종은 로그인한 계정의 드라이브 API에서 매번 새로 받으므로
 * 여기 저장하지 않는다(기기에 남기지 않는 것이 원칙).
 *
 * 판을 올릴 때는 반드시 VERSION과 index.html의 ?v= 번호를 함께 올린다.
 * - install: 모든 껍데기를 HTTP 캐시를 건너뛰고(cache: 'reload') 새로 받아 캐시한 뒤
 *   skipWaiting()으로 새 워커를 바로 활성화한다.
 * - activate: 이 앱의 옛 판 캐시(my-bible-*)만 지우고 clients.claim()으로 열린 화면을 즉시 넘겨받는다.
 *   (같은 출처의 다른 앱 교회 사역 서재의 seojae-* 캐시는 건드리지 않는다)
 * - index.html: controllerchange가 오면 한 번 새로고침해 새 판을 바로 보여 준다.
 */
const VERSION = 'my-bible-v1';
// v1 (2026-12-20): 교회 사역 서재에서 성경·원어를 독립 PWA 「나의성경」으로 분리 구축
// 2026-12-20: 절 다중 선택 · 원어사전 업그레이드(사용 구절·어원·내용복사) · 뒤로가기(모달·장 이동) 기록 추가
const SHELL = [
  './',
  './index.html',
  './config.js?v=1',
  './js/auth.js?v=1',
  './js/data.js?v=1',
  './js/bible.js?v=1',
  './js/bible-tools.js?v=1',
  './js/app.js?v=1',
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
        .filter((k) => k !== VERSION && k.indexOf('my-bible-') === 0)
        .map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// 페이지가 새 판에게 바로 넘어가 달라고 요청할 때
self.addEventListener('message', (e) => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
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
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').indexOf('text/html') >= 0) {
    e.respondWith(
      fetch(req.url, { cache: 'no-store', credentials: 'same-origin' })
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('./offline.html')))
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
