/* 나의성경 — 📖 성경·원어 화면 (v9: 백그라운드 AI 음성 듣기 안정화 — 끊김 없는 다음 장 전환 · 순간 오류 자동 재시도 · 다음 장 미리 받기 · 가려진 화면 스크롤/깨움 정리. 개역개정 구약·신약 66권 1,189장 AI 음성 스트리밍 — 신약 audio/ · 구약 GitHub Releases · 오프라인/타 역본은 기기 TTS 자동 전환)
 *  - 성경 본문 역본 6종: 개역개정(기본 최우선) · 표준새번역 · 현대어성경 · 현대인의성경 · 우리말성경 — 드라이브 비공개 / 개역한글 — 내장(공개 도메인)
 *  - 상단 역본 배지 → 역본 선택(6종 자유 전환). 기본 최우선은 개역개정.
 *  - 절 클릭: 선택 하이라이트 + 컴팩트 하단 액션 시트(형광펜 6색·지우개 / 북마크·복사·노트 / 역본비교·원어사전·취소)
 *  - 역본비교: 개역개정 · 표준새번역 · 현대어성경 · 현대인의성경 · 우리말성경 · 개역한글을 한 화면에 비교·복사(불러온 역본만 본문, 나머지는 상태 안내)
 *  - 절 원어 분해: STEPBible TAHOT(히브리어 구약)·TAGNT(헬라어 신약) — CC BY 4.0
 *  - 스트롱 원어사전: OpenScriptures Strong's(CC BY-SA) + STEPBible(CC BY 4.0) + 한국어 뜻·한글 음역
 *  - 목차 검색: 책(3열) · 장 · 절 + 초성 키패드
 */
