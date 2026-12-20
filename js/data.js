/* 나의성경 — 드라이브 자료층
 * 성경 본문(드라이브 비공개 역본 5종)은 오직 로그인한 구글 계정의 드라이브 REST API로만 받는다.
 * 저장소(공개 코드)에는 성경 본문도, 파일 ID도, 키도 두지 않는다 — 이름으로 찾아 쓴다.
 * (내장 개역한글·원어 데이터는 ./data/ 의 정적 파일)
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

  /** 앱 설정(역본 파일 ID) — 동주 님 드라이브의 비공개 파일에서 읽는다(한 번 읽고 기억) */
  var settingsP = null;
  function appSettings() {
    if (settingsP) return settingsP;
    settingsP = getText(CONF.FILES.settings).then(function (t) { return JSON.parse(t) || {}; })
      .catch(function (e) {
        settingsP = null;
        if (e && (e.code === 'AUTH' || e.code === 'ACCOUNT')) throw e;
        return {};
      });
    return settingsP;
  }

  /** 드라이브 비공개 성경(개역개정·표준새번역·현대어성경·현대인의성경·우리말성경) — 사역서재_찾기/웹앱/ 폴더.
   *  설정 파일(사역서재_설정.json)의 ID(예: bibleKrvId·bibleModernId·bibleRnksvId)가 있으면 그 ID로 바로 받고,
   *  없거나 낡았으면 이름(개역개정.json…)으로 찾는다. 본문은 저장소에 절대 넣지 않는다. */
  function bibleFile(settingsIdKey, fileName) {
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
    }).then(function (t) { return JSON.parse(t); });
  }
  function bibleKrv() { return bibleFile('bibleKrvId', CONF.FILES.bibleKrv); }
  function bibleModern() { return bibleFile('bibleModernId', CONF.FILES.bibleModern); }
  function bibleRnksv() { return bibleFile('bibleRnksvId', CONF.FILES.bibleRnksv); }
  function bibleKlb() { return bibleFile('bibleKlbId', CONF.FILES.bibleKlb); }
  function bibleKb() { return bibleFile('bibleKbId', CONF.FILES.bibleKb); }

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
})();
