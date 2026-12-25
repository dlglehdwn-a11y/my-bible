/* 나의성경 — 앱 껍데기 (v4: 로그인·비밀번호 없는 자동 저장 + 첫 화면 시작 위치 설정 + 🎧 듣기)
 * 성경·원어 화면(js/bible.js · js/bible-tools.js)을 감싸는 최소 껍데기.
 *  - 시작: 로그인 문도 비밀번호 창도 없이 곧바로 성경 화면을 연다(startApp → Bible.open).
 *  - 첫 진입 자동 저장: 성경 6종(개역개정 우선 → 나머지 4종)과 원어사전 전체를 상단 얇은 진행 표시와 함께
 *    백그라운드로 받아 IndexedDB + Cache Storage 에 저장한다. 개역개정이 저장되는 즉시 본문이 뜬다.
 *    이미 저장돼 있으면 아무것도 묻지 않고(진행 표시도 없이) 바로 본문이 열린다.
 *  - 폰·브라우저 뒤로가기(히스토리)로 겹쳐 열린 시트를 한 겹씩 닫기
 *  - 밝기(테마) · 오른쪽 아래 최상단 이동(↑) · 설정 · 새 판 확인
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
  // ── 첫 화면 시작 위치 (v4) — 마지막 보던 말씀(기본) · 항상 창세기 1장 · 📍 현재 위치로 고정 ──
  function refreshStartCard(){
    var B = window.SEOJAE && window.SEOJAE.Bible;
    if (!B || !B.Start) return;
    var sp = B.Start.get();
    $$('#startOpts .start-opt').forEach(function(b){
      var on = b.dataset.mode === sp.mode;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var pin = $('#startPinBtn');
    if (pin) pin.classList.toggle('on', sp.mode === 'fixed');
    var note = $('#startNote');
    if (note) note.textContent = B.Start.describe();
  }
  $$('#startOpts .start-opt').forEach(function(b){
    b.onclick = function(){
      var B = window.SEOJAE && window.SEOJAE.Bible;
      if (!B || !B.Start) return;
      B.Start.setMode(b.dataset.mode);
      refreshStartCard();
      toast(b.dataset.mode === 'genesis' ? '첫 화면: 항상 창세기 1장' : '첫 화면: 마지막 보던 말씀');
    };
  });
  var startPinBtn = $('#startPinBtn');
  if (startPinBtn) startPinBtn.onclick = function(){
    var B = window.SEOJAE && window.SEOJAE.Bible;
    if (!B || !B.Start) return;
    B.Start.pinHere();
    refreshStartCard();
    toast('현재 위치를 첫 화면으로 고정했습니다');
  };

  function openSettings(){
    $('#setBack').hidden = false;
    refreshOffCard();
    refreshStartCard();
    sizeSharePreview();
    setTimeout(sizeSharePreview, 60);
    $('#appVer').textContent = '나의성경 · GitHub Pages 판 · ' + (window.__APP_BUILD || '');
  }
  function closeSettings(){ $('#setBack').hidden = true; }
  $('#setBtn').onclick = function(){ if($('#setBack').hidden) openSettings(); else closeSettings(); };
  $('#setClose').onclick = closeSettings;
  $('#setBack').onclick = function(e){ if(e && e.target === this) closeSettings(); };
  $('#swUpdate').onclick = function(){
    if(!('serviceWorker' in navigator)){ toast('이 브라우저는 지원하지 않습니다'); return; }
    navigator.serviceWorker.getRegistration().then(function(r){
      if(r){ r.update(); toast('새 판을 확인했습니다'); } else toast('등록된 앱이 없습니다');
    });
  };

  // ══════════ 📤 다른 사람에게 보내기 (공유) ══════════
  // 설정(⚙) 맨 위 카드 — 안내 문구 한 번에 복사 · 공유 시트 · 웹 주소 / APK 링크 개별 복사.
  var SHARE_WEB = 'https://dlglehdwn-a11y.github.io/my-bible/';
  var SHARE_APK = 'https://github.com/dlglehdwn-a11y/my-bible/releases/download/android-v1.0.1/my-bible-android-1.0.1-debug.apk';
  var SHARE_TEXT = [
    '📖 나의성경 (무료 · 로그인 없음)',
    '6종 역본 · 원어사전 · 신/구약 1,189장 듣기',
    '',
    '▶ 아이폰 / 웹에서 바로 열기',
    SHARE_WEB,
    "(사파리에서 열고 공유 → '홈 화면에 추가')",
    '',
    '▶ 안드로이드 앱 설치파일 (APK)',
    SHARE_APK
  ].join('\n');

  // 구형 WebView·안드로이드에서도 동작하는 복사 — 클립보드 API → 숨은 textarea + execCommand
  function copyByExecCommand(text){
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.left = '-9999px'; ta.style.opacity = '0';
    document.body.appendChild(ta);
    var ok = false;
    try {
      ta.focus();
      ta.select();
      try { ta.setSelectionRange(0, ta.value.length); } catch(e){}
      ok = document.execCommand('copy');
    } catch(e){ ok = false; }
    try { document.body.removeChild(ta); } catch(e){}
    return ok;
  }
  function copyText(text){
    return new Promise(function(resolve){
      var fallback = function(){ resolve(copyByExecCommand(text)); };
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function(){ resolve(true); }, fallback);
          return;
        }
      } catch(e){}
      fallback();
    });
  }
  function flashShareBtn(btn, label){
    if (!btn) return;
    if (!btn.dataset.label) btn.dataset.label = btn.textContent;
    btn.classList.add('ok');
    btn.textContent = label || '✓ 복사됨!';
    clearTimeout(btn.__flashT);
    btn.__flashT = setTimeout(function(){ btn.classList.remove('ok'); btn.textContent = btn.dataset.label; }, 1600);
  }
  function copyShare(text, btn, okMsg){
    return copyText(text).then(function(ok){
      if (ok){
        flashShareBtn(btn, '✓ 복사됨!');
        toast(okMsg || '✓ 복사됨!');
      } else {
        flashShareBtn(btn, '✗ 복사 실패');
        toast('복사하지 못했어요 — 미리보기를 길게 눌러 직접 복사해 주세요');
      }
      return ok;
    });
  }
  function sizeSharePreview(){
    var ta = $('#sharePreview');
    if (!ta || $('#setBack').hidden) return;
    ta.style.height = 'auto';
    ta.style.height = Math.max(120, ta.scrollHeight + 4) + 'px';
  }
  (function initShareCard(){
    var prev = $('#sharePreview');
    if (!prev) return;
    prev.value = SHARE_TEXT;
    if ($('#shareCopyAll')) $('#shareCopyAll').onclick = function(){ copyShare(SHARE_TEXT, this, '✓ 안내 문구를 복사했습니다 — 카톡·문자에 붙여넣으세요'); };
    if ($('#shareCopyWeb')) $('#shareCopyWeb').onclick = function(){ copyShare(SHARE_WEB, this, '✓ 웹 주소를 복사했습니다'); };
    if ($('#shareCopyApk')) $('#shareCopyApk').onclick = function(){ copyShare(SHARE_APK, this, '✓ APK 링크를 복사했습니다'); };
    if ($('#shareSend')) $('#shareSend').onclick = function(){
      var btn = this;
      if (navigator.share) {
        try {
          navigator.share({ title: '나의성경', text: SHARE_TEXT }).then(function(){
            toast('공유 창을 열었습니다');
          }).catch(function(err){
            if (err && err.name === 'AbortError') return;   // 사용자가 공유 창을 닫음
            copyShare(SHARE_TEXT, btn, '공유를 열지 못해 안내 문구를 복사했습니다');
          });
        } catch(e){
          copyShare(SHARE_TEXT, btn, '공유를 열지 못해 안내 문구를 복사했습니다');
        }
      } else {
        copyShare(SHARE_TEXT, btn, '이 기기는 공유 시트가 없어 복사했습니다 — 붙여넣어 보내세요');
      }
    };
    window.addEventListener('resize', sizeSharePreview);
  })();

  // ══════════ 자동 저장(성경 6종 + 원어사전) ══════════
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
      stat.textContent = '자동 저장 중… ' + Math.round(prog.pct || 0) + '%';
      stat.classList.remove('done');
      if(pbox) pbox.hidden = false;
      if(bar) bar.style.width = Math.max(0, Math.min(100, prog.pct || 0)) + '%';
      if(step){ step.hidden = false; step.textContent = prog.text || ''; }
      if(saveBtn){ saveBtn.disabled = true; saveBtn.textContent = '⏳ 저장 중…'; }
      if(clearBtn) clearBtn.hidden = true;
      return;
    }
    if(saveBtn){ saveBtn.disabled = false; saveBtn.textContent = '📦 지금 다시 저장'; }
    if(info && info.complete){
      stat.textContent = '저장 완료 · 6종 역본 · 원어사전 · 약 ' + OFFLINE.formatBytes(info.totalBytes) + ' (' + fmtSavedAt(info.savedAt) + ' 저장)';
      stat.classList.add('done');
      if(pbox) pbox.hidden = false;
      if(bar) bar.style.width = '100%';
      if(step){ step.hidden = false; step.textContent = '✅ 이 기기에 저장됨 — 인터넷 없이도 6종 역본·원어사전을 볼 수 있습니다.'; }
      if(clearBtn) clearBtn.hidden = false;
    } else {
      stat.textContent = info && info.count ? '일부만 저장됨 · ' + info.count + '/5 역본' : '미저장';
      stat.classList.remove('done');
      if(pbox) pbox.hidden = true;
      if(bar) bar.style.width = '0%';
      if(step){ step.hidden = true; step.textContent = ''; }
      if(clearBtn) clearBtn.hidden = true;
    }
  }
  function refreshOffCard(){
    if(!OFFLINE || !$('#offStat')) return;
    OFFLINE.info().then(function(info){
      if(OFF.busy) return;
      OFF.info = info;
      setOffUi(info);
    });
  }
  function setOffMsg(txt){
    var m = $('#offMsg');
    if(!m) return;
    if(!txt){ m.hidden = true; m.textContent = ''; return; }
    m.hidden = false; m.textContent = txt;
  }

  // 상단 얇은 자동 저장 진행 표시
  var autoHideT = null;
  function setAutoStrip(pct, text, state){
    var strip = $('#autoStrip'), fill = $('#autoBarFill'), pctEl = $('#autoPct'), txt = $('#autoText');
    if(!strip) return;
    clearTimeout(autoHideT);
    strip.hidden = false;
    strip.classList.toggle('done', state === 'done');
    strip.classList.toggle('fail', state === 'fail');
    var v = Math.max(0, Math.min(100, pct || 0));
    if(fill) fill.style.width = v + '%';
    if(pctEl) pctEl.textContent = Math.round(v) + '%';
    if(txt) txt.textContent = text || '';
  }
  function hideAutoStrip(delay){
    var strip = $('#autoStrip');
    if(!strip) return;
    clearTimeout(autoHideT);
    autoHideT = setTimeout(function(){ strip.hidden = true; }, delay || 0);
  }

  function applyProgress(p){
    var pct = offPct(p);
    var step = offStepText(p);
    setOffUi(null, { active: true, pct: pct, text: step });
    setAutoStrip(pct, '성경 6종·원어사전을 이 기기에 자동 저장 중 · ' + step, 'run');
  }

  function runAutoInstall(manual){
    if(!OFFLINE) return;
    if(OFF.busy){ toast('지금 저장하고 있어요'); return; }
    setOffMsg('');
    OFF.busy = true;
    setOffUi(null, { active: true, pct: 0, text: '준비하는 중…' });
    if(manual) setAutoStrip(0, '성경 6종·원어사전을 이 기기에 자동 저장 중 · 준비하는 중…', 'run');
    OFFLINE.autoInstall(applyProgress).then(function(info){
      OFF.busy = false; OFF.info = info;
      setOffUi(info);
      if(info && info.complete){
        setAutoStrip(100, '성경 6종과 원어사전을 모두 저장했어요', 'done');
        hideAutoStrip(2400);
        if(manual) toast('성경 6종과 원어사전을 모두 저장했습니다');
      } else {
        hideAutoStrip(0);
      }
      var card = $('#offCard');
      if(card && !$('#setBack').hidden) openSettings();
    }).catch(function(err){
      OFF.busy = false;
      var m = (err && (err.message || err.type)) || '오류가 났습니다';
      setOffMsg('자동 저장을 마치지 못했어요 — ' + m);
      setAutoStrip(0, '자동 저장을 마치지 못했어요 — 설정(⚙)에서 다시 저장할 수 있어요', 'fail');
      hideAutoStrip(6000);
      OFFLINE.info().then(function(info){ OFF.info = info; setOffUi(info); });
    });
  }

  /** 앱 시작 — 저장 완료 상태면 진행 표시 없이 바로 본문만, 아니면 진행 표시와 함께 자동 설치 */
  function startAutoInstall(){
    if(!OFFLINE || !OFFLINE.autoInstall){ hideAutoStrip(0); return; }
    OFFLINE.info().then(function(info){
      OFF.info = info;
      setOffUi(info);
      if(info.complete){ hideAutoStrip(0); return; }
      runAutoInstall(false);
    }).catch(function(){ runAutoInstall(false); });
  }

  if($('#offSave')) $('#offSave').onclick = function(){ runAutoInstall(true); };
  if($('#offClear')) $('#offClear').onclick = function(){
    if(OFF.busy || !OFFLINE) return;
    var btn = this;
    OFF.busy = true; btn.disabled = true;
    OFFLINE.clear().then(function(){
      OFF.busy = false; btn.disabled = false;
      OFF.info = { complete: false, savedAt: 0, totalBytes: 0, count: 0, versions: [] };
      setOffUi(OFF.info);
      setOffMsg('저장을 비웠습니다. [📦 지금 다시 저장]을 누르면 다시 받습니다.');
      hideAutoStrip(0);
      toast('오프라인 저장을 비웠습니다');
    }).catch(function(){
      OFF.busy = false; btn.disabled = false;
      toast('오프라인 저장을 비우지 못했습니다');
    });
  };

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

  window.__APP_BUILD = '2026-12-25.12';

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

  // 시작 — 로그인도 비밀번호도 묻지 않는다. 바로 성경 화면을 열고, 저장이 안 돼 있으면 뒤에서 자동 저장한다.
  startApp();
  startAutoInstall();
})();
