/* 나의성경 — 앱 껍데기 (v1)
 * 성경·원어 화면(js/bible.js · js/bible-tools.js)을 감싸는 최소 껍데기.
 *  - 로그인 만료 안내(다시 로그인하기) — 1시간 토큰이 풀리면 그 자리에서 다시 연다
 *  - 폰·브라우저 뒤로가기(히스토리)로 겹쳐 열린 시트를 한 겹씩 닫기
 *  - 밝기(테마) · 오른쪽 아래 최상단 이동(↑) · 설정 · 새 판 확인 · 시작
 * 디지털 서재(책 목록·리더·PDF) 코드는 넣지 않는다.
 */
(function(){
  'use strict';
  var $ = function(s){ return document.querySelector(s); };
  var $$ = function(s){ return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var LS = {
    get: function(k, d){ try{ var v = localStorage.getItem('seojae.'+k); return v===null? d : JSON.parse(v); }catch(e){ return d; } },
    set: function(k, v){ try{ localStorage.setItem('seojae.'+k, JSON.stringify(v)); }catch(e){} }
  };
  function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  var toastT;
  function toast(msg){ var t=$('#toast'); if(!t) return; t.textContent=msg; t.classList.add('on'); clearTimeout(toastT); toastT=setTimeout(function(){t.classList.remove('on');},1800); }

  // ══════════ 로그인 만료 안내 ══════════
  // 1시간 토큰이 만료되면 data.js 가 먼저 무음 갱신(requestAccessToken({prompt:''}))을 시도한다.
  // 그것도 막히면 code:'AUTH' 오류가 올라오고, 화면의 그 자리에
  //   "구글 로그인이 만료됐어요" + [다시 로그인하기] 버튼을 띄워 뒤로 나갔다 오지 않아도 되게 한다.
  function isAuthErr(e){ return !!(e && (e.code === 'AUTH' || e.code === 'ACCOUNT')); }
  function authExpiredHtml(msg){
    var sub = (msg && msg !== '구글 로그인이 만료됐어요')
      ? esc(msg)
      : '1시간이 지나 구글 로그인이 풀렸어요.<br>아래 버튼을 누르면 이어서 바로 열어 드립니다.';
    return '<div class="auth-exp">'+
      '<div class="auth-ic">🔒</div>'+
      '<b>구글 로그인이 만료됐어요</b>'+
      '<p>'+sub+'</p>'+
      '<button type="button" class="auth-btn">다시 로그인하기</button>'+
      '<p class="auth-sub" hidden></p>'+
    '</div>';
  }
  function showAuthExpired(el, retry, msg){
    if(!el) return;
    if(el.hidden) el.hidden = false;
    el.innerHTML = authExpiredHtml(msg);
    var btn = el.querySelector('.auth-btn');
    var sub = el.querySelector('.auth-sub');
    if(!btn) return;
    btn.onclick = function(){
      btn.disabled = true; btn.textContent = '구글 로그인 확인 중…';
      if(sub){ sub.hidden = true; sub.textContent = ''; }
      var p = (window.SEOJAE && SEOJAE.Auth && SEOJAE.Auth.reauth)
        ? SEOJAE.Auth.reauth()
        : Promise.reject(new Error('로그인 모듈이 없습니다'));
      Promise.resolve(p).then(function(){
        btn.textContent = '여는 중…';
        try { retry(); } catch(e){}
      }).catch(function(err){
        btn.disabled = false; btn.textContent = '다시 로그인하기';
        var m = (err && (err.type || err.message || err.error)) || '로그인하지 못했습니다';
        if(/popup|blocked/i.test(String(m))) m = '로그인 창이 막혔어요. 팝업을 허용한 뒤 다시 눌러 주세요.';
        if(sub){ sub.hidden = false; sub.textContent = '다시 로그인하지 못했어요 — ' + m; }
      });
    };
  }

  // ══════════ 폰 뒤로가기(히스토리) ══════════
  // 겹쳐 열린 화면(절 메뉴·원어 시트·역본비교·목차 검색·기능 모음·사전 상세)을 뒤로가기로 한 겹씩 닫는다.
  // URL 인자 없이(state만) 넘기고, 그것도 막히는 환경에서는 해시(#svN)로 대신한다.
  // 안드로이드 PWA 백버튼: 겹(모달·바텀시트)과 장 이동이 하나씩 history 엔트리로 쌓인다.
  //   pushState({sv:N}, '', '.../#svN') + 주소 해시(#svN) + popstate 로 한 겹씩 되돌린다.
  //   state가 날아가도 해시(#svN)로 되돌릴 깊이를 안다.
  var NAV = { mode: 'none', stack: [], base: '' };
  (function(){
    try {
      NAV.base = window.location.pathname + window.location.search;
      window.history.replaceState({ sv: 0 }, '', NAV.base);
      NAV.mode = 'state';
    } catch(e){
      try {
        if(window.location.hash) window.location.replace(String(window.location.href).replace(/#.*$/, ''));
        NAV.mode = 'hash';
      } catch(e2){ NAV.mode = 'none'; }
    }
  })();
  function navHashDepth(){
    var m = /^#sv(\d+)$/.exec(String((window.location && window.location.hash) || ''));
    return m ? parseInt(m[1], 10) : 0;
  }
  function navPush(layer){
    if(typeof layer === 'string' && NAV.stack.indexOf(layer) >= 0) return;   // 이미 쌓인 겹은 다시 쌓지 않는다(장 이동은 매번 쌓는다)
    NAV.stack.push(layer);
    var n = NAV.stack.length;
    if(NAV.mode === 'state'){
      try { window.history.pushState({ sv: n }, '', NAV.base + '#sv' + n); }
      catch(e){ NAV.mode = 'hash'; }
    }
    if(NAV.mode === 'hash'){
      try { window.location.hash = 'sv' + n; }
      catch(e){ NAV.mode = 'none'; }
    }
  }
  function navApply(layer){                            // 겹 하나를 화면에서 닫기
    if(layer && typeof layer === 'object'){            // 장 이동 기록 — 그 자리로 되돌린다
      if(layer.t === 'chap' && window.SEOJAE && SEOJAE.Bible && SEOJAE.Bible._restoreChapter) SEOJAE.Bible._restoreChapter(layer.b, layer.c);
      updateToTop(); return;
    }
    if(layer === 'biptoc') { if(window.SEOJAE && SEOJAE.Bible) SEOJAE.Bible._forceCloseToc(); }
    else if(layer === 'vact') { if(window.SEOJAE && SEOJAE.Bible) SEOJAE.Bible._forceCloseAct(); }
    else if(layer === 'vnote') { if(window.SEOJAE && SEOJAE.Bible) SEOJAE.Bible._forceCloseNote(); }
    else if(layer === 'vcmp') { if(window.SEOJAE && SEOJAE.Bible) SEOJAE.Bible._forceCloseCmp(); }
    else if(layer === 'vver') { if(window.SEOJAE && SEOJAE.Bible) SEOJAE.Bible._forceCloseVer(); }
    else if(layer === 'vsheet') { if(window.SEOJAE && SEOJAE.Bible) SEOJAE.Bible._forceCloseSheet(); }
    else if(layer === 'sdetail') { if(window.SEOJAE && SEOJAE.Bible) SEOJAE.Bible._forceCloseDetail(); }
    else if(layer === 'vtools') { if(window.SEOJAE && SEOJAE.Bible && SEOJAE.Bible._forceCloseTools) SEOJAE.Bible._forceCloseTools(); }
    else if(layer === 'socc') { if(window.SEOJAE && SEOJAE.Bible && SEOJAE.Bible._forceCloseOcc) SEOJAE.Bible._forceCloseOcc(); }
    updateToTop();
  }
  function navCloseTo(depth){
    while(NAV.stack.length > depth) navApply(NAV.stack.pop());
  }
  function navStepBack(steps){                         // 쌓아 둔 히스토리 엔트리 되돌리기(유령 엔트리 방지)
    if(NAV.mode === 'none' || steps <= 0) return;
    var left = steps;
    (function step(){
      if(left-- <= 0) return;
      try { window.history.back(); } catch(e){ return; }
      if(left > 0) setTimeout(step, 70);
    })();
  }
  function navClose(layer){                            // UI 버튼(‹, 닫기)으로 닫을 때
    var i = NAV.stack.lastIndexOf(layer);
    if(i < 0){ navApply(layer); return; }
    var steps = NAV.stack.length - i;
    navCloseTo(i);
    navStepBack(steps);
  }
  function navPop(e){                                  // 폰·브라우저 뒤로가기에서 돌아올 때 (popstate · 해시)
    if(NAV.mode === 'none') return;
    var sv = (e && e.state && typeof e.state.sv === 'number') ? e.state.sv : navHashDepth();
    if(sv > NAV.stack.length) return;                  // 앞으로 가기 — 되살릴 자료가 없어 화면은 그대로 둔다
    navCloseTo(sv);
  }

  // ── 테마 ──
  var theme = LS.get('theme','auto');
  function applyTheme(){
    if(theme==='auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', theme);
    $('#themeBtn').textContent = theme==='dark' ? '☾' : (theme==='light' ? '☀' : '◐');
  }
  $('#themeBtn').onclick = function(){
    theme = theme==='auto' ? 'light' : (theme==='light' ? 'dark' : 'auto');
    LS.set('theme', theme); applyTheme(); toast(theme==='auto'?'기기 설정 따름':(theme==='light'?'밝게':'어둡게'));
  };
  applyTheme();

  // ── 오른쪽 아래 최상단 이동 버튼 ──
  function updateToTop(){
    var y = window.pageYOffset || document.documentElement.scrollTop || 0;
    var b = $('#toTop');
    if(b) b.classList.toggle('show', y > 260);
  }
  window.addEventListener('scroll', updateToTop, {passive:true});
  window.addEventListener('resize', updateToTop);
  if($('#toTop')) $('#toTop').onclick = function(){ window.scrollTo({top:0, behavior:'smooth'}); };

  // ══════════ 설정 ══════════
  function openSettings(){
    $('#setBack').hidden = false;
    refreshOfflineUI();
    refreshOffCard();
    $('#appVer').textContent = '나의성경 · GitHub Pages 판 · ' + (window.__APP_BUILD || '');
  }
  function closeSettings(){ $('#setBack').hidden = true; }
  $('#setBtn').onclick = function(){ if($('#setBack').hidden) openSettings(); else closeSettings(); };
  $('#setClose').onclick = closeSettings;
  $('#setBack').onclick = function(e){ if(e && e.target === this) closeSettings(); };
  $('#signOut').onclick = function(){ closeSettings(); SEOJAE.Auth.signOut(); };
  $('#swUpdate').onclick = function(){
    if(!('serviceWorker' in navigator)){ toast('이 브라우저는 지원하지 않습니다'); return; }
    navigator.serviceWorker.getRegistration().then(function(r){
      if(r){ r.update(); toast('새 판을 확인했습니다'); } else toast('등록된 앱이 없습니다');
    });
  };

  // ══════════ 오프라인 패키지 저장 · 오프라인 모드 (v2) ══════════
  var OFFLINE = window.SEOJAE && window.SEOJAE.Offline;
  var OFF = { info: null, busy: false };

  function pad2(n){ return (n < 10 ? '0' : '') + n; }
  function fmtSavedAt(ms){
    try{
      var d = new Date(ms || Date.now());
      return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    } catch(e){ return ''; }
  }
  function offPct(p){
    var per = 100 / p.total;
    if(p.phase === 'start') return (p.step - 1) * per;
    if(p.phase === 'files') return (p.step - 1 + (p.totalFiles ? (p.done / p.totalFiles) : 1)) * per;
    return p.step * per;
  }
  function offStepText(p){
    var head = p.step + '/' + p.total + ' ' + p.label;
    if(p.phase === 'start') return head + ' 받는 중…';
    if(p.phase === 'files') return head + ' 받는 중… (' + p.done + '/' + p.totalFiles + ')';
    if(p.phase === 'done') return head + ' 저장 완료';
    return head;
  }
  function setOffUi(info, prog){
    var stat = $('#offStat'), pbox = $('#offProg'), bar = $('#offBar'), step = $('#offStep'),
        saveBtn = $('#offSave'), clearBtn = $('#offClear');
    if(!stat) return;
    if(prog && prog.active){
      stat.textContent = '오프라인 저장 중…';
      stat.classList.remove('done');
      if(pbox) pbox.hidden = false;
      if(bar) bar.style.width = Math.max(0, Math.min(100, prog.pct || 0)) + '%';
      if(step){ step.hidden = false; step.textContent = prog.text || ''; }
      if(saveBtn){ saveBtn.disabled = true; saveBtn.textContent = '⏳ 저장 중…'; }
      if(clearBtn) clearBtn.hidden = true;
      return;
    }
    if(saveBtn){ saveBtn.disabled = false; saveBtn.textContent = '📦 전체 오프라인 저장'; }
    if(info && info.complete){
      stat.textContent = '저장 완료 · 6종 역본 · 원어사전 · 약 ' + OFFLINE.formatBytes(info.totalBytes) + ' (' + fmtSavedAt(info.savedAt) + ' 저장)';
      stat.classList.add('done');
      if(pbox) pbox.hidden = false;
      if(bar) bar.style.width = '100%';
      if(step){ step.hidden = false; step.textContent = '✅ 오프라인 저장 완료 — 인터넷 없이도 6종 역본·원어사전을 볼 수 있습니다.'; }
      if(clearBtn) clearBtn.hidden = false;
    } else {
      stat.textContent = '미저장';
      stat.classList.remove('done');
      if(pbox) pbox.hidden = true;
      if(bar) bar.style.width = '0%';
      if(step){ step.hidden = true; step.textContent = ''; }
      if(clearBtn) clearBtn.hidden = true;
    }
  }
  function refreshOffCard(){
    if(!OFFLINE || !$('#offStat') || OFF.busy) return;
    OFFLINE.info().then(function(info){
      if(OFF.busy) return;
      OFF.info = info;
      setOffUi(info);
      refreshOfflineUI();
    });
  }
  function refreshOfflineUI(){
    if(!window.SEOJAE || !SEOJAE.Auth) return;
    var off = !!(SEOJAE.Auth.isOfflineMode && SEOJAE.Auth.isOfflineMode());
    var valid = !!(SEOJAE.Auth.valid && SEOJAE.Auth.valid());
    var banner = $('#offBanner'); if(banner) banner.hidden = !off;
    var who = $('#who');
    if(who) who.textContent = off ? '구글 계정 연결 안 됨' : (SEOJAE.Auth.email() || '—');
    var ml = $('#offModeLine'); if(ml) ml.hidden = !off;
    var so = $('#signOut'); if(so) so.hidden = off;
    var oc = $('#offConnect'); if(oc) oc.hidden = !off;
    var hint = $('#offHint');
    if(hint){
      var dismissed = LS.get('off.hint', false);
      var saved = !!(OFF.info && OFF.info.complete);
      hint.hidden = !(valid && !off && !dismissed && !saved);
    }
  }
  function setOffMsg(txt){
    var m = $('#offMsg');
    if(!m) return;
    if(!txt){ m.hidden = true; m.textContent = ''; return; }
    m.hidden = false; m.textContent = txt;
  }
  if($('#offSave')) $('#offSave').onclick = function(){
    if(OFF.busy || !OFFLINE) return;
    setOffMsg('');
    OFF.busy = true;
    setOffUi(null, { active: true, pct: 0, text: '0/7 시작하는 중…' });
    OFFLINE.saveAll(function(p){
      setOffUi(null, { active: true, pct: offPct(p), text: offStepText(p) });
    }).then(function(info){
      OFF.busy = false; OFF.info = info;
      setOffUi(info);
      refreshOfflineUI();
      toast('오프라인 패키지를 저장했습니다');
    }).catch(function(err){
      OFF.busy = false;
      var m = (err && (err.message || err.type)) || '오류가 났습니다';
      if(err && err.code === 'AUTH') m = '구글 계정을 연결해야 저장할 수 있어요';
      setOffMsg('저장하지 못했어요 — ' + m);
      OFFLINE.info().then(function(info){ OFF.info = info; setOffUi(info); refreshOfflineUI(); });
    });
  };
  if($('#offClear')) $('#offClear').onclick = function(){
    if(OFF.busy || !OFFLINE) return;
    var btn = this;
    OFF.busy = true; btn.disabled = true;
    OFFLINE.clear().then(function(){
      OFF.busy = false; btn.disabled = false;
      OFF.info = { complete: false, savedAt: 0, totalBytes: 0, count: 0, versions: [] };
      setOffUi(OFF.info);
      setOffMsg('');
      refreshOfflineUI();
      toast('오프라인 저장을 비웠습니다');
      var valid = !!(SEOJAE.Auth && SEOJAE.Auth.valid && SEOJAE.Auth.valid());
      if(!valid){
        closeSettings();
        SEOJAE.Auth.requireLogin('오프라인 저장을 비웠습니다. 구글 계정으로 열면 다시 불러옵니다.');
      }
    }).catch(function(){
      OFF.busy = false; btn.disabled = false;
      toast('오프라인 저장을 비우지 못했습니다');
    });
  };
  function connectGoogle(btn){
    if(!SEOJAE.Auth || !SEOJAE.Auth.reauth) return;
    var label = btn ? btn.textContent : '';
    if(btn){ btn.disabled = true; btn.textContent = '구글 계정 확인 중…'; }
    SEOJAE.Auth.reauth().then(function(){
      if(btn){ btn.disabled = false; btn.textContent = label; }
      refreshOfflineUI();
      setOffMsg('');
      toast('구글 계정에 연결했습니다');
      try { if(window.SEOJAE && SEOJAE.Bible && SEOJAE.Bible.open) SEOJAE.Bible.open(); } catch(e){}
    }).catch(function(err){
      if(btn){ btn.disabled = false; btn.textContent = label; }
      var m = (err && (err.type || err.message || err.error)) || '로그인하지 못했습니다';
      if(/popup|blocked/i.test(String(m))) m = '로그인 창이 막혔어요. 팝업을 허용한 뒤 다시 눌러 주세요.';
      setOffMsg('구글 계정에 연결하지 못했어요 — ' + m);
    });
  }
  if($('#offConnect')) $('#offConnect').onclick = function(){ connectGoogle(this); };
  if($('#offConnect2')) $('#offConnect2').onclick = function(){ connectGoogle(this); };
  if($('#offHintGo')) $('#offHintGo').onclick = function(){ openSettings(); };
  if($('#offHintX')) $('#offHintX').onclick = function(){
    LS.set('off.hint', true);
    var h = $('#offHint'); if(h) h.hidden = true;
  };
  try { window.addEventListener('seojae-authchange', function(){ refreshOfflineUI(); }); } catch(e){}

  // ══════════ 밖(검증·진단)에서 읽는 손잡이 ══════════
  window.__seojae = {
    navPush: navPush, navClose: navClose,
    navHas: function(l){ return NAV.stack.indexOf(l) >= 0; },
    nav: function(){ return { mode: NAV.mode, stack: NAV.stack.slice() }; },
    toast: toast
  };

  // 폰·브라우저 뒤로가기 연결
  try { window.addEventListener('popstate', navPop); } catch(e){}
  try { window.addEventListener('hashchange', function(){ if(NAV.mode === 'hash') navPop(null); }); } catch(e){}

  // ══════════ 시작 ══════════
  function startApp(){
    var sub = $('#hdSub');
    if(sub) sub.textContent = '성경 6종 역본 · 원어사전';
    refreshOfflineUI();
    try { if(window.SEOJAE && SEOJAE.Bible) SEOJAE.Bible.open(); } catch(e){}
  }

  // 조용히 멈추는 일이 없도록 오류를 남긴다
  window.addEventListener('unhandledrejection', function(e){
    var m = (e && e.reason && (e.reason.message || e.reason)) || '알 수 없는 오류';
    console.warn(m);
  });
  window.addEventListener('error', function(e){
    if(e && e.message) console.warn(e.message);
  });

  window.__APP_BUILD = '2026-12-20.2';

  // 설치된 PWA를 열자마자 백그라운드에서 새 판을 확인해 자동 갱신한다
  (function checkForAppUpdate(){
    try {
      if(!navigator.serviceWorker || !navigator.serviceWorker.getRegistration) return;
      var upd = function(){
        navigator.serviceWorker.getRegistration().then(function(r){ if(r && r.update) r.update(); }).catch(function(){});
      };
      upd();
      document.addEventListener('visibilitychange', function(){ if(document.visibilityState === 'visible') upd(); });
    } catch(e){}
  })();

  // 시작 — 이 기기에 오프라인 패키지(IndexedDB 저장 역본)가 있으면 토큰이 없거나 만료돼도
  // 로그인 문(#gate)으로 막지 않고 오프라인 모드로 바로 연다
  (function boot(){
    if(!OFFLINE || !OFFLINE.hasPack || !OFFLINE.info){ SEOJAE.Auth.init(startApp); return; }
    OFFLINE.hasPack().then(function(){
      return OFFLINE.info().then(function(info){ OFF.info = info; }).catch(function(){});
    }).then(function(){
      SEOJAE.Auth.init(startApp, { allowOffline: OFFLINE.isAvailable() });
      refreshOfflineUI();
    }).catch(function(){
      SEOJAE.Auth.init(startApp);
    });
  })();
})();
