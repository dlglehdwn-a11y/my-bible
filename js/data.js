/* 나의성경 — 자료층 (드라이브 + 오프라인 패키지)
 * 성경 본문(드라이브 비공개 역본 5종)은 로그인한 구글 계정의 드라이브 REST API로 받는다.
 * 저장소(공개 코드)에는 성경 본문도, 파일 ID도, 키도 두지 않는다 — 이름으로 찾아 쓴다.
 * (내장 개역한글·원어 데이터는 ./data/ 의 정적 파일)
 *
 * v2 오프라인 패키지 — IndexedDB('my-bible-offline-v1')
 *  - [📦 전체 오프라인 저장]을 누르면 드라이브 비공개 역본 5종(개역개정·표준새번역·현대어성경·현대인의성경·우리말성경)의
 *    JSON 본문과 사역서재_설정.json 메타를 IndexedDB 의 versions·meta 스토어에 통째로 저장한다.
 *  - bibleKrv()·bibleModern()·bibleRnksv()·bibleKlb()·bibleKb() 는 IndexedDB 에 저장된 본문이 있으면
 *    네트워크·구글 토큰 없이 즉시 그 본문을 돌려준다.
 *  - 개역한글 66권·원어분해 66권·원어사전(strongs)·문법해설(morph-ko)·사용 구절 색인(strong-verses) 같은
 *    data/ 정적 자료는 sw.js 의 DATA_CACHE('my-bible-data-v2')에 OFFLINE_PRECACHE_DATA 메시지로 일괄
 *    프리캐시한다(precacheData — 서비스 워커가 없으면 CacheStorage 에 직접 저장).
 */
