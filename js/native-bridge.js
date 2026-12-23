/* 나의성경 — 안드로이드 앱(Media3 ExoPlayer) 브리지 (v11)
 *
 * 앱(WebView) 안에서만 window.MyBibleNative 가 주입된다.
 * 웹 브라우저에서는 이 파일이 아무 일도 하지 않고 window.MyBibleBridge = null 로 끝난다.
 *
 *  · bible.js 는 window.MyBibleBridge && window.MyBibleBridge.isNative 일 때만 AI 음성 재생을
 *    이 브리지(네이티브 ExoPlayer + MediaSessionService)로 보낸다.
 *  · 네이티브 → 웹 이벤트는 window.__myBibleNativeEvent(json) 로 들어온다.
 *      { type:'state', state:'playing'|'paused'|'buffering'|'idle'|'ended', position, duration, rate }
 *      { type:'pos', position, duration }
 *      { type:'ended' }
 *      { type:'error', error }
 */
(function () {
  'use strict';
  var N = null;
  try { N = window.MyBibleNative || null; } catch (e) { N = null; }
  if (!N || typeof N.playChapter !== 'function') { window.MyBibleBridge = null; return; }

  var listeners = [];
  var lastEvent = null;

  function parseState(s) {
    try { return JSON.parse(s); } catch (e) { return null; }
  }

  window.__myBibleNativeEvent = function (payload) {
    var ev = null;
    if (typeof payload === 'string') ev = parseState(payload);
    else if (payload && typeof payload === 'object') ev = payload;
    if (!ev || !ev.type) return;
    lastEvent = ev;
    for (var i = 0; i < listeners.length; i++) {
      try { listeners[i](ev); } catch (e) {}
    }
  };

  window.MyBibleBridge = {
    isNative: true,
    platform: 'android-media3',
    // playChapter(url, title, artist, album, rate, startSec) → 네이티브 ExoPlayer 재생
    play: function (url, title, artist, album, rate, startSec) {
      try {
        return N.playChapter(String(url || ''), String(title || ''), String(artist || ''),
          String(album || ''), Number(rate) || 1, Number(startSec) || 0);
      } catch (e) { return 'error'; }
    },
    pause: function () { try { return N.pause(); } catch (e) { return 'error'; } },
    resume: function () { try { return N.resume(); } catch (e) { return 'error'; } },
    stop: function () { try { return N.stop(); } catch (e) { return 'error'; } },
    seek: function (sec) { try { return N.seekTo(Number(sec) || 0); } catch (e) { return 'error'; } },
    setRate: function (r) { try { return N.setRate(Number(r) || 1); } catch (e) { return 'error'; } },
    // getState() → { state, position, duration, buffered, rate, hasMedia, error } (네이티브가 0.3초마다 갱신한 스냅샷)
    getState: function () { try { return parseState(N.getState()) || {}; } catch (e) { return {}; } },
    on: function (fn) { if (typeof fn === 'function') listeners.push(fn); },
    last: function () { return lastEvent; },
    version: function () { try { return String(N.appVersion()); } catch (e) { return ''; } }
  };
})();
