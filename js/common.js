/* =========================================================
   공통 모듈 — TV / 진행폰 / 참가자폰이 모두 사용
   Firebase 연결 · 서버 시간 맞추기 · 문제 도우미 · 주관식 묶기
   · 효과음 · 화면 꺼짐 방지 · 꽃가루 연출
   ========================================================= */
(function () {
  'use strict';
  const GB = (window.GB = {});
  const QUIZ = window.QUIZ || { settings: {}, questions: [] };
  const S = (GB.S = Object.assign({
    timeOX: 10, timeText: 30, timeNumber: 30, readySeconds: 3,
    showNamesAtOrBelow: 3, revivalMaxAlive: 5, lobbyShowNames: false,
    prizeText: '', hostPin: '', sounds: {}, cheers: [], phoneOnly: true, autoMode: false, autoTiming: {}, testMode: false, cheerText: true
  }, QUIZ.settings || {}));
  GB.QUIZ = QUIZ;
  GB.GRACE = 1500; // 마감 직전 전송된 답을 인정하는 여유(ms)

  /* ---------- DOM 유틸 ---------- */
  GB.$ = (sel, root) => (root || document).querySelector(sel);
  GB.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  GB.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- Firebase ---------- */
  const cfg = window.FIREBASE_CONFIG || {};
  if (!cfg.databaseURL || /YOUR_/.test(cfg.databaseURL)) {
    document.body.innerHTML = '<div class="config-error"><h2>Firebase 설정이 필요해요</h2>' +
      '<p>js/firebase-config.js 에 주류마블과 같은 firebaseConfig를 넣어 주세요.</p></div>';
    throw new Error('FIREBASE_CONFIG가 비어 있음');
  }
  if (!firebase.apps.length) firebase.initializeApp(cfg);
  const db = (GB.db = firebase.database());
  const ROOT = window.GB_ROOT || 'goldenbell';
  GB.ref = (p) => db.ref(p ? ROOT + '/' + p : ROOT);
  GB.TS = firebase.database.ServerValue.TIMESTAMP;

  // 모든 기기가 같은 시계를 쓰도록 서버 시간 차이를 보정
  // Firebase가 접속할 때 한 번 계산하는 값(.info/serverTimeOffset)은 폰·PC에 따라 몇 초씩 틀릴 수 있어서
  // 서버 시간을 직접 찍어 보고 왕복 시간이 가장 짧았던 측정값으로 다시 맞춤 (처음 3번 + 1분마다)
  let offset = 0, calOffset = null;
  db.ref('.info/serverTimeOffset').on('value', (s) => { offset = s.val() || 0; });
  GB.now = () => Date.now() + (calOffset != null ? calOffset : offset);
  const clockRef = GB.ref('clock/' + Math.random().toString(36).slice(2, 10));
  const samples = []; // { off, rtt }
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
  async function clockSample() {
    try {
      const t0 = Date.now();
      await withTimeout(clockRef.set(GB.TS), 5000);
      const t1 = Date.now();
      const snap = await withTimeout(clockRef.get(), 5000);
      const st = snap.val();
      clockRef.remove().catch(() => {});
      if (typeof st !== 'number' || t1 - t0 > 4000) return;
      samples.push({ off: st - (t0 + t1) / 2, rtt: t1 - t0 });
      if (samples.length > 6) samples.shift();
      calOffset = samples.reduce((a, b) => (b.rtt < a.rtt ? b : a)).off;
      GB.clockInfo = { calOffset, fbOffset: offset, rtt: Math.min(...samples.map((x) => x.rtt)) };
    } catch (e) { /* 오프라인 등: Firebase 값 그대로 사용 */ }
  }
  async function calibrate(n) { for (let i = 0; i < n; i++) { await clockSample(); await new Promise((r) => setTimeout(r, 400)); } }
  try { clockRef.onDisconnect().remove(); } catch (e) {}
  calibrate(3); setInterval(() => calibrate(1), 60000);

  // 연결 상태 표시 (끊기면 화면 위에 띠가 뜸)
  let everConnected = false;
  db.ref('.info/connected').on('value', (s) => {
    const on = !!s.val();
    if (on && everConnected) calibrate(2); // 다시 연결되면 시계 다시 맞춤
    if (on) everConnected = true;
    document.documentElement.classList.toggle('offline', !on && everConnected);
  });

  // 닉네임 → DB 키 (같은 닉네임 = 같은 사람으로 복구)
  GB.keyOf = (name) => { try { return encodeURIComponent(String(name).trim()).replace(/\./g, '%2E'); } catch (e) { return encodeURIComponent(String(name).replace(/[\ud800-\udfff]/g, '').trim()).replace(/\./g, '%2E'); } };
  GB.playerKey = (name) => GB.keyOf(String(name).trim().replace(/\s+/g, '').toLowerCase());
  GB.unkey = (k) => { try { return decodeURIComponent(k); } catch (e) { return k; } };

  /* ---------- 문제 도우미 ---------- */
  const QS = (GB.questions = QUIZ.questions || []);
  GB.qById = (id) => QS.find((q) => q.id === id) || null;
  // 문제 종류: drink 주류 상식(cat 없음) · gen 일반 상식(cat: 'gen') · mix 섞기 — game.setup.cat
  GB.CATS = { drink: '🥃 주류 상식', gen: '📚 일반 상식', mix: '🔀 섞기' };
  GB.cat = 'drink';
  const inCat = (q, c) => c === 'mix' || (c === 'gen' ? q.cat === 'gen' : q.cat !== 'gen');
  const byRound = (r) => QS.filter((q) => q.round === r);
  const catGet = (name, fn) => Object.defineProperty(GB, name, { get: fn, configurable: true });
  catGet('bankOX', () => byRound('ox').filter((q) => inCat(q, GB.cat)));
  catGet('bankText', () => byRound('text').filter((q) => inCat(q, GB.cat)));
  catGet('finalQ', () => byRound('final').find((q) => inCat(q, GB.cat === 'mix' ? 'drink' : GB.cat)) || null);
  catGet('revivalPool', () => byRound('revival').filter((q) => inCat(q, GB.cat)));
  catGet('suddenPool', () => byRound('sudden').filter((q) => inCat(q, GB.cat)));
  GB.levelOf = (q) => Number(q.level) || 2;
  GB.LEVEL = { 1: '쉬움', 2: '보통', 3: '어려움' };
  GB.DIFF = { easy: '쉬움 위주', normal: '보통 위주', hard: '어려움 위주', rise: '점점 어렵게' };
  GB.defaultSetup = () => Object.assign({ ox: 5, text: 7, difficulty: 'rise', includeFinal: true }, S.defaultSetup || {});

  // 이번 판 출제 목록 (진행폰이 정해서 DB의 game.playlist에 저장 → 모든 화면이 같은 목록 사용)
  GB.mainList = [];
  // Firebase가 배열을 객체로 돌려줄 때도 대비
  GB.playlistIds = (game) => { const p = game && game.playlist; return !p ? [] : Array.isArray(p) ? p.filter(Boolean) : Object.keys(p).sort((a, b) => a - b).map((k) => p[k]); };
  GB.applyPlaylist = (game) => {
    const list = GB.playlistIds(game).map(GB.qById).filter(Boolean);
    GB.mainList.length = 0;
    list.forEach((q) => GB.mainList.push(q));
    GB.cat = (game && game.setup && game.setup.cat) || 'drink';
    GB.usedIds = (game && game.used) || [];
    const ex = (game && game.extras) || {};
    const okEx = (id, pool) => pool.find((q) => q.id === id) || null; // 종류가 바뀌면 그 종류의 문제로
    GB.revivalQ = okEx(ex.rev, GB.revivalPool) || GB.revivalPool[0] || null;
    GB.suddenQ = okEx(ex.sd, GB.suddenPool) || GB.suddenPool[0] || null;
  };
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function pick(pool, n, diff, avoid) {
    n = Math.max(0, Math.min(Number(n) || 0, pool.length));
    const by = { 1: [], 2: [], 3: [] };
    const used = new Set(avoid || []);
    // 이전 판에 나온 문제는 같은 난이도 안에서 맨 뒤로 → 안 나온 문제가 다 떨어졌을 때만 다시 나옴
    const sh = shuffle(pool);
    [...sh.filter((q) => !used.has(q.id)), ...sh.filter((q) => used.has(q.id))].forEach((q) => by[GB.levelOf(q)].push(q));
    const out = [];
    if (diff === 'rise') { // 쉬움·보통·어려움을 고르게 섞고 쉬운 것부터
      const a = Math.ceil(n / 3), b = Math.ceil((n - a) / 2), c = n - a - b;
      out.push(...by[1].splice(0, a), ...by[2].splice(0, b), ...by[3].splice(0, c));
      const rest = [...by[2], ...by[1], ...by[3]];
      while (out.length < n && rest.length) out.push(rest.shift());
    } else {
      const order = { easy: [1, 2, 3], normal: [2, 1, 3], hard: [3, 2, 1] }[diff] || [1, 2, 3];
      order.forEach((lv) => by[lv].forEach((q) => { if (out.length < n) out.push(q); }));
    }
    return out.sort((x, y) => GB.levelOf(x) - GB.levelOf(y));
  }
  GB.usedIds = [];
  GB.buildPlaylist = (setup, avoid) => {
    GB.cat = setup.cat || 'drink';
    const av = avoid || GB.usedIds;
    const ids = [...pick(GB.bankOX, setup.ox, setup.difficulty, av), ...pick(GB.bankText, setup.text, setup.difficulty, av)].map((q) => q.id);
    if (setup.includeFinal && GB.finalQ) ids.push(GB.finalQ.id);
    return ids;
  };
  // 예상 진행 시간(분): 준비 + 제한시간 + 공개/채점 연출
  GB.estimateMinutes = (ids) => Math.round((ids || []).map(GB.qById).filter(Boolean).reduce((s, q) =>
    s + (Number(S.readySeconds) || 0) + GB.duration(q) + (GB.isChoice(q) ? 35 : 60), 0) / 60);
  // 패자부활·서든데스 문제는 판마다 하나씩 무작위 (리허설과 본게임이 겹치지 않게)
  GB.revivalQ = GB.revivalPool[0] || null;
  GB.suddenQ = GB.suddenPool[0] || null;
  const pickOne = (pool, avoid) => { const c = pool.filter((q) => q.id !== avoid); const p = c.length ? c : pool; return p.length ? p[Math.floor(Math.random() * p.length)].id : null; };
  // 지금까지 실제로 연 문제 목록 (문제를 열 때마다 game.used에 추가 → 다음 판에서 피함)
  GB.nextUsed = (game) => ((game && game.used) || []).slice(-200);
  // 패자부활·서든데스도 이미 나온 문제는 피해서 고름 (다 나왔으면 직전 것만 피함)
  const pickFresh = (pool, prev) => { const used = new Set(GB.usedIds || []); const f = pool.filter((q) => !used.has(q.id)); return pickOne(f.length ? f : pool, prev); };
  GB.pickExtras = (prev) => ({ rev: pickFresh(GB.revivalPool, prev && prev.rev), sd: pickFresh(GB.suddenPool, prev && prev.sd) });
  GB.isChoice = (q) => !!q && (q.type === 'ox' || q.type === 'choice');
  GB.options = (q) => (q.type === 'ox' ? ['O', 'X'] : q.options || []);
  GB.duration = (q) => Number(q.time) ||
    (GB.isChoice(q) ? S.timeOX : q.type === 'number' ? S.timeNumber : S.timeText) || 20;
  GB.roundLabel = (q) => ({
    ox: '1라운드 · OX 퀴즈', text: '2라운드 · 주관식', final: '마지막 문제',
    revival: '패자부활전', sudden: '서든데스'
  })[q.round] || '';
  GB.qNumber = (q) => {
    const i = GB.mainList.indexOf(q);
    return i >= 0 ? 'Q' + (i + 1) + ' / ' + GB.mainList.length : '';
  };
  GB.rulesList = (g) => (S.rules || []).map((r) => {
    r = String(r).replace('{N}', S.revivalMaxAlive);
    if (g && g.endAll && /^1명만 남으면/.test(r)) r = '1명이 남아도 계속! 마지막 문제까지 다 맞혀야 골든벨 · 틀리면 ‘최후의 1인’ · 끝까지 여럿이면 숫자 서든데스';
    if (/^생존자가 모두 틀리면/.test(r)) r = '생존자가 모두 틀리면 아쉽게도 골든벨 실패! → 그 사람들끼리 최후의 1인을 가리는 서든데스';
    if (g && g.strict && /^주관식/.test(r)) r = '주관식은 정답 목록에 있는 표기만 정답이에요 (띄어쓰기·대소문자는 무시)';
    return Number(S.revivalMaxRevive) > 0 ? r.replace('{R}', S.revivalMaxRevive) : r.replace(' · 빨리 맞힌 {R}명 부활', ' · 맞히면 부활');
  });
  GB.isFinals = (aliveCount) => aliveCount > 1 && aliveCount <= S.showNamesAtOrBelow;
  // 긴 문제는 글씨를 줄임
  GB.lenClass = (text) => { const n = String(text || '').length; return n > 55 ? 'xlong' : n > 34 ? 'long' : ''; };
  GB.numDiff = (q, n) => {
    const r = q.answerRange; if (r && r.length === 2) return n < r[0] ? r[0] - n : n > r[1] ? n - r[1] : 0;
    return Math.abs(n - Number(q.answer));
  };
  GB.answerText = (q) => q.answerLabel || (q.type === 'number' ? q.answer + (q.unit || '') : String(q.answer));

  // 이 문제에 답할 수 있는 사람인가? (패자부활은 탈락자만, 나머지는 생존자만)
  GB.eligible = (q, p) => !!(q && p) && (q.round === 'revival' ? (!p.alive && !p.late) : !!p.alive);

  // 마감 시간 안에 낸 답만 인정
  // 마감 안에 누른 답은 인정: 서버 도착이 마감+1.5초 이내이거나,
  // 폰에서 누른 시각(서버 시간 보정)이 마감 전이고 도착이 마감+4초 이내(혼잡한 와이파이 대비)
  GB.validAnswer = (game, a) => {
    if (!a || a.v == null || !a.at) return null;
    if (a.at <= game.deadline + GB.GRACE) return a.v;
    if (a.ct && a.ct <= game.deadline && a.at <= game.deadline + 4000) return a.v;
    return null;
  };

  // 숫자 읽기: '28,000' '2만 8천' '2.5%' '약 3만' 모두 처리
  GB.parseNumber = (v) => {
    let t = String(v == null ? '' : v).replace(/[,\s]/g, '');
    if (/[만천백]/.test(t)) {
      let total = 0, ok = false;
      const m = t.match(/(\d+(?:\.\d+)?)만/); if (m) { total += parseFloat(m[1]) * 10000; ok = true; t = t.replace(m[0], ''); }
      const c = t.match(/(\d+(?:\.\d+)?)천/); if (c) { total += parseFloat(c[1]) * 1000; ok = true; t = t.replace(c[0], ''); }
      const b = t.match(/(\d+(?:\.\d+)?)백/); if (b) { total += parseFloat(b[1]) * 100; ok = true; t = t.replace(b[0], ''); }
      const rest = parseFloat(t.replace(/[^\d.]/g, '')); if (isFinite(rest)) total += rest;
      return ok ? total : null;
    }
    const n = parseFloat(t.replace(/[^\d.\-]/g, ''));
    return isFinite(n) ? n : null;
  };

  /* ---------- 주관식: 표기 정리 · 비슷한 답 묶기 ---------- */
  GB.normalize = (s) => {
    let t = String(s == null ? '' : s).normalize('NFKC').toLowerCase()
      .replace(/[\s​]+/g, '')
      .replace(/(\d)\.(\d)/g, '$1點$2') // 5.1 과 51 을 구분 (소수점 보존)
      .replace(/[.,!?~·•'"`’‘“”()\[\]{}<>《》〈〉「」『』:;\-_/\\]/g, '')
      .replace(/點/g, '.');
    for (let i = 0; i < 2; i++) {
      t = t.replace(/^(약|최소|대략|정답은|답은)/, '')
           .replace(/(입니다|이에요|예요|이요|요|정도|쯤|이상|인듯|같아요)$/, '');
    }
    return t;
  };
  function lev(a, b) {
    if (a === b) return 0;
    const m = a.length, n = b.length;
    if (!m) return n; if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[n];
  }
  GB.similar = (a, b) => {
    if (a === b) return true;
    const m = Math.min(a.length, b.length);
    const da = a.replace(/[^\d.]/g, ''), dbb = b.replace(/[^\d.]/g, '');
    // 단위 맞추기: 년산·산→년, 퍼센트·프로·퍼→%, '이상' 무시. 단위 없는 숫자는 년·%하고만 같은 묶음
    const unit = (x) => x.replace(/[\d.]/g, '').replace(/이상/g, '').replace(/년산|산$/g, '년').replace(/퍼센트|프로|퍼/g, '%');
    if (da && da === dbb) { const ua = unit(a), ub = unit(b); return ua === ub || (!ua && /^(년|%)$/.test(ub)) || (!ub && /^(년|%)$/.test(ua)); } // 3/3년 같은 묶음, 3년/3개월·3/3개월은 따로
    if (da || dbb) return false;                   // 숫자가 다르면 다른 답
    if (m >= 3 && Math.abs(a.length - b.length) <= 2 && (a.includes(b) || b.includes(a))) return true; // 아일라/아일라섬 (엑스트라아녜호/아녜호는 따로)
    if (m >= 3 && lev(a, b) <= 1) return true;     // 오타 한 글자
    if (m >= 6 && lev(a, b) <= 2) return true;
    return false;
  };
  // variants: [{key, count, ...}] → 묶음 배열
  GB.cluster = (variants) => {
    const sorted = variants.slice().sort((x, y) => y.count - x.count || x.key.localeCompare(y.key));
    const clusters = [];
    sorted.forEach((v) => {
      const c = clusters.find((cl) => cl.variants.some((w) => GB.similar(w.key, v.key)));
      if (c) { c.variants.push(v); c.count += v.count; } else clusters.push({ variants: [v], count: v.count });
    });
    return clusters.sort((x, y) => y.count - x.count);
  };
  // strict(엄격 모드) = 정답 목록(accept)에 있는 표기만 인정, 핵심 단어(contains) 규칙은 끔
  // 주관식에서 정답으로 인정하는 말 (화면 표시용: 한글 위주로 최대 5개)
  GB.acceptShow = (q) => {
    if (!q || q.type !== 'text') return [];
    const all = [q.answer, ...(q.accept || [])].map(String);
    const seen = new Set(), out = [];
    all.forEach((a) => { const k = GB.normalize(a); if (!seen.has(k) && /[가-힣]/.test(a)) { seen.add(k); out.push(a); } });
    return out.slice(0, 5);
  };
  // 내 주관식 답이 왜 틀렸는지 한 줄
  GB.wrongWhy = (q, v, strict) => {
    if (!q || q.type !== 'text' || v == null || v === '') return '';
    const acc = GB.acceptShow(q).join(' · ');
    const k = GB.normalize(v);
    if (GB.matchesAccept(q, k, strict)) return '진행자 판정으로 오답 처리됐어요 · 억울하면 이의신청!';
    const near = (q.accept || [q.answer]).map(GB.normalize).some((a) => a && (a.includes(k) || k.includes(a)));
    if (strict && near) return `엄격 모드라 정답 표기(${acc})와 똑같이 써야 정답이에요`;
    const last = String(v).trim().slice(-1), code = last.charCodeAt(0) - 0xac00;
    const josa = code >= 0 && code <= 11171 ? (code % 28 ? '은' : '는') : '은(는)';
    return `‘${v}’${josa} 정답 목록에 없어요 · 인정한 답: ${acc}`;
  };
  GB.matchesAccept = (q, key, strict) => {
    const acc = (q.accept || [q.answer]).map(GB.normalize);
    if (acc.includes(key)) return true;
    if (strict) return false;
    return (q.contains || []).some((c) => { const n = GB.normalize(c); return n && key.includes(n); });
  };

  /* ---------- 자동 마감 (TV·진행폰이 함께 감시, 먼저 본 쪽이 마감) ---------- */
  GB.lockIfDue = (game) => {
    if (!game || game.phase !== 'question' || !game.deadline) return;
    if (GB.now() < game.deadline + 600) return;
    const seq = game.seq;
    GB.ref('game').transaction((g) => {
      if (!g || g.phase !== 'question' || g.seq !== seq) return; // 이미 마감됨 → 취소
      g.phase = 'locked';
      return g;
    });
  };

  /* ---------- 효과음 (파일이 있으면 파일, 없으면 합성음) ---------- */
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null;
  // 효과음 파일은 TV·진행폰에서만 미리 불러옴 (참가자 폰 25대는 데이터 절약을 위해 받지 않음)
  const buffers = {};
  let preloaded = false;
  const wantFiles = () => /page-(tv|host)/.test(document.body.className);
  const HOST_SOUNDS = ['appeal', 'undo', 'join']; // 진행폰은 이 소리만 씀
  function preloadSounds() {
    if (preloaded || !ctx || !wantFiles()) return;
    preloaded = true;
    const isHost = /page-host/.test(document.body.className);
    Object.entries(S.sounds || {}).forEach(([name, file]) => {
      if (!file || (isHost && !HOST_SOUNDS.includes(name)) || (!isHost && (name === 'appeal' || name === 'undo'))) return;
      fetch(file).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .then((b) => new Promise((res, rej) => { const pr = ctx.decodeAudioData(b, res, rej); if (pr && pr.catch) pr.catch(() => {}); }))
        .then((buf) => { buffers[name] = buf; })
        .catch(() => { /* 실패하면 내장 합성음 사용 */ });
    });
  }
  GB.unlockAudio = () => {
    try {
      // 아이폰: 무음 스위치를 켜도 진행폰·TV 효과음이 나도록
      try { if (navigator.audioSession && wantFiles()) navigator.audioSession.type = 'playback'; } catch (e) { /* 미지원 */ }
      if (!ctx && AC) ctx = new AC();
      if (ctx && ctx.state === 'suspended') ctx.resume();
      preloadSounds();
    } catch (e) { /* 소리 없이 진행 */ }
  };
  function tone(freq, dur, type, vol, when) {
    if (!ctx) return;
    const t0 = ctx.currentTime + (when || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, (vol || 0.2) * (S.volume == null ? 1 : Number(S.volume))), t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function sweep(f1, f2, dur, type, vol, when) {
    if (!ctx) return;
    const t0 = ctx.currentTime + (when || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f1, t0);
    o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, (vol || 0.2) * (S.volume == null ? 1 : Number(S.volume))), t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noise(dur, vol, when, hp) {
    if (!ctx) return;
    const t0 = ctx.currentTime + (when || 0);
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = hp || 800;
    src.buffer = buf; g.gain.value = vol || 0.15;
    src.connect(f).connect(g).connect(ctx.destination);
    src.start(t0);
  }
  function bellHit(t) {
    [1, 2.0, 2.76, 4.07, 5.4].forEach((m, i) => tone(784 * m, 2.8 - i * 0.4, 'sine', 0.24 / (i + 1), t));
    tone(392, 2.4, 'sine', 0.12, t);
  }
  const SYNTH = {
    // 카운트다운: 마지막 5초 똑딱
    tick: () => { tone(1568, 0.05, 'square', 0.06); tone(784, 0.08, 'sine', 0.08); },
    // 3-2-1 준비 카운트
    ready: () => { tone(660, 0.14, 'triangle', 0.2); tone(330, 0.14, 'sine', 0.12); },
    // 시작 "땡!"
    start: () => { [523, 784, 1046, 1568].forEach((f, i) => tone(f, 0.22, 'triangle', 0.16, i * 0.05)); noise(0.15, 0.06, 0, 4000); },
    // 심장 박동 긴장음 (쿵-쿵)
    beat: () => { sweep(110, 45, 0.18, 'sine', 0.45); sweep(100, 40, 0.16, 'sine', 0.3, 0.2); },
    // 마감: 묵직한 징
    lock: () => { sweep(220, 110, 0.6, 'sawtooth', 0.12); tone(55, 0.8, 'sine', 0.35); noise(0.25, 0.1, 0, 300); },
    // 정답 공개: 반짝이는 차임
    correct: () => [1046, 1318, 1568, 2093].forEach((f, i) => { tone(f, 0.5, 'sine', 0.16, i * 0.07); tone(f * 2, 0.3, 'sine', 0.04, i * 0.07); }),
    // 탈락: 내려가는 부저
    wrong: () => { sweep(392, 98, 0.9, 'sawtooth', 0.14); sweep(370, 92, 0.9, 'square', 0.06); },
    // 생존·부활: 올라가는 팡파르
    revive: () => { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.25, 'triangle', 0.16, i * 0.07)); sweep(800, 2400, 0.5, 'sine', 0.05, 0.3); },
    // 결승 진입: 웅장한 화음
    finals: () => { [[131, 0], [165, 0], [196, 0], [262, 0.5], [330, 0.5], [392, 0.5]].forEach(([f, t]) => tone(f, 1.6, 'sawtooth', 0.05, t)); tone(65, 2, 'sine', 0.3); noise(0.6, 0.06, 0.5, 2000); },
    bell: () => { for (let k = 0; k < 5; k++) bellHit(k * 0.7); },
    fanfare: () => [[523, 0], [659, 0.15], [784, 0.3], [1046, 0.45], [784, 0.75], [1046, 0.9], [1318, 1.1]]
      .forEach(([f, t]) => { tone(f, 0.4, 'triangle', 0.18, t); tone(f / 2, 0.4, 'sine', 0.1, t); }),
    join: () => { tone(1318, 0.08, 'sine', 0.08); tone(1760, 0.1, 'sine', 0.06, 0.06); },
    undo: () => sweep(600, 300, 0.25, 'triangle', 0.12)
  };
  GB.sound = (name) => {
    if (!ctx) return;
    const buf = buffers[name];
    if (buf) {
      try {
        const src = ctx.createBufferSource(), g = ctx.createGain();
        const vol = (S.volume == null ? 1 : Number(S.volume)) * ((S.soundVolume && S.soundVolume[name] != null) ? Number(S.soundVolume[name]) : 1);
        g.gain.value = vol;
        src.buffer = buf; src.connect(g).connect(ctx.destination); src.start();
        return;
      } catch (e) { /* 합성음으로 */ }
    }
    if (SYNTH[name]) SYNTH[name]();
    else if (name === 'appeal' && SYNTH.join) SYNTH.join();
  };
  GB.vibrate = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { /* 무시 */ } };

  /* ---------- 화면 꺼짐 방지 ---------- */
  let lock = null, lockHooked = false;
  GB.keepAwake = async () => {
    if (!('wakeLock' in navigator)) return;
    try { lock = await navigator.wakeLock.request('screen'); } catch (e) { /* 지원 안 함 */ }
    if (!lockHooked) {
      lockHooked = true;
      document.addEventListener('visibilitychange', async () => {
        if (document.visibilityState === 'visible') { try { lock = await navigator.wakeLock.request('screen'); } catch (e) { /* 무시 */ } }
      });
    }
  };

  /* ---------- 연출 유틸 ---------- */
  GB.confetti = (n) => {
    const layer = document.createElement('div');
    layer.className = 'confetti';
    const colors = ['#f2b544', '#ffd77a', '#ffffff', '#c97a1e', '#3fd18b', '#ff8f6b'];
    for (let i = 0; i < (n || 120); i++) {
      const p = document.createElement('i');
      p.style.left = Math.random() * 100 + '%';
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = (Math.random() * 1.5) + 's';
      p.style.animationDuration = (2.5 + Math.random() * 2.5) + 's';
      p.style.transform = 'rotate(' + Math.random() * 360 + 'deg)';
      layer.appendChild(p);
    }
    document.body.appendChild(layer);
    setTimeout(() => layer.remove(), 6500);
  };
  // 숫자가 굴러가며 바뀌는 연출
  GB.rollNumber = (el, from, to, ms) => {
    if (!el) return;
    const t0 = performance.now(); ms = ms || 1200;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(from + (to - from) * e);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  GB.restartAnim = (el, cls) => { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
})();

/* ---------- 폰 전용 화면 (진행폰·참가자폰) ---------- */
(function () {
  const GB = window.GB;
  GB.isPhone = () => {
    const n = navigator, ua = n.userAgent || '';
    if (n.webdriver || /jsdom/i.test(ua)) return true; // 자동 시험 도구는 통과
    if (n.userAgentData && n.userAgentData.mobile) return true;
    if (/Android|iPhone|iPad|iPod|Mobile|Mobi|SamsungBrowser|KAKAOTALK|NAVER\(inapp/i.test(ua)) return true;
    if (/Macintosh/.test(ua) && n.maxTouchPoints > 1) return true; // 아이패드 (데스크톱 모드)
    return false;
  };
  // false를 돌려주면 그 화면은 멈춤 (PC에서 열었을 때)
  GB.phoneGate = (role) => {
    if (!GB.S.phoneOnly || GB.isPhone()) return true;
    if (role === 'host' && /[?&]pc=1\b/.test(location.search)) return true; // 진행자 PC 점검용
    if (role === 'player' && /[?&]guest=1\b/.test(location.search)) return true; // PC에서 참가자 화면 점검용
    const url = location.href.split('#')[0].replace(/[?&]pc=1\b/, '');
    const who = role === 'host' ? '진행폰' : '참가자 화면';
    document.body.innerHTML = `<div class="phone-gate"><div class="pg-icon">📱</div><h2>${who}은 폰에서만 열려요</h2>
      <p>PC·노트북은 <b>TV 화면</b>으로만 써요.<br>폰 카메라로 아래 QR을 찍어 주세요.</p><div id="pg-qr"></div><p class="pg-url">${GB.esc(url)}</p></div>`;
    try {
      if (window.qrcode) { const q = window.qrcode(0, 'M'); q.addData(url); q.make(); document.getElementById('pg-qr').innerHTML = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); }
    } catch (e) { /* QR 없이 주소만 */ }
    return false;
  };
})();

/* ---------- 자동 진행 여부 (game.auto가 없으면 설정값) ---------- */
window.GB.isAuto = (g) => !!(g && (g.auto != null ? g.auto : window.GB.S.autoMode));