(function () {
  'use strict';
  var S = (window.SEOJAE = window.SEOJAE || {});
  var CONF = window.SEOJAE_CONF;
  var API_ROOT = 'https://www.googleapis.com/drive/v3';
  var ID_KEY = 'seojae.ids';

  var ids = LSget(ID_KEY) || {};
  var inflight = {};                  // 같은 파일 동시 요청 합치기

  function LSget(k) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function LSset(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  function authError(cause) {
    var e = new Error('구글 로그인이 만료됐어요');
    e.code = 'AUTH';
    if (cause) e.cause = cause;
    return e;
  }

  // ══════════ 오프라인 패키지 — IndexedDB('my-bible-offline-v1') ══════════
  var OFF_DB = 'my-bible-offline-v1';
  var OFF_V = 'versions';          // key(gkj·rnksv·modern·klb·kb) → { key, name, text, bytes, savedAt }
  var OFF_M = 'meta';              // key('settings'·'package') → { key, name, text/…, bytes, savedAt }
  var OFF_CACHE = 'my-bible-data-v2';
  var OFF_STEPS = 7;
  var OFF_VER = [
    { key: 'gkj',    idKey: 'bibleKrvId',    file: CONF.FILES.bibleKrv,    label: '개역개정' },
    { key: 'rnksv',  idKey: 'bibleRnksvId',  file: CONF.FILES.bibleRnksv,  label: '표준새번역' },
    { key: 'modern', idKey: 'bibleModernId', file: CONF.FILES.bibleModern, label: '현대어성경' },
    { key: 'klb',    idKey: 'bibleKlbId',    file: CONF.FILES.bibleKlb,    label: '현대인의성경' },
    { key: 'kb',     idKey: 'bibleKbId',     file: CONF.FILES.bibleKb,     label: '우리말성경' }
  ];
  var offAvail = false;            // 이 기기에 저장된 역본이 하나라도 있는가(동기 확인용)
  var offMem = {};                 // key → 파싱한 역본 객체(메모리 캐시)
  var offDbP = null;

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
  function offGetText(store, key) {
    return offGet(store, key).then(function (rec) { return rec && rec.text ? rec.text : null; }).catch(function () { return null; });
  }

  function byteLen(s) { try { return new Blob([s]).size; } catch (e) { return (s || '').length * 3; } }

  function fmtBytes(n) {
    n = +n || 0;
    if (n >= 1024 * 1024 * 1024) return (n / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
    if (n >= 1024 * 1024) return (n / (1024 * 1024)).toFixed(1) + ' MB';
    if (n >= 1024) return Math.round(n / 1024) + ' KB';
    return n + ' B';
  }

  /** IndexedDB에 저장된 역본(파싱한 객체) — 없으면 null. 네트워크·토큰을 보지 않는다. */
  function offGetVersion(key) {
    if (offMem[key]) return Promise.resolve(offMem[key]);
    return offGet(OFF_V, key).then(function (rec) {
      if (!rec || !rec.text) return null;
      try { var obj = JSON.parse(rec.text); offMem[key] = obj; return obj; } catch (e) { return null; }
    }).catch(function () { return null; });
  }

  /** 오프라인 패키지 상태 — { complete, savedAt, totalBytes, dataBytes, count, versions[], pkg } */
  function offInfo() {
    return Promise.all([offGet(OFF_M, 'package'), offKeys(OFF_V)]).then(function (a) {
      var pkg = a[0], keys = a[1] || [];
      var complete = !!(pkg && pkg.key === 'package' && keys.length >= OFF_VER.length);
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

  /** 완료된 오프라인 패키지가 있는가 — 확인하며 '이 기기에 저장된 역본 있음' 플래그(offAvail)를 갱신한다 */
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

  /** 전체 오프라인 저장 — 7단계: ①~⑤ 드라이브 역본 5종 → ⑥ 개역한글 66권 → ⑦ 원어사전·원어분해 66권 */
  function offSaveAll(onProgress) {
    function prog(o) { if (onProgress) { try { onProgress(o); } catch (e) {} } }
    var st = { totalBytes: 0, versions: {}, data: { done: 0, total: 0, bytes: 0 } };

    function saveSettings() {
      return getText(CONF.FILES.settings).then(function (t) {
        return offPut(OFF_M, { key: 'settings', name: CONF.FILES.settings, text: t, bytes: byteLen(t), savedAt: Date.now() })
          .then(function () { settingsP = null; });
      }).catch(function (e) {
        settingsP = null;
        if (e && (e.code === 'AUTH' || e.code === 'ACCOUNT')) throw e;   // 설정 파일이 없어도 이름으로 찾아 저장한다
      });
    }

    function saveVer(i) {
      if (i >= OFF_VER.length) return Promise.resolve();
      var v = OFF_VER[i];
      prog({ step: i + 1, total: OFF_STEPS, label: v.label, phase: 'start' });
      return bibleFileText(v.idKey, v.file).then(function (text) {
        var rec = { key: v.key, name: v.file, text: text, bytes: byteLen(text), savedAt: Date.now() };
        return offPut(OFF_V, rec).then(function () {
          st.totalBytes += rec.bytes;
          st.versions[v.key] = { bytes: rec.bytes, savedAt: rec.savedAt, label: v.label, name: v.file };
          try { delete offMem[v.key]; } catch (e) {}
          prog({ step: i + 1, total: OFF_STEPS, label: v.label, phase: 'done', bytes: rec.bytes });
          return saveVer(i + 1);
        });
      });
    }

    function saveData() {
      return fetchBookIds().then(function (bookIds) {
        var krvUrls = bookIds.map(function (id) { return './data/krv/' + id + '.json'; }).concat(['./data/meta.json']);
        var origUrls = bookIds.map(function (id) { return './data/orig/' + id + '.json'; })
          .concat(['./data/strongs.json', './data/morph-ko.json', './data/strong-verses.json']);
        prog({ step: 6, total: OFF_STEPS, label: '개역한글', phase: 'start' });
        return precacheViaSW(krvUrls, function (done, total) {
          prog({ step: 6, total: OFF_STEPS, label: '개역한글', phase: 'files', done: done, totalFiles: total });
        }).then(function (r) {
          if (r.failed && r.failed.length) throw new Error('개역한글 파일 ' + r.failed.length + '개를 받지 못했습니다');
          st.data.done += r.done; st.data.total += r.total; st.data.bytes += r.bytes || 0;
          prog({ step: 6, total: OFF_STEPS, label: '개역한글', phase: 'done', done: r.done, totalFiles: r.total });
          prog({ step: 7, total: OFF_STEPS, label: '원어사전 · 원어분해', phase: 'start' });
          return precacheViaSW(origUrls, function (done, total) {
            prog({ step: 7, total: OFF_STEPS, label: '원어사전 · 원어분해', phase: 'files', done: done, totalFiles: total });
          });
        }).then(function (r) {
          if (r.failed && r.failed.length) throw new Error('원어 자료 ' + r.failed.length + '개를 받지 못했습니다');
          st.data.done += r.done; st.data.total += r.total; st.data.bytes += r.bytes || 0;
          prog({ step: 7, total: OFF_STEPS, label: '원어사전 · 원어분해', phase: 'done', done: r.done, totalFiles: r.total });
        });
      });
    }

    return ensureToken()
      .then(function () { return offDel(OFF_M, 'package'); })      // 저장 시작 — 예전 '저장 완료' 표시를 먼저 지운다
      .then(saveSettings)
      .then(function () { return saveVer(0); })
      .then(saveData)
      .then(function () {
        var pkg = { key: 'package', savedAt: Date.now(), totalBytes: st.totalBytes + st.data.bytes, versions: st.versions, data: st.data };
        return offPut(OFF_M, pkg).then(function () {
          offAvail = true;
          return offInfo().then(function (info) { info.pkg = pkg; return info; });
        });
      });
  }

  /** 오프라인 저장 비우기 — IndexedDB(versions·meta)와 DATA_CACHE(my-bible-data-v2)를 지운다 */
  function offClear() {
    return Promise.all([offClearStore(OFF_V).catch(function () {}), offClearStore(OFF_M).catch(function () {})]).then(function () {
      offMem = {}; offAvail = false;
      if (window.caches && caches.delete) {
        return caches.delete(OFF_CACHE).catch(function () { return false; });
      }
      return false;
    }).then(function () { return true; });
  }

  // 요청 전에 쓸 토큰 확보 — 만료됐으면 무음 갱신(requestAccessToken({prompt:''}))을 1회 시도한다
  function ensureToken() {
    var t = '';
    try { t = S.Auth.token(); } catch (e) { t = ''; }
    if (t) return Promise.resolve(t);
    return S.Auth.refresh().catch(function (e) {
      if (e && (e.code === 'AUTH' || e.code === 'ACCOUNT')) throw e;
      throw authError(e);
    });
  }

  // Authorization 를 붙여 fetch 하고, 401 이면 무음 갱신을 강제로 한 번 더 받아 같은 요청을 그대로 재시도한다.
  function authedFetch(url, opts, forced) {
    opts = opts || {};
    return ensureToken().then(function (t) {
      var o = {}, h = {};
      for (var k in opts) o[k] = opts[k];
      for (var hk in (opts.headers || {})) h[hk] = opts.headers[hk];
      h.Authorization = 'Bearer ' + t;
      o.headers = h;
      return fetch(url, o);
    }).then(function (r) {
      if (r.status !== 401) return r;
      try { if (r.body && r.body.cancel) r.body.cancel(); } catch (e) {}
      if (forced) throw authError('401');
      return S.Auth.refresh(true).catch(function (e) {
        if (e && (e.code === 'AUTH' || e.code === 'ACCOUNT')) throw e;
        throw authError(e);
      }).then(function () {
        return authedFetch(url, opts, true);
      });
    });
  }

  function drive(path, params) {
    var qs = params ? ('?' + new URLSearchParams(params).toString()) : '';
    return authedFetch(API_ROOT + path + qs).then(function (r) {
      if (!r.ok) {
        return r.text().then(function (t) {
          var msg = '드라이브 응답 ' + r.status;
          try { var j = JSON.parse(t); if (j.error && j.error.message) msg += ' — ' + j.error.message; } catch (e) {}
          throw new Error(msg);
        });
      }
      return r;
    });
  }

  function findId(name, force) {
    var hit = ids[name];
    if (hit && !force) return Promise.resolve(hit);
    var q = "name = '" + String(name).replace(/'/g, "\\'") + "' and trashed = false";
    return drive('/files', {
      q: q, fields: 'files(id,name,modifiedTime,size)', orderBy: 'modifiedTime desc', pageSize: 10,
      supportsAllDrives: true, includeItemsFromAllDrives: true
    }).then(function (r) { return r.json(); }).then(function (j) {
      var f = (j.files || [])[0];
      if (!f) throw new Error('드라이브에서 「' + name + '」 파일을 찾지 못했습니다');
      ids[name] = f.id; LSset(ID_KEY, ids);
      return f.id;
    });
  }

  function getText(name, force) {
    var key = 'file:' + name;
    if (inflight[key]) return inflight[key];
    inflight[key] = findId(name, force).then(function (id) {
      return drive('/files/' + encodeURIComponent(id), { alt: 'media', supportsAllDrives: true });
    }).then(function (r) { return r.text(); }).then(function (t) {
      delete inflight[key];
      return t;
    }).catch(function (e) {
      delete inflight[key];
      // 저장해 둔 ID가 낡았으면 이름으로 다시 찾아 한 번 더
      if (/ 404 /.test(' ' + e.message + ' ') || /404/.test(e.message)) {
        delete ids[name]; LSset(ID_KEY, ids);
        return findId(name, true).then(function (id) {
          return drive('/files/' + encodeURIComponent(id), { alt: 'media', supportsAllDrives: true });
        }).then(function (r) { return r.text(); });
      }
      throw e;
    });
    return inflight[key];
  }

  /** 앱 설정(역본 파일 ID) — 오프라인 패키지에 저장해 둔 사역서재_설정.json(IndexedDB meta)을 먼저 보고,
   *  없으면 동주 님 드라이브의 비공개 파일에서 읽는다(한 번 읽고 기억) */
  var settingsP = null;
  function appSettings() {
    if (settingsP) return settingsP;
    settingsP = offGetText(OFF_M, 'settings').then(function (cached) {
      if (cached) { try { var o = JSON.parse(cached); if (o && typeof o === 'object') return o; } catch (e) {} }
      return null;
    }).then(function (cached) {
      if (cached) return cached;
      return getText(CONF.FILES.settings).then(function (t) { return JSON.parse(t) || {}; });
    }).catch(function (e) {
      settingsP = null;
      if (e && (e.code === 'AUTH' || e.code === 'ACCOUNT')) throw e;
      return {};
    });
    return settingsP;
  }

  /** 드라이브 비공개 성경(개역개정·표준새번역·현대어성경·현대인의성경·우리말성경) 본문 텍스트 — 사역서재_찾기/웹앱/ 폴더.
   *  설정 파일(사역서재_설정.json)의 ID(예: bibleKrvId·bibleModernId·bibleRnksvId)가 있으면 그 ID로 바로 받고,
   *  없거나 낡았으면 이름(개역개정.json…)으로 찾는다. 본문은 저장소에 절대 넣지 않는다. */
  function bibleFileText(settingsIdKey, fileName) {
    function byId(id) {
      return drive('/files/' + encodeURIComponent(id), { alt: 'media', supportsAllDrives: true })
        .then(function (r) { return r.text(); });
    }
    return appSettings().then(function (st) {
      if (st && st[settingsIdKey]) {
        return byId(st[settingsIdKey]).catch(function (e) {
          if (e && (e.code === 'AUTH' || e.code === 'ACCOUNT')) throw e;
          delete ids[fileName]; LSset(ID_KEY, ids);
          return getText(fileName, true);
        });
      }
      return getText(fileName);
    });
  }
  function bibleFile(settingsIdKey, fileName) {
    return bibleFileText(settingsIdKey, fileName).then(function (t) { return JSON.parse(t); });
  }
  // IndexedDB에 저장된 오프라인 본문이 있으면 네트워크·구글 토큰 없이 즉시 반환한다
  function bibleOfflineFirst(key, settingsIdKey, fileName) {
    return offGetVersion(key).then(function (obj) {
      if (obj) return obj;
      return bibleFile(settingsIdKey, fileName);
    });
  }
  function bibleKrv() { return bibleOfflineFirst('gkj', 'bibleKrvId', CONF.FILES.bibleKrv); }
  function bibleModern() { return bibleOfflineFirst('modern', 'bibleModernId', CONF.FILES.bibleModern); }
  function bibleRnksv() { return bibleOfflineFirst('rnksv', 'bibleRnksvId', CONF.FILES.bibleRnksv); }
  function bibleKlb() { return bibleOfflineFirst('klb', 'bibleKlbId', CONF.FILES.bibleKlb); }
  function bibleKb() { return bibleOfflineFirst('kb', 'bibleKbId', CONF.FILES.bibleKb); }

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
    appSettings: appSettings, findId: findId, getText: getText,
    bibleKrv: bibleKrv, bibleModern: bibleModern, bibleRnksv: bibleRnksv,
    bibleKlb: bibleKlb, bibleKb: bibleKb
  };
  S.Offline = {
    DB_NAME: OFF_DB, DATA_CACHE: OFF_CACHE, STEPS: OFF_STEPS,
    hasPack: offHasPack,
    isAvailable: function () { return offAvail; },
    info: offInfo,
    getVersion: offGetVersion,
    saveAll: offSaveAll,
    clear: offClear,
    precacheData: precacheViaSW,
    formatBytes: fmtBytes
  };
})();
