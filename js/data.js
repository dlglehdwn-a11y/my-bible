/* 나의성경 — 자료층 (v3: 로그인·비밀번호 없이 첫 진입 자동 저장)
 * 구글 로그인을 쓰지 않는다. 앱을 열면 함께 배포된 자료를 이 기기에 자동으로 저장한다.
 *
 *  - IndexedDB('my-bible-offline-v1')
 *      versions 스토어 — 성경 5종(개역개정·표준새번역·현대어성경·현대인의성경·우리말성경) JSON 본문 텍스트
 *      meta 스토어     — package 요약(저장일·총 크기·역본별 크기·데이터 수)
 *  - Cache Storage('my-bible-data-v2') — 내장 개역한글 66권(data/krv)·원어분해 66권(data/orig)·
 *      원어사전(strongs)·문법해설(morph-ko)·사용 구절 색인(strong-verses) 136개 파일
 *      (서비스 워커 precacheData() 에 OFFLINE_PRECACHE_DATA 메시지로 일괄 프리캐시)
 *
 *  첫 진입 autoInstall():
 *      ① 개역개정을 가장 먼저 받아 저장한다 → bible.js 가 바로 본문을 띄운다.
 *      ② 나머지 4종 역본을 차례로 저장한다(도중에 그 역본을 고르면 같은 요청을 합쳐 바로 보여 준다).
 *      ③ 개역한글 66권 + meta → 원어사전·원어분해 66권 → package 메타 기록.
 *  이후 재방문·오프라인에서는 IndexedDB 와 Cache Storage 만으로 6종 역본·원어사전이 전부 동작한다.
 */