(function () {
  'use strict';
  var S = (window.SEOJAE = window.SEOJAE || {});
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  // seojae.* — 형광펜·북마크·노트·읽기표·히스토리(같은 출처의 「교회 사역 서재」 성경 탭과 이어지는 내용 저장)
  function LSget(k, d) { try { var v = localStorage.getItem('seojae.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function LSset(k, v) { try { localStorage.setItem('seojae.' + k, JSON.stringify(v)); } catch (e) {} }
  // mybible.* — 이 앱만의 화면 상태(읽던 위치·역본·글자 크기·첫 화면 시작 위치·듣기 배속).
  //  v4: 「교회 사역 서재」가 같은 출처(https://dlglehdwn-a11y.github.io)의 seojae.bib.book / seojae.bib.ver 에
  //  남겨 둔 "여호수아·개역한글"이 나의성경 첫 화면으로 새어 나오던 문제를 막기 위해 따로 둔다.
  function PLSget(k, d) { try { var v = localStorage.getItem('mybible.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function PLSset(k, v) { try { localStorage.setItem('mybible.' + k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  var toastT;
  function toast(msg) { var t = $('#toast'); if (!t) return; t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('on'); }, 1900); }

  var DATA = './data/';
  var CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  function choseong(str) {
    var out = '';
    for (var i = 0; i < str.length; i++) {
      var c = str.charCodeAt(i);
      if (c >= 0xAC00 && c <= 0xD7A3) out += CHO[Math.floor((c - 0xAC00) / 588)];
      else if (c < 0x3131) out += str[i];
    }
    return out;
  }
  function normQ(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ς/g, 'σ').replace(/\s+/g, '');
  }
  function isHat(s) { return /^[ㄱ-ㅎ]+$/.test(s); }

  // ── 역본 6종 ──────────────────────────────────────────────
  //  gkj(개역개정·기본 최우선) · rnksv(표준새번역) · modern(현대어성경) · klb(현대인의성경) · kb(우리말성경) — 드라이브 비공개(로그인 후)
  //  krv(개역한글) — 앱에 내장(공개 도메인)
  var VER_ORDER = ['gkj', 'rnksv', 'modern', 'klb', 'kb', 'krv'];
  var VERS = {
    gkj:    { label: '개역개정',   note: '기본 · 자동 저장', api: 'bibleKrv',    short: '개역개정' },
    rnksv:  { label: '표준새번역', note: '자동 저장', api: 'bibleRnksv',  short: '표준새번역' },
    modern: { label: '현대어성경', note: '자동 저장', api: 'bibleModern', short: '현대어성경' },
    klb:    { label: '현대인의성경', note: '자동 저장', api: 'bibleKlb',    short: '현대인의성경' },
    kb:     { label: '우리말성경', note: '자동 저장', api: 'bibleKb',     short: '우리말성경' },
    krv:    { label: '개역한글',   note: '내장 · 공개 도메인', api: null,          short: '개역한글' }
  };
  function newVerState() { return { state: 'idle', data: null, p: null }; }

  // v6: 기존 사용자 폰(localStorage)에 남은 개역한글(krv)·이전 위치가 앱을 열 때마다 기본으로 뜨지 않도록,
  //     이 판(v6)을 처음 여는 기기에서 딱 한 번 개역개정(gkj) · 창세기(Gen) · 1장으로 되돌린다.
  if (!PLSget('v6.defaultGkj', false)) {
    PLSset('bib.ver', 'gkj'); PLSset('bib.book', 'Gen'); PLSset('bib.ch', 1); PLSset('v6.defaultGkj', true);
  }

  var B = {
    meta: null, metaP: null,
    strong: null, smap: null, strongP: null, sidx: null,
    morph: null, morphP: null,
    vs: { gkj: newVerState(), rnksv: newVerState(), modern: newVerState(), klb: newVerState(), kb: newVerState() },
    book: (function () { var b = PLSget('bib.book', 'Gen'); return b || 'Gen'; })(), ch: +PLSget('bib.ch', 1) || 1,
    ver: (function () { var v = PLSget('bib.ver', 'gkj'); return VERS[v] ? v : 'gkj'; })(),
    q: '', results: null,
    cache: {},               // code -> {orig, krv, origP, krvP}
    bm: LSget('bibbm', {}) || {},
    hl: LSget('bibhl', {}) || {},       // code ch:v -> 색 이름(pink…purple)
    notes: LSget('bibnote', {}) || {},  // code ch:v -> 메모 글
    hist: LSget('bibhist', []) || [],   // 최근 읽은 책·장 [{b,c,at}]
    fontSize: (function () { var f = PLSget('bib.font', null); if (f == null) f = LSget('bib.font', 16); return Math.max(12, Math.min(26, +f || 16)); })(),
    sv: null, svP: null,      // 스트롱 번호 → 사용 구절 색인(strong-verses.json)
    started: false
  };
  var VS = { code: '', ch: 1, v: 1, sel: 0, all: [], tcount: 0 };
  var SD = { id: '' };
  var T = { book: '', ch: 1, filter: '' };
  var ACT = { code: '', ch: 1, v: 1, sel: [], open: false };
  var CMP = { code: '', ch: 1, v: 1, nums: [] };
  var NOTE = { code: '', ch: 1, v: 1, sel: [] };
  var HL_KO = { pink: '분홍', orange: '주황', yellow: '노랑', green: '초록', blue: '파랑', purple: '보라' };

  function fetchJSON(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }
  function ensureMeta() {
    if (B.meta) return Promise.resolve(B.meta);
    if (B.metaP) return B.metaP;
    B.metaP = fetchJSON(DATA + 'meta.json').then(function (m) { B.meta = m; return m; });
    return B.metaP;
  }
  function ensureStrong() {
    if (B.strong) return Promise.resolve(B.strong);
    if (B.strongP) return B.strongP;
    B.strongP = fetchJSON(DATA + 'strongs.json').then(function (arr) {
      B.strong = arr;
      var m = {}, ix = [];
      for (var i = 0; i < arr.length; i++) {
        var r = arr[i];
        m[r[0]] = r;
        ix.push({ r: r, id: r[0].toLowerCase(), ln: normQ(r[1]), tl: String(r[2] || '').toLowerCase(), pr: String(r[3] || ''),
          pos: String(r[5] || ''), kol: String(r[6] || ''), kw: (r[7] || []).join('|'), en: String(r[8] || '').toLowerCase() });
      }
      B.smap = m; B.sidx = ix;
      return arr;
    }).catch(function (e) { B.strongP = null; throw e; });
    return B.strongP;
  }
  function ensureMorph() {
    if (B.morph) return Promise.resolve(B.morph);
    if (B.morphP) return B.morphP;
    B.morphP = fetchJSON(DATA + 'morph-ko.json').then(function (m) { B.morph = m; return m; })
      .catch(function (e) { B.morphP = null; throw e; });
    return B.morphP;
  }
  function bookOf(code) {
    if (!B.meta) return null;
    for (var i = 0; i < B.meta.books.length; i++) if (B.meta.books[i].id === code) return B.meta.books[i];
    return null;
  }
  function bookIdx(code) {
    if (!B.meta) return -1;
    for (var i = 0; i < B.meta.books.length; i++) if (B.meta.books[i].id === code) return i;
    return -1;
  }

  // ══════════ 첫 화면 시작 위치 설정 (v4) ══════════
  //  last(기본): 마지막 보던 책·장 · genesis: 항상 창세기 1장 · fixed: [📍 현재 위치로 고정]으로 정해 둔 책·장
  var START_GEN = { b: 'Gen', c: 1 };
  function startPref() {
    var s = PLSget('start', null);
    if (s && typeof s === 'object' && s.mode === 'genesis') return { mode: 'genesis' };
    if (s && typeof s === 'object' && s.mode === 'fixed') return { mode: 'fixed', b: s.b || START_GEN.b, c: +s.c || 1 };
    return { mode: 'last' };
  }
  function applyStartPref() {
    var sp = startPref();
    if (sp.mode === 'genesis') { B.book = START_GEN.b; B.ch = START_GEN.c; }
    else if (sp.mode === 'fixed' && bookOf(sp.b)) { B.book = sp.b; B.ch = sp.c || 1; }
    if (!bookOf(B.book)) { B.book = START_GEN.b; B.ch = START_GEN.c; }
    var cc = chapterCount(B.book);
    B.ch = Math.max(1, Math.min(cc || 1, +B.ch || 1));
    return sp;
  }
  function setStartMode(mode) {
    PLSset('start', mode === 'genesis' ? { mode: 'genesis' } : { mode: 'last' });
    return startPref();
  }
  function pinStartHere() {
    PLSset('start', { mode: 'fixed', b: B.book, c: B.ch });
    return startPref();
  }
  function describeStart() {
    var sp = startPref();
    if (sp.mode === 'genesis') return '앱을 열 때마다 창세기 1장 1절로 시작합니다';
    if (sp.mode === 'fixed') { var b = bookOf(sp.b); return (b ? b.ko : sp.b) + ' ' + sp.c + '장으로 고정 — 앱을 열 때마다 여기서 시작합니다'; }
    return '마지막으로 보던 책·장에서 이어서 엽니다';
  }

  // ══════════ 원어사전 부가 자료 — 사용 구절 색인 · 구절 참조 링크 · 어원 ══════════
  // data/strong-verses.json — orig 66권의 단어별 스트롱 매핑에서 뽑은 "Strong 번호 → 쓰인 구절" 색인
  function ensureStrongVerses() {
    if (B.sv) return Promise.resolve(B.sv);
    if (B.svP) return B.svP;
    B.svP = fetchJSON(DATA + 'strong-verses.json').then(function (o) { B.sv = o || {}; B.svP = null; return B.sv; })
      .catch(function (e) { B.svP = null; throw e; });
    return B.svP;
  }
  function usageList(id) { return (B.sv && B.sv[id]) ? B.sv[id] : []; }
  function parseRef(str) { var m = /^(\S+) (\d+):(\d+)$/.exec(String(str || '')); return m ? { b: m[1], c: +m[2], v: +m[3] } : null; }
  function refAbbr(code, ch, v) { var b = bookOf(code); return (b ? b.ab : code) + ch + ':' + v; }
  function usageRefChips(id, limit) {
    var list = usageList(id);
    if (!list.length) return '';
    var out = [], n = Math.min(list.length, limit || 8);
    for (var i = 0; i < n; i++) {
      var r = parseRef(list[i]); if (!r) continue;
      var b = bookOf(r.b);
      out.push('<button type="button" class="vref" data-b="' + r.b + '" data-c="' + r.c + '" data-v="' + r.v + '" title="' + esc(b ? b.ko : r.b) + ' ' + r.c + '장 ' + r.v + '절로 이동">' + esc(refAbbr(r.b, r.c, r.v)) + '</button>');
    }
    if (list.length > n) out.push('<span class="vref-more">+' + (list.length - n) + '곳</span>');
    return out.join('');
  }
  function strongRefUrl(id) {
    var n = String(id || '').replace(/^[GH]/, '');
    return /^H/.test(id) ? ('https://biblehub.com/hebrew/' + n + '.htm') : ('https://biblehub.com/greek/' + n + '.htm');
  }
  // 어원 — e[11](관련 스트롱 번호) + e[10](어원 설명 속 G/H 번호)을 합쳐 정리
  function originIds(e) {
    if (!e) return [];
    var ids = [], seen = {};
    function add(id) {
      id = String(id || '').toUpperCase().replace(/^([GH])0+(\d)/, '$1$2');
      if (!/^[GH]\d+$/.test(id) || seen[id]) return;
      if (B.smap && !B.smap[id]) return;
      seen[id] = 1; ids.push(id);
    }
    (e[11] || []).forEach(add);
    var m, re = /([GH])0*(\d+)/g, d = String(e[10] || '');
    while ((m = re.exec(d))) add(m[1] + m[2]);
    return ids;
  }
  function originChipsHtml(ids) {
    return (ids || []).map(function (id) {
      var e = B.smap && B.smap[id], he = /^H/.test(id);
      return '<button type="button" class="relchip origin" data-s="' + esc(id) + '" title="' + esc(id) + ' 사전 항목으로 이동"><b>' + esc(id) + '</b>' +
        (e ? '<i class="' + (he ? 'he' : '') + '">' + esc(e[1]) + '</i><small>' + esc(e[3] || e[2] || '') + '</small>' : '') + '</button>';
    }).join('');
  }
  function dictCopyText(e) {
    if (!e) return '';
    var lines = [e[1] + ' (' + e[0] + ')'];
    var pr = [e[2], e[3], e[4]].filter(function (x) { return !!x; }).join(' · ');
    if (pr) lines.push(pr);
    if (e[5]) lines.push('품사: ' + e[5]);
    if (e[6]) lines.push('단어뜻: ' + e[6]);
    if (e[7] && e[7].length) lines.push('핵심 뜻: ' + e[7].join(', '));
    var refs = [], ul = usageList(e[0]);
    for (var i = 0; i < ul.length && refs.length < 12; i++) { var r = parseRef(ul[i]); if (r) refs.push(refAbbr(r.b, r.c, r.v)); }
    if (refs.length) lines.push('사용 구절(' + ul.length + '곳): ' + refs.join(', ') + (ul.length > refs.length ? ' 외' : ''));
    var os = originIds(e);
    if (os.length) lines.push('어원: ' + os.map(function (id) { var r = B.smap[id]; return r ? (id + ' ' + r[1]) : id; }).join(', '));
    if (e[8]) lines.push('정의(Strong\'s): ' + e[8]);
    if (e[9]) lines.push('KJV: ' + e[9]);
    if (e[10]) lines.push('어원 설명: ' + e[10]);
    return lines.join('\n');
  }
  // 본문 속 성경 구절 참조(눅20:42 · 행 1:20 · 욥기 22:30 · Job 22:30 …)를 누를 수 있는 링크로 바꾼다
  var REF_BOOKS = null, REF_RE = null;
  function buildRefBooks() {
    if (REF_BOOKS) return REF_BOOKS;
    var m = {}, names = [];
    function add(k, id) {
      if (!k) return;
      var key = String(k);
      if (m[key] === undefined) { m[key] = id; names.push(key); }
      var lk = key.toLowerCase();
      if (lk !== key && m[lk] === undefined) { m[lk] = id; names.push(lk); }
    }
    ((B.meta && B.meta.books) || []).forEach(function (b) {
      add(b.ko, b.id); add(String(b.ko).replace(/\s+/g, ''), b.id); add(b.ab, b.id); add(b.en, b.id);
      if (/기$/.test(b.ko)) add(b.ko.slice(0, -1), b.id);        // 창세기→창세, 욥기→욥
    });
    var extra = { '삼상': '1Sa', '삼하': '2Sa', '왕상': '1Ki', '왕하': '2Ki', '대상': '1Ch', '대하': '2Ch',
      '고린도전': '1Co', '고린도후': '2Co', '살전': '1Th', '살후': '2Th', '딤전': '1Ti', '딤후': '2Ti',
      '벧전': '1Pe', '벧후': '2Pe', '요일': '1Jn', '요이': '2Jn', '요삼': '3Jn', '요한일': '1Jn', '요한이': '2Jn', '요한삼': '3Jn',
      'Psalm': 'Psa', 'Ps': 'Psa', 'Prov': 'Pro', 'Eccl': 'Ecc', 'Song': 'Sng', 'Song of Solomon': 'Sng',
      'Gen': 'Gen', 'Ex': 'Exo', 'Exod': 'Exo', 'Lev': 'Lev', 'Num': 'Num', 'Deut': 'Deu', 'Josh': 'Jos', 'Judg': 'Jdg', 'Ruth': 'Rut',
      '1Sam': '1Sa', '2Sam': '2Sa', '1Kgs': '1Ki', '2Kgs': '2Ki', '1Chr': '1Ch', '2Chr': '2Ch', 'Ezra': 'Ezr', 'Neh': 'Neh', 'Esth': 'Est',
      'Job': 'Job', 'Isa': 'Isa', 'Jer': 'Jer', 'Lam': 'Lam', 'Ezek': 'Ezk', 'Dan': 'Dan', 'Hos': 'Hos', 'Joel': 'Jol', 'Amos': 'Amo',
      'Obad': 'Oba', 'Jonah': 'Jon', 'Mic': 'Mic', 'Nah': 'Nam', 'Hab': 'Hab', 'Zeph': 'Zep', 'Hag': 'Hag', 'Zech': 'Zec', 'Mal': 'Mal',
      'Matt': 'Mat', 'Mark': 'Mrk', 'Luke': 'Luk', 'John': 'Jhn', 'Acts': 'Act', 'Rom': 'Rom', '1Cor': '1Co', '2Cor': '2Co', 'Gal': 'Gal',
      'Eph': 'Eph', 'Phil': 'Php', 'Col': 'Col', '1Thess': '1Th', '2Thess': '2Th', '1Tim': '1Ti', '2Tim': '2Ti', 'Titus': 'Tit', 'Phlm': 'Phm',
      'Heb': 'Heb', 'Jas': 'Jas', '1Pet': '1Pe', '2Pet': '2Pe', '1John': '1Jn', '2John': '2Jn', '3John': '3Jn', 'Jude': 'Jud', 'Rev': 'Rev' };
    Object.keys(extra).forEach(function (k) { add(k, extra[k]); });
    REF_BOOKS = { map: m, names: names.sort(function (a, b) { return b.length - a.length; }) };
    return REF_BOOKS;
  }
  function refRe() {
    if (REF_RE) return REF_RE;
    var rb = buildRefBooks();
    var pat = rb.names.map(function (n) { return n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|');
    REF_RE = new RegExp('(' + pat + ')?\\s*(\\d{1,3})\\s*:\\s*(\\d{1,3})(?:\\s*[-–~]\\s*(\\d{1,3}))?', 'gi');
    return REF_RE;
  }
  function linkVerseRefs(text) {
    var s = String(text == null ? '' : text);
    if (!s || s.indexOf(':') < 0) return esc(s);
    var rb = buildRefBooks(), re = refRe(), out = '', last = 0, lastBook = '', m;
    re.lastIndex = 0;
    while ((m = re.exec(s))) {
      if (m[0] === '') { re.lastIndex++; continue; }
      var bk = m[1], ch = +m[2], v = +m[3];
      var id = '', mstart = m.index;
      if (bk) {
        var prev = mstart > 0 ? s.charAt(mstart - 1) : '';
        if (/[가-힣]/.test(bk) && /[가-힣]/.test(prev)) continue;   // 다른 낱말 꼬리를 책 이름으로 오인하지 않는다
        id = rb.map[bk] || rb.map[bk.toLowerCase()] || '';
        if (!id) continue;
        lastBook = id;
      } else {
        if (!lastBook) continue;
        if (!/^[\s,;·]*$/.test(s.slice(last, mstart))) continue;   // 책 이름 없는 참조는 바로 이어질 때만
        id = lastBook;
      }
      var b = bookOf(id);
      if (!b || ch < 1 || v < 1) continue;
      if (b.chs && b.chs.length && ch > b.chs.length) continue;
      var txt = m[0].replace(/^\s+/, '');
      out += esc(s.slice(last, mstart)) +
        '<button type="button" class="vref" data-b="' + id + '" data-c="' + ch + '" data-v="' + v + '" title="' + esc(b.ko) + ' ' + ch + '장 ' + v + '절로 이동">' + esc(txt) + '</button>';
      last = mstart + m[0].length;
    }
    out += esc(s.slice(last));
    return out;
  }
  function loadBook(code) {
    var c = B.cache[code] || (B.cache[code] = { orig: null, krv: null, origP: null, krvP: null });
    if (!c.origP) c.origP = fetchJSON(DATA + 'orig/' + code + '.json').then(function (o) { c.orig = o; return o; }).catch(function (e) { c.origP = null; throw e; });
    if (!c.krvP) c.krvP = fetchJSON(DATA + 'krv/' + code + '.json').then(function (o) { c.krv = o; return o; }).catch(function (e) { c.krvP = null; throw e; });
    return Promise.all([c.origP, c.krvP]).then(function (a) { return { orig: a[0], krv: a[1] }; });
  }

  // ── 개역개정(드라이브 비공개 파일) ─────────────────
  function resolveBookKey(k) {
    if (!B.meta) return null;
    k = String(k || '').trim(); if (!k) return null;
    var bs = B.meta.books, i, b, kk = k.replace(/\s+/g, '');
    for (i = 0; i < bs.length; i++) { b = bs[i]; if (b.id === k || b.ko === k || b.ab === k || b.en === k) return b.id; }
    for (i = 0; i < bs.length; i++) { b = bs[i]; if (b.ko.replace(/\s+/g, '') === kk || b.ab === kk) return b.id; }
    for (i = 0; i < bs.length; i++) { b = bs[i]; if (b.en.toLowerCase() === k.toLowerCase()) return b.id; }
    return null;
  }
  function normalizeGkj(obj) {
    if (!obj) return null;
    var out = {}, n = 0, i, k;
    // 1) {books:{Code:{c:[["절1",...],...]}}, span:{...}}  (우리 형식)
    if (obj.books && !Array.isArray(obj.books)) {
      var ks = Object.keys(obj.books);
      for (i = 0; i < ks.length; i++) {
        k = ks[i]; var id = resolveBookKey(k); var v = obj.books[k];
        var chs = v && (v.c || v.chapters || (Array.isArray(v) ? v : null));
        if (id && Array.isArray(chs)) { out[id] = { c: chs }; n++; }
      }
      if (n > 10) return { books: out, span: obj.span || {} };
    }
    // 2) [{abbrev/name, chapters:[[...]]}]
    if (Array.isArray(obj.books)) {
      obj.books.forEach(function (x) {
        var id = resolveBookKey(x.id || x.code || x.name || x.ko || x.abbrev || x.ab);
        var chs = x.c || x.chapters;
        if (id && Array.isArray(chs)) {
          out[id] = { c: chs.map(function (ch) { return Array.isArray(ch) ? ch.map(function (t) { return typeof t === 'string' ? t : (t && (t.t || t.text || t.content)) || null; }) : []; }) };
          n++;
        }
      });
      if (n > 10) return { books: out, span: obj.span || {} };
    }
    // 3) [{book,chapter,verse,content/text}]
    if (Array.isArray(obj) && obj.length && obj[0] && (obj[0].book || obj[0].book_code) && obj[0].verse !== undefined) {
      var tmp = {};
      obj.forEach(function (x) {
        var id = resolveBookKey(x.book || x.book_code || x.book_name); if (!id) return;
        var ch = +x.chapter, v = +x.verse, t = x.content || x.text || x.t || '';
        if (!ch || !v) return;
        tmp[id] = tmp[id] || {}; (tmp[id][ch] = tmp[id][ch] || [])[v] = t;
      });
      var ok = Object.keys(tmp); n = 0;
      ok.forEach(function (id) {
        var chs = [], mx = 0; Object.keys(tmp[id]).forEach(function (c) { if (+c > mx) mx = +c; });
        for (var c = 1; c <= mx; c++) chs.push(tmp[id][c] ? tmp[id][c].slice(1) : []);
        out[id] = { c: chs }; n++;
      });
      if (n > 10) return { books: out, span: {} };
    }
    // 4) {"창세기 1:1":"...", ...} / {"창 1:1":"..."}
    if (obj && typeof obj === 'object' && !obj.books) {
      var keys = Object.keys(obj), map = {}, okn = 0;
      keys.forEach(function (kk2) {
        var m = /^([^\d\s]+)\s*(\d+)\s*[:.]\s*(\d+)$/.exec(kk2.trim()); if (!m) return;
        var id = resolveBookKey(m[1]); if (!id) return;
        var ch = +m[2], v = +m[3];
        map[id] = map[id] || {}; (map[id][ch] = map[id][ch] || [])[v] = String(obj[kk2]);
        okn++;
      });
      if (okn > 500) {
        var okids = Object.keys(map); n = 0;
        okids.forEach(function (id) {
          var chs = [], mx = 0; Object.keys(map[id]).forEach(function (c) { if (+c > mx) mx = +c; });
          for (var c = 1; c <= mx; c++) chs.push(map[id][c] ? map[id][c].slice(1) : []);
          out[id] = { c: chs }; n++;
        });
        if (n > 10) return { books: out, span: {} };
      }
    }
    return null;
  }
  // ── 성경 5종 불러오기 (개역개정·표준새번역·현대어성경·현대인의성경·우리말성경) ──
  // v3: 로그인·비밀번호가 없다. 첫 진입 자동 저장(data.js autoInstall)이 이 기기에 받아 두고,
  //     아직이면 그 자리에서 배포 파일(data/versions/)을 받아 저장한다.
  function canLoadVer() {
    return true;
  }
  function isOfflineRead() {
    return false;
  }
  function tryVer(v) {
    if (v === 'krv') return Promise.resolve();
    var s = B.vs[v]; if (!s) return Promise.resolve();
    if (s.state === 'ok') return Promise.resolve();
    if (s.state === 'loading' && s.p) return s.p;
    s.state = 'loading';
    s.p = Promise.resolve().then(function () {
      var fn = S.API && S.API[VERS[v].api];
      if (!fn) throw new Error('no api');
      return fn();
    }).then(function (obj) {
      // v7: IndexedDB 에서 역본을 너무 빨리 읽으면 책 목록(meta.json)이 아직 없어 해석이 실패하던 경쟁 조건 — meta 를 먼저 기다린다
      return (B.meta ? Promise.resolve() : ensureMeta()).then(function () {
        var norm = normalizeGkj(obj);
        if (!norm) throw new Error('역본 해석 실패');
        s.data = norm;
        s.state = 'ok';
        s.p = null;
        s.retried = false;
      });
    }).catch(function () {
      s.data = null; s.state = 'none'; s.p = null;
      // v6: 한 번 실패했다고 개역한글로 내려앉지 않도록 잠시 뒤 한 번 더 자동 재시도
      if (!s.retried) {
        s.retried = true;
        setTimeout(function () {
          if (s.state === 'none' && B.ver === v) {
            s.state = 'idle';
            tryVer(v).then(function () { if (B.started) { if (effVer() === v) renderAll(); else renderVerBar(); } });
          }
        }, 1500);
      }
    });
    return s.p;
  }
  function verData(v) { var s = B.vs[v]; return (s && s.state === 'ok') ? s.data : null; }
  function verBook(code) {
    var v = effVer(); if (v === 'krv') return null;
    var d = verData(v);
    return (d && d.books) ? d.books[code] : null;
  }
  function effVer() {
    // 골라 둔 역본이 준비됐으면 그것, 아니면 개역개정(최우선), 그래도 없으면 개역한글
    if (B.ver !== 'krv') {
      var s = B.vs[B.ver];
      if (s && s.state === 'ok' && s.data && s.data.books && s.data.books[B.book]) return B.ver;
      var g = B.vs.gkj;
      if (g && g.state === 'ok' && g.data && g.data.books && g.data.books[B.book]) return 'gkj';
    }
    return 'krv';
  }
  function verLabel(v) { return (VERS[v] || VERS.krv).label; }

  function chapterArr(code, ch) {
    if (effVer() !== 'krv') { var g = verBook(code); if (g && g.c[ch - 1]) return g.c[ch - 1]; }
    var c = B.cache[code]; if (c && c.krv && c.krv.c[ch - 1]) return c.krv.c[ch - 1];
    return null;
  }
  function chapterCount(code) {
    var g = effVer() !== 'krv' ? verBook(code) : null;
    if (g) return g.c.length;
    if (B.meta && B.meta.krv && B.meta.krv[code]) return B.meta.krv[code].length;
    var b = bookOf(code); return b ? b.chs.length : 0;
  }
  function verseCount(code, ch) {
    // 목차·절 이동은 지금 눈에 띄는 판본 기준
    var g = effVer() !== 'krv' ? verBook(code) : null;
    if (g) return g.c[ch - 1] ? g.c[ch - 1].length : 0;
    if (B.meta && B.meta.krv && B.meta.krv[code]) return B.meta.krv[code][ch - 1] || 0;
    var b = bookOf(code); return b ? (b.chs[ch - 1] || 0) : 0;
  }
  function spanStart(code, ch, v) {
    var vv = effVer(); if (vv === 'krv') return 0;
    var d = verData(vv); if (!d || !d.span) return 0;
    var s = d.span[code] && d.span[code][ch]; if (!s) return 0;
    var ks = Object.keys(s);
    for (var i = 0; i < ks.length; i++) { var st = +ks[i], en = +s[ks[i]]; if (st < v && v <= en) return st; }
    return 0;
  }
  function verseTextFor(code, ch, v) {
    var arr = chapterArr(code, ch) || [];
    var t = arr[v - 1];
    if (t == null) {
      var sp = spanStart(code, ch, v);
      if (sp) return { text: arr[sp - 1] || '', merged: sp };
      return { text: null, missing: true };
    }
    return { text: t };
  }

  // ══════════ 본문 보기 ══════════
  function renderBar() {
    var b = bookOf(B.book); if (!b) return;
    $('#bibPickTt').innerHTML = esc(b.ko) + ' <b>' + B.ch + '장</b><small>' + esc(b.en) + '</small>';
    var cc = chapterCount(B.book);
    $('#bibPrevCh').disabled = B.ch <= 1;
    $('#bibNextCh').disabled = B.ch >= cc;
    renderVerBar();
    renderChNav();
  }
  // ── 이전/다음 장 바 (v31) — 책 경계를 넘어 이어 간다 ──
  function neighborChapter(dir) {
    if (!B.meta) return null;
    var bs = B.meta.books, idx = bookIdx(B.book), cc = chapterCount(B.book), ch = B.ch;
    if (dir < 0) {
      if (ch > 1) return { b: B.book, c: ch - 1 };
      if (idx > 0) {
        var pb = bs[idx - 1].id, pcc = chapterCount(pb);
        return pcc ? { b: pb, c: pcc } : null;
      }
      return null;
    }
    if (ch < cc) return { b: B.book, c: ch + 1 };
    if (idx >= 0 && idx < bs.length - 1) return { b: bs[idx + 1].id, c: 1 };
    return null;
  }
  function renderChNav() {
    var pv = $('#bibNavPrev'), nx = $('#bibNavNext');
    if (!pv || !nx) return;
    var a = neighborChapter(-1), b = neighborChapter(1);
    pv.disabled = !a; nx.disabled = !b;
    pv.__t = a; nx.__t = b;
    var an = $('#bibNavPrevName'), bn = $('#bibNavNextName');
    if (an) an.textContent = a ? (bookOf(a.b).ko + ' ' + a.c + '장') : '첫 장';
    if (bn) bn.textContent = b ? (bookOf(b.b).ko + ' ' + b.c + '장') : '마지막 장';
    var nav = $('#bibChNav');
    if (nav) nav.hidden = !!B.q.trim();
  }
  // ══════════ 뒤로가기 기록에 장 이동 남기기 (PWA 백버튼 → 직전 장·책) ══════════
  function pushChapLayer(prevB, prevC) {
    var n = window.__seojae;
    if (n && n.navPush) { try { n.navPush({ t: 'chap', b: prevB, c: prevC }); } catch (e) {} }
  }
  // 열린 절 메뉴가 있으면 먼저 닫고(뒤로가기 기록 정리까지 기다린 뒤) 다음 일을 한다
  function afterCloseAct(fn) {
    if (!ACT.open) { fn(); return; }
    var n = window.__seojae;
    if (!n || !n.navHas || !n.navHas('vact')) { hideAct(); fn(); return; }
    var done = false;
    var go = function () { if (done) return; done = true; window.removeEventListener('popstate', go); setTimeout(fn, 20); };
    window.addEventListener('popstate', go);
    closeAct();
    setTimeout(go, 240);
  }
  // 책·장을 옮겨 그 자리를 그린다 (뒤로가기 기록은 부르는 쪽에서 쌓는다)
  function applyLocation(book, ch, v) {
    if (!bookOf(book)) return;
    var cc = chapterCount(book);
    ch = Math.max(1, Math.min(cc || 1, ch || 1));
    ttsOnLocationChange(book, ch);
    B.book = book; B.ch = ch;
    PLSset('bib.book', book); PLSset('bib.ch', ch);
    if (B.q.trim()) { var qi = $('#bibQ'); if (qi) qi.value = ''; B.q = ''; var qx = $('#bibQX'); if (qx) qx.hidden = true; }
    renderBar();
    $('#bibVerses').innerHTML = '<div class="skel" style="height:46px"></div><div class="skel" style="height:46px"></div>';
    loadBook(book).then(function () { renderAll(); if (v) flashVerse(v); }).catch(function () {});
    window.scrollTo(0, 0);
  }
  // 책을 넘나들며 장 이동 (책이 바뀌면 책 본문을 불러온다)
  function gotoBookChapter(book, ch) {
    if (!bookOf(book)) return;
    var cc = chapterCount(book);
    ch = Math.max(1, Math.min(cc || 1, ch));
    if (book === B.book && ch === B.ch) return;
    var go = function () { if (ACT.open) hideAct(); pushChapLayer(B.book, B.ch); applyLocation(book, ch); };
    if (ACT.open) afterCloseAct(go); else go();
  }
  function navChapter(dir) {
    var t = neighborChapter(dir);
    if (!t) return;
    if (t.b === B.book) gotoChapter(t.c);
    else gotoBookChapter(t.b, t.c);
  }
  function verNoteText(shown) {
    var ev = effVer();
    if (B.ver !== 'krv') {
      var st = B.vs[B.ver].state;
      if (st === 'loading') return verLabel(B.ver) + ' 불러오는 중…';
      if (st === 'idle') return verLabel(B.ver) + ' 불러오는 중…';
      if (st === 'none' && ev !== B.ver) return verLabel(B.ver) + '을 불러오지 못해 ' + verLabel(ev) + '으로 보는 중';
      if (st === 'ok' && isOfflineRead()) return verLabel(B.ver) + ' · 오프라인 저장본';
    }
    return VERS[shown || ev].note;
  }
  function renderVerBar() {
    var vb = $('#bibVerBtn'); if (!vb) return;
    var ev = effVer();
    // 고른 역본(기본 개역개정)이 아직 오는 중이면, 잠깐 보이는 개역한글이 아니라 그 역본 이름을 배지에 띄운다
    var st = B.ver !== 'krv' ? B.vs[B.ver] : null;
    var show = (ev === 'krv' && st && (st.state === 'loading' || st.state === 'idle')) ? B.ver : ev;
    vb.textContent = VERS[show].label + ' ▾';
    vb.classList.toggle('krv', show === 'krv');
    vb.classList.toggle('alt', show !== 'gkj' && show !== 'krv');
    var note = $('#bibVerNote');
    if (note) note.textContent = verNoteText(show);
    renderVerMenu();
  }
  // ── 역본 선택 메뉴 (v21) ──
  function renderVerMenu() {
    var box = $('#bibVerMenu'); if (!box) return;
    var ev = effVer();
    $$('#bibVerMenu .vopt').forEach(function (b) {
      var v = b.dataset.v;
      var st = v === 'krv' ? 'ok' : B.vs[v].state;
      b.classList.toggle('on', v === ev);
      b.setAttribute('aria-checked', v === ev ? 'true' : 'false');
      var sub = b.querySelector('.sub');
      if (sub) sub.textContent = (st === 'loading') ? '불러오는 중…' : VERS[v].note;
    });
  }
  function openVerMenu() {
    var m = $('#bibVerMenu'); if (!m || !m.hidden) return;
    renderVerMenu(); m.hidden = false; navPushLayer('vver');
  }
  function closeVerMenu() { var m = $('#bibVerMenu'); if (m && !m.hidden) navCloseLayer('vver'); }
  function hideVerMenu() { var m = $('#bibVerMenu'); if (m) m.hidden = true; }
  function chooseVer(v) {
    if (!VERS[v]) return;
    if (v === 'krv') {
      B.ver = 'krv'; PLSset('bib.ver', 'krv'); closeVerMenu(); renderAll(); toast('개역한글로 봅니다'); return;
    }
    if (B.vs[v].state === 'none') B.vs[v].state = 'idle';
    B.ver = v; PLSset('bib.ver', v); closeVerMenu(); renderAll();
    if (B.vs[v].state !== 'ok') {
      tryVer(v).then(function () {
        renderAll();
        toast(B.vs[v].state === 'ok' ? (VERS[v].label + '으로 봅니다') : (VERS[v].label + '을 불러오지 못했습니다'));
      });
    } else {
      toast(VERS[v].label + '으로 봅니다');
    }
  }
  function renderHint() {
    var items = [['G26', '아가페'], ['H2617', '헤세드'], ['G5485', '은혜'], ['G4102', '믿음'], ['H1285', '언약'], ['G40', '거룩'], ['G3056', '로고스'], ['H430', '엘로힘']];
    $('#bibHint').innerHTML = items.map(function (x) {
      return '<button data-q="' + x[0] + '"><b>' + x[0] + '</b>' + esc(x[1]) + '</button>';
    }).join('');
    $$('#bibHint button').forEach(function (b) {
      b.onclick = function () { $('#bibQ').value = b.dataset.q; B.q = b.dataset.q; $('#bibQX').hidden = false; renderSearchUI(); };
    });
  }
  function verseRowClass(code, ch, v, dim) {
    var k = bmKey(code, ch, v);
    var cls = 'vrow' + (dim ? ' dim' : '');
    if (B.hl[k]) cls += ' hl-' + B.hl[k];
    if (ACT.open && ACT.code === code && ACT.ch === ch && actNums().indexOf(v) >= 0) cls += ' sel';
    return cls;
  }
  function verseFlagsHtml(code, ch, v) {
    var k = bmKey(code, ch, v);
    var out = '';
    if (B.bm[k]) out += '<span class="vf bm" title="북마크">★</span>';
    if (B.notes[k] && String(B.notes[k]).trim()) out += '<span class="vf note" title="노트">✎</span>';
    return out ? '<span class="vflags">' + out + '</span>' : '';
  }
  function renderVerses() {
    var arr = chapterArr(B.book, B.ch);
    var box = $('#bibVerses');
    if (!arr) {
      box.innerHTML = '<div class="skel" style="height:46px"></div><div class="skel" style="height:46px"></div><div class="skel" style="height:46px"></div>';
      return;
    }
    var html = '';
    for (var i = 0; i < arr.length; i++) {
      var v = i + 1, t = arr[i];
      if (t == null) {
        var sp = spanStart(B.book, B.ch, v);
        var msg = sp ? (sp + '절과 이어진 본문') : '이 절은 이 판본에 없습니다';
        html += '<button class="' + verseRowClass(B.book, B.ch, v, true) + '" data-v="' + v + '"><span class="vn">' + v + '</span><span class="vt">— ' + esc(msg) + ' —</span>' + verseFlagsHtml(B.book, B.ch, v) + '</button>';
      } else {
        html += '<button class="' + verseRowClass(B.book, B.ch, v, false) + '" data-v="' + v + '"><span class="vn">' + v + '</span><span class="vt">' + esc(t) + '</span>' + verseFlagsHtml(B.book, B.ch, v) + '</button>';
      }
    }
    box.innerHTML = html || '<div class="bib-empty">본문이 없습니다.</div>';
    $$('#bibVerses .vrow').forEach(function (el) {
      el.onclick = function () { openAct(B.book, B.ch, +el.dataset.v); };
    });
    ttsPaintNow();
  }
  function recordHist(code, ch) {
    if (!code || !ch) return;
    var h = [];
    for (var i = 0; i < B.hist.length; i++) {
      var x = B.hist[i];
      if (!(x.b === code && x.c === ch)) h.push(x);
    }
    h.unshift({ b: code, c: ch, at: Date.now() });
    if (h.length > 40) h = h.slice(0, 40);
    B.hist = h; LSset('bibhist', B.hist);
  }
  function renderAll() {
    if (!B.meta) return;
    if (!bookOf(B.book)) { B.book = B.meta.books[0].id; B.ch = 1; }
    recordHist(B.book, B.ch);
    try { streamPreload(B.book); } catch (e) {}     // v8: 지금 책의 AI 음성 매니페스트(신약/구약)를 미리 받아 둔다
    renderBar();
    renderHint();
    if (B.q.trim()) { renderSearchUI(); } else { $('#bibSearchPanel').hidden = true; $('#bibHint').hidden = false; $('#bibVerses').hidden = false; renderVerses(); }
    renderBmCount();
  }
  function renderBmCount() {
    var n = Object.keys(B.bm).length;
    var el = $('#bibBmCount'); if (el) el.textContent = n;
  }
  function loadCurrentVer() {
    // 로그인돼 있거나 오프라인 저장본이 있으면 지금 골라 둔 역본(기본 개역개정)을 불러온다. 'none' 이였던 것은 다시 시도.
    if (!canLoadVer()) return;
    var v = B.ver === 'krv' ? null : B.ver;
    if (!v) return;
    if (B.vs[v].state === 'none') B.vs[v].state = 'idle';
    if (B.vs[v].state !== 'ok') {
      renderVerBar();
      tryVer(v).then(function () {
        // v4: 개역개정(IndexedDB/배포 파일)이 준비되는 즉시 그 역본으로 다시 그린다 — 개역한글 화면으로 남지 않게
        if (effVer() === v) renderAll(); else renderVerBar();
      });
    }
  }
  function open() {
    if (!B.started) {
      B.started = true;
      ensureMeta().then(function () {
        applyStartPref();                                   // v4: 첫 화면 시작 위치 설정(기본: 마지막 보던 말씀, 저장값이 없으면 창세기 1장)
        PLSset('bib.book', B.book); PLSset('bib.ch', B.ch);
        renderBar();
        return loadBook(B.book).then(function () { renderAll(); });
      }).catch(function (e) {
        $('#bibVerses').innerHTML = '<div class="bib-empty">성경 자료를 불러오지 못했습니다.<br>' + esc(e && e.message ? e.message : e) + '</div>';
      });
      ensureStrong().catch(function () {});
      ensureMorph().catch(function () {});
      loadCurrentVer();
    } else {
      renderAll();
      loadCurrentVer();
    }
  }
  function gotoChapter(ch) {
    var cc = chapterCount(B.book);
    ch = Math.max(1, Math.min(cc, ch));
    if (ch === B.ch) return;
    var run = function () {
      if (ACT.open) hideAct();
      ttsOnLocationChange(B.book, ch);
      pushChapLayer(B.book, B.ch);
      B.ch = ch; PLSset('bib.ch', ch);
      recordHist(B.book, B.ch);
      renderBar();
      $('#bibVerses').innerHTML = '<div class="skel" style="height:46px"></div><div class="skel" style="height:46px"></div>';
      loadBook(B.book).then(function () { if (!B.q.trim()) renderVerses(); }).catch(function () {});
      window.scrollTo(0, 0);
    };
    if (ACT.open) afterCloseAct(run); else run();
  }

  // ══════════ 원어사전 검색 ══════════
  function renderSearchUI() {
    var q = B.q.trim();
    var nav0 = $('#bibChNav'); if (nav0) nav0.hidden = !!q;
    if (!q) {
      $('#bibSearchPanel').hidden = true; $('#bibHint').hidden = false; $('#bibVerses').hidden = false;
      renderVerses(); return;
    }
    $('#bibHint').hidden = true; $('#bibVerses').hidden = true;
    var box = $('#bibSearchPanel'); box.hidden = false;
    if (!B.strong) {
      box.innerHTML = '<div class="bib-empty">원어사전을 불러오는 중…</div>';
      ensureStrong().then(function () { if (B.q.trim()) renderSearchUI(); })
        .catch(function (e) { box.innerHTML = '<div class="bib-empty">원어사전을 불러오지 못했습니다.<br>' + esc(e.message || e) + '</div>'; });
      return;
    }
    var res = searchStrong(q);
    var html = '<div class="srch-count">「' + esc(q) + '」 원어 <b>' + res.length + '</b>개</div>';
    if (!res.length) html += '<div class="bib-empty">찾는 원어가 없습니다.<br>스트롱 번호(G26)·원어(ἀγάπη)·음가(agape)·한국어 뜻(사랑)으로 찾아보세요.</div>';
    else html += res.map(function (e) {
      var he = /^H/.test(e[0]);
      return '<button class="sres" data-s="' + esc(e[0]) + '">' +
        '<span class="top"><span class="sid">' + esc(e[0]) + '</span>' +
        '<span class="lm' + (he ? ' he' : '') + '">' + esc(e[1]) + '</span>' +
        '<span class="tr">' + esc(e[2]) + (e[3] ? ' · ' + esc(e[3]) : '') + '</span>' +
        (e[5] ? '<span class="ps">' + esc(e[5]) + '</span>' : '') + '</span>' +
        '<span class="ko">' + esc(e[6] || '') + '</span></button>';
    }).join('');
    box.innerHTML = html;
    $$('#bibSearchPanel .sres').forEach(function (el) { el.onclick = function () { openDetail(el.dataset.s); }; });
  }
  function searchStrong(q) {
    var ql = q.trim().toLowerCase(), qn = normQ(q), isId = /^[gh]\d+$/.test(ql), isHatq = isHat(q.trim());
    if (!B.sidx) return [];
    var out = [];
    for (var i = 0; i < B.sidx.length; i++) {
      var x = B.sidx[i], r = x.r, sc = 0;
      if (isId) {
        if (x.id === ql) sc = 120;
        else if (x.id.indexOf(ql) === 0) sc = 80 - (x.id.length - ql.length) * 0.01;
      } else if (qn) {
        if (x.ln === qn) sc = 100;
        else if (x.ln.indexOf(qn) === 0) sc = 95;
        else if (x.ln.indexOf(qn) >= 0) sc = 88;
        if (x.tl && x.tl.indexOf(ql) === 0) sc = Math.max(sc, 85);
        if (x.pr && x.pr.indexOf(q.trim()) === 0) sc = Math.max(sc, 84);
        if (x.kw) {
          var kws = x.kw.split('|');
          for (var k = 0; k < kws.length; k++) {
            if (!kws[k]) continue;
            if (kws[k] === q.trim()) { sc = Math.max(sc, 80); break; }
            if (kws[k].indexOf(q.trim()) >= 0) sc = Math.max(sc, 70); break;
          }
        }
        if (sc < 70) {
          if (x.kol.indexOf(q.trim()) >= 0) sc = Math.max(sc, 60);
          else if (x.pos.indexOf(q.trim()) >= 0) sc = Math.max(sc, 40);
          else if (x.en.indexOf(ql) >= 0) sc = Math.max(sc, 30);
        }
        if (sc === 0 && isHatq) { /* 초성 검색은 원어사전에서 생략 */ }
      }
      if (sc > 0) out.push([sc, r]);
    }
    out.sort(function (a, b) { return b[0] - a[0] || (a[1][0] < b[1][0] ? -1 : 1); });
    return out.slice(0, 60).map(function (x) { return x[1]; });
  }

  // ══════════ 목차 검색 (3열 + 초성 키패드) ══════════
  function tocFiltered() {
    if (!B.meta) return [];
    var f = T.filter.trim();
    if (!f) return B.meta.books;
    var fl = f.toLowerCase(), fh = isHat(f) ? f.replace(/\s+/g, '') : '';
    return B.meta.books.filter(function (b) {
      if (b.ko.indexOf(f) >= 0) return true;
      if (b.ab.indexOf(f) === 0) return true;
      if (b.en.toLowerCase().indexOf(fl) >= 0) return true;
      if (fh && choseong(b.ko).indexOf(fh) >= 0) return true;
      return false;
    });
  }
  function tocPlaceholder() {
    var b = bookOf(T.book);
    $('#btQ').placeholder = b ? (b.ko + ' ' + T.ch + '장') : '책 · 장 · 절 검색';
  }
  function renderTocBooks() {
    var list = tocFiltered();
    var box = $('#btBooks');
    if (!list.length) {
      box.innerHTML = '<div class="bt-nores">초성 검색 결과가 없습니다.<br>예: ㅅㄷㅎㅈ → 사도행전<br>ㅁㄱ → 마가복음</div>';
      return;
    }
    var html = '', lastCat = '';
    list.forEach(function (b) {
      if (!T.filter.trim() && b.cat !== lastCat) { html += '<div class="bt-cat">' + esc(b.cat) + '</div>'; lastCat = b.cat; }
      html += '<button class="bt-book' + (b.id === T.book ? ' on' : '') + '" data-b="' + b.id + '">' +
        '<span class="ab">' + esc(b.ab) + '</span>' +
        '<span class="nm">' + esc(b.ko) + '<small>' + esc(b.en) + '</small></span></button>';
    });
    box.innerHTML = html;
    $$('#btBooks .bt-book').forEach(function (el) { el.onclick = function () { tocPickBook(el.dataset.b); }; });
    var on = $('#btBooks .bt-book.on');
    if (on && on.scrollIntoView) { try { on.scrollIntoView({ block: 'center' }); } catch (e) {} }
  }
  function renderTocChaps() {
    var cc = chapterCount(T.book), html = '';
    for (var c = 1; c <= cc; c++) {
      html += '<button class="bt-chap' + (c === T.ch ? ' on' : '') + '" data-c="' + c + '"><b>' + c + '</b> 장</button>';
    }
    $('#btChaps').innerHTML = html || '<div class="bt-nores">—</div>';
    $$('#btChaps .bt-chap').forEach(function (el) {
      el.onclick = function () { T.ch = +el.dataset.c; tocPlaceholder(); renderTocChaps(); renderTocVerses(); };
    });
    var on = $('#btChaps .bt-chap.on'); if (on && on.scrollIntoView) { try { on.scrollIntoView({ block: 'center' }); } catch (e) {} }
  }
  function renderTocVerses() {
    var vc = verseCount(T.book, T.ch), html = '';
    for (var v = 1; v <= vc; v++) {
      html += '<button class="bt-vs" data-v="' + v + '"><b>' + v + '</b> 절</button>';
    }
    $('#btVerses').innerHTML = html || '<div class="bt-nores">—</div>';
    $('#btVerses').scrollTop = 0;
    $$('#btVerses .bt-vs').forEach(function (el) { el.onclick = function () { tocJump(+el.dataset.v); }; });
  }
  function tocPickBook(id) {
    T.book = id;
    var cc = chapterCount(id);
    if (T.ch > cc) T.ch = 1;
    T.filter = '';
    var inp = $('#btQ'); inp.value = ''; $('#btQX').hidden = true;
    tocPlaceholder(); renderTocBooks(); renderTocChaps(); renderTocVerses();
    $('#btChaps').scrollTop = 0;
  }
  function tocOpen() {
    if (!B.meta) { toast('성경 목록을 아직 불러오지 않았어요'); return; }
    T.book = B.book; T.ch = B.ch; T.filter = '';
    var inp = $('#btQ'); if (inp) { inp.value = ''; }
    $('#btQX').hidden = true;
    tocPlaceholder(); renderTocBooks(); renderTocChaps(); renderTocVerses();
    $('#bibToc').hidden = false;
    navPushLayer('biptoc');
  }
  function tocClose() { navCloseLayer('biptoc'); }
  function tocJump(v) {
    var book = T.book, ch = T.ch;
    var prevB = B.book, prevC = B.ch;
    closeLayersThen(function () {
      if (ACT.open) hideAct();
      if (!(book === prevB && ch === prevC)) pushChapLayer(prevB, prevC);
      applyLocation(book, ch, v);
    });
  }
  function flashVerse(v) {
    setTimeout(function () {
      var el = $('#bibVerses .vrow[data-v="' + v + '"]');
      if (!el) return;
      try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { try { el.scrollIntoView(); } catch (e2) {} }
      el.classList.add('flash');
      setTimeout(function () { el.classList.remove('flash'); }, 1800);
    }, 60);
  }

  // ══════════ 절 클릭 하단 액션 시트 (v20 · 다중 선택 확장) ══════════
  // 절을 누를 때마다 선택/해제가 토글되어 여러 절(연속·비연속)을 함께 고를 수 있다.
  // 아래 시트의 형광펜·복사·북마크·노트·역본비교·원어사전은 선택한 절 전체에 적용된다.
  function actNums() {
    if (ACT.sel && ACT.sel.length) return ACT.sel.slice().sort(function (x, y) { return x - y; });
    return ACT.v ? [ACT.v] : [];
  }
  // [9,10,11] -> '9-11' · [9,11] -> '9, 11' · [9,10,12] -> '9-10, 12'
  function rangeLabelStr(nums) {
    var ns = (nums || []).slice().sort(function (x, y) { return x - y; });
    var out = [], i = 0;
    while (i < ns.length) {
      var j = i;
      while (j + 1 < ns.length && ns[j + 1] === ns[j] + 1) j++;
      out.push(i === j ? String(ns[i]) : (ns[i] + '-' + ns[j]));
      i = j + 1;
    }
    return out.join(', ');
  }
  function rangeTitleStr(code, ch, nums) {
    var b = bookOf(code);
    var ns = (nums && nums.length) ? nums : actNums();
    return (b ? b.ko : code) + ' ' + ch + '장 ' + rangeLabelStr(ns) + '절';
  }
  function selRow(v) {
    if (!(ACT.code === B.book && ACT.ch === B.ch)) return null;
    return $('#bibVerses .vrow[data-v="' + v + '"]');
  }
  function syncSelRows() {
    var nums = (ACT.open && ACT.code === B.book && ACT.ch === B.ch) ? actNums() : [];
    $$('#bibVerses .vrow').forEach(function (el) {
      var on = nums.indexOf(+el.dataset.v) >= 0;
      el.classList.toggle('sel', on);
      if (on) el.setAttribute('aria-pressed', 'true'); else el.removeAttribute('aria-pressed');
    });
  }
  // 절을 눌렀을 때 — 같은 장에서 시트가 열려 있으면 선택/해제 토글, 아니면 새로 시작
  function openAct(code, ch, v, noPush) {
    if (!bookOf(code)) return;
    if (ACT.open && ACT.code === code && ACT.ch === ch) {
      var i = ACT.sel.indexOf(v);
      if (i >= 0) ACT.sel.splice(i, 1); else ACT.sel.push(v);
      ACT.sel.sort(function (x, y) { return x - y; });
      if (!ACT.sel.length) { closeAct(); return; }         // 마지막 절을 풀면 시트를 닫는다
      ACT.v = ACT.sel[0]; NOTE.v = ACT.v;
      paintAct(); syncSelRows();
      var rowT = selRow(v);
      if (rowT && ACT.sel.indexOf(v) >= 0) setTimeout(function () { keepRowAboveSheet(rowT); }, 40);
      return;
    }
    openActNew(code, ch, v, noPush);
  }
  // 프로그램(목차·도구 목록·북마크 패널)에서 한 절만 골라 시트를 열 때 — 토글하지 않고 새로 시작
  function openActNew(code, ch, v, noPush) {
    var b = bookOf(code); if (!b) return;
    var wasOpen = ACT.open;
    ACT.code = code; ACT.ch = ch; ACT.v = v; ACT.sel = [v]; ACT.open = true;
    NOTE.code = code; NOTE.ch = ch; NOTE.v = v;
    paintAct();
    var sheet = $('#bibAct'), back = $('#bibActBack');
    if (sheet) sheet.hidden = false;
    if (back) back.hidden = true;                           // 여러 절을 이어 누를 수 있게 어두운 막은 두지 않는다
    syncSelRows();
    if (!wasOpen && !noPush) navPushLayer('vact');
    var row = selRow(v);
    if (row) setTimeout(function () { keepRowAboveSheet(row); }, 40);
  }
  function hideAct() {
    ACT.open = false; ACT.sel = [];
    var sheet = $('#bibAct'); if (sheet) sheet.hidden = true;
    var back = $('#bibActBack'); if (back) back.hidden = true;
    syncSelRows();
  }
  function closeAct() { navCloseLayer('vact'); }
  // 선택한 절이 하단 시트에 가리지 않게 화면을 살짝 올려 준다
  function keepRowAboveSheet(row) {
    if (!row || !ACT.open) return;
    var sheet = $('#bibAct'); if (!sheet || sheet.hidden) return;
    var r = row.getBoundingClientRect(), s = sheet.getBoundingClientRect();
    if (!r.height || !s.height) return;
    var overlap = r.bottom - (s.top - 10);
    if (overlap > 0) {
      try { window.scrollBy({ top: Math.min(overlap, 240), behavior: 'smooth' }); }
      catch (e) { try { window.scrollBy(0, overlap); } catch (e2) {} }
    }
  }
  function paintAct() {
    if (!ACT.code) return;
    var nums = actNums();
    $('#actTitle').textContent = rangeTitleStr(ACT.code, ACT.ch, nums);
    // 형광펜 색 — 선택한 모든 절이 같은 색일 때만 그 색을 켠다
    var colors = {}, anyColor = false;
    nums.forEach(function (v) { var c = B.hl[bmKey(ACT.code, ACT.ch, v)] || ''; if (c) { colors[c] = 1; anyColor = true; } });
    var same = null;
    if (anyColor) {
      var ck = Object.keys(colors);
      if (ck.length === 1 && nums.every(function (v) { return B.hl[bmKey(ACT.code, ACT.ch, v)] === ck[0]; })) same = ck[0];
    }
    $$('#actHl .hldot[data-c]').forEach(function (bt) {
      var c = bt.dataset.c;
      var on = !!c && c === same;
      bt.classList.toggle('on', on);
      bt.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var er = $('#actHl .hldot.er');
    if (er) er.classList.toggle('dim', !anyColor);
    var bm = $('#actBm');
    if (bm) {
      var allBm = nums.every(function (v) { return isBm(ACT.code, ACT.ch, v); });
      bm.classList.toggle('on', allBm);
      bm.setAttribute('aria-pressed', allBm ? 'true' : 'false');
      var ic = bm.querySelector('.ic'); if (ic) ic.textContent = allBm ? '★' : '☆';
      var lb = bm.querySelector('.lb'); if (lb) lb.textContent = allBm ? '북마크됨' : '북마크';
    }
    var anyNote = nums.some(function (v) { var t = B.notes[bmKey(ACT.code, ACT.ch, v)]; return !!(t && String(t).trim()); });
    var nb = $('#actNote');
    if (nb) {
      nb.classList.toggle('on', anyNote);
      nb.setAttribute('aria-pressed', anyNote ? 'true' : 'false');
      var nl = nb.querySelector('.lb'); if (nl) nl.textContent = anyNote ? '노트 있음' : '노트';
    }
  }
  function setHighlight(code, ch, v, color) {
    setHighlightNums(code, ch, [v], color);
  }
  function setHighlightNums(code, ch, nums, color) {
    var on = 0, removed = 0;
    (nums || []).forEach(function (v) {
      var k = bmKey(code, ch, v);
      if (!color) { if (B.hl[k]) { delete B.hl[k]; removed++; } }
      else { B.hl[k] = color; on++; }
    });
    if (!color) toast(removed ? ('형광펜을 지웠습니다' + (removed > 1 ? ' · ' + removed + '절' : '')) : '지울 형광펜이 없습니다');
    else toast((HL_KO[color] || '') + ' 형광펜' + (on > 1 ? ' · ' + on + '절' : ''));
    LSset('bibhl', B.hl);
    if (B.book === code && B.ch === ch) renderVerses();
    paintAct();
  }
  function verseCopyPlainText(code, ch, v, nums) {
    var b = bookOf(code);
    var ns = (nums && nums.length) ? nums.slice().sort(function (x, y) { return x - y; }) : [v];
    var lines = ['[' + (b ? b.ko : code) + ' ' + ch + ':' + rangeLabelStr(ns) + ' · ' + verLabel(effVer()) + ']'];
    ns.forEach(function (n) {
      var vt = verseTextFor(code, ch, n);
      if (vt && vt.text != null) lines.push(n + ' ' + vt.text);
    });
    return lines.join('\n');
  }
  // ── 노트 ──
  function openNoteDialog() {
    if (!ACT.open) return;
    var ns = actNums();
    NOTE.code = ACT.code; NOTE.ch = ACT.ch; NOTE.v = ns[0]; NOTE.sel = ns;
    var vals = ns.map(function (v) { return String(B.notes[bmKey(NOTE.code, NOTE.ch, v)] || ''); });
    var same = vals.every(function (x) { return x === vals[0]; });
    var cur = same ? vals[0] : (vals[0] || vals.filter(function (x) { return x; })[0] || '');
    $('#noteTitle').textContent = rangeTitleStr(NOTE.code, NOTE.ch, ns) + ' · 노트';
    $('#noteText').value = cur;
    $('#noteDel').hidden = !ns.some(function (v) { return !!B.notes[bmKey(NOTE.code, NOTE.ch, v)]; });
    $('#bibNote').hidden = false;
    navPushLayer('vnote');
    setTimeout(function () { try { $('#noteText').focus(); } catch (e) {} }, 60);
  }
  function hideNoteDialog() {
    var el = $('#bibNote'); if (el) el.hidden = true;
  }
  function saveNote(del) {
    var ns = (NOTE.sel && NOTE.sel.length) ? NOTE.sel : [NOTE.v];
    var txt = del ? '' : String($('#noteText').value || '').replace(/\s+$/, '');
    ns.forEach(function (v) {
      var k = bmKey(NOTE.code, NOTE.ch, v);
      if (txt.trim()) B.notes[k] = txt; else delete B.notes[k];
    });
    if (txt.trim()) toast('노트를 저장했습니다' + (ns.length > 1 ? ' · ' + ns.length + '절' : ''));
    else toast(del ? '노트를 지웠습니다' : '노트를 비웠습니다');
    LSset('bibnote', B.notes);
    navCloseLayer('vnote');
    if (B.book === NOTE.code && B.ch === NOTE.ch) renderVerses();
    paintAct();
  }
  // ── 역본비교 (개역개정 · 표준새번역 · 현대어성경 · 현대인의성경 · 우리말성경 · 개역한글) ──
  var CMP_ID = { gkj: 'cmpGkj', rnksv: 'cmpRnksv', modern: 'cmpModern', klb: 'cmpKlb', kb: 'cmpKb', krv: 'cmpKrv' };
  function verVerseInfo(vkey, code, ch, v) {
    if (vkey === 'krv') return { ok: true, text: krvVerseText(code, ch, v) };
    var st = B.vs[vkey];
    if (!st || st.state !== 'ok' || !st.data || !st.data.books) return { ok: false, state: st ? st.state : 'none' };
    var g = st.data.books[code];
    if (!g || !g.c || !g.c[ch - 1]) return { ok: true, text: null };
    var arr = g.c[ch - 1], t = arr[v - 1];
    if (t != null) return { ok: true, text: String(t) };
    var s = st.data.span && st.data.span[code] && st.data.span[code][ch];
    if (s) {
      var ks = Object.keys(s);
      for (var i = 0; i < ks.length; i++) {
        var stv = +ks[i], en = +s[ks[i]];
        if (stv < v && v <= en) return { ok: true, text: String(arr[stv - 1] || ''), merged: stv + '–' + en };
      }
    }
    return { ok: true, text: null };
  }
  function krvVerseText(code, ch, v) {
    var c = B.cache[code];
    var arr = c && c.krv && c.krv.c && c.krv.c[ch - 1];
    if (!arr) return null;
    return arr[v - 1] == null ? null : String(arr[v - 1]);
  }
  function cmpMaxVerse(code, ch) {
    // 역본마다 절 수가 다른 곳(현대어성경 창세기 15장 등)도 있으니 불러온 역본들의 가장 긴 장을 기준으로 넘긴다
    var mx = 0;
    if (B.meta && B.meta.krv && B.meta.krv[code]) mx = Math.max(mx, B.meta.krv[code][ch - 1] || 0);
    ['gkj', 'rnksv', 'modern', 'klb', 'kb'].forEach(function (vk) {
      var d = verData(vk); var g = d && d.books && d.books[code];
      if (g && g.c && g.c[ch - 1]) mx = Math.max(mx, g.c[ch - 1].length);
    });
    var c = B.cache[code]; if (c && c.krv && c.krv.c && c.krv.c[ch - 1]) mx = Math.max(mx, c.krv.c[ch - 1].length);
    return mx || CMP.v;
  }
  function cmpBodyHtml(vk, code, ch, v, loggedIn) {
    var info = VERS[vk];
    var r = verVerseInfo(vk, code, ch, v);
    if (vk === 'krv') return r.text != null ? esc(r.text) : '<span class="cmp-miss">(이 절은 개역한글 본문이 없습니다)</span>';
    if (!r.ok) {
      if (r.state === 'loading' || r.state === 'idle') return '<span class="cmp-miss">' + esc(info.label) + '을 불러오는 중…</span>';
      return '<span class="cmp-miss">' + esc(info.label) + ' 본문을 불러오지 못했습니다.</span>';
    }
    if (r.text != null) return esc(r.text) + (r.merged ? '<div class="cmp-sub">' + esc(r.merged) + '절로 이어진 본문</div>' : '');
    return '<span class="cmp-miss">(이 절은 ' + esc(info.label) + ' 본문이 없습니다)</span>';
  }
  function renderCmp() {
    var b = bookOf(CMP.code); if (!b) return;
    var ns = (CMP.nums && CMP.nums.length > 1) ? CMP.nums.slice().sort(function (x, y) { return x - y; }) : [CMP.v];
    var multi = ns.length > 1;
    $('#cmpRef').textContent = rangeTitleStr(CMP.code, CMP.ch, ns);
    var sub = $('#cmpNavSub');
    var mx = cmpMaxVerse(CMP.code, CMP.ch);
    if (sub) sub.textContent = multi ? (ns.length + '절 함께 비교') : (CMP.v + ' / ' + mx);
    var pv = $('#cmpPrev'), nx = $('#cmpNext'), pvn = $('#cmpPrevN'), nxn = $('#cmpNextN');
    if (pv) pv.disabled = multi || CMP.v <= 1;
    if (nx) nx.disabled = multi || CMP.v >= mx;
    if (pvn) pvn.textContent = multi ? '' : (CMP.v > 1 ? String(CMP.v - 1) : '');
    if (nxn) nxn.textContent = multi ? '' : (CMP.v < mx ? String(CMP.v + 1) : '');
    var cols = $('#cmpCols'); if (!cols) return;
    var loggedIn = canLoadVer();
    var html = '';
    VER_ORDER.forEach(function (vk) {
      var info = VERS[vk];
      var lines = ns.map(function (v) {
        return '<div class="cmp-line"><span class="cmp-vn">' + v + '</span>' +
          '<div class="cmp-txt" id="' + (multi ? (CMP_ID[vk] + '_' + v) : CMP_ID[vk]) + '">' + cmpBodyHtml(vk, CMP.code, CMP.ch, v, loggedIn) + '</div></div>';
      }).join('');
      html += '<div class="cmp-card ' + vk + '"><span class="cmp-lab">' + esc(info.label) + '</span>' + lines + '</div>';
    });
    cols.innerHTML = html;
  }
  // 역본비교 창을 닫지 않고 앞뒤 절을 넘긴다 — 액션 시트·본문 선택 하이라이트도 함께 올린다
  function cmpStep(d) {
    if (!CMP.code) return;
    if (CMP.nums && CMP.nums.length > 1) return;            // 여러 절을 묶어 비교할 때는 절 한 칸 이동을 막는다
    var mx = cmpMaxVerse(CMP.code, CMP.ch);
    var nv = CMP.v + d;
    if (nv < 1 || nv > mx) return;
    CMP.v = nv;
    if (ACT.open && actNums().length <= 1) {
      ACT.v = nv; ACT.sel = [nv]; NOTE.v = nv;
      paintAct(); syncSelRows();
      var row = selRow(nv);
      if (row) { try { row.scrollIntoView({ block: 'center' }); } catch (e) {} }
    }
    renderCmp();
    var cols = $('#cmpCols'); if (cols) cols.scrollTop = 0;
  }
  function openCmp() {
    if (!ACT.open) return;
    CMP.code = ACT.code; CMP.ch = ACT.ch; CMP.v = ACT.v;
    CMP.nums = actNums();
    $('#bibCmp').hidden = false;
    navPushLayer('vcmp');
    renderCmp();
    // 불러오지 않은 드라이브 역본은 이 화면을 열 때 함께 불러온다
    if (canLoadVer()) {
      VER_ORDER.forEach(function (vk) {
        if (vk === 'krv') return;
        if (B.vs[vk].state === 'none') B.vs[vk].state = 'idle';
        if (B.vs[vk].state !== 'ok') tryVer(vk).then(function () { if (!$('#bibCmp').hidden) renderCmp(); });
      });
    }
    loadBook(CMP.code).catch(function () {}).then(function () { if (!$('#bibCmp').hidden) renderCmp(); });
  }
  function hideCmp() { var el = $('#bibCmp'); if (el) el.hidden = true; }
  function cmpCopyText() {
    var b = bookOf(CMP.code);
    var ns = (CMP.nums && CMP.nums.length > 1) ? CMP.nums.slice().sort(function (x, y) { return x - y; }) : [CMP.v];
    var lines = ['[' + (b ? b.ko : CMP.code) + ' ' + CMP.ch + ':' + rangeLabelStr(ns) + ' · 역본비교]'];
    VER_ORDER.forEach(function (vk) {
      var got = [];
      ns.forEach(function (v) {
        var r = verVerseInfo(vk, CMP.code, CMP.ch, v);
        if (r.ok && r.text != null) got.push((ns.length > 1 ? v + ' ' : '') + r.text + (r.merged ? ' (' + r.merged + '절로 이어진 본문)' : ''));
      });
      if (!got.length) return;
      if (ns.length === 1) lines.push(VERS[vk].label + ': ' + got[0]);
      else { lines.push(VERS[vk].label + ':'); got.forEach(function (g) { lines.push('  ' + g); }); }
    });
    return lines.join('\n');
  }

  // ══════════ 절 원어 분해 시트 ══════════
  function shortKo(e) {
    if (!e) return '';
    if (e[7] && e[7].length) return e[7][0];
    var k = String(e[6] || '');
    var p = k.split(/[,.;·]/)[0].trim();
    return p.length > 12 ? p.slice(0, 12) : p;
  }
  function morphKo(code) {
    if (!code) return '';
    if (B.morph) { if (B.morph.gr && B.morph.gr[code]) return B.morph.gr[code]; if (B.morph.he && B.morph.he[code]) return B.morph.he[code]; }
    return code;
  }
  function relChips(rels) {
    return '<div class="vd-rels">' + (rels || []).map(function (id) {
      var e = B.smap && B.smap[id]; var he = /^H/.test(id);
      return '<button class="relchip" data-s="' + esc(id) + '"><b>' + esc(id) + '</b>' +
        (e ? '<i class="' + (he ? 'he' : '') + '">' + esc(e[1]) + '</i><small>' + esc(e[3] || e[2] || '') + '</small>' : '') + '</button>';
    }).join('') + '</div>';
  }
  function openVerse(code, ch, v, noPush) {
    var b = bookOf(code); if (!b) return;
    VS.code = code; VS.ch = ch; VS.v = v; VS.sel = 0;
    $('#bibSheet').hidden = false;
    if (!noPush) navPushLayer('vsheet');
    $('#vsTitle').textContent = b.ko + ' ' + ch + '장 ' + v + '절';
    $('#vsVtext').innerHTML = '<div class="skel" style="height:40px"></div>';
    $('#vsBand').innerHTML = '';
    $('#vsDetail').innerHTML = '<div class="vs-empty">원어를 불러오는 중…</div>';
    Promise.all([loadBook(code), ensureStrong().catch(function () { return null; }), ensureMorph().catch(function () { return null; })]).then(function () {
      if (VS.code !== code || VS.ch !== ch || VS.v !== v) return;
      renderSheet();
    }).catch(function (e) {
      $('#vsDetail').innerHTML = '<div class="vs-empty">원어 자료를 불러오지 못했습니다.<br>' + esc(e && e.message ? e.message : e) + '</div>';
    });
  }
  function renderSheet() {
    var b = bookOf(VS.code); if (!b) return;
    var o = B.cache[VS.code] && B.cache[VS.code].orig;
    var words = null;
    if (o && o.c[VS.ch - 1]) words = o.c[VS.ch - 1][VS.v - 1] || null;
    var titleWords = (VS.v === 1 && o && o.t && o.t[VS.ch]) ? o.t[VS.ch] : null;
    var all = (titleWords || []).concat(words || []);
    VS.all = all; VS.tcount = titleWords ? titleWords.length : 0;
    if (VS.sel < 0 || VS.sel >= all.length) VS.sel = 0;

    $('#vsTitle').textContent = b.ko + ' ' + VS.ch + '장 ' + VS.v + '절';
    var vc = verseCount(VS.code, VS.ch);
    $('#vsPrev').disabled = VS.v <= 1;
    $('#vsNext').disabled = VS.v >= vc;

    var vt = verseTextFor(VS.code, VS.ch, VS.v);
    var vtxt = vt.text;
    if (vt.merged) vtxt = '(' + vt.merged + '–' + VS.v + '절) ' + vtxt;
    $('#vsVtext').innerHTML = '<span class="ref">' + VS.v + '절</span>' + (vtxt != null ? esc(vtxt) : '<span style="color:var(--ink3)">(이 절은 본문이 없습니다)</span>');

    // 단어 카드 띠
    var band = '';
    if (!all.length) {
      band = '<div class="wcard" style="pointer-events:none"><span class="wko">원어 자료 없음</span><span class="wpr">이 절은 원어 분해 데이터가 없습니다</span></div>';
    } else {
      for (var i = 0; i < all.length; i++) {
        if (VS.tcount && i === 0) band += '<span class="wlab">표제</span>';
        if (VS.tcount && i === VS.tcount) band += '<span class="wlab">본문</span>';
        var w = all[i], sid = w[2] || '', e = sid ? (B.smap && B.smap[sid]) : null;
        var he = /^H/.test(sid);
        band += '<button class="wcard' + (i === VS.sel ? ' on' : '') + '" data-i="' + i + '">' +
          '<span class="wko">' + esc(e ? shortKo(e) : (w[0] || '')) + '</span>' +
          '<span class="wid">' + esc(sid || '—') + '</span>' +
          '<span class="wlm' + (he ? ' he' : '') + '">' + esc(e ? e[1] : w[0]) + '</span>' +
          '<span class="wpr">' + esc(e ? (e[3] || e[2] || '') : (w[1] || '')) + '</span></button>';
      }
    }
    $('#vsBand').innerHTML = band;
    $$('#vsBand .wcard[data-i]').forEach(function (el) {
      el.onclick = function () { VS.sel = +el.dataset.i; renderSheet(); scrollSelCard(); };
    });
    renderSheetDetail();
    paintStar();
  }
  function scrollSelCard() {
    var on = $('#vsBand .wcard.on');
    if (on && on.scrollIntoView) { try { on.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) {} }
  }
  function renderSheetDetail() {
    var box = $('#vsDetail');
    var w = VS.all[VS.sel];
    if (!w) { box.innerHTML = '<div class="vs-empty">이 절의 원어 분해 자료가 없습니다.<br>다른 절을 눌러 보세요.</div>'; return; }
    var sid = w[2] || '', e = sid ? (B.smap && B.smap[sid]) : null;
    var he = /^H/.test(sid);
    var morph = morphKo(w[3]);
    var origins = originIds(e);
    if (sid && !B.sv && !B.svP) ensureStrongVerses().then(function () { if (!$('#bibSheet').hidden && VS.all[VS.sel] === w) renderSheetDetail(); }).catch(function () {});
    var refsHtml = usageRefChips(sid, 8);
    var html = '<div class="vd-top">' +
      '<span class="vd-lemma' + (he ? ' he' : '') + '">' + esc(e ? e[1] : w[0]) + '</span>' +
      (sid ? '<span class="vd-id">' + esc(sid) + '</span>' : '') +
      (sid ? '<button class="vd-open" data-act="open-dict">원어사전 상세 ›</button>' : '') +
      '</div>' +
      '<div class="vd-pron"><b>' + esc(e ? e[2] : w[1]) + '</b> <span>' + esc(e ? (e[3] || '') : '') + '</span>' +
      (e && e[4] ? '<em>' + esc(e[4]) + '</em>' : '') +
      (e && e[5] ? '<em class="vd-pos">' + esc(e[5]) + '</em>' : '') + '</div>';
    if (e) {
      html += '<div class="vd-sec"><span class="lbl">단어뜻</span><div class="vd-ko">' + linkVerseRefs(e[6] || '—') + '</div>' +
        (e[7] && e[7].length ? '<div class="vd-kws" style="margin-top:8px">' + e[7].map(function (k) { return '<span>' + esc(k) + '</span>'; }).join('') + '</div>' : '') + '</div>';
      html += '<div class="vd-actions"><button type="button" class="vd-actbtn main" data-act="occurrences">이 원어가 사용된 구절</button>' +
        '<button type="button" class="vd-actbtn" data-act="dict-copy">내용복사</button></div>';
      html += '<div class="vd-sec"><span class="lbl">관련구절' + (B.sv ? ' · ' + usageList(sid).length.toLocaleString('ko-KR') + '곳' : '') + '</span>' +
        (refsHtml ? '<div class="vd-refs">' + refsHtml + '</div>' : '<div class="vd-muted">' + (B.sv ? '사용된 구절이 없습니다.' : '불러오는 중…') + '</div>') + '</div>';
      html += '<div class="vd-sec"><span class="lbl">어원</span>' +
        (origins.length ? '<div class="vd-rels">' + originChipsHtml(origins) + '<span class="vd-origin-note">에서 유래</span></div>' : '') +
        (e[10] ? '<div class="vd-eng" style="margin-top:6px"><b>어원 설명</b>' + linkVerseRefs(e[10]) + '</div>' : '') +
        (!origins.length && !e[10] ? '<div class="vd-muted">어원 정보가 없습니다.</div>' : '') + '</div>';
      html += '<div class="vd-sec"><span class="lbl">문법 분해</span><span class="vd-morph">' + esc(morph || '—') + '</span></div>';
      html += '<div class="vd-sec"><span class="lbl">영어 원문(Strong\'s)</span><div class="vd-eng"><b>정의</b>' + linkVerseRefs(e[8] || '') +
        (e[9] ? '<b style="margin-top:6px">KJV 번역</b>' + linkVerseRefs(e[9]) : '') + '</div></div>';
      html += '<div class="vd-sec"><span class="lbl">참고</span><div class="vd-rels"><a class="vd-srclink" href="' + esc(strongRefUrl(sid)) + '" target="_blank" rel="noopener">' + esc(sid) + ' 영문자료 ↗</a></div></div>';
    } else {
      html += '<div class="vs-empty">이 단어(' + esc(w[0] || '') + ')의 사전 항목이 없습니다.<br>문법 분해: ' + esc(morph || '—') + '</div>';
    }
    html += '<div class="vd-sec" style="font-size:11px;color:var(--ink3);line-height:1.6">이 절의 표기: <span class="' + (he ? 'orig-he' : 'orig-gr') + '">' + esc(w[0]) + '</span> ' +
      (w[1] ? '(' + esc(w[1]) + ')' : '') + ' · 형태소 ' + esc(w[3] || '') + ' · STEPBible TAHOT/TAGNT</div>';
    box.innerHTML = html;
    var od = box.querySelector('[data-act="open-dict"]');
    if (od) od.onclick = function () { if (sid) openDetail(sid); };
    var oc = box.querySelector('[data-act="occurrences"]');
    if (oc) oc.onclick = function () { if (sid) openOcc(sid); };
    var cp = box.querySelector('[data-act="dict-copy"]');
    if (cp) cp.onclick = function () { if (e) copyText(dictCopyText(e)); };
    $$('#vsDetail .relchip').forEach(function (el) { el.onclick = function () { openDetail(el.dataset.s); }; });
  }
  function stepVerse(d) {
    var vc = verseCount(VS.code, VS.ch);
    var nv = VS.v + d;
    if (nv < 1 || nv > vc) return;
    VS.v = nv; VS.sel = 0;
    renderSheet();
    // 아래 액션 시트가 열려 있으면 선택 절도 함께 맞춘다
    if (ACT.open && actNums().length <= 1) {          // 다중 선택 중이면 선택을 그대로 두고 원어만 넘긴다
      ACT.v = nv; ACT.sel = [nv]; NOTE.v = nv;
      paintAct(); syncSelRows();
      var row = selRow(nv);
      if (row) { try { row.scrollIntoView({ block: 'center' }); } catch (e) {} }
    }
    var body = $('#vsBody'); if (body) body.scrollTop = 0;
  }
  function bmKey(code, ch, v) { return code + ' ' + ch + ':' + v; }
  function isBm(code, ch, v) { return !!B.bm[bmKey(code, ch, v)]; }
  function toggleBm(code, ch, v) {
    var k = bmKey(code, ch, v);
    if (B.bm[k]) { delete B.bm[k]; toast('북마크를 뺐습니다'); }
    else {
      var vt = verseTextFor(code, ch, v);
      B.bm[k] = { b: code, c: ch, v: v, t: String(vt.text || '').slice(0, 90), at: Date.now() };
      toast('북마크 — ' + bookOf(code).ko + ' ' + ch + ':' + v);
    }
    LSset('bibbm', B.bm); renderBmCount(); paintStar();
    if (!$('#bibBmPanel').hidden) renderBmPanel();
  }
  // 선택한 여러 절에 북마크를 한꺼번에 넣거나 뺀다 (모두 북마크돼 있으면 빼기)
  function toggleBmSelection() {
    if (!ACT.open) return;
    var ns = actNums(), b = bookOf(ACT.code);
    var all = ns.every(function (v) { return isBm(ACT.code, ACT.ch, v); });
    ns.forEach(function (v) {
      var k = bmKey(ACT.code, ACT.ch, v);
      if (all) delete B.bm[k];
      else if (!B.bm[k]) {
        var vt = verseTextFor(ACT.code, ACT.ch, v);
        B.bm[k] = { b: ACT.code, c: ACT.ch, v: v, t: String(vt.text || '').slice(0, 90), at: Date.now() };
      }
    });
    if (all) toast('북마크를 뺐습니다' + (ns.length > 1 ? ' · ' + ns.length + '절' : ''));
    else toast('북마크 — ' + (b ? b.ko : ACT.code) + ' ' + ACT.ch + ':' + rangeLabelStr(ns));
    LSset('bibbm', B.bm); renderBmCount(); paintStar();
    if (!$('#bibBmPanel').hidden) renderBmPanel();
    if (B.book === ACT.code && B.ch === ACT.ch && !B.q.trim()) renderVerses();
    paintAct();
  }
  function paintStar() {
    var on = isBm(VS.code, VS.ch, VS.v);
    var top = $('#vsBm'); if (top) { top.textContent = on ? '★' : '☆'; top.classList.toggle('on', on); }
    var bt = $('#vsBmBtn'); if (bt) bt.textContent = on ? '★ 북마크됨' : '☆ 북마크';
  }
  function verseCopyText() {
    var b = bookOf(VS.code);
    var vt = verseTextFor(VS.code, VS.ch, VS.v);
    var lines = ['[' + (b ? b.ko : VS.code) + ' ' + VS.ch + ':' + VS.v + ' · ' + verLabel(effVer()) + ']'];
    lines.push(vt.text || '');
    lines.push('');
    lines.push('〈원어 분해〉');
    for (var i = 0; i < VS.all.length; i++) {
      var w = VS.all[i], sid = w[2] || '', e = sid ? (B.smap && B.smap[sid]) : null;
      lines.push('· ' + (e ? e[1] : w[0]) + ' (' + (e ? (e[2] + ' · ' + (e[3] || '')) : (w[1] || '')) + ') ' + sid +
        ' [' + morphKo(w[3]) + '] — ' + (e ? (e[6] || '') : ''));
    }
    return lines.join('\n');
  }
  function copyText(t) {
    var done = function () { toast('복사했습니다'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(done, function () { fallbackCopy(t); });
    } else fallbackCopy(t);
    function fallbackCopy(txt) {
      var ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.left = '-9999px';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('복사가 막혔습니다'); }
      document.body.removeChild(ta);
    }
  }

  // ══════════ 원어사전 상세 ══════════
  function openDetail(id, replace) {
    if (!id) return;
    var show = function () {
      renderDetail(id);
      $('#bibDetail').hidden = false;
      if (!replace) navPushLayer('sdetail');
    };
    if (B.smap && B.smap[id]) show();
    else ensureStrong().then(show).catch(function () { toast('원어사전을 불러오지 못했습니다'); });
  }
  function renderDetail(id) {
    SD.id = id;
    var e = B.smap && B.smap[id];
    $('#sdTitle').textContent = '원어사전 · ' + id;
    if (!e) { $('#sdBody').innerHTML = '<div class="vs-empty">사전 항목을 찾지 못했습니다 (' + esc(id) + ').</div>'; return; }
    var he = /^H/.test(id);
    var origins = originIds(e);
    if (!B.sv && !B.svP) ensureStrongVerses().then(function () { if (SD.id === id && !$('#bibDetail').hidden) renderDetail(id); }).catch(function () {});
    var refsHtml = usageRefChips(id, 12);
    var html = '<div class="sd-lemma' + (he ? ' he' : '') + '">' + esc(e[1]) + '</div>' +
      '<div class="sd-idrow"><span class="sd-id">' + esc(e[0]) + '</span>' +
      '<span class="sd-pron">' + esc(e[2]) + (e[3] ? ' · ' + esc(e[3]) : '') + (e[4] ? '<small>' + esc(e[4]) + '</small>' : '') + '</span>' +
      (e[5] ? '<span class="sd-pos">' + esc(e[5]) + '</span>' : '') + '</div>' +
      '<div class="sd-card"><span class="lbl">단어뜻</span><div class="sd-komean">' + linkVerseRefs(e[6] || '—') + '</div>' +
      (e[7] && e[7].length ? '<div class="vd-kws" style="margin-top:9px">' + e[7].map(function (k) { return '<span>' + esc(k) + '</span>'; }).join('') + '</div>' : '') + '</div>' +
      '<div class="sd-btns"><button type="button" class="main" id="sdOcc">이 원어가 사용된 구절</button><button type="button" id="sdCopy">내용복사</button></div>' +
      '<div class="sd-card"><span class="lbl">관련구절' + (B.sv ? ' · ' + usageList(id).length.toLocaleString('ko-KR') + '곳' : '') + '</span>' +
      (refsHtml ? '<div class="vd-refs">' + refsHtml + '</div>' : '<div class="vd-muted">' + (B.sv ? '사용된 구절이 없습니다.' : '불러오는 중…') + '</div>') + '</div>' +
      '<div class="sd-card"><span class="lbl">어원</span>' +
      (origins.length ? '<div class="vd-rels">' + originChipsHtml(origins) + '<span class="vd-origin-note">에서 유래</span></div>' : '') +
      (e[10] ? '<div class="sd-eng" style="margin-top:8px"><p><b>어원 설명</b>' + linkVerseRefs(e[10]) + '</p></div>' : '') +
      (!origins.length && !e[10] ? '<div class="vd-muted">어원 정보가 없습니다.</div>' : '') + '</div>' +
      '<div class="sd-card"><span class="lbl">영어 원문 · Strong\'s 정의</span><div class="sd-eng">' +
      '<p>' + linkVerseRefs(e[8] || '—') + '</p>' +
      (e[9] ? '<p><b>KJV</b>' + linkVerseRefs(e[9]) + '</p>' : '') + '</div></div>' +
      '<div class="sd-card"><span class="lbl">참고</span><div class="vd-rels"><a class="vd-srclink" href="' + esc(strongRefUrl(id)) + '" target="_blank" rel="noopener">' + esc(id) + ' 영문자료 ↗</a></div></div>' +
      '<div class="sd-btns"><button type="button" id="sdCloseB">닫기</button></div>';
    $('#sdBody').innerHTML = html;
    $('#sdBody').scrollTop = 0;
    $$('#sdBody .relchip').forEach(function (el) { el.onclick = function () { openDetail(el.dataset.s, true); }; });
    var oc = $('#sdOcc'); if (oc) oc.onclick = function () { openOcc(id); };
    var cp = $('#sdCopy'); if (cp) cp.onclick = function () { copyText(dictCopyText(e)); };
    var cb = $('#sdCloseB'); if (cb) cb.onclick = function () { navCloseLayer('sdetail'); };
  }

  // ══════════ 이 원어가 사용된 구절 (Strong 번호 → orig 66권 사용 구절 목록) ══════════
  var OCC = { id: '', list: [], shown: 60 };
  function occVerseText(code, ch, v, needKrv) {
    var vk = effVer();
    if (vk === 'krv') {
      var c = B.cache[code];
      if (!c || !c.krv) { if (needKrv) needKrv[code] = 1; return null; }
    }
    var r = verVerseInfo(vk, code, ch, v);
    return (r.ok && r.text != null) ? String(r.text) : null;
  }
  function renderOcc() {
    var box = $('#occBody'); if (!box) return;
    var e = B.smap && B.smap[OCC.id];
    var list = OCC.list || [];
    $('#occTitle').textContent = '이 원어가 사용된 구절 · ' + OCC.id + (e ? ' ' + e[1] : '');
    if (!list.length) { box.innerHTML = '<div class="occ-empty">이 원어가 쓰인 구절이 원어 데이터에서 발견되지 않았습니다.</div>'; return; }
    var show = Math.min(list.length, OCC.shown);
    var html = '<div class="occ-sum">모두 <b>' + list.length.toLocaleString('ko-KR') + '</b>곳 — 구절을 누르면 그 자리로 이동합니다</div>';
    var needKrv = {}, items = '';
    for (var i = 0; i < show; i++) {
      var r = parseRef(list[i]); if (!r) continue;
      var b = bookOf(r.b);
      var txt = occVerseText(r.b, r.c, r.v, needKrv);
      items += '<button type="button" class="occ-item" data-b="' + r.b + '" data-c="' + r.c + '" data-v="' + r.v + '">' +
        '<span class="occ-ref">' + esc(b ? b.ko : r.b) + ' ' + r.c + '장 ' + r.v + '절 <small>' + esc(refAbbr(r.b, r.c, r.v)) + '</small></span>' +
        '<span class="occ-text">' + (txt != null ? esc(txt) : '<span class="occ-note">본문 불러오는 중…</span>') + '</span></button>';
    }
    if (list.length > show) html += items + '<button type="button" class="occ-more" id="occMore">더 보기 (' + (list.length - show).toLocaleString('ko-KR') + '곳 남음)</button>';
    else html += items;
    box.innerHTML = html;
    $$('#occBody .occ-item').forEach(function (el) {
      el.onclick = function () { gotoRef(el.dataset.b, +el.dataset.c, +el.dataset.v); };
    });
    var more = $('#occMore'); if (more) more.onclick = function () { OCC.shown += 60; renderOcc(); };
    var codes = Object.keys(needKrv);
    if (codes.length) {
      Promise.all(codes.map(function (c) { return loadBook(c).catch(function () { return null; }); })).then(function () {
        if (!$('#bibOcc').hidden && OCC.id) renderOcc();
      });
    }
  }
  function openOcc(id) {
    if (!id) return;
    $('#bibOcc').hidden = false;
    navPushLayer('socc');
    $('#occTitle').textContent = '이 원어가 사용된 구절 · ' + id;
    $('#occBody').innerHTML = '<div class="occ-loading">사용된 구절을 찾는 중…</div>';
    OCC.id = id; OCC.list = []; OCC.shown = 60;
    ensureStrongVerses().then(function () {
      if (OCC.id !== id) return;
      OCC.list = usageList(id);
      renderOcc();
    }).catch(function () {
      $('#occBody').innerHTML = '<div class="occ-empty">사용 구절 자료를 불러오지 못했습니다.<br>인터넷 연결을 확인해 주세요.</div>';
    });
  }
  function hideOcc() { var el = $('#bibOcc'); if (el) el.hidden = true; }

  // ══════════ 히스토리(뒤로가기) 연결 ══════════
  function navPushLayer(l) {
    var n = window.__seojae;
    if (n && n.navPush) n.navPush(l);
  }
  function navCloseLayer(l) {
    var n = window.__seojae;
    if (n && n.navClose) n.navClose(l); else forceClose(l);
  }
  function forceClose(l) {
    if (l === 'biptoc') $('#bibToc').hidden = true;
    else if (l === 'vact') hideAct();
    else if (l === 'vnote') hideNoteDialog();
    else if (l === 'vcmp') hideCmp();
    else if (l === 'vver') hideVerMenu();
    else if (l === 'vsheet') $('#bibSheet').hidden = true;
    else if (l === 'sdetail') $('#bibDetail').hidden = true;
    else if (l === 'socc') hideOcc();
  }
  // 겹쳐 열린 시트·사전·사용구절을 모두 닫고(뒤로가기 기록까지 정리) 다음 일을 이어 간다
  function closeLayersThen(fn) {
    var n = window.__seojae;
    if (!n || !n.nav || !n.navHas || !n.nav().stack.length) { fn(); return; }
    function step() {
      var st = n.nav().stack;
      if (!st.length) { fn(); return; }
      var top = st[st.length - 1];
      if (top && typeof top === 'object') { fn(); return; }   // 장 이동 기록은 두고 겹쳐 열린 시트만 닫는다
      var done = false;
      var go = function () { if (done) return; done = true; window.removeEventListener('popstate', go); setTimeout(step, 25); };
      window.addEventListener('popstate', go);
      try { n.navClose(top); } catch (e) { done = true; window.removeEventListener('popstate', go); fn(); return; }
      setTimeout(go, 260);
    }
    step();
  }
  // 구절 참조 링크(눅20:42 · 행1:20 · 사용된 구절 목록)를 눌렀을 때 — 열린 겹을 닫고 그 장·절로 간다
  function gotoRef(code, ch, v) {
    if (!bookOf(code)) return;
    var prevB = B.book, prevC = B.ch;
    closeLayersThen(function () {
      if (ACT.open) hideAct();
      var cc = chapterCount(code);
      var tch = Math.max(1, Math.min(cc || 1, ch || 1));
      if (!(code === prevB && tch === prevC)) pushChapLayer(prevB, prevC);
      applyLocation(code, tch, v);
    });
  }
  function focusSearchFromOverlay() {
    closeLayersThen(function () {
      var el = $('#bibQ'); if (!el) return;
      try { el.scrollIntoView({ block: 'center' }); } catch (e) {}
      try { el.focus(); } catch (e2) {}
    });
  }

  // ══════════ 북마크 패널 ══════════
  function renderBmPanel() {
    var keys = Object.keys(B.bm).sort(function (a, b) { return (B.bm[b].at || 0) - (B.bm[a].at || 0); });
    var html = '<h4>★ 북마크한 절 ' + keys.length + '개</h4>';
    if (!keys.length) html += '<div style="font-size:12px;color:var(--ink3)">절을 눌러 시트에서 ☆ 북마크를 누르면 여기에 모입니다.</div>';
    html += keys.map(function (k) {
      var x = B.bm[k], b = bookOf(x.b);
      return '<button class="bm-item" data-b="' + esc(x.b) + '" data-c="' + x.c + '" data-v="' + x.v + '">' +
        '<b>' + esc(b ? b.ko : x.b) + ' ' + x.c + ':' + x.v + '</b>' + esc(x.t || '') + '</button>';
    }).join('');
    $('#bibBmPanel').innerHTML = html;
    $$('#bibBmPanel .bm-item').forEach(function (el) {
      el.onclick = function () {
        var code = el.dataset.b, ch = +el.dataset.c, v = +el.dataset.v;
        $('#bibBmPanel').hidden = true;
        ttsOnLocationChange(code, ch);
        if (code !== B.book || ch !== B.ch) pushChapLayer(B.book, B.ch);
        B.book = code; B.ch = ch; PLSset('bib.book', code); PLSset('bib.ch', ch);
        renderBar();
        loadBook(code).then(function () { renderAll(); flashVerse(v); openActNew(code, ch, v); });
      };
    });
  }

  // ══════════ 🌙 듣기 중 화면 꺼짐 방지 — Screen Wake Lock · Media Session (v5) ══════════
  //  · 듣기는 Web Speech API라 브라우저가 '재생 중'으로 보지 않아 화면 잠금이 그대로 걸린다.
  //    그래서 ① Screen Wake Lock API로 화면을 깨워 둔 채 유지하고,
  //          ② Media Session(잠금 화면 컨트롤·백그라운드 유지)과 아주 짧은 무음 오디오를 곁들인다.
  //  · Wake Lock은 탭이 가려지면 브라우저가 스스로 놓아 버린다 — 화면으로 돌아오면 다시 잡는다.
  //  · 두 보강책은 모두 독립 try/catch — 하나가 실패해도 낭독은 조금도 영향받지 않는다.
  //  · Wake Lock이 없는 구형 브라우저에서는 조용히 지나간다(낭독·화면은 그대로 동작).
  var WAKE = {
    held: null,      // 지금 쥐고 있는 WakeLockSentinel
    want: false,     // 듣기 재생 중이라 화면을 깨워 둬야 하는 상태
    pending: null,   // 요청이 아직 처리 중
    error: '',       // 마지막 요청 실패 사유(진단용)
    reqs: 0, rels: 0 // 요청·해제 횟수(검증용)
  };
  var MSESS = { audio: null, meta: false, handlers: false, error: '', plays: 0 };
  // 0.1초짜리 무음 WAV(8kHz·8bit·모노) — 소리는 없지만 브라우저·OS가 '재생 중'으로 알아본다
  var SILENT_WAV = 'data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';

  function wakePlaying() { return !!(TTS.active && TTS.state === 'playing'); }
  function wakeSupported() {
    if (NATIVE) return false;   // v11: 앱(네이티브 플레이어)은 화면 Wake Lock 이 아니라 ExoPlayer 의 WakeLock 으로 재생을 지킨다
    try { return !!(navigator.wakeLock && typeof navigator.wakeLock.request === 'function'); } catch (e) { return false; }
  }
  // 화면 깨움 잡기 — 이미 쥐고 있거나 요청 중이면 그대로 둔다
  function wakeRequest() {
    WAKE.want = true;
    if (!wakeSupported()) return;
    if (WAKE.held || WAKE.pending) return;
    if (document.visibilityState !== 'visible') return;   // 안 보이는 화면에는 브라우저가 안 준다
    WAKE.reqs += 1;
    try {
      WAKE.pending = navigator.wakeLock.request('screen').then(function (sentinel) {
        WAKE.pending = null;
        WAKE.held = sentinel;
        WAKE.error = '';
        try {
          sentinel.addEventListener('release', function () {
            if (WAKE.held === sentinel) WAKE.held = null;  // 브라우저가 놓은 것(탭 가림·배터리 절약)
          });
        } catch (e) {}
        if (!WAKE.want) wakeRelease();                     // 요청 중에 듣기가 끝났으면 바로 놓는다
      }).catch(function (e) {
        WAKE.pending = null;
        WAKE.held = null;
        WAKE.error = String((e && (e.name || e.message)) || e || 'request-failed');
      });
    } catch (e) {
      WAKE.pending = null;
      WAKE.error = String((e && (e.name || e.message)) || e || 'request-threw');
    }
  }
  // 화면 깨움 놓기 — 일시정지·정지·닫기·장 이동·앱을 떠날 때
  function wakeRelease() {
    WAKE.want = false;
    var s = WAKE.held;
    WAKE.held = null;
    if (!s) return;
    WAKE.rels += 1;
    try { var p = s.release(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
  }
  // 지금 상태에 맞춰 잡거나 놓는다 — 재생 중이고 화면이 보이면 잡고, 아니면 놓는다
  function wakeSync() {
    if (wakePlaying() && document.visibilityState === 'visible') wakeRequest();
    else wakeRelease();
  }
  // 화면으로 돌아왔다 — 백그라운드에서 브라우저가 놓아 버린 Wake Lock을 아직 재생 중이면 다시 잡는다
  function wakeOnVisible() {
    if (document.visibilityState === 'visible' && wakePlaying()) wakeRequest();
  }

  // ── Media Session — 잠금 화면·알림창 컨트롤, 백그라운드 유지 가능성 ──
  function msessSupported() {
    if (NATIVE) return false;   // v11: 앱에서는 네이티브 MediaSession(알림·잠금 화면)이 이 역할을 맡는다
    try { return !!(navigator.mediaSession && typeof navigator.mediaSession.setActionHandler === 'function'); } catch (e) { return false; }
  }
  function msessHandlers() {
    if (MSESS.handlers || !msessSupported()) return;
    MSESS.handlers = true;
    var set = function (name, fn) { try { navigator.mediaSession.setActionHandler(name, fn); } catch (e) {} };
    set('play', function () { try { ttsResume(); } catch (e) {} });
    set('pause', function () { try { ttsPause(); } catch (e) {} });
    set('previoustrack', function () { try { ttsTrackStep(-1); } catch (e) {} });
    set('nexttrack', function () { try { ttsTrackStep(1); } catch (e) {} });
    set('seekbackward', function (d) { try { ttsSeekStep(-1, d); } catch (e) {} });
    set('seekforward', function (d) { try { ttsSeekStep(1, d); } catch (e) {} });
    set('seekto', function (d) { try { if (TTS.mode === 'ai' && d && typeof d.seekTime === 'number') streamSeek(d.seekTime); } catch (e) {} });
    set('stop', function () { try { ttsStop(true); } catch (e) {} });
  }
  // 잠금 화면 ⏭/⏮ — AI 장별 트랙은 앞·뒤 장으로, 기기 음성은 앞·뒤 절로
  function ttsTrackStep(d) {
    if (!TTS.active) return;
    if (TTS.mode === 'ai') {
      var nx = neighborChapter(d);
      if (nx) ttsGoto(nx.b, nx.c, 1); else toast(d > 0 ? '마지막 장입니다' : '첫 장입니다');
      return;
    }
    ttsStep(d);
  }
  // 잠금 화면 ±15초 — AI 음성은 시간 이동, 기기 음성은 절 이동
  function ttsSeekStep(d, detail) {
    if (!TTS.active) return;
    if (TTS.mode === 'ai') { streamSeekBy(d * ((detail && detail.seekOffset) || 15)); return; }
    ttsStep(d);
  }
  // 잠금 화면 재생 위치 표시(AI 음성) — duration · playbackRate · position
  function msessPosition() {
    try {
      if (!msessSupported() || typeof navigator.mediaSession.setPositionState !== 'function') return;
      if (TTS.mode !== 'ai') return;
      var a = STREAM.audio;
      if (!a || !isFinite(a.duration) || a.duration <= 0) return;
      navigator.mediaSession.setPositionState({ duration: a.duration, playbackRate: a.playbackRate || TTS.rate, position: Math.min(Math.max(0, a.currentTime || 0), a.duration) });
    } catch (e) {}
  }
  // 잠금 화면에 지금 읽는 곳(책·장·절·역본)을 보여 준다
  function msessMeta() {
    try {
      if (!msessSupported() || typeof window.MediaMetadata !== 'function') return;
      msessHandlers();
      var b = bookOf(TTS.book);
      var yek = [
        { src: './icons/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: './icons/icon-512.png', sizes: '512x512', type: 'image/png' }
      ];
      var md;
      if (TTS.mode === 'ai') {
        md = {
          title: (b ? b.ko : TTS.book) + ' ' + TTS.ch + '장',
          artist: '나의성경 · 개역개정',
          album: (NT_BOOKS.indexOf(TTS.book) >= 0 ? '신약' : '구약') + ' AI 음성 낭독',
          artwork: yek
        };
      } else {
        md = {
          title: (b ? b.ko : TTS.book) + ' ' + TTS.ch + '장 ' + TTS.verse + '절',
          artist: verLabel(effVer()) + ' · 나의성경',
          album: '나의성경 — 듣기',
          artwork: yek
        };
      }
      navigator.mediaSession.metadata = new window.MediaMetadata(md);
      MSESS.meta = true;
    } catch (e) { MSESS.error = String((e && (e.name || e.message)) || e || 'metadata'); }
  }
  function msessState(on) {
    try {
      if (!msessSupported()) return;
      navigator.mediaSession.playbackState = on ? 'playing' : (TTS.active ? 'paused' : 'none');
    } catch (e) {}
  }
  // ── 아주 짧은 무음 오디오(루프) — 브라우저가 '재생 중'임을 알게 한다(실패해도 낭독은 그대로) ──
  function silentEl() {
    if (MSESS.audio) return MSESS.audio;
    try {
      var a = document.createElement('audio');
      a.id = 'ttsSilent';
      a.loop = true;
      a.preload = 'auto';
      a.setAttribute('playsinline', '');
      a.setAttribute('aria-hidden', 'true');
      a.style.display = 'none';
      a.src = SILENT_WAV;
      (document.body || document.documentElement).appendChild(a);
      MSESS.audio = a;
    } catch (e) { MSESS.audio = null; MSESS.error = String((e && (e.name || e.message)) || e || 'audio'); }
    return MSESS.audio;
  }
  function silentPlay() {
    try {
      var a = silentEl(); if (!a) return;
      a.muted = false; a.volume = 1;
      var p = a.play();
      if (p && p.catch) p.catch(function (e) { MSESS.error = String((e && (e.name || e.message)) || e || 'play-rejected'); });
      MSESS.plays = (MSESS.plays || 0) + 1;
    } catch (e) { MSESS.error = String((e && (e.name || e.message)) || e || 'play-threw'); }
  }
  function silentStop() {
    try { var a = MSESS.audio; if (!a) return; a.pause(); try { a.currentTime = 0; } catch (e) {} } catch (e) {}
  }
  // 재생 상태가 바뀔 때마다 한 번에 맞춘다 — 배속 재생·일시정지·정지 어디서 불려도 안전
  function listeningSync() {
    try { wakeSync(); } catch (e) {}
    try {
      if (wakePlaying()) {
        msessHandlers(); msessMeta(); msessState(true);
        if (TTS.mode === 'ai') silentStop(); else silentPlay();   // v7: AI 음성은 진짜 <audio>가 재생 중 — 무음 루프는 필요 없다
      } else { msessState(false); silentStop(); }
    } catch (e) {}
  }
  // 검증·진단용 손잡이 — v10: pagehide 가드·멈춤 복구·소리 상태 필드 추가
  function listeningState() {
    var a = STREAM.audio;
    return {
      supported: wakeSupported(), held: !!WAKE.held, want: WAKE.want, pending: !!WAKE.pending,
      error: WAKE.error, reqs: WAKE.reqs, rels: WAKE.rels,
      visible: document.visibilityState,
      mediaSession: msessSupported(), meta: MSESS.meta, msessError: MSESS.error,
      silent: !!(MSESS.audio && !MSESS.audio.paused), silentPlays: MSESS.plays || 0,
      pagehideSkipped: STREAM.pagehideSkipped || 0, stalledCount: STREAM.stalledCount || 0,
      resumeCount: STREAM.resumeCount || 0, unmuteCount: STREAM.unmuteCount || 0,
      waitPending: !!STREAM.waitT, rateMismatch: STREAM.rateMismatch || 0,
      audioMuted: a ? !!a.muted : null, audioVol: a ? a.volume : null,
      audioRate: a ? a.playbackRate : null, audioWantRate: TTS.rate,
      audioPaused: a ? a.paused : null, audioReadyState: a ? a.readyState : null,
      audioPreservesPitch: a ? !!a.preservesPitch : null
    };
  }

  // ══════════ 🎧 AI 음성 스트리밍 — edge-tts 장별 MP3 (v7 신약 · v8 구약) ══════════
  //  · 개역개정(gkj) + 온라인일 때:
  //      신약(Mat~Rev): ./audio/manifest.json → ./audio/mp3/{책}-{장}.mp3 (GitHub Pages, 같은 출처)
  //      구약(Gen~Mal): ./audio/ot-manifest.json → GitHub Releases 자산
  //        https://github.com/dlglehdwn-a11y/my-bible/releases/download/{tag}/{책}_{장3자리}.mp3
  //    둘 다 서비스 워커 앱 캐시에는 넣지 않는다(브라우저가 Range 요청으로 직접 받는다).
  //  · 스트리밍이 불가(오프라인 · 타 역본 · 매니페스트/오디오 실패)하면 즉시 기기 내장 TTS(speechSynthesis)로 넘어간다.
  //  · manifest: 책별 chapters[{ch,file,dur,bytes,verses,vs[]}], vs[n] = n+1절 시작 시각(초)
  //    구약 ot-manifest.json 은 책별 tag(릴리스 태그)와 base(릴리스 다운로드 주소)가 더해진다.
  //  · Media Session: 제목 "창세기 1장" · 아티스트 "나의성경 · 개역개정" · 잠금 화면 컨트롤(play/pause/prev/next/seekto/seek±15초).
  var AUDIO_BASE = './audio/';
  // ── v11: 안드로이드 앱(Media3 ExoPlayer) 브리지 — js/native-bridge.js 가 window.MyBibleBridge 를 만든다 ──
  //    앱(WebView) 안에서만 NATIVE 가 있고, 일반 웹 브라우저에서는 NATIVE = null 이라 기존 <audio> 경로가 100% 그대로 쓰인다.
  var NATIVE = null;
  try { if (window.MyBibleNative && window.MyBibleBridge && window.MyBibleBridge.isNative) NATIVE = window.MyBibleBridge; } catch (e) {}
  var NT_BOOKS = ['Mat', 'Mrk', 'Luk', 'Jhn', 'Act', 'Rom', '1Co', '2Co', 'Gal', 'Eph', 'Php', 'Col', '1Th', '2Th', '1Ti', '2Ti', 'Tit', 'Phm', 'Heb', 'Jas', '1Pe', '2Pe', '1Jn', '2Jn', '3Jn', 'Jud', 'Rev'];
  var OT_BOOKS = ['Gen', 'Exo', 'Lev', 'Num', 'Deu', 'Jos', 'Jdg', 'Rut', '1Sa', '2Sa', '1Ki', '2Ki', '1Ch', '2Ch', 'Ezr', 'Neh', 'Est', 'Job', 'Psa', 'Pro', 'Ecc', 'Sng', 'Isa', 'Jer', 'Lam', 'Ezk', 'Dan', 'Hos', 'Jol', 'Amo', 'Oba', 'Jon', 'Mic', 'Nam', 'Hab', 'Zep', 'Hag', 'Zec', 'Mal'];
  var OT_RELEASE_BASE = 'https://github.com/dlglehdwn-a11y/my-bible/releases/download/';
  var STREAM = {
    manifest: null, manifestP: null, manifestTried: 0, manifestErr: '',
    otManifest: null, otManifestP: null, otManifestTried: 0, otManifestErr: '',
    audio: null, entry: null, book: '', ch: 0,
    pendingSeek: null, errKey: '', lastPosAt: 0,
    // v9: 백그라운드 듣기 안정화 — 끊김 없는 장 전환 · 순간 오류 자동 재시도 · 다음 장 미리 받기
    switching: false, switchT: null, retries: 0, retryTimer: null, retrySeek: null, lastTime: 0,
    preAudio: null, preUrl: '',
    // v10: 무음·멈춤 방지 — pagehide(persisted) 가드 · stalled/waiting 안전 복구 · 소리 상태 보정 · 4초 재생 감시
    pagehideSkipped: 0, stalledCount: 0, resumeCount: 0, unmuteCount: 0, rateMismatch: 0,
    waitT: null, waitTime: 0, lastRecoverAt: 0, guardT: null, guardPrev: 0, guardStuck: 0,
    nativeErrors: 0
  };

  function streamKind(book) {
    if (NT_BOOKS.indexOf(book) >= 0) return 'nt';
    if (OT_BOOKS.indexOf(book) >= 0) return 'ot';
    return '';
  }
  function streamManifest(kind, force) {
    kind = kind === 'ot' ? 'ot' : 'nt';
    var isOt = kind === 'ot';
    var cur = isOt ? STREAM.otManifest : STREAM.manifest;
    if (cur && !force) return Promise.resolve(cur);
    var pend = isOt ? STREAM.otManifestP : STREAM.manifestP;
    if (pend) return pend;
    if (isOt) STREAM.otManifestTried = Date.now(); else STREAM.manifestTried = Date.now();
    var ctrl = null, to = null;
    try {
      if (typeof AbortController !== 'undefined') {
        ctrl = new AbortController();
        to = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, 6000);
      }
    } catch (e) {}
    var opts = { cache: 'no-store' };
    if (ctrl) opts.signal = ctrl.signal;
    var url = AUDIO_BASE + (isOt ? 'ot-manifest.json' : 'manifest.json');
    var p = fetch(url, opts)
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (mf) {
        if (to) clearTimeout(to);
        if (isOt) STREAM.otManifestP = null; else STREAM.manifestP = null;
        if (!mf || !mf.books) throw new Error('bad manifest');
        if (isOt) { STREAM.otManifest = mf; STREAM.otManifestErr = ''; }
        else { STREAM.manifest = mf; STREAM.manifestErr = ''; }
        return mf;
      })
      .catch(function (e) {
        if (to) clearTimeout(to);
        if (isOt) { STREAM.otManifestP = null; STREAM.otManifestErr = String((e && (e.name || e.message)) || e || 'manifest'); }
        else { STREAM.manifestP = null; STREAM.manifestErr = String((e && (e.name || e.message)) || e || 'manifest'); }
        throw e;
      });
    if (isOt) STREAM.otManifestP = p; else STREAM.manifestP = p;
    return p;
  }
  function streamEntrySync(book, ch) {
    if (effVer() !== 'gkj') return null;
    var kind = streamKind(book);
    if (!kind) return null;
    try { if (navigator.onLine === false) return null; } catch (e) {}
    var mf = kind === 'ot' ? STREAM.otManifest : STREAM.manifest;
    if (!mf || !mf.books) return null;
    var b = mf.books[book];
    if (!b || !b.chapters) return null;
    var e = b.chapters[ch - 1];
    if (!e || e.ch !== ch) { e = null; for (var i = 0; i < b.chapters.length; i++) if (b.chapters[i].ch === ch) { e = b.chapters[i]; break; } }
    if (!e || !e.file) return null;
    if (kind === 'ot') {
      var base = mf.base || OT_RELEASE_BASE;
      if (!b.tag) return null;
      return { ch: e.ch, file: e.file, dur: e.dur, bytes: e.bytes, verses: e.verses, vs: e.vs,
               url: base + b.tag + '/' + e.file, testament: 'OT', tag: b.tag };
    }
    return e;
  }
  function streamEntryUrl(entry) {
    if (!entry) return '';
    return entry.url ? entry.url : (AUDIO_BASE + entry.file);
  }
  // 스트리밍 가능하면 cb(entry) — 매니페스트가 이미 있으면 곧바로(동기로) 불러 iOS 사용자 눌림 안에서 play() 되게 한다
  function streamResolve(book, ch, cb) {
    var e = streamEntrySync(book, ch);
    if (e) { cb(e); return; }
    try { if (navigator.onLine === false) { cb(null); return; } } catch (e2) {}
    if (effVer() !== 'gkj') { cb(null); return; }
    var kind = streamKind(book);
    if (!kind) { cb(null); return; }
    var isOt = kind === 'ot';
    var mf = isOt ? STREAM.otManifest : STREAM.manifest;
    var err = isOt ? STREAM.otManifestErr : STREAM.manifestErr;
    var tried = isOt ? STREAM.otManifestTried : STREAM.manifestTried;
    if (mf) { cb(null); return; }                                    // 매니페스트는 있는데 이 장이 없음
    if (err && tried && (Date.now() - tried) < 8000) { cb(null); return; }
    streamManifest(kind).then(function () { cb(streamEntrySync(book, ch)); }).catch(function () { cb(null); });
  }
  function streamPreloadKind(kind) {
    var mf = kind === 'ot' ? STREAM.otManifest : STREAM.manifest;
    var mp = kind === 'ot' ? STREAM.otManifestP : STREAM.manifestP;
    if (mf || mp) return;
    streamManifest(kind).catch(function () {});
  }
  function streamPreload(book) {
    try { if (navigator.onLine === false) return; } catch (e) {}
    if (book === undefined || book === null) { streamPreloadKind('nt'); streamPreloadKind('ot'); return; }
    var kind = streamKind(book);
    if (kind) streamPreloadKind(kind);
  }
  // ── v9: 다음 장 음원 미리 받기 — 재생 요소와 별개의 숨은 <audio id="ttsPreload"> (절대 play() 하지 않는다 · SW 앱 캐시에 넣지 않는다) ──
  function streamPreloadEl() {
    if (STREAM.preAudio) return STREAM.preAudio;
    try {
      var a = document.createElement('audio');
      a.id = 'ttsPreload';
      a.preload = 'auto';
      a.muted = true;
      a.setAttribute('playsinline', '');
      a.setAttribute('aria-hidden', 'true');
      streamHideEl(a);
      (document.body || document.documentElement).appendChild(a);
      STREAM.preAudio = a;
    } catch (e) { STREAM.preAudio = null; }
    return STREAM.preAudio;
  }
  function streamPreloadNext() {
    if (NATIVE) return;                                         // v11: 네이티브 재생에서는 <audio> 미리 받기를 하지 않는다
    try { if (navigator.onLine === false) return; } catch (e) {}
    try { if (navigator.connection && navigator.connection.saveData) return; } catch (e) {}
    var nx = neighborChapter(1); if (!nx) return;
    var ne = streamEntrySync(nx.b, nx.c); if (!ne) return;
    var url = streamEntryUrl(ne); if (!url || STREAM.preUrl === url) return;
    var p = streamPreloadEl(); if (!p) return;
    STREAM.preUrl = url;
    try { p.src = url; p.load(); } catch (e) {}
  }
  function streamPreloadClear() {
    STREAM.preUrl = '';
    var p = STREAM.preAudio; if (!p) return;
    try { p.removeAttribute('src'); p.load(); } catch (e) {}
  }

  function streamAudioEl() {
    if (STREAM.audio) return STREAM.audio;
    try {
      var a = document.createElement('audio');
      a.id = 'ttsAudio';
      a.preload = 'auto';
      a.setAttribute('playsinline', '');
      a.setAttribute('aria-hidden', 'true');
      streamHideEl(a);                                         // v10: display:none 대신 화면 밖 1px(백그라운드 오디오 파이프라인을 방해하지 않게)
      (document.body || document.documentElement).appendChild(a);
      a.addEventListener('loadedmetadata', streamOnMeta);
      a.addEventListener('timeupdate', streamOnTime);
      a.addEventListener('ended', streamOnEnded);
      a.addEventListener('error', streamOnError);
      a.addEventListener('playing', function () {
        // v9: 장 전환 완료 · 재시도 뒤 재생 시작 — 전환 표시를 풀고 재시도 횟수를 되돌린다
        streamSwitching(false);
        STREAM.retries = 0;
        streamEnsureSound(a);                                   // v10: 재생이 시작되면 소리 상태(muted·volume)를 보장
        STREAM.guardPrev = 0; STREAM.guardStuck = 0;
        if (TTS.active && TTS.mode === 'ai') { TTS.state = 'playing'; ttsPaintBar(); listeningSync(); }
      });
      a.addEventListener('play', function () {
        if (TTS.active && TTS.mode === 'ai' && TTS.state !== 'playing') { TTS.state = 'playing'; ttsPaintBar(); listeningSync(); }
      });
      a.addEventListener('pause', function () {
        if (STREAM.switching || STREAM.retryTimer) return;       // v9: 장 전환·재시도로 소스를 바꾸는 동안의 pause 는 일시정지가 아니다
        if (TTS.active && TTS.mode === 'ai' && a.error) return;  // v9: 미디어 오류로 요소가 멈춘 것도 일시정지가 아니다(재시도/전환에서 처리)
        if (TTS.active && TTS.mode === 'ai' && !a.ended && TTS.state === 'playing') { TTS.state = 'paused'; ttsPaintBar(); listeningSync(); }
      });
      a.addEventListener('waiting', function () { streamOnWait('waiting'); });   // v10: 버퍼링 감시
      a.addEventListener('stalled', function () { streamOnWait('stalled'); });   // v10: 스트림 멎음 감시
      a.addEventListener('volumechange', function () {                          // v10: 재생 중 소리가 꺼지면 바로 되돌린다
        if (!TTS.active || TTS.mode !== 'ai' || TTS.state !== 'playing') return;
        if (a.muted || a.volume !== 1) streamEnsureSound(a);
      });
      STREAM.audio = a;
      streamGuardStart();
    } catch (e) { STREAM.audio = null; }
    return STREAM.audio;
  }
  // v10: 화면에 보이지 않되 display:none 은 아닌 숨김 — 일부 Android Chrome 에서 display:none <audio> 의
  //      백그라운드 오디오 파이프라인이 약해질 수 있다는 보고를 피한다(화면 밖 1px · opacity 0 · 포인터 차단).
  //      Chrome 은 [controls] 가 없는 <audio> 를 UA 스타일로 display:none 으로 숨기므로, controls 속성(탭·접근성 제외)
  //      을 달아 실제 박스(1px)는 있지만 화면 밖에 보이지 않게 둔다.
  function streamHideEl(a) {
    try {
      if (!a.hasAttribute('controls')) { a.setAttribute('controls', ''); try { a.tabIndex = -1; } catch (e2) {} }
      a.style.position = 'fixed'; a.style.left = '-9999px'; a.style.top = '0';
      a.style.width = '1px'; a.style.height = '1px'; a.style.opacity = '0'; a.style.pointerEvents = 'none';
      a.style.display = 'block';
    } catch (e) {}
  }
  // v10: muted=false · volume=1 보장 — 재생 중 소리만 사라지는 상태를 막는다
  function streamEnsureSound(a) {
    a = a || STREAM.audio; if (!a) return false;
    var fixed = false;
    try { if (a.muted) { a.muted = false; fixed = true; } } catch (e) {}
    try { if (a.volume !== 1) { a.volume = 1; fixed = true; } } catch (e) {}
    if (fixed) STREAM.unmuteCount = (STREAM.unmuteCount || 0) + 1;
    return fixed;
  }
  // v10: 배속·소리 상태를 한 곳에서 — 실제로 적용됐는지 확인하고, 1배속에서는 preservesPitch 를 켜지 않는다
  //  · Android Chrome 은 playbackRate != 1 에 preservesPitch(피치 유지 시간 늘이기)가 겹칠 때 백그라운드에서
  //    소리가 묵음으로 빠지는 사례가 있어, 1배속일 때는 preservesPitch 를 끈다(1배속에서는 쓸 일이 없는 처리).
  //  · 배속을 바꾸거나 다시 적용할 때도 muted=false · volume=1 을 함께 보장한다.
  function streamApplyRate(a) {
    if (NATIVE) {                                              // v11: 앱은 ExoPlayer 배속(setPlaybackSpeed)으로 바꾼다
      var nr = Math.round(Math.max(TTS_MIN, Math.min(TTS_MAX, +TTS.rate || 1)) * 10) / 10;
      try { NATIVE.setRate(nr); } catch (e) {}
      return;
    }
    a = a || STREAM.audio; if (!a) return;
    var r = Math.round(Math.max(TTS_MIN, Math.min(TTS_MAX, +TTS.rate || 1)) * 10) / 10;
    try { if (Math.abs((a.defaultPlaybackRate || 0) - r) > 0.001) a.defaultPlaybackRate = r; } catch (e) {}
    try { if (Math.abs((a.playbackRate || 0) - r) > 0.001) a.playbackRate = r; } catch (e) {}
    try {
      var keep = r !== 1;
      if (!!a.preservesPitch !== keep) a.preservesPitch = keep;
      if ('webkitPreservesPitch' in a && !!a.webkitPreservesPitch !== keep) a.webkitPreservesPitch = keep;
      if ('mozPreservesPitch' in a && !!a.mozPreservesPitch !== keep) a.mozPreservesPitch = keep;
    } catch (e) {}
    streamEnsureSound(a);
    try {
      if (Math.abs((a.playbackRate || 0) - r) > 0.001) {          // 실제로 적용됐는지 확인 — 안 됐으면 한 박자 뒤 한 번 더
        STREAM.rateMismatch = (STREAM.rateMismatch || 0) + 1;
        setTimeout(function () {
          var el = STREAM.audio; if (!el) return;
          try {
            if (Math.abs((el.playbackRate || 0) - r) > 0.001) {
              try { el.defaultPlaybackRate = r; } catch (e2) {}
              el.playbackRate = r;
            }
          } catch (e) {}
        }, 80);
      }
    } catch (e) {}
  }
  function streamVerseTime(entry, v) {
    var vs = entry && entry.vs; if (!vs || !vs.length) return 0;
    var i = Math.max(0, Math.min(vs.length - 1, (v || 1) - 1));
    if (vs[i] != null) return vs[i];
    for (var k = i + 1; k < vs.length; k++) if (vs[k] != null) return vs[k];
    for (var j = i - 1; j >= 0; j--) if (vs[j] != null) return vs[j];
    return 0;
  }
  function streamVerseAt(entry, t) {
    var vs = entry && entry.vs; if (!vs || !vs.length) return 1;
    var best = 1;
    for (var i = 0; i < vs.length; i++) {
      if (vs[i] == null) continue;
      if (vs[i] <= t + 0.18) best = i + 1; else break;
    }
    return best;
  }
  function streamPaintProgress(t, d) {
    var box = $('#ttsProg'), fill = $('#ttsProgFill');
    if (!box || !fill) return;
    var on = TTS.active && TTS.mode === 'ai';
    box.hidden = !on;
    if (!on) { fill.style.width = '0%'; return; }
    if (!isFinite(d) || d <= 0) d = (STREAM.entry && STREAM.entry.dur) || 0;
    var r = d > 0 ? Math.max(0, Math.min(1, (t || 0) / d)) : 0;
    fill.style.width = (r * 100).toFixed(2) + '%';
  }
  function streamStart(entry, verse) {
    if (!entry || (!entry.file && !entry.url)) { deviceStart(verse); return; }
    if (NATIVE) { nativeStreamStart(entry, verse); return; }   // v11: 앱에서는 네이티브 ExoPlayer 로 재생
    var a = streamAudioEl();
    if (!a) { streamFallback('AI 음성을 재생할 수 없어 기기 음성으로 전환합니다'); return; }
    TTS.mode = 'ai';
    TTS.state = 'playing';
    TTS.gen++; ttsClearTimer(); ttsCancelSpeech();             // 기기 음성이 남아 있으면 끊는다
    STREAM.entry = entry; STREAM.book = TTS.book; STREAM.ch = TTS.ch;
    STREAM.retries = 0; STREAM.lastTime = 0; STREAM.retrySeek = null;
    streamRetryClear();
    streamPreloadClear();                                       // v9: 새 장을 시작하므로 예전 다음 장 미리 받기는 정리
    var url = streamEntryUrl(entry);
    var want = streamVerseTime(entry, verse || 1);
    if (a.getAttribute('data-src') !== url) {
      streamSwitching(true);
      try { a.pause(); } catch (e) {}
      a.setAttribute('data-src', url);
      a.src = url;
      try { a.load(); } catch (e) {}
    }
    STREAM.pendingSeek = want;
    try { a.currentTime = want; } catch (e) {}
    streamApplyRate(a);
    TTS.verse = Math.max(1, +verse || 1);
    ttsPaintBar(); ttsPaintNow(); listeningSync();
    streamPlay(a);
  }
  function streamPlay(a) {
    a = a || STREAM.audio; if (!a) return null;
    streamGuardStart();                                         // v10: 재생 시도 때마다 감시 타이머가 살아 있게 한다
    var p = null;
    try { p = a.play(); } catch (e) { streamRetry('play'); return null; }
    if (p && p.then) p.then(function () {
      streamSwitching(false);                                   // v9: 전환이 끝났다 — 이제의 pause 는 진짜 일시정지
    }, function (e) {
      if (!TTS.active || TTS.mode !== 'ai') return;
      var n = e && e.name;
      if (n === 'NotAllowedError') { streamSwitching(false); TTS.state = 'paused'; ttsPaintBar(); toast('한 번 더 누르면 재생됩니다'); }
      else if (n === 'AbortError') { /* 새 소스로 바뀐 것 — 무시 */ }
      else { streamRetry('play'); }                             // v9: 순간 오류 — 바로 기기 음성으로 내리지 않고 같은 자리에서 최대 2번 다시 재생
    });
    return p;
  }
  function streamOnMeta() {
    var a = STREAM.audio; if (!a) return;
    if (STREAM.pendingSeek != null) {
      try { if (Math.abs(a.currentTime - STREAM.pendingSeek) > 0.4) a.currentTime = STREAM.pendingSeek; } catch (e) {}
      STREAM.pendingSeek = null;
    }
    streamApplyRate(a);
    msessPosition();
  }
  function streamOnTime() {
    var a = STREAM.audio;
    if (!TTS.active || TTS.mode !== 'ai' || !a || !STREAM.entry) return;
    if (STREAM.book !== TTS.book || STREAM.ch !== TTS.ch) return;
    var t = a.currentTime || 0;
    // v9: 실제로 재생이 흐르고 있을 때만(오류·재시도·전환 중이 아닌 실제 재생 데이터 상태) 시간을 믿는다
    var flowing = !a.paused && !a.error && a.readyState >= 2 && !STREAM.retryTimer;
    if (flowing) {
      if (a.muted || a.volume !== 1) streamEnsureSound(a);     // v10: 재생이 흐르는데 소리가 꺼져 있으면 즉시 되돌린다
      STREAM.pendingSeek = null;
      if (t > 0) { STREAM.lastTime = t; STREAM.retries = 0; streamSwitching(false); }
    }
    var v = streamVerseAt(STREAM.entry, t);
    if (v !== TTS.verse) { TTS.verse = v; ttsPaintNow(); ttsPaintBar(); }
    var dur = (isFinite(a.duration) && a.duration > 0) ? a.duration : (STREAM.entry.dur || 0);
    streamPaintProgress(t, a.duration || STREAM.entry.dur);
    if (flowing && (t >= 20 || (dur > 0 && t / dur >= 0.25))) {  // v9: 장이 25%(또는 20초)를 지나면 다음 장 음원을 미리 받아 둔다
      try { streamPreloadNext(); } catch (e) {}
    }
    var now = Date.now();
    if (now - STREAM.lastPosAt > 800) { STREAM.lastPosAt = now; msessPosition(); }
  }
  function streamOnEnded() {
    var a = STREAM.audio;
    if (!TTS.active || TTS.mode !== 'ai' || (!NATIVE && !a)) return;   // v11: 앱은 네이티브의 ended 이벤트로 이곳에 온다
    var arr = chapterArr(TTS.book, TTS.ch) || [];
    if (arr.length) TTS.verse = arr.length;
    ttsPaintBar(); ttsPaintNow();
    if (TTS.auto) {
      var nx = neighborChapter(1);
      if (nx) { ttsGoto(nx.b, nx.c, 1); return; }
      toast('마지막 장까지 다 읽었습니다');
    } else {
      toast((bookOf(TTS.book) ? bookOf(TTS.book).ko : TTS.book) + ' ' + TTS.ch + '장을 다 읽었습니다');
    }
    ttsStop(true);
  }
  function streamOnError() {
    var a = STREAM.audio; if (!a) return;
    if (!TTS.active || TTS.mode !== 'ai') return;
    var key = a.getAttribute('data-src'); if (!key) return;
    streamRetry('error');                                       // v9: 바로 기기 음성으로 내리지 않고 최대 2번 다시 받아 본다
  }
  // ── v10: 무음·멈춤 감시 — 4초마다 재생 상태를 살핀다 ──
  //  · 소리가 꺼졌으면(muted·volume 0) 바로 되돌리고, '재생 중'인데 실제로는 멈춰 있으면 다시 play()
  //  · currentTime 이 두 번 연속(약 8초) 제자리면 그때만 한 번 안전 복구(같은 자리에서 다시 받기)
  //  · 사용자가 누른 일시정지(TTS.state === 'paused')는 건드리지 않는다
  function streamGuardStart() {
    if (STREAM.guardT) return;
    try { STREAM.guardT = setInterval(streamGuardTick, 4000); } catch (e) { STREAM.guardT = null; }
  }
  function streamGuardStop() {
    if (!STREAM.guardT) return;
    try { clearInterval(STREAM.guardT); } catch (e) {}
    STREAM.guardT = null; STREAM.guardPrev = 0; STREAM.guardStuck = 0;
  }
  function streamGuardTick() {
    if (!TTS.active || TTS.mode !== 'ai' || TTS.state !== 'playing') { STREAM.guardPrev = 0; STREAM.guardStuck = 0; return; }
    var a = STREAM.audio; if (!a || !STREAM.entry) return;
    if (STREAM.switching || STREAM.retryTimer) return;
    streamEnsureSound(a);                                      // 1) 소리 상태 보정
    if (a.ended) return;
    if (a.paused) {                                            // 2) 재생 중인데 실제로 멈춰 있으면 다시 재생
      if (!a.getAttribute('data-src')) return;
      STREAM.resumeCount = (STREAM.resumeCount || 0) + 1;
      streamSwitching(true);
      streamApplyRate(a);
      streamPlay(a);
      STREAM.guardPrev = 0; STREAM.guardStuck = 0;
      return;
    }
    var t = a.currentTime || 0;                                // 3) 시간이 안 흐르면 그때만 복구
    if (STREAM.guardPrev > 0 && t <= STREAM.guardPrev + 0.05) STREAM.guardStuck = (STREAM.guardStuck || 0) + 1;
    else STREAM.guardStuck = 0;
    STREAM.guardPrev = t;
    if (STREAM.guardStuck >= 2) { STREAM.guardStuck = 0; streamStallRecover('guard'); }
  }
  // v10: '재생 중'인데 <audio> 가 실제로 멈춰 있을 때만 다시 재생한다 — 사용자가 누른 일시정지는 TTS.state==='paused' 라 여기 오지 않는다
  function streamResumeIfStuck(where) {
    if (!TTS.active || TTS.mode !== 'ai' || TTS.state !== 'playing') return false;
    var a = STREAM.audio;
    if (!a || !STREAM.entry || a.ended) return false;
    if (STREAM.switching || STREAM.retryTimer) return false;
    if (!a.getAttribute('data-src')) return false;
    if (!a.paused) return false;
    STREAM.resumeCount = (STREAM.resumeCount || 0) + 1;
    streamEnsureSound(a);
    streamSwitching(true);
    streamApplyRate(a);
    streamPlay(a);
    return true;
  }
  // v10: stalled·waiting — 단순 버퍼링은 기다리고, 3.5초가 지났는데도 시간이 제자리일 때만 복구한다
  function streamOnWait(kind) {
    if (!TTS.active || TTS.mode !== 'ai' || TTS.state !== 'playing') return;
    var a = STREAM.audio; if (!a || !STREAM.entry) return;
    if (STREAM.switching || STREAM.retryTimer) return;
    try { STREAM.waitTime = a.currentTime || 0; } catch (e) { STREAM.waitTime = 0; }
    if (STREAM.waitT) clearTimeout(STREAM.waitT);
    STREAM.waitT = setTimeout(function () {
      STREAM.waitT = null;
      if (!TTS.active || TTS.mode !== 'ai' || TTS.state !== 'playing') return;
      var el = STREAM.audio; if (!el || el.paused || el.ended) return;
      if (STREAM.switching || STREAM.retryTimer) return;
      if (!(STREAM.lastTime > 0.5 || el.readyState >= 2)) return;           // 처음 로딩 단계(첫 데이터 전)에는 손대지 않는다
      if (Math.abs((el.currentTime || 0) - STREAM.waitTime) > 0.35) return;  // 시간이 흘렀다 — 정상 버퍼링이었다
      streamStallRecover(kind);
    }, 3500);
  }
  // v10: 멈춘 자리에서 한 번만 안전 복구 — 같은 <audio> 에 같은 주소를 다시 받아 그 자리에서 이어 재생(12초 쿨다운)
  function streamStallRecover(kind) {
    if (!TTS.active || TTS.mode !== 'ai' || TTS.state !== 'playing') return false;
    var a = STREAM.audio; if (!a || !STREAM.entry) return false;
    if (STREAM.switching || STREAM.retryTimer) return false;
    var now = Date.now();
    if (now - (STREAM.lastRecoverAt || 0) < 12000) return false;   // 한 번 복구한 직후에는 또 손대지 않는다
    var url = streamEntryUrl(STREAM.entry); if (!url) return false;
    STREAM.lastRecoverAt = now;
    STREAM.stalledCount = (STREAM.stalledCount || 0) + 1;
    if (STREAM.waitT) { clearTimeout(STREAM.waitT); STREAM.waitT = null; }
    var resumeAt = STREAM.lastTime > 0.5 ? STREAM.lastTime : (a.currentTime || 0);
    streamEnsureSound(a);
    streamSwitching(true);
    try { a.pause(); } catch (e) {}
    a.setAttribute('data-src', url);
    a.src = url;
    try { a.load(); } catch (e) {}
    STREAM.pendingSeek = resumeAt;
    try { a.currentTime = resumeAt; } catch (e) {}
    streamApplyRate(a);
    STREAM.guardPrev = 0; STREAM.guardStuck = 0;
    streamPlay(a);
    return true;
  }
  // ── v9: 순간 통신 끊김(터널·엘리베이터·LTE 음영) 대비 — 같은 자리에서 최대 2번(1.2초 → 2.5초) 다시 받아 재생 ──
  function streamRetryClear() {
    if (STREAM.retryTimer) { clearTimeout(STREAM.retryTimer); STREAM.retryTimer = null; }
  }
  function streamSwitching(on) {
    STREAM.switching = !!on;
    if (STREAM.switchT) { clearTimeout(STREAM.switchT); STREAM.switchT = null; }
    if (on) STREAM.switchT = setTimeout(function () { STREAM.switchT = null; STREAM.switching = false; }, 1800);
  }
  function streamRetry(reason) {
    if (!TTS.active || TTS.mode !== 'ai' || !STREAM.entry) return;
    var a = STREAM.audio; if (!a) return;
    if (STREAM.retryTimer) return;                             // 이미 예약된 재시도가 있다
    if (STREAM.retries >= 2) {                                 // 두 번 다시 받아도 안 되면 그때 기기 음성으로 전환
      streamFallback(reason === 'play' ? 'AI 음성을 재생하지 못해 기기 음성으로 전환합니다' : 'AI 음성을 불러오지 못해 기기 음성으로 전환합니다');
      return;
    }
    var delay = STREAM.retries === 0 ? 1200 : 2500;
    STREAM.retries += 1;
    STREAM.retrySeek = STREAM.lastTime > 0.5 ? STREAM.lastTime : null;
    TTS.state = 'playing';
    ttsPaintBar();
    STREAM.retryTimer = setTimeout(function () {
      STREAM.retryTimer = null;
      if (!TTS.active || TTS.mode !== 'ai' || !STREAM.entry) return;
      var el = STREAM.audio; if (!el) return;
      var url = streamEntryUrl(STREAM.entry); if (!url) return;
      streamSwitching(true);
      try { el.pause(); } catch (e) {}
      el.setAttribute('data-src', url);
      el.src = url;
      try { el.load(); } catch (e) {}                           // 같은 주소라도 다시 받도록 load() 를 명시한다
      STREAM.pendingSeek = STREAM.retrySeek;
      if (STREAM.retrySeek != null) { try { el.currentTime = STREAM.retrySeek; } catch (e) {} }
      streamApplyRate(el);
      streamPlay(el);
    }, delay);
  }
  function streamSeek(t) {
    if (NATIVE) {                                              // v11: 네이티브 ExoPlayer 로 시간 이동
      var ne = STREAM.entry, nd = (ne && ne.dur) || 0;
      var nst = NATIVE.getState() || {};
      if (nst.duration > 0) nd = nst.duration;
      t = Math.max(0, Math.min(nd ? Math.max(0, nd - 0.05) : (+t || 0), +t || 0));
      try { NATIVE.seek(t); } catch (e) {}
      STREAM.pendingSeek = null;
      if (STREAM.entry) { TTS.verse = streamVerseAt(STREAM.entry, t); ttsPaintBar(); ttsPaintNow(); }
      streamPaintProgress(t, nd);
      return;
    }
    var a = STREAM.audio; if (!a) return;
    var d = isFinite(a.duration) && a.duration > 0 ? a.duration : ((STREAM.entry && STREAM.entry.dur) || 0);
    t = Math.max(0, Math.min(d ? Math.max(0, d - 0.05) : (+t || 0), +t || 0));
    try { a.currentTime = t; } catch (e) {}
    STREAM.pendingSeek = null;
    if (STREAM.entry) { TTS.verse = streamVerseAt(STREAM.entry, t); ttsPaintBar(); ttsPaintNow(); }
    streamPaintProgress(t, d);
    msessPosition();
  }
  function streamSeekBy(delta) {
    if (NATIVE) {
      if (TTS.mode !== 'ai') return;
      var nst = NATIVE.getState() || {};
      streamSeek(((nst.position != null ? nst.position : STREAM.lastTime) || 0) + delta);
      return;
    }
    var a = STREAM.audio; if (!a || TTS.mode !== 'ai') return;
    streamSeek((a.currentTime || 0) + delta);
  }
  function streamStepVerse(d) {
    var entry = STREAM.entry;
    if (!entry || STREAM.book !== TTS.book || STREAM.ch !== TTS.ch) return;
    var arr = chapterArr(TTS.book, TTS.ch) || [];
    var nv = TTS.verse + d;
    if (nv < 1) {
      var pv = neighborChapter(-1);
      if (pv) ttsGoto(pv.b, pv.c, verseCount(pv.b, pv.c) || 1); else toast('첫 절입니다');
      return;
    }
    if (nv > arr.length) {
      var nx = neighborChapter(1);
      if (nx) ttsGoto(nx.b, nx.c, 1); else toast('마지막 절입니다');
      return;
    }
    streamSeek(streamVerseTime(entry, nv));
    TTS.verse = nv; ttsPaintBar(); ttsPaintNow();
  }
  function streamStopAudio() {
    streamRetryClear();                                         // v9: 예약된 재시도·전환 표시·미리 받기를 함께 정리
    streamSwitching(false);
    streamPreloadClear();
    if (STREAM.waitT) { clearTimeout(STREAM.waitT); STREAM.waitT = null; }   // v10: 대기 감시·감시 타이머 정리
    streamGuardStop();
    STREAM.lastRecoverAt = 0;
    if (NATIVE) {                                              // v11: 앱은 네이티브 플레이어·서비스를 멈춘다
      try { NATIVE.stop(); } catch (e) {}
      STREAM.entry = null; STREAM.book = ''; STREAM.ch = 0; STREAM.pendingSeek = null;
      STREAM.retries = 0; STREAM.lastTime = 0; STREAM.retrySeek = null; STREAM.nativeErrors = 0;
      streamPaintProgress(0, 0);
      return;
    }
    var a = STREAM.audio; if (!a) return;
    try { a.pause(); } catch (e) {}
    try { a.removeAttribute('data-src'); a.removeAttribute('src'); a.load(); } catch (e) {}
    STREAM.entry = null; STREAM.book = ''; STREAM.ch = 0; STREAM.pendingSeek = null;
    STREAM.retries = 0; STREAM.lastTime = 0; STREAM.retrySeek = null;
    streamPaintProgress(0, 0);
  }
  // ── v9: 끊김 없는 장 전환 — 같은 <audio id="ttsAudio"> 요소의 소스만 바꿔 곧바로 play() ──
  //  · src 를 지우거나(removeAttribute) load() 로 비우지 않는다 — Android 백그라운드에서도 오디오 포커스·잠금 화면 알림이 유지된다
  //  · loadBook·본문 그리기와 상관없이, 부른 자리(ended·Media Session 핸들러) 안에서 바로 재생을 시작한다
  function streamSwitch(entry, verse) {
    if (!entry || (!entry.file && !entry.url)) return false;
    if (NATIVE) { nativeStreamStart(entry, verse); return true; }   // v11: 앱은 장 전환도 네이티브로 끊김 없이
    var a = streamAudioEl(); if (!a) return false;
    streamRetryClear();
    streamPreloadClear();
    TTS.gen++; ttsClearTimer(); ttsCancelSpeech();
    TTS.mode = 'ai'; TTS.state = 'playing';
    STREAM.entry = entry; STREAM.book = TTS.book; STREAM.ch = TTS.ch;
    STREAM.retries = 0; STREAM.lastTime = 0; STREAM.retrySeek = null;
    var url = streamEntryUrl(entry);
    var want = streamVerseTime(entry, verse || 1);
    streamSwitching(true);
    try { a.pause(); } catch (e) {}
    a.setAttribute('data-src', url);
    a.src = url;                                               // 같은 요소의 소스만 교체(load 는 자동)
    STREAM.pendingSeek = want;
    try { a.currentTime = want; } catch (e) {}
    streamApplyRate(a);
    TTS.verse = Math.max(1, +verse || 1);
    msessMeta(); msessState(true);                             // 잠금 화면 제목·앨범·재생 상태를 새 장으로
    msessPosition();
    ttsPaintBar(); ttsPaintNow();
    streamPlay(a);                                             // 이 자리에서 곧바로 재생
    return true;
  }
  // 스트리밍이 안 되면 지금 읽던 절부터 기기 내장 TTS로 이어 읽는다
  // ══════════ 📱 v11: 네이티브 앱 재생(Media3 ExoPlayer + MediaSessionService) ══════════
  //  · 앱 안에서만 NATIVE 가 있고, AI 음성 재생은 <audio> 대신 앱의 네이티브 플레이어가 맡는다.
  //  · 재생 상태·위치·장 끝·오류는 네이티브가 window.__myBibleNativeEvent(json) → native-bridge.js → nativeEvent 로 보내온다.
  function streamEntryAbsUrl(entry) {
    var u = streamEntryUrl(entry);
    try { return new URL(u, location.href).href; } catch (e) { return u; }
  }
  function nativeMeta() {
    var b = bookOf(TTS.book);
    return {
      title: (b ? b.ko : TTS.book) + ' ' + TTS.ch + '장',
      artist: '나의성경 · 개역개정',
      album: (NT_BOOKS.indexOf(TTS.book) >= 0 ? '신약' : '구약') + ' AI 음성 낭독'
    };
  }
  function nativeStreamStart(entry, verse) {
    TTS.mode = 'ai'; TTS.state = 'playing';
    TTS.gen++; ttsClearTimer(); ttsCancelSpeech();
    STREAM.entry = entry; STREAM.book = TTS.book; STREAM.ch = TTS.ch;
    STREAM.retries = 0; STREAM.nativeErrors = 0; STREAM.retrySeek = null;
    var want = streamVerseTime(entry, verse || 1);
    STREAM.lastTime = want;
    TTS.verse = Math.max(1, +verse || 1);
    var m = nativeMeta();
    try { NATIVE.play(streamEntryAbsUrl(entry), m.title, m.artist, m.album, TTS.rate, want); }
    catch (e) { toast('재생을 시작하지 못했습니다'); TTS.state = 'paused'; }
    ttsPaintBar(); ttsPaintNow(); listeningSync();
    streamPaintProgress(want, entry.dur || 0);
  }
  function nativeOnPos(t, d) {
    if (!TTS.active || TTS.mode !== 'ai' || !STREAM.entry) return;
    if (STREAM.book !== TTS.book || STREAM.ch !== TTS.ch) return;
    t = +t || 0;
    if (t > 0) STREAM.lastTime = t;
    var v = streamVerseAt(STREAM.entry, t);
    if (v !== TTS.verse) { TTS.verse = v; ttsPaintNow(); ttsPaintBar(); }
    var dur = (d > 0) ? d : (STREAM.entry.dur || 0);
    streamPaintProgress(t, dur);
  }
  function nativeOnError(msg) {
    if (!TTS.active || TTS.mode !== 'ai' || !STREAM.entry) return;
    STREAM.nativeErrors = (STREAM.nativeErrors || 0) + 1;
    var entry = STREAM.entry;
    if (STREAM.nativeErrors <= 2) {                            // 순간 오류 — 같은 자리에서 최대 2번 다시 받는다
      toast('음성을 다시 불러오는 중…');
      setTimeout(function () {
        if (!TTS.active || TTS.mode !== 'ai' || STREAM.entry !== entry) return;
        var m = nativeMeta();
        try { NATIVE.play(streamEntryAbsUrl(entry), m.title, m.artist, m.album, TTS.rate, STREAM.lastTime || 0); } catch (e) {}
      }, STREAM.nativeErrors === 1 ? 1200 : 2500);
      return;
    }
    TTS.state = 'paused'; ttsPaintBar(); listeningSync();
    toast('음성을 불러오지 못했습니다 — 인터넷 연결을 확인해 주세요');
  }
  function nativeEvent(ev) {
    if (!NATIVE || !ev) return;
    if (!(TTS.active && TTS.mode === 'ai' && STREAM.entry)) return;
    var type = ev.type;
    if (type === 'state') {
      var st = ev.state;
      if (st === 'playing') {
        if (TTS.state !== 'playing') { TTS.state = 'playing'; ttsPaintBar(); listeningSync(); }
      } else if (st === 'paused') {
        if (TTS.state === 'playing') { TTS.state = 'paused'; ttsPaintBar(); listeningSync(); }
      } else if (st === 'idle') {
        if (TTS.state === 'playing') { TTS.state = 'paused'; ttsPaintBar(); listeningSync(); }
      }
      if (ev.position != null) nativeOnPos(ev.position, ev.duration);
    } else if (type === 'pos') {
      nativeOnPos(ev.position, ev.duration);
    } else if (type === 'ended') {
      streamOnEnded();
    } else if (type === 'error') {
      nativeOnError(ev.error || '');
    }
  }
  function streamFallback(msg) {
    if (!TTS.active) return;
    var v = TTS.verse || 1;
    streamStopAudio();
    TTS.mode = 'device';
    TTS.state = 'playing';
    ttsPaintBar(); ttsPaintNow(); listeningSync();
    if (msg) toast(msg);
    if (!ttsSupported()) { toast('이 브라우저에서는 듣기를 지원하지 않습니다'); ttsStop(true); return; }
    var g = TTS.gen;
    ttsWaitVoices(function () { if (TTS.active && TTS.state === 'playing' && TTS.mode === 'device' && g === TTS.gen) ttsSpeakAt(v); });
  }
  function deviceStart(verse) {
    if (!ttsSupported()) { toast('이 브라우저에서는 듣기를 지원하지 않습니다'); ttsStop(true); return; }
    TTS.mode = 'device';
    TTS.state = 'playing';
    ttsPaintBar(); ttsPaintNow(); listeningSync();
    var g = TTS.gen;
    ttsWaitVoices(function () { if (TTS.active && TTS.state === 'playing' && TTS.mode === 'device' && g === TTS.gen) ttsSpeakAt(verse); });
  }

  // ══════════ 🎧 듣기 — 오디오 플레이어 (v4 기기 TTS · v7 AI 음성 스트리밍) ══════════
  //  · 상단 🎧 버튼(한 번 누르면 켜기/끄기): 지금 장을 선택된 역본(effVer)으로 1절부터 낭독.
  //    절 메뉴가 열려 있으면(절을 골라 둔 상태) 그 절부터, 절 메뉴의 [🎧 여기서 듣기]로도 시작.
  //  · 개역개정 66권 + 온라인이면 AI 음성 스트리밍, 그 밖에는 Web Speech API(window.speechSynthesis · ko-KR)로 한 절씩.
  //    읽는 절을 .tts-now로 강조·따라 스크롤(두 방식 모두).
  //  · 미니 재생 바: ▶/⏸ · ⏹ · 이전 절/다음 절 · 배속(−/＋ 0.1x씩 0.7~2.0x, 숫자를 누르면 0.8·1.0·1.2·1.5·1.8 순환) · 자동 다음 장(기본 ON)
  //  · 배속·자동 다음 장은 localStorage(mybible.tts.rate · mybible.tts.auto)에 저장해 다음 낭독에도 그대로.
  //    재생 중 배속을 바꾸면 AI 음성은 즉시 playbackRate, 기기 음성은 지금 절부터 새 속도로.
  //  · 한국어 목소리가 없는 환경(헤드리스 등)에서는 안내 토스트를 띄우고, 화면 강조 타이머로 흐름을 이어 간다.
  var TTS_RATES = [0.8, 1.0, 1.2, 1.5, 1.8];
  var TTS_MIN = 0.7, TTS_MAX = 2.0;
  var TTS = {
    active: false, state: 'idle', mode: '', book: '', ch: 1, verse: 1,
    rate: (function () { var r = +PLSget('tts.rate', 1.0); if (!(r >= TTS_MIN && r <= TTS_MAX)) r = 1.0; return Math.round(r * 10) / 10; })(),
    auto: PLSget('tts.auto', true) !== false,
    gen: 0, timer: null, timerEnd: 0, utt: null,
    spanKey: '', spanStart: 0, noVoiceToastShown: false, _nav: false, voiceWait: null, voiceChecked: false,
    _pendingRender: false
  };

  function ttsSupported() {
    return typeof window.speechSynthesis !== 'undefined' && typeof window.SpeechSynthesisUtterance !== 'undefined';
  }
  function ttsVoices() {
    if (!ttsSupported()) return [];
    try { return window.speechSynthesis.getVoices() || []; } catch (e) { return []; }
  }
  function ttsPickVoice() {
    var vs = ttsVoices(), ko = [], i;
    for (i = 0; i < vs.length; i++) {
      var lg = String(vs[i].lang || vs[i].language || '').toLowerCase();
      if (lg.indexOf('ko') === 0) ko.push(vs[i]);
    }
    if (!ko.length) return null;
    for (i = 0; i < ko.length; i++) if (/^ko[-_]kr/i.test(ko[i].lang || '') && ko[i].localService) return ko[i];
    for (i = 0; i < ko.length; i++) if (/^ko[-_]kr/i.test(ko[i].lang || '')) return ko[i];
    return ko[0];
  }
  // 목소리 목록은 브라우저에 따라 늦게 도착한다 — 처음 한 번만 잠깐(최대 0.9초) 기다린다
  function ttsWaitVoices(cb) {
    // 목소리 목록이 비어 있는 것은 처음 한 번만 잠깐 기다려 본다(그 뒤에는 곧바로 진행)
    if (!ttsSupported() || ttsVoices().length || TTS.voiceWait || TTS.voiceChecked) { cb(); return; }
    var done = false;
    var finish = function () {
      if (done) return; done = true; TTS.voiceChecked = true;
      try { window.speechSynthesis.removeEventListener('voiceschanged', finish); } catch (e) {}
      if (TTS.voiceWait) { clearInterval(TTS.voiceWait.poll); clearTimeout(TTS.voiceWait.t); TTS.voiceWait = null; }
      cb();
    };
    TTS.voiceWait = { poll: setInterval(function () { if (ttsVoices().length) finish(); }, 120), t: setTimeout(finish, 900) };
    try { window.speechSynthesis.addEventListener('voiceschanged', finish); } catch (e) {}
  }
  function ttsClearTimer() { if (TTS.timer) { clearTimeout(TTS.timer); TTS.timer = null; } }
  function ttsCancelSpeech() { try { if (ttsSupported()) window.speechSynthesis.cancel(); } catch (e) {} TTS.utt = null; }

  function ttsPaintBtn() {
    var btn = $('#ttsBtn');
    if (!btn) return;
    btn.classList.toggle('on', TTS.active);
    btn.setAttribute('aria-pressed', TTS.active ? 'true' : 'false');
    btn.title = TTS.active ? '듣기 끄기' : '듣기 — 이 장을 소리로 읽기';
  }
  function ttsPaintBar() {
    var bar = $('#ttsBar'); if (!bar) return;
    ttsPaintBtn();
    bar.hidden = !TTS.active;
    document.body.classList.toggle('tts-on', TTS.active);
    if (!TTS.active) {
      var pg0 = $('#ttsProg'); if (pg0) pg0.hidden = true;
      return;
    }
    var b = bookOf(TTS.book);
    var ref = $('#ttsRef'); if (ref) ref.textContent = (b ? b.ko : TTS.book) + ' ' + TTS.ch + '장 ' + TTS.verse + '절';
    var vr = $('#ttsVer'); if (vr) vr.textContent = verLabel(effVer());
    var sc = $('#ttsSrc');
    if (sc) {
      var sm = TTS.mode === 'ai' ? 'AI 음성' : (TTS.mode === 'device' ? '기기 음성' : '');
      sc.textContent = sm; sc.hidden = !sm;
      sc.classList.toggle('ai', TTS.mode === 'ai');
      sc.title = TTS.mode === 'ai' ? '인터넷으로 내려받는 AI 자연 음성(개역개정)' : (TTS.mode === 'device' ? '기기 내장 음성으로 읽기' : '');
    }
    var pb = $('#ttsPlay');
    if (pb) {
      pb.textContent = TTS.state === 'playing' ? '⏸' : '▶';
      pb.setAttribute('aria-label', TTS.state === 'playing' ? '일시정지' : '재생');
      pb.title = TTS.state === 'playing' ? '일시정지' : '재생';
    }
    var rt = $('#ttsRate'); if (rt) rt.textContent = TTS.rate.toFixed(1) + 'x';
    var au = $('#ttsAuto'); if (au) au.checked = !!TTS.auto;
    var arr = chapterArr(TTS.book, TTS.ch) || [];
    var pv = $('#ttsPrev'); if (pv) pv.disabled = !(TTS.verse > 1 || neighborChapter(-1));
    var nx = $('#ttsNext'); if (nx) nx.disabled = !(TTS.verse < arr.length || neighborChapter(1));
    var pg = $('#ttsProg');
    if (pg) pg.hidden = !(TTS.mode === 'ai');
  }
  function ttsPaintNow() {
    var on = TTS.active && TTS.book === B.book && TTS.ch === B.ch;
    $$('#bibVerses .vrow').forEach(function (el) {
      var cur = !!(on && +el.dataset.v === TTS.verse);
      el.classList.toggle('tts-now', cur);
      if (cur) el.setAttribute('aria-current', 'true'); else el.removeAttribute('aria-current');
    });
    if (!on) return;
    if (document.visibilityState !== 'visible') return;         // v9: 가려진 화면에서는 따라 스크롤하지 않는다
    var el = $('#bibVerses .vrow.tts-now'); if (!el) return;
    var r = el.getBoundingClientRect();
    var bar = $('#ttsBar'); var bh = (bar && !bar.hidden) ? bar.getBoundingClientRect().height : 0;
    var topSafe = 64, botSafe = (window.innerHeight || 0) - bh - 28;
    if (r.top < topSafe || r.bottom > botSafe) {
      try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      catch (e) { try { el.scrollIntoView(); } catch (e2) {} }
    }
  }

  // ── 한 절 읽기 ──
  function ttsSpeakAt(v) {
    var gen = ++TTS.gen;
    ttsClearTimer(); ttsCancelSpeech();
    TTS.book = B.book; TTS.ch = B.ch; TTS.verse = v; TTS.state = 'playing';
    ttsPaintNow(); ttsPaintBar();
    listeningSync();                                          // v5: 화면 꺼짐 방지·잠금 화면 표시 맞추기
    var vt = verseTextFor(B.book, B.ch, v);
    var text = (vt && vt.text != null) ? String(vt.text).trim() : '';
    var key = B.book + ':' + B.ch, skip = false;
    if (vt && vt.merged) {
      // 합쳐진 절(역본에 따라 두 절이 한 덩어리) — 앞 절에서 이미 읽었으면 다시 읽지 않고 건너뛴다
      if (TTS.spanKey === key && TTS.spanStart === vt.merged && v > vt.merged) skip = true;
      else { TTS.spanKey = key; TTS.spanStart = vt.merged; }
    } else if (TTS.spanKey === key) TTS.spanKey = '';
    if (skip || !text) {
      TTS.timer = setTimeout(function () { if (gen === TTS.gen && TTS.state === 'playing') ttsAdvance(); }, skip ? 90 : 450);
      return;
    }
    var advance = function () { if (gen !== TTS.gen || TTS.state !== 'playing') return; ttsAdvance(); };
    var voice = ttsPickVoice();
    if (!voice) {
      if (!TTS.noVoiceToastShown) { TTS.noVoiceToastShown = true; toast('한국어 읽기 목소리가 없어요 — 기기 설정에서 한국어 음성을 설치해 주세요'); }
      ttsTimerRun(text.length, gen, advance);
      return;
    }
    var u = new window.SpeechSynthesisUtterance(text);
    try { u.lang = 'ko-KR'; u.voice = voice; u.rate = TTS.rate; u.pitch = 1; u.volume = 1; }
    catch (e) { try { u.lang = 'ko-KR'; u.rate = TTS.rate; } catch (e2) {} }
    u.onend = advance;
    u.onerror = function (ev) {
      if (gen !== TTS.gen || TTS.state !== 'playing') return;
      var er = ev && ev.error;
      if (er === 'canceled' || er === 'interrupted') return;      // 우리가 취소한 것 — 무시
      ttsTimerRun(text.length, gen, advance);                      // 엔진 오류 — 화면 흐름만이라도 이어 간다
    };
    TTS.utt = u;
    setTimeout(function () { if (gen === TTS.gen && TTS.state === 'playing') { try { window.speechSynthesis.speak(u); } catch (e) { ttsTimerRun(text.length, gen, advance); } } }, 30);
  }
  // 목소리 없는 환경 — 글 길이와 배속으로 어림한 시간만큼 머문 뒤 다음 절로
  function ttsTimerRun(len, gen, advance) {
    ttsClearTimer();
    var ms = Math.round(Math.max(700, Math.min(7000, (len || 10) * 120 / TTS.rate)));
    TTS.timerEnd = Date.now() + ms;
    TTS.timer = setTimeout(function () { TTS.timer = null; if (gen === TTS.gen && TTS.state === 'playing') advance(); }, ms);
  }
  function ttsAdvance() {
    var arr = chapterArr(B.book, B.ch) || [];
    var next = TTS.verse + 1;
    if (next <= arr.length) { ttsSpeakAt(next); return; }
    if (TTS.auto) {
      var nx = neighborChapter(1);
      if (nx) { ttsGoto(nx.b, nx.c, 1); return; }
      toast('마지막 장까지 다 읽었습니다');
    } else {
      toast((bookOf(B.book) ? bookOf(B.book).ko : B.book) + ' ' + B.ch + '장을 다 읽었습니다');
    }
    ttsStop(true);
  }
  // 자동 다음 장 — 듣기를 끄지 않고 장을 옮겨 이어 읽는다
  function ttsGoto(book, ch, verse) {
    if (!bookOf(book)) return;
    var cc = chapterCount(book);
    ch = Math.max(1, Math.min(cc || 1, ch || 1));
    verse = Math.max(1, +verse || 1);
    TTS._nav = true;
    // v9: AI 음성 듣기 중이고 새 장 음원을 지금 바로 알 수 있으면 —
    //     <audio> 를 비우지 않고 같은 요소의 src 만 바꿔 이 자리에서 곧바로 play() 한다.
    //     (백그라운드에서도 오디오 포커스·잠금 화면 알림이 끊기지 않아 다음 장이 이어 읽힌다)
    var ne = (TTS.active && TTS.mode === 'ai') ? streamEntrySync(book, ch) : null;
    if (!ne) {
      try { wakeRelease(); } catch (e) {}                      // v5: 장을 옮기는 동안은 화면 깨움을 놓고, 새 장에서 다시 잡는다
      try { streamStopAudio(); } catch (e) {}                  // v7: 재생 중이던 AI 음성을 멈추고 새 장에서 다시 시작
    }
    if (ACT.open) hideAct();
    B.book = book; B.ch = ch;
    PLSset('bib.book', book); PLSset('bib.ch', ch);
    if (B.q.trim()) { var qi = $('#bibQ'); if (qi) qi.value = ''; B.q = ''; var qx = $('#bibQX'); if (qx) qx.hidden = true; }
    recordHist(book, ch);
    var switched = false;
    if (ne) {
      TTS.book = book; TTS.ch = ch; TTS.verse = verse;
      switched = streamSwitch(ne, verse);                      // v9: 소리가 먼저 — 화면은 뒤따라
    }
    renderBar();
    if (document.visibilityState === 'visible') {
      $('#bibVerses').innerHTML = '<div class="skel" style="height:46px"></div><div class="skel" style="height:46px"></div>';
    }
    loadBook(book).then(function () {
      TTS._nav = false;
      if (switched) {                                          // v9: 소리는 이미 다음 장 — 화면은 보일 때만 그린다
        if (document.visibilityState === 'visible') { renderAll(); window.scrollTo(0, 0); ttsPaintNow(); }
        else TTS._pendingRender = true;
        return;
      }
      renderAll();
      if (document.visibilityState === 'visible') window.scrollTo(0, 0);
      if (TTS.active) ttsStart(verse);                         // v7: 다음 장도 엔진(스트리밍/기기 음성)을 골라 이어 읽는다
    }).catch(function () { TTS._nav = false; if (!switched && TTS.active) ttsStop(true); });
  }
  function ttsStart(verse) {
    if (!chapterArr(B.book, B.ch)) {
      TTS.active = true; TTS.state = 'idle'; ttsPaintBar();
      loadBook(B.book).then(function () { renderAll(); if (TTS.active) ttsStart(verse); }).catch(function () { ttsStop(true); });
      return;
    }
    if (B.q.trim()) {                                         // 원어사전 검색 중이면 본문으로 돌아와 읽는다
      B.q = ''; var qi = $('#bibQ'); if (qi) qi.value = ''; var qx = $('#bibQX'); if (qx) qx.hidden = true;
      renderSearchUI();
    }
    TTS.active = true; TTS.state = 'playing';
    TTS.book = B.book; TTS.ch = B.ch; TTS.verse = Math.max(1, +verse || 1);
    TTS.mode = '';
    ttsPaintBar();
    listeningSync();                                          // v5: 첫 절 목소리를 기다리는 동안에도 화면을 깨워 둔다
    var v0 = TTS.verse;
    streamResolve(B.book, B.ch, function (entry) {            // v7/v8: 개역개정 + 온라인이면 AI 음성 스트리밍(신약 audio/ · 구약 Releases), 아니면 기기 음성
      if (!TTS.active || TTS.state !== 'playing' || TTS.book !== B.book || TTS.ch !== B.ch) return;
      if (entry) streamStart(entry, v0); else deviceStart(v0);
    });
  }
  function ttsPause() {
    if (!TTS.active || TTS.state !== 'playing') return;
    if (TTS.mode === 'ai') {
      if (NATIVE) {                                            // v11: 앱은 네이티브 플레이어를 잠시 멈춘다
        try { NATIVE.pause(); } catch (e) {}
        TTS.state = 'paused'; ttsPaintBar(); listeningSync();
        return;
      }
      streamRetryClear(); streamSwitching(false);              // v9: 예약된 재시도·전환 표시 정리
      try { if (STREAM.audio) STREAM.audio.pause(); } catch (e) {}
      TTS.state = 'paused'; ttsPaintBar();
      listeningSync();                                          // v7: AI 음성 일시정지 — 화면 깨움 해제
      return;
    }
    TTS.gen++; ttsClearTimer(); ttsCancelSpeech();
    TTS.state = 'paused'; ttsPaintBar();
    listeningSync();                                            // v5: 일시정지 — 화면 깨움 해제
  }
  function ttsResume() {
    if (!TTS.active || TTS.state === 'playing') return;
    if (TTS.mode === 'ai') {
      if (NATIVE) {                                            // v11: 앱은 네이티브 플레이어를 이어서 재생한다
        TTS.state = 'playing'; ttsPaintBar(); listeningSync();
        var nst = NATIVE.getState() || {};
        if (nst.hasMedia && nst.state !== 'idle' && nst.state !== 'ended') { try { NATIVE.resume(); } catch (e) {} }
        else if (STREAM.entry) nativeStreamStart(STREAM.entry, TTS.verse);
        else { TTS.gen++; ttsStart(TTS.verse); }
        return;
      }
      TTS.state = 'playing'; ttsPaintBar(); listeningSync();
      var a = STREAM.audio;
      if (!a || !a.getAttribute('data-src')) {
        if (a && STREAM.entry) { streamStart(STREAM.entry, TTS.verse); } else { TTS.gen++; ttsStart(TTS.verse); }
        return;
      }
      streamPlay(a);
      return;
    }
    if (TTS.mode === 'device') {
      TTS.state = 'playing'; ttsPaintBar();
      ttsSpeakAt(TTS.verse);
      return;
    }
    TTS.gen++; ttsStart(TTS.verse);                             // 아직 엔진을 고르던 중이었으면 다시
  }
  function ttsTogglePlay() { if (!TTS.active) return; if (TTS.state === 'playing') ttsPause(); else ttsResume(); }
  function ttsStop(silent) {
    TTS.gen++; ttsClearTimer(); ttsCancelSpeech();
    streamStopAudio();
    TTS.active = false; TTS.state = 'idle'; TTS.spanKey = ''; TTS.mode = '';
    ttsPaintNow(); ttsPaintBar();
    listeningSync();                                            // v5: 정지·✕ 닫기 — 화면 깨움 해제·잠금 화면 정리
    if (!silent) toast('듣기를 멈췄습니다');
  }
  function ttsToggle() {
    if (TTS.active) { ttsStop(); return; }
    if (ACT.open && ACT.code === B.book && ACT.ch === B.ch) {   // 절을 골라 둔 상태면 그 절부터
      var sv = ACT.v;
      afterCloseAct(function () { if (TTS.active) ttsStop(true); ttsStart(sv); });
      return;
    }
    ttsStart(1);
  }
  function ttsStep(d) {
    if (!TTS.active) return;
    if (TTS.mode === 'ai') { streamStepVerse(d); return; }     // v7: AI 음성은 절 시작 시각으로 이동
    if (TTS.mode !== 'device') return;
    var arr = chapterArr(TTS.book, TTS.ch) || [];
    var nv = TTS.verse + d;
    if (nv < 1) {
      var pv = neighborChapter(-1);
      if (pv) ttsGoto(pv.b, pv.c, verseCount(pv.b, pv.c) || 1); else toast('첫 절입니다');
      return;
    }
    if (nv > arr.length) {
      var nx = neighborChapter(1);
      if (nx) ttsGoto(nx.b, nx.c, 1); else toast('마지막 절입니다');
      return;
    }
    TTS.state = 'playing';
    ttsSpeakAt(nv);
  }
  function ttsSetRate(r, quiet) {
    r = Math.round(Math.max(TTS_MIN, Math.min(TTS_MAX, +r || 1)) * 10) / 10;
    if (r === TTS.rate) { ttsPaintBar(); return; }
    TTS.rate = r; PLSset('tts.rate', r); ttsPaintBar();
    if (TTS.mode === 'ai') {                                    // v7: AI 음성은 playbackRate를 바로 바꾼다
      streamApplyRate();
      msessPosition();
    } else if (TTS.active && TTS.state === 'playing') {
      ttsSpeakAt(TTS.verse);                                    // 기기 음성은 지금 절부터 새 속도로 바로
    }
    if (!quiet) toast('배속 ' + r.toFixed(1) + 'x');
  }
  function ttsStepRate(d) { ttsSetRate(TTS.rate + d); }
  function ttsCycleRate() {
    var next = TTS_RATES[0];
    for (var i = 0; i < TTS_RATES.length; i++) { if (TTS_RATES[i] > TTS.rate + 0.001) { next = TTS_RATES[i]; break; } }
    ttsSetRate(next);
  }
  function ttsSetAuto(on) {
    TTS.auto = !!on; PLSset('tts.auto', TTS.auto);
    toast(TTS.auto ? '자동 다음 장 켜짐' : '자동 다음 장 꺼짐');
  }
  function ttsCleanup() {
    TTS.gen++; ttsClearTimer(); ttsCancelSpeech();
    try { streamStopAudio(); } catch (e) {}                    // v7: AI 음성 스트리밍 정리
    try { wakeRelease(); } catch (e) {}                         // v5: pagehide·beforeunload — 화면 깨움·무음 오디오 정리
    try { silentStop(); } catch (e) {}
    try { if (msessSupported()) navigator.mediaSession.playbackState = 'none'; } catch (e) {}
  }
  // 다른 장·책으로 옮겨 가면 듣기를 안전하게 멈춘다(자동 다음 장 이동 TTS._nav는 except)
  function ttsOnLocationChange(book, ch) {
    if (!TTS.active || TTS._nav) return;
    if (book === B.book && ch === B.ch) return;
    ttsStop(true);
    toast('이동해서 듣기를 멈췄습니다');
  }
  function ttsBind() {
    var tb = $('#ttsBtn'); if (tb) tb.onclick = ttsToggle;
    var tx = $('#ttsClose'); if (tx) tx.onclick = function () { ttsStop(); };
    var tp = $('#ttsPlay'); if (tp) tp.onclick = ttsTogglePlay;
    var ts = $('#ttsStop'); if (ts) ts.onclick = function () { ttsStop(); };
    var tvp = $('#ttsPrev'); if (tvp) tvp.onclick = function () { ttsStep(-1); };
    var tvn = $('#ttsNext'); if (tvn) tvn.onclick = function () { ttsStep(1); };
    var tsl = $('#ttsSlower'); if (tsl) tsl.onclick = function () { ttsStepRate(-0.1); };
    var tsf = $('#ttsFaster'); if (tsf) tsf.onclick = function () { ttsStepRate(0.1); };
    var trt = $('#ttsRate'); if (trt) trt.onclick = ttsCycleRate;
    var tau = $('#ttsAuto'); if (tau) tau.onchange = function () { ttsSetAuto(this.checked); };
    if (NATIVE) { try { NATIVE.on(nativeEvent); } catch (e) {} }   // v11: 앱 네이티브 플레이어 이벤트 연결
    var att = $('#actTts'); if (att) att.onclick = function () {
      if (!ACT.open) return;
      var sv = ACT.v;
      afterCloseAct(function () { if (TTS.active) ttsStop(true); ttsStart(sv); });
    };
    var pr = $('#ttsProg'); if (pr) pr.onclick = function (ev) {      // v7: AI 음성 진행 막대 — 눌러서 그 위치로
      if (TTS.mode !== 'ai') return;
      var rc = pr.getBoundingClientRect(); if (!rc.width) return;
      var ratio = Math.max(0, Math.min(1, ((ev.clientX || 0) - rc.left) / rc.width));
      var a = STREAM.audio;
      var d = (a && isFinite(a.duration) && a.duration > 0) ? a.duration : ((STREAM.entry && STREAM.entry.dur) || 0);
      if (d > 0) streamSeek(ratio * d);
    };
    try {
      window.addEventListener('pagehide', function (ev) {        // v10: BFCache·백그라운드 전환(persisted)에서는 오디오를 지우지 않는다
        if (ev && ev.persisted) { STREAM.pagehideSkipped = (STREAM.pagehideSkipped || 0) + 1; return; }
        ttsCleanup();
      });
      window.addEventListener('beforeunload', ttsCleanup);
    } catch (e) {}
    try { document.addEventListener('visibilitychange', wakeOnVisible); } catch (e) {}   // v5: 화면으로 돌아오면 다시 깨워 둔다
    try { window.addEventListener('online', function () { streamPreload(); streamOnlineResume(); }); } catch (e) {}
    try { document.addEventListener('visibilitychange', onVisibleRefresh); } catch (e) {} // v9: 복귀 시 밀린 본문 그리기·잠금 화면 표시 갱신
    try { setTimeout(function () { streamPreload(); }, 700); } catch (e) {}        // v7/v8: 신약·구약 매니페스트를 미리 받아 둔다
    ttsPaintBar();
  }
  // v9: 화면으로 돌아오면 — 가려진 동안 미뤄 둔 본문 그리기 · 잠금 화면 표시 · 다음 장 미리 받기를 맞춘다
  // v10: 소리 상태(muted·volume)를 보장하고, '재생 중'인데 실제로 멈춰 있으면 다시 재생을 건다
  function onVisibleRefresh() {
    if (document.visibilityState !== 'visible') return;
    streamPreload();
    if (TTS._pendingRender && TTS.active) {
      TTS._pendingRender = false;
      try { renderAll(); ttsPaintNow(); window.scrollTo(0, 0); } catch (e) {}
    }
    if (TTS.active && TTS.mode === 'ai') {
      streamEnsureSound();
      try { msessMeta(); msessPosition(); } catch (e) {}
      if (TTS.state === 'playing') { try { msessState(true); } catch (e) {} streamResumeIfStuck('visible'); }
    }
    if (TTS.active && TTS.state === 'playing') { try { streamPreloadNext(); } catch (e) {} }
  }
  // v9: 통신이 돌아오면 — 재시도 대기 중이 아니면서 멈춰 있는 AI 음성을 다시 재생해 본다 (v10: 소리 상태도 보장)
  function streamOnlineResume() {
    if (!TTS.active || TTS.mode !== 'ai' || TTS.state !== 'playing') return;
    streamEnsureSound();
    streamResumeIfStuck('online');
  }

  // ══════════ 이벤트 연결 ══════════
  function applyBibFont() {
    var el = $('#bibVerses');
    if (el) el.style.setProperty('--bib-fs', B.fontSize + 'px');
  }
  function bind() {
    applyBibFont();
    $('#bibFontDown').onclick = function () {
      B.fontSize = Math.max(12, B.fontSize - 1);
      PLSset('bib.font', B.fontSize);
      applyBibFont();
      toast('글자 크기 ' + B.fontSize + 'px');
    };
    $('#bibFontUp').onclick = function () {
      B.fontSize = Math.min(26, B.fontSize + 1);
      PLSset('bib.font', B.fontSize);
      applyBibFont();
      toast('글자 크기 ' + B.fontSize + 'px');
    };
    $('#bibPick').onclick = tocOpen;
    $('#bibPrevCh').onclick = function () { gotoChapter(B.ch - 1); };
    $('#bibNextCh').onclick = function () { gotoChapter(B.ch + 1); };
    // 이전/다음 장 바 (v31)
    var navP = $('#bibNavPrev'), navN = $('#bibNavNext');
    if (navP) navP.onclick = function () { if (this.__t) navChapter(-1); };
    if (navN) navN.onclick = function () { if (this.__t) navChapter(1); };
    bindSwipe();
    // 역본 배지 → 역본 선택 메뉴 (v21: 개역개정·표준새번역·현대어성경·개역한글)
    $('#bibVerBtn').onclick = function () {
      if ($('#bibVerMenu').hidden) openVerMenu(); else closeVerMenu();
    };
    $$('#bibVerMenu .vopt').forEach(function (b) {
      b.onclick = function () { chooseVer(b.dataset.v); };
    });
    $('#bibVerMenuClose').onclick = function () { closeVerMenu(); };
    $('#bibBmBtn').onclick = function () {
      var p = $('#bibBmPanel');
      p.hidden = !p.hidden;
      if (!p.hidden) renderBmPanel();
    };
    $('#bibQ').oninput = function () {
      B.q = this.value;
      $('#bibQX').hidden = !this.value;
      renderSearchUI();
    };
    $('#bibQX').onclick = function () { $('#bibQ').value = ''; B.q = ''; this.hidden = true; renderSearchUI(); };

    // 목차 검색
    $('#btClose').onclick = tocClose;
    $('#btQ').oninput = function () {
      T.filter = this.value;
      $('#btQX').hidden = !this.value;
      renderTocBooks();
    };
    $('#btQ').onkeydown = function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        var l = tocFiltered();
        if (l.length === 1) tocPickBook(l[0].id);
        else if (l.length > 1) { this.blur(); }
      }
    };
    $('#btQX').onclick = function () {
      T.filter = ''; $('#btQ').value = ''; this.hidden = true; renderTocBooks();
    };
    $('#btKb').onclick = function () { $('#btQ').focus(); };
    $$('#btKeys button').forEach(function (b) {
      b.onclick = function () {
        var k = b.dataset.k;
        if (k === 'back') T.filter = T.filter.slice(0, -1);
        else T.filter += k;
        var inp = $('#btQ'); inp.value = T.filter;
        $('#btQX').hidden = !T.filter;
        renderTocBooks();
      };
    });

    // 절 시트
    $('#vsClose').onclick = function () { navCloseLayer('vsheet'); };
    $('#vsPrev').onclick = function () { stepVerse(-1); };
    $('#vsNext').onclick = function () { stepVerse(1); };
    $('#vsSearch').onclick = focusSearchFromOverlay;
    $('#vsBm').onclick = function () { toggleBm(VS.code, VS.ch, VS.v); };
    $('#vsBmBtn').onclick = function () { toggleBm(VS.code, VS.ch, VS.v); };
    $('#vsCopy').onclick = function () { copyText(verseCopyText()); };
    $('#vsDictBtn').onclick = function () {
      var w = VS.all[VS.sel]; var sid = w && w[2];
      if (!sid) { toast('이 단어는 사전 항목이 없습니다'); return; }
      openDetail(sid);
    };

    // 하단 액션 시트 (v20 · 다중 선택) — 선택한 절 전체에 적용
    $('#bibActBack').onclick = function () { closeAct(); };
    $('#actCancel').onclick = function () { closeAct(); };
    $$('#actHl .hldot').forEach(function (bt) {
      bt.onclick = function () { if (ACT.code) setHighlightNums(ACT.code, ACT.ch, actNums(), bt.dataset.c || ''); };
    });
    $('#actBm').onclick = function () { if (ACT.open) toggleBmSelection(); };
    $('#actCopy').onclick = function () { if (ACT.open) copyText(verseCopyPlainText(ACT.code, ACT.ch, ACT.v, actNums())); };
    $('#actNote').onclick = openNoteDialog;
    $('#actCmp').onclick = openCmp;
    $('#actStrong').onclick = function () { if (ACT.open) openVerse(ACT.code, ACT.ch, ACT.v); };
    // 시트 바깥(빈 곳)을 누르면 선택을 접는다 — 절을 누를 때는 토글이 이어지도록 그대로 둔다
    var ACT_KEEP = '#bibAct,#bibVerses,#bibCmp,#bibNote,#bibSheet,#bibDetail,#bibOcc,#bibToc,#bibTools,#bibToolsBack,' +
                   '#bibVerMenu,#bibSearchPanel,#bibBmPanel,#bibChNav,.bib-bar,.bib-meta,.bib-search,.bib-hint,.plaque,.gate,.toc-back,.toast,.overlay,.act-sheet';
    document.addEventListener('click', function (e) {
      if (!ACT.open) return;
      // 카드 탭이 자기 자신을 다시 그려도(innerHTML 교체) 판별이 틀리지 않도록 클릭 경로(composedPath)로 본다
      var path = (e.composedPath && e.composedPath()) || [];
      if (path.length) {
        for (var i = 0; i < path.length; i++) {
          var n = path[i];
          if (n && n.matches && n.matches(ACT_KEEP)) return;
        }
        closeAct(); return;
      }
      var t = e.target;
      if (!t || !t.closest) return;
      try { if (t.closest(ACT_KEEP)) return; } catch (e2) {}
      closeAct();
    });

    // 노트 팝업
    $('#noteSave').onclick = function () { saveNote(false); };
    $('#noteDel').onclick = function () { saveNote(true); };
    $('#noteCancel').onclick = function () { navCloseLayer('vnote'); };
    $('#bibNote').onclick = function (e) { if (e.target === this) navCloseLayer('vnote'); };

    // 역본비교 시트 (v21 — 절 이동 바·모두복사)
    $('#cmpClose').onclick = function () { navCloseLayer('vcmp'); };
    $('#cmpPrev').onclick = function () { cmpStep(-1); };
    $('#cmpNext').onclick = function () { cmpStep(1); };
    $('#cmpCopy').onclick = function () { copyText(cmpCopyText()); };
    $('#bibCmp').onclick = function (e) { if (e.target === this) navCloseLayer('vcmp'); };

    // 사전 상세
    $('#sdClose').onclick = function () { navCloseLayer('sdetail'); };
    $('#sdSearch').onclick = focusSearchFromOverlay;

    // 🎧 듣기 (v4) — 상단 🎧 버튼 · 미니 재생 바 · 절 메뉴의 [여기서 듣기]
    ttsBind();
    var occC = $('#occClose'); if (occC) occC.onclick = function () { navCloseLayer('socc'); };
    var occS = $('#occSearch'); if (occS) occS.onclick = focusSearchFromOverlay;
    // 본문·관련구절 속 구절 참조(.vref) 클릭 → 그 장·절로 이동
    document.addEventListener('click', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('.vref') : null;
      if (!el) return;
      e.preventDefault();
      var b = el.getAttribute('data-b'), c = +el.getAttribute('data-c'), v = +el.getAttribute('data-v');
      if (b && c && v) gotoRef(b, c, v);
    });
  }

  // ── 좌우 스와이프로 이전/다음 장 (v31) ──
  //   세로 스크롤·시트/모달 열림·글자 선택은 무시한다.
  //   dx > 70px && |dx| > |dy| * 1.8, 40ms < 걸린 시간 < 900ms, 손가락 하나만.
  function swipeBlocked() {
    var ids = ['bibAct', 'bibNote', 'bibCmp', 'bibSheet', 'bibDetail', 'bibToc', 'bibVerMenu', 'bibTools', 'reader', 'tocBack'];
    for (var i = 0; i < ids.length; i++) {
      var el = document.getElementById(ids[i]);
      if (el && !el.hidden) return true;
    }
    return false;
  }
  function bindSwipe() {
    var pane = document.getElementById('pane-bible');
    if (!pane) return;
    var SW = { x: 0, y: 0, t: 0, on: false };
    pane.addEventListener('touchstart', function (e) {
      SW.on = false;
      if (!e.touches || e.touches.length !== 1) return;
      if (swipeBlocked()) return;
      if (pane.hidden) return;
      var t = e.touches[0];
      SW.x = t.clientX; SW.y = t.clientY; SW.t = Date.now(); SW.on = true;
    }, { passive: true });
    pane.addEventListener('touchend', function (e) {
      if (!SW.on) return;
      SW.on = false;
      if (!e.changedTouches || e.changedTouches.length !== 1) return;
      if (swipeBlocked()) return;
      var dt = Date.now() - SW.t;
      if (dt < 40 || dt > 900) return;
      var t = e.changedTouches[0];
      var dx = t.clientX - SW.x, dy = t.clientY - SW.y;
      if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.8) return;
      // 스와이프 직후 같은 자리의 절 클릭(액션 시트)이 열리지 않게 잠깐 막는다
      SW.suppressUntil = Date.now() + 450;
      navChapter(dx < 0 ? 1 : -1);
    }, { passive: true });
    pane.addEventListener('touchcancel', function () { SW.on = false; }, { passive: true });
    pane.addEventListener('click', function (e) {
      if (SW.suppressUntil && Date.now() < SW.suppressUntil) {
        e.preventDefault(); e.stopPropagation();
      }
    }, true);
  }

  // 자동 저장이 역본 하나를 마칠 때마다 알려 온다(mybible:version) → 아직 안 불러온 역본이면 바로 불러와 화면을 갱신한다
  try {
    window.addEventListener('mybible:version', function (ev) {
      var k = ev && ev.detail && ev.detail.key;
      if (!k || k === 'krv' || !B.vs[k]) return;
      if (B.vs[k].state === 'ok') { if (effVer() === k) renderAll(); return; }
      tryVer(k).then(function () {
        if (effVer() === k) renderAll(); else renderVerBar();
      });
    });
  } catch (e) {}

  S.Bible = {
    open: open,
    openVerse: openVerse,
    openAct: openAct,
    openCompare: openCmp,
    closeAct: closeAct,
    openToc: tocOpen,
    openDetail: openDetail,
    search: function (q) { if (q != null) { $('#bibQ').value = q; B.q = q; $('#bibQX').hidden = !q; } renderSearchUI(); },
    goto: function (book, ch, v) { tocJumpBook(book, ch, v); },
    gotoVerse: function (book, ch, v) { tocJumpBook(book, ch, v); },
    navChapter: navChapter,
    load: function (code) { return loadBook(code); },
    verseText: function (code, ch, v) { var t = verseTextFor(code, ch, v); return (t && t.text != null) ? String(t.text) : ''; },
    history: function () { return B.hist.slice(); },
    openNoteFor: function (book, ch, v) {
      if (!bookOf(book)) return;
      ttsOnLocationChange(book, ch);
      if (book !== B.book || ch !== B.ch) pushChapLayer(B.book, B.ch);
      B.book = book; B.ch = ch; PLSset('bib.book', book); PLSset('bib.ch', ch);
      renderBar();
      loadBook(book).then(function () {
        renderAll();
        openActNew(book, ch, v);
        openNoteDialog();
      }).catch(function () {});
    },
    _forceCloseToc: function () { forceClose('biptoc'); },
    _forceCloseAct: function () { forceClose('vact'); },
    _forceCloseNote: function () { forceClose('vnote'); },
    _forceCloseCmp: function () { forceClose('vcmp'); },
    _forceCloseSheet: function () { forceClose('vsheet'); },
    _forceCloseDetail: function () { forceClose('sdetail'); },
    _forceCloseOcc: function () { hideOcc(); },
    _forceCloseVer: function () { hideVerMenu(); },
    _actNums: actNums,
    _restoreChapter: function (b, c) {
      if (ACT.open) hideAct();
      if (!bookOf(b)) return;
      applyLocation(b, c);
    },
    setVer: function (v) { chooseVer(v); },
    tts: {
      toggle: ttsToggle, start: function (v) { ttsStart(v || 1); }, stop: function () { ttsStop(true); },
      play: ttsTogglePlay, pause: ttsPause, resume: ttsResume, step: ttsStep,
      setRate: function (r) { ttsSetRate(r, true); }, stepRate: ttsStepRate, cycleRate: ttsCycleRate, setAuto: ttsSetAuto,
      wake: listeningState,
      state: function () {
        var a = STREAM.audio;
        return { active: TTS.active, state: TTS.state, mode: TTS.mode, book: TTS.book, ch: TTS.ch, verse: TTS.verse, rate: TTS.rate, auto: TTS.auto,
          supported: ttsSupported(), voice: (ttsPickVoice() || {}).name || null, voices: ttsVoices().length,
          source: TTS.mode === 'ai' ? 'AI 음성' : (TTS.mode === 'device' ? '기기 음성' : ''),
          stream: { manifest: !!(STREAM.manifest && STREAM.manifest.books), manifestErr: STREAM.manifestErr || '',
            otManifest: !!(STREAM.otManifest && STREAM.otManifest.books), otManifestErr: STREAM.otManifestErr || '',
            testament: STREAM.entry && STREAM.entry.testament ? STREAM.entry.testament : '',
            src: a ? (a.getAttribute('data-src') || '') : '', readyState: a ? a.readyState : 0,
            duration: a && isFinite(a.duration) ? a.duration : 0, currentTime: a ? a.currentTime : 0,
            paused: a ? a.paused : true, playbackRate: a ? a.playbackRate : 0, ended: a ? a.ended : false,
            err: a && a.error ? a.error.code : 0, entryDur: STREAM.entry ? STREAM.entry.dur : 0,
            retries: STREAM.retries, retryPending: !!STREAM.retryTimer, switching: !!STREAM.switching,
            lastTime: STREAM.lastTime, preUrl: STREAM.preUrl || '',
            pagehideSkipped: STREAM.pagehideSkipped || 0, stalledCount: STREAM.stalledCount || 0,
            resumeCount: STREAM.resumeCount || 0, unmuteCount: STREAM.unmuteCount || 0,
            muted: a ? !!a.muted : false, volume: a ? a.volume : 0, preservesPitch: a ? !!a.preservesPitch : null } };
      }
    },
    Start: {
      get: startPref, setMode: setStartMode, pinHere: pinStartHere, describe: describeStart,
      apply: function () { return applyStartPref(); }
    },
    state: function () {
      return { book: B.book, ch: B.ch, ver: effVer(), verWant: B.ver, gkj: B.vs.gkj.state, rnksv: B.vs.rnksv.state, modern: B.vs.modern.state, klb: B.vs.klb.state, kb: B.vs.kb.state,
        offline: isOfflineRead(), offlinePack: !!(S.Offline && S.Offline.isAvailable && S.Offline.isAvailable()),
        vmenu: !$('#bibVerMenu').hidden, strong: !!B.strong, morph: !!B.morph,
        q: B.q, act: !$('#bibAct').hidden, actV: ACT.v, actSel: ACT.open ? actNums() : [], actTitle: $('#actTitle') ? $('#actTitle').textContent : '',
        cmp: !$('#bibCmp').hidden, cmpV: CMP.v, noteDlg: !$('#bibNote').hidden,
        hl: Object.keys(B.hl).length, notes: Object.keys(B.notes).length,
        sheet: !$('#bibSheet').hidden, vs: VS.v, sel: VS.sel, detail: !$('#bibDetail').hidden, sd: SD.id,
        toc: !$('#bibToc').hidden, bm: Object.keys(B.bm).length,
        occ: !$('#bibOcc').hidden, occId: OCC.id, occN: OCC.list.length, sv: !!B.sv,
        ttsActive: TTS.active, ttsState: TTS.state, ttsVerse: TTS.verse, ttsRate: TTS.rate, ttsAuto: TTS.auto,
        wakeHeld: !!WAKE.held, wakeSupported: wakeSupported(),
        startMode: startPref().mode };
    },
    _LS: B
  };

  function tocJumpBook(book, ch, v) {
    if (!bookOf(book)) return;
    ch = ch || 1;
    var cc = chapterCount(book);
    ch = Math.max(1, Math.min(cc || 1, ch));
    var same = (book === B.book && ch === B.ch);
    var run = function () {
      ttsOnLocationChange(book, ch);
      B.book = book; B.ch = ch; PLSset('bib.book', book); PLSset('bib.ch', ch);
      renderBar();
      loadBook(book).then(function () { renderAll(); if (v) { flashVerse(v); openActNew(book, B.ch, v); } });
    };
    if (same) { run(); return; }
    var go = function () { if (ACT.open) hideAct(); pushChapLayer(B.book, B.ch); run(); };
    if (ACT.open) afterCloseAct(go); else go();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
  else bind();
})();