(function () {
  'use strict';
  var S = (window.SEOJAE = window.SEOJAE || {});
  var CONF = window.MY_BIBLE_CONF || {};

  var OFF_DB = 'my-bible-offline-v1';
  var OFF_V = 'versions';          // key(gkj·rnksv·modern·klb·kb) → { key, name, text, bytes, savedAt }
  var OFF_M = 'meta';              // key('package') → { key, savedAt, totalBytes, versions, data }
  var OFF_CACHE = 'my-bible-data-v2';
  var OFF_STEPS = 7;

  var VERSIONS = (CONF.VERSIONS && CONF.VERSIONS.length) ? CONF.VERSIONS.slice() : [
    { key: 'gkj',    label: '개역개정',     file: 'gkj.json' },
    { key: 'rnksv',  label: '표준새번역',   file: 'rnksv.json' },
    { key: 'modern', label: '현대어성경',   file: 'modern.json' },
    { key: 'klb',    label: '현대인의성경', file: 'klb.json' },
    { key: 'kb',     label: '우리말성경',   file: 'kb.json' }
  ];
  var VER_BY_KEY = {};
  VERSIONS.forEach(function (v) { v.url = './data/versions/' + v.file; VER_BY_KEY[v.key] = v; });

  var offAvail = false;            // 이 기기에 저장된 역본이 하나라도 있는가(동기 확인용)
  var offMem = {};                 // key → 파싱한 역본 객체(메모리 캐시)
  var inflight = {};               // key → 같은 역본 요청 합치기
  var offDbP = null;

  function LSget(k) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function LSset(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  // ══════════ IndexedDB('my-bible-offline-v1') ══════════
  function offDB() {
    if (offDbP) return offDbP;
    offDbP = new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(new Error('IndexedDB를 쓸 수 없습니다')); return; }
      var rq = indexedDB.open(OFF_DB, 1);
      rq.onupgradeneeded = function () {
        var db = rq.result;
        if (!db.objectStoreNames.contains(OFF_V)) db.createObjectStore(OFF_V, { keyPath: 'key' });
        if (!db.objectStoreNames.contains(OFF_M)) db.createObjectStore(OFF_M, { keyPath: 'key' });
      };
      rq.onsuccess = function () { res(rq.result); };
      rq.onerror = function () { offDbP = null; rej(rq.error || new Error('IndexedDB 열기 실패')); };
      rq.onblocked = function () { offDbP = null; rej(new Error('IndexedDB blocked')); };
    });
    return offDbP;
  }
  function offTx(store, mode, fn) {
    return offDB().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction(store, mode);
        var rq;
        try { rq = fn(tx.objectStore(store), tx); } catch (e) { rej(e); return; }
        tx.oncomplete = function () { res(rq && rq.result !== undefined ? rq.result : undefined); };
        tx.onerror = function () { rej(tx.error || new Error('IndexedDB 오류')); };
        tx.onabort = function () { rej(tx.error || new Error('IndexedDB 중단')); };
      });
    });
  }
  function offGet(store, key) { return offTx(store, 'readonly', function (s) { return s.get(key); }).then(function (v) { return v || null; }); }
  function offPut(store, val) { return offTx(store, 'readwrite', function (s) { return s.put(val); }).then(function () { return val; }); }
  function offDel(store, key) { return offTx(store, 'readwrite', function (s) { return s.delete(key); }).then(function () { return true; }); }
  function offKeys(store) { return offTx(store, 'readonly', function (s) { return s.getAllKeys(); }).then(function (k) { return k || []; }); }
  function offClearStore(store) { return offTx(store, 'readwrite', function (s) { return s.clear(); }).then(function () { return true; }); }

  function byteLen(s) { try { return new Blob([s]).size; } catch (e) { return (s || '').length * 3; } }

  function fmtBytes(n) {
    n = +n || 0;
    if (n >= 1024 * 1024 * 1024) return (n / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
    if (n >= 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + ' MB';
    if (n >= 1024) return Math.round(n / 1024) + ' KB';
    return n + ' B';
  }

  function validVersion(obj) {
    return !!(obj && typeof obj === 'object' && obj.books && typeof obj.books === 'object' && Object.keys(obj.books).length >= 60);
  }

  /** IndexedDB에 저장된 역본(파싱한 객체) — 없거나 깨졌으면 null. 네트워크를 보지 않는다. */
  function offGetVersion(key) {
    if (offMem[key]) return Promise.resolve(offMem[key]);
    return offGet(OFF_V, key).then(function (rec) {
      if (!rec || !rec.text) return null;
      try {
        var obj = JSON.parse(rec.text);
        if (!validVersion(obj)) return null;
        offMem[key] = obj; offAvail = true;
        return obj;
      } catch (e) { return null; }
    }).catch(function () { return null; });
  }

  /** 오프라인 패키지 상태 — { complete, savedAt, totalBytes, dataBytes, count, versions[], pkg } */
  function offInfo() {
    return Promise.all([offGet(OFF_M, 'package'), offKeys(OFF_V)]).then(function (a) {
      var pkg = a[0], keys = a[1] || [];
      var complete = !!(pkg && pkg.key === 'package' && keys.length >= VERSIONS.length);
      if (keys.length) offAvail = true;
      return {
        complete: complete,
        savedAt: pkg ? (pkg.savedAt || 0) : 0,
        totalBytes: pkg ? (pkg.totalBytes || 0) : 0,
        dataBytes: pkg && pkg.data ? (pkg.data.bytes || 0) : 0,
        count: keys.length, versions: keys, pkg: pkg || null
      };
    }).catch(function () {
      return { complete: false, savedAt: 0, totalBytes: 0, dataBytes: 0, count: 0, versions: [], pkg: null };
    });
  }

  function offHasPack() {
    return offInfo().then(function (i) { offAvail = i.count > 0; return i.complete; });
  }

  function fetchBookIds() {
    return fetch('./data/meta.json', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('meta.json ' + r.status);
      return r.json();
    }).then(function (m) {
      return ((m && m.books) || []).map(function (b) { return b.id; }).filter(Boolean);
    });
  }

  function swWorker() {
    if (!('serviceWorker' in navigator)) return Promise.resolve(null);
    if (navigator.serviceWorker.controller) return Promise.resolve(navigator.serviceWorker.controller);
    return navigator.serviceWorker.ready.then(function (reg) { return reg.active || null; }).catch(function () { return null; });
  }

  // 서비스 워커가 없거나 응답하지 않으면 페이지에서 CacheStorage(my-bible-data-v2)에 직접 저장
  function directPrecache(urls, onProgress) {
    if (!window.caches) return Promise.reject(new Error('캐시를 쓸 수 없는 브라우저입니다'));
    return caches.open(OFF_CACHE).then(function (cache) {
      var st = { ok: 0, total: urls.length, bytes: 0, failed: [] };
      function pass(list) {
        var idx = 0;
        function one() {
          if (idx >= list.length) return Promise.resolve();
          var u = list[idx++];
          return fetch(u, { cache: 'reload' }).then(function (r) {
            if (!r.ok) throw new Error('status ' + r.status);
            var ct = r.headers.get('Content-Type') || 'application/json';
            return r.arrayBuffer().then(function (buf) {
              st.bytes += buf.byteLength;
              return cache.put(u, new Response(buf, { status: 200, headers: { 'Content-Type': ct } }));
            });
          }).then(function () { st.ok++; }, function () { st.failed.push(u); }).then(function () {
            if (onProgress) onProgress(st.ok, st.total, st.bytes);
            return one();
          });
        }
        var ws = [];
        for (var i = 0; i < Math.min(4, list.length); i++) ws.push(one());
        return Promise.all(ws);
      }
      return pass(urls).then(function () {
        if (!st.failed.length) return;
        var retry = st.failed.slice(); st.failed = [];
        return pass(retry);
      }).then(function () { return { done: st.ok, total: st.total, failed: st.failed, bytes: st.bytes }; });
    });
  }

  /** sw.js 의 precacheData() 를 OFFLINE_PRECACHE_DATA 메시지로 불러 DATA_CACHE 를 채운다 */
  function precacheViaSW(urls, onProgress) {
    return swWorker().then(function (sw) {
      if (!sw || !sw.postMessage) return directPrecache(urls, onProgress);
      return new Promise(function (res, rej) {
        var ch;
        try { ch = new MessageChannel(); } catch (e) { res(directPrecache(urls, onProgress)); return; }
        var id = 'p' + Date.now() + '_' + Math.floor(Math.random() * 1e6);
        var settled = false, started = false;
        var ack = setTimeout(function () {                 // 서비스 워커가 메시지에 응답하지 않으면(옛 워커 등) 직접 저장
          if (!started && !settled) { settled = true; try { ch.port1.close(); } catch (e) {} res(directPrecache(urls, onProgress)); }
        }, 4000);
        var guard = setTimeout(function () {
          if (!settled) { settled = true; try { ch.port1.close(); } catch (e) {} rej(new Error('서비스 워커 응답 없음')); }
        }, 8 * 60 * 1000);
        function finish(fn, v) { if (settled) return; settled = true; clearTimeout(ack); clearTimeout(guard); try { ch.port1.close(); } catch (e) {} fn(v); }
        ch.port1.onmessage = function (ev) {
          var d = ev.data || {};
          if (d.id !== id) return;
          if (d.type === 'OFFLINE_PRECACHE_START') { started = true; clearTimeout(ack); }
          else if (d.type === 'OFFLINE_PRECACHE_PROGRESS') { started = true; clearTimeout(ack); if (onProgress) onProgress(d.done, d.total, d.bytes); }
          else if (d.type === 'OFFLINE_PRECACHE_DONE') finish(res, { done: d.done, total: d.total, failed: d.failed || [], bytes: d.bytes || 0 });
          else if (d.type === 'OFFLINE_PRECACHE_ERROR') finish(rej, new Error(d.message || '오프라인 데이터를 저장하지 못했습니다'));
        };
        try { sw.postMessage({ type: 'OFFLINE_PRECACHE_DATA', id: id, urls: urls }, [ch.port2]); }
        catch (e) { clearTimeout(ack); clearTimeout(guard); settled = true; res(directPrecache(urls, onProgress)); }
      });
    });
  }

  // ══════════ 성경 5종 — 로컬 우선(IndexedDB → 배포 파일 → 저장) ══════════
  function fireVersionReady(key, bytes) {
    try { window.dispatchEvent(new CustomEvent('mybible:version', { detail: { key: key, bytes: bytes || 0 } })); } catch (e) {}
  }

  /** 역본 하나를 이 기기에 준비한다 — IndexedDB 에 있으면 즉시, 없으면 배포 파일(data/versions/)을 받아 저장. */
  function ensureVersion(key) {
    if (offMem[key]) return Promise.resolve(offMem[key]);
    if (inflight[key]) return inflight[key];
    var v = VER_BY_KEY[key];
    if (!v) return Promise.reject(new Error('알 수 없는 역본: ' + key));
    inflight[key] = offGetVersion(key).then(function (obj) {
      if (obj) return obj;
      function download(opt) {
        return fetch(v.url, opt).then(function (r) {
          if (!r.ok) throw new Error(v.label + ' 자료를 받지 못했습니다 (' + r.status + ')');
          return r.text();
        }).then(function (text) {
          var parsed;
          try { parsed = JSON.parse(text); } catch (e) { throw new Error(v.label + ' 자료 형식이 올바르지 않습니다'); }
          if (!validVersion(parsed)) throw new Error(v.label + ' 자료가 온전하지 않습니다');
          return { parsed: parsed, text: text };
        });
      }
      // v6: ./data/versions/*.json 받기가 한 번 실패하면 캐시를 건너뛰고({ cache: 'reload' }) 1회 자동 재시도
      return download().catch(function () { return download({ cache: 'reload' }); }).then(function (out) {
        var parsed = out.parsed, text = out.text;
        var rec = { key: key, name: v.label, text: text, bytes: byteLen(text), savedAt: Date.now() };
        return offPut(OFF_V, rec).then(function () {
          offMem[key] = parsed; offAvail = true;
          fireVersionReady(key, rec.bytes);
          return parsed;
        });
      });
    }).then(function (obj) { delete inflight[key]; return obj; }, function (err) { delete inflight[key]; throw err; });
    return inflight[key];
  }

  function missingUrls(urls) {
    if (!window.caches) return Promise.resolve(urls.slice());
    return caches.open(OFF_CACHE).then(function (cache) {
      return Promise.all(urls.map(function (u) {
        return cache.match(u, { ignoreSearch: true }).then(function (hit) { return hit ? null : u; });
      }));
    }).then(function (arr) { return arr.filter(Boolean); }).catch(function () { return urls.slice(); });
  }

  /** 내장 개역한글 66권 + 원어사전·원어분해 66권을 DATA_CACHE 에 저장 */
  function saveStaticData(st, emit) {
    return fetchBookIds().then(function (bookIds) {
      var krvUrls = bookIds.map(function (id) { return './data/krv/' + id + '.json'; }).concat(['./data/meta.json']);
      var origUrls = bookIds.map(function (id) { return './data/orig/' + id + '.json'; })
        .concat(['./data/strongs.json', './data/morph-ko.json', './data/strong-verses.json']);
      return missingUrls(krvUrls).then(function (need) {
        if (!need.length) {
          st.data.done += krvUrls.length; st.data.total += krvUrls.length;
          emit({ step: 6, total: OFF_STEPS, label: '개역한글', phase: 'done', done: krvUrls.length, totalFiles: krvUrls.length });
          return null;
        }
        emit({ step: 6, total: OFF_STEPS, label: '개역한글', phase: 'start' });
        return precacheViaSW(need, function (done, total) {
          emit({ step: 6, total: OFF_STEPS, label: '개역한글', phase: 'files', done: done, totalFiles: total });
        }).then(function (r) {
          if (r.failed && r.failed.length) throw new Error('개역한글 파일 ' + r.failed.length + '개를 받지 못했습니다');
          st.data.done += r.done; st.data.total += r.total; st.data.bytes += r.bytes || 0;
          emit({ step: 6, total: OFF_STEPS, label: '개역한글', phase: 'done', done: r.done, totalFiles: r.total });
        });
      }).then(function () {
        return missingUrls(origUrls).then(function (need) {
          if (!need.length) {
            st.data.done += origUrls.length; st.data.total += origUrls.length;
            emit({ step: 7, total: OFF_STEPS, label: '원어사전 · 원어분해', phase: 'done', done: origUrls.length, totalFiles: origUrls.length });
            return null;
          }
          emit({ step: 7, total: OFF_STEPS, label: '원어사전 · 원어분해', phase: 'start' });
          return precacheViaSW(need, function (done, total) {
            emit({ step: 7, total: OFF_STEPS, label: '원어사전 · 원어분해', phase: 'files', done: done, totalFiles: total });
          }).then(function (r) {
            if (r.failed && r.failed.length) throw new Error('원어 자료 ' + r.failed.length + '개를 받지 못했습니다');
            st.data.done += r.done; st.data.total += r.total; st.data.bytes += r.bytes || 0;
            emit({ step: 7, total: OFF_STEPS, label: '원어사전 · 원어분해', phase: 'done', done: r.done, totalFiles: r.total });
          });
        });
      });
    });
  }

  // ══════════ 첫 진입 자동 설치 ══════════
  var installP = null;
  var progCb = null;
  function emitProgress(p) { if (progCb) { try { progCb(p); } catch (e) {} } }

  /** 성경 5종 + 개역한글 66권 + 원어사전 전체를 이 기기에 저장한다. 이미 저장돼 있으면 즉시 끝난다. */
  function autoInstall(onProgress) {
    if (onProgress) progCb = onProgress;
    if (installP) return installP;
    installP = (function () {
      var st = { totalBytes: 0, versions: {}, data: { done: 0, total: 0, bytes: 0 } };
      return offInfo().then(function (info) {
        if (info.complete) return info;                     // 이미 전부 저장됨 — 네트워크를 보지 않는다
        return offDel(OFF_M, 'package').then(function () {
          var chain = Promise.resolve();
          VERSIONS.forEach(function (v, i) {
            chain = chain.then(function () {
              return offGetVersion(v.key).then(function (obj) {
                if (obj) {                                          // 이미 저장된 역본은 건너뛴다(중단 후 재개)
                  return offGet(OFF_V, v.key).then(function (rec) {
                    var b = (rec && rec.bytes) || 0;
                    st.totalBytes += b;
                    st.versions[v.key] = { bytes: b, savedAt: (rec && rec.savedAt) || Date.now(), label: v.label };
                    emitProgress({ step: i + 1, total: OFF_STEPS, label: v.label, phase: 'done', bytes: b });
                  });
                }
                emitProgress({ step: i + 1, total: OFF_STEPS, label: v.label, phase: 'start' });
                return ensureVersion(v.key).then(function () {
                  delete offMem[v.key];                             // 파싱 객체는 필요할 때 다시 읽는다(메모리 절약)
                  return offGet(OFF_V, v.key).then(function (rec) {
                    var b = (rec && rec.bytes) || 0;
                    st.totalBytes += b;
                    st.versions[v.key] = { bytes: b, savedAt: (rec && rec.savedAt) || Date.now(), label: v.label };
                    emitProgress({ step: i + 1, total: OFF_STEPS, label: v.label, phase: 'done', bytes: b });
                  });
                });
              });
            });
          });
          return chain;
        }).then(function () { return saveStaticData(st, emitProgress); })
          .then(function () {
            var pkg = { key: 'package', savedAt: Date.now(), totalBytes: st.totalBytes + st.data.bytes, versions: st.versions, data: st.data };
            return offPut(OFF_M, pkg).then(function () {
              offAvail = true;
              return offInfo().then(function (out) { out.pkg = pkg; return out; });
            });
          });
      });
    })();
    installP.catch(function () { installP = null; });       // 실패하면 다음에 다시 시도할 수 있게
    return installP;
  }

  /** 저장 비우기 — IndexedDB(versions·meta)와 DATA_CACHE(my-bible-data-v2)를 지운다 */
  function offClear() {
    return Promise.all([offClearStore(OFF_V).catch(function () {}), offClearStore(OFF_M).catch(function () {})]).then(function () {
      offMem = {}; offAvail = false; installP = null;
      if (window.caches && caches.delete) {
        return caches.delete(OFF_CACHE).catch(function () { return false; });
      }
      return false;
    }).then(function () { return true; });
  }

  // 성경 5종 API — 모두 로컬 우선(IndexedDB → 배포 파일)
  function bibleKrv() { return ensureVersion('gkj'); }
  function bibleModern() { return ensureVersion('modern'); }
  function bibleRnksv() { return ensureVersion('rnksv'); }
  function bibleKlb() { return ensureVersion('klb'); }
  function bibleKb() { return ensureVersion('kb'); }

  // ── UI가 부르는 함수들 ─────────────────────────────────────
  var API = {
    bibleKrv: function () { return bibleKrv(); },
    bibleModern: function () { return bibleModern(); },
    bibleRnksv: function () { return bibleRnksv(); },
    bibleKlb: function () { return bibleKlb(); },
    bibleKb: function () { return bibleKb(); }
  };

  S.API = API;
  S.Data = {
    bibleKrv: bibleKrv, bibleModern: bibleModern, bibleRnksv: bibleRnksv,
    bibleKlb: bibleKlb, bibleKb: bibleKb
  };
  S.Offline = {
    DB_NAME: OFF_DB, DATA_CACHE: OFF_CACHE, STEPS: OFF_STEPS, VERSIONS: VERSIONS,
    hasPack: offHasPack,
    isAvailable: function () { return offAvail; },
    info: offInfo,
    getVersion: offGetVersion,
    ensureVersion: ensureVersion,
    autoInstall: autoInstall,
    saveAll: autoInstall,
    clear: offClear,
    precacheData: precacheViaSW,
    formatBytes: fmtBytes
  };
})();
