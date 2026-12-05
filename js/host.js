/* =========================================================
   진행폰 — 다음 문제 · 마감 · 정답 공개/판정 · 패자부활 · 서든데스 · 우승 · 초기화
   ========================================================= */
(function () {
  'use strict';
  const { $, esc } = GB;
  const S = GB.S;
  // 자동 진행 담당: TV가 숨은 창(host.html?pc=1&auto=1)으로 이 화면을 열어 진행자 대신 버튼을 눌러 줌
  const AUTO = /[?&]auto=1\b/.test(location.search) && window.parent !== window;
  if (!AUTO && !GB.phoneGate('host')) return; // PC에서 열면 안내만 (점검할 땐 주소 끝에 ?pc=1)
  if (AUTO) {
    GB.sound = () => {}; // 소리는 TV 본 화면에서만
    window.confirm = (m) => !/살려서 다시|판정 없이/.test(m);
    window.alert = (m) => console.warn('[자동 진행]', m);
  }

  /* PIN (questions.js의 settings.hostPin을 채웠을 때만) */
  if (!AUTO && S.hostPin && sessionStorage.getItem('gb_host_pin') !== String(S.hostPin)) {
    const p = prompt('진행자 PIN을 입력하세요');
    if (p !== String(S.hostPin)) { document.body.innerHTML = '<div class="config-error"><h2>PIN이 달라요</h2><p>새로고침해서 다시 입력하세요.</p></div>'; return; }
    sessionStorage.setItem('gb_host_pin', p);
  }

  let game = { phase: 'lobby' }, players = {}, online = {}, answers = {}, appeals = {}, apQ = null, apRef = null;
  // 확인창이 떠 있는 시간은 '전송 중' 대기 시간에서 빼기
  let slowTimer = null;
  const startSlow = () => { clearTimeout(slowTimer); slowTimer = setTimeout(() => document.body.classList.add('pending'), 700); };
  const confirm = (msg) => { const r = window.confirm(msg); if (slowTimer) startSlow(); return r; };
  let ansQ = null, ansRef = null, mainKey = '', busy = false, previewOpen = false, seeded = false;
  const checks = {}; // 주관식 정답 체크 상태 { qid: { 정리된답: true/false } }

  // DB 구독은 파일 맨 끝(startSync)에서 시작: 모든 함수가 준비된 뒤에 콜백이 오도록

  function watchAppeals() {
    const q = game.phase === 'reveal' ? game.qid : null;
    if (q === apQ) return;
    if (apRef) apRef.off();
    apQ = q; appeals = {}; apRef = null;
    if (q) {
      apRef = GB.ref('appeals/' + q);
      apRef.on('value', (s) => {
        const before = Object.values(appeals).filter((a) => a.status === 'pending').length;
        appeals = s.val() || {};
        const now = Object.values(appeals).filter((a) => a.status === 'pending').length;
        if (now > before) { GB.unlockAudio(); GB.sound('appeal'); GB.vibrate([80, 60, 80]); GB.restartAnim(document.body, 'flash'); }
        renderMain(true);
      });
    }
  }
  function watchAnswers() {
    watchAppeals();
    const qid = (game.phase === 'question' || game.phase === 'locked') ? game.qid : null;
    if (qid === ansQ) return;
    if (ansRef) ansRef.off();
    ansQ = qid; answers = {}; ansRef = null;
    if (qid) {
      ansRef = GB.ref('answers/' + qid);
      ansRef.on('value', (s) => { answers = s.val() || {}; renderStatus(); if (game.phase === 'locked') renderMain(true); });
    }
  }

  /* ---------- 계산 도우미 ---------- */
  const entries = () => Object.entries(players);
  const aliveKeys = () => entries().filter(([, p]) => p.alive).map(([k]) => k);
  const deadKeys = () => entries().filter(([, p]) => !p.alive && !p.late).map(([k]) => k);
  const eligKeys = (q) => entries().filter(([, p]) => GB.eligible(q, p)).map(([k]) => k);
  const nameOf = (k) => (players[k] && players[k].name) || '?';
  const curQ = () => GB.qById(game.qid);
  const nextMain = () => GB.mainList[game.mainIdx || 0] || null;
  const answeredCount = (q) => eligKeys(q).filter((k) => { const v = GB.validAnswer(game, answers[k]); return v != null && v !== ''; }).length;

  /* ---------- 상단 상태 ---------- */
  const PHASE = { lobby: '대기 중', question: '문제 진행 중', locked: '마감 · 판정 대기', reveal: '정답 공개됨', winner: '우승 발표' };
  function renderStatus() {
    const qb = $('[data-act="toLobby"]');
    const tb = $('[data-act="testMode"]');
    if (tb) { tb.textContent = game.testMode ? '🧪 테스트 모드 끄기 (지금 켜져 있음)' : '🧪 테스트 모드 켜기 (혼자서도 끝까지 · 탈락해도 다음 문제에 다시 참여)'; tb.classList.toggle('btn-revive', !!game.testMode); }
    const cb = $('[data-act="cheers"]');
    if (cb) { cb.textContent = game.cheersOff ? '🎉 응원 이모티콘 켜기 (지금 꺼져 있음)' : '🎉 응원 이모티콘 끄기 (참가자폰·TV에서 사라짐)'; cb.style.display = (S.cheers || []).length ? '' : 'none'; }
    if (qb) qb.textContent = game.showQR ? '📱 TV QR 끄기 (지금 켜져 있음)' : '📱 TV에 QR 띄우기 (늦게 온 사람용 · 게임은 그대로)';
    const q = curQ();
    const total = Object.keys(players).length;
    const on = Object.keys(online).filter((k) => players[k]).length;
    let extra = '';
    if (q && (game.phase === 'question' || game.phase === 'locked')) extra = ` · 응답 <b>${answeredCount(q)}</b>/${eligKeys(q).length}`;
    $('#status').innerHTML = `<span class="ph ph-${game.phase}">${PHASE[game.phase] || game.phase}</span>
      <span>생존 <b>${aliveKeys().length}</b>/${total}</span><span>접속 <b>${on}</b></span>${extra}`;
    const a = $('#h-answered'); if (a && q) a.textContent = answeredCount(q) + ' / ' + eligKeys(q).length;
  }

  /* ---------- 메인 조작 카드 ---------- */
  function renderMain(soft) {
    const k = (GB.isAuto(game) ? 'A' : 'M') + game.phase + ':' + (game.seq || 0) + (game.phase === 'lobby' ? (game.showRules ? 'R' : '') + JSON.stringify(game.setup || {}) + GB.playlistIds(game).join(',') : game.phase === 'reveal' ? ':' + JSON.stringify([game.reveal && game.reveal.after, game.reveal && game.reveal.eliminated]) : '');
    if (k === mainKey && (!soft || game.phase === 'question')) return;
    mainKey = k;
    const q = curQ();
    const el = $('#main');
    if (game.phase === 'lobby' || !q && game.phase !== 'winner') el.innerHTML = viewLobby();
    else if (game.phase === 'question') el.innerHTML = viewQuestion(q);
    else if (game.phase === 'locked') el.innerHTML = q.type === 'text' ? viewText(q) : q.type === 'number' ? viewNumber(q) : viewChoice(q);
    else if (game.phase === 'reveal') el.innerHTML = viewReveal(q, game.reveal || {});
    else if (game.phase === 'winner') el.innerHTML = viewWinner();
    const auto = GB.isAuto(game);
    document.body.classList.toggle('autohost', auto && !AUTO);
    if (!AUTO) el.insertAdjacentHTML('afterbegin', auto
      ? `<div class="card auto-banner"><b>🤖 자동 진행 중</b><p>TV가 알아서 문제를 내고, 공개하고, 다음으로 넘겨요. 진행폰은 보기만 해도 돼요.<br><small>TV: Enter·클릭 = 시작/넘기기 · P = 일시정지 · R = 규칙</small></p>
        <button class="btn btn-ghost" data-act="autoOff">✋ 수동 진행으로 바꾸기 (진행폰이 직접)</button></div>`
      : `<div class="card auto-off"><button class="btn btn-ghost" data-act="autoOn">🤖 자동 진행으로 바꾸기 (진행폰 없이 TV가 진행)</button></div>`);
  }

  const qHead = (q, tag) => `<div class="tag">${esc(tag)} · ${esc(GB.roundLabel(q))} ${esc(GB.qNumber(q))}</div>
    <div class="hq">${esc(q.q)}</div><div class="hans">정답: <b>${esc(GB.answerText(q))}</b></div>`;

  function viewLobby() {
    const st = Object.assign(GB.defaultSetup(), game.setup || {});
    const list = GB.mainList;
    const cnt = { 1: 0, 2: 0, 3: 0 };
    list.forEach((q) => { cnt[GB.levelOf(q)]++; });
    const stepper = (label, key, max) => `
      <div class="stepper"><span>${label}</span>
        <button class="sbtn" data-act="setup" data-k="${key}" data-d="-1" ${st[key] <= 0 ? 'disabled' : ''}>−</button>
        <b>${st[key]}</b>
        <button class="sbtn" data-act="setup" data-k="${key}" data-d="1" ${st[key] >= max ? 'disabled' : ''}>＋</button>
        <small>/ ${max}</small></div>`;
    return `<div class="card"><h2>대기 중</h2>
      <p>입장 <b>${Object.keys(players).length}</b>명 · TV에 QR을 띄워 두세요</p></div>
    <div class="card setup">
      <h3>문제 구성</h3>
      ${stepper('OX', 'ox', GB.bankOX.length)}
      ${stepper('주관식', 'text', GB.bankText.length)}
      <label class="final-toggle"><input type="checkbox" data-act2="final" ${st.includeFinal ? 'checked' : ''} ${GB.finalQ ? '' : 'disabled'}>
        마지막 문제 포함 <small>(‘샴페인의 아버지’)</small></label>
      <div class="seg">${Object.entries(GB.DIFF).map(([k, v]) =>
        `<button class="${st.difficulty === k ? 'on' : ''}" data-act="setup" data-k="difficulty" data-v="${k}">${v}</button>`).join('')}</div>
      <p class="sumline">총 <b>${list.length}</b>문제 · 쉬움 ${cnt[1]} · 보통 ${cnt[2]} · 어려움 ${cnt[3]} · 예상 약 ${GB.estimateMinutes(GB.playlistIds(game))}분</p>
      <p class="muted small">+ 패자부활 1문제, 필요하면 서든데스 1문제</p>
      <button class="btn btn-ghost" data-act="reroll">🔀 같은 조건으로 다시 뽑기</button>
      <details id="preview" ${previewOpen ? 'open' : ''}><summary>출제 목록 보기 (진행자만)</summary>
        <ol class="preview">${list.map((q) => `<li><span class="lv lv${GB.levelOf(q)}">${GB.LEVEL[GB.levelOf(q)]}</span>
          ${q.round === 'final' ? '<b>[마지막]</b> ' : ''}${esc(q.q)} <small>→ ${esc(GB.answerText(q))}</small></li>`).join('')}</ol>
        <p class="muted small">이번 판 예비 문제 (필요할 때만 출제)</p>
        <ul class="preview">${[GB.revivalQ, GB.suddenQ].filter(Boolean).map((q) => `<li><b>[${q.round === 'revival' ? '패자부활' : '서든데스'}]</b> ${esc(q.q)} <small>→ ${esc(GB.answerText(q))}</small></li>`).join('')}</ul>
      </details>
      <button class="btn ${game.showRules ? 'btn-revive' : 'btn-ghost'} big" data-act="rules">${game.showRules ? '📋 TV 규칙 안내 끄기 (QR로)' : '📋 TV에 규칙 안내 띄우기'}</button>
      ${list.length ? `<button class="btn btn-gold big" data-act="open" data-q="${list[0].id}">▶ 게임 시작 — 총 ${list.length}문제</button>`
        : '<p class="center">문제를 1개 이상 골라 주세요</p>'}
    </div>`;
  }

  function viewQuestion(q) {
    return `<div class="card">${qHead(q, '진행 중')}
      <div class="hcd"><span id="h-sec">-</span><small>초</small></div>
      <p class="center">응답 <b id="h-answered">0 / 0</b></p>
      <button class="btn btn-danger big" data-act="close">⏹ 지금 마감</button>
      <p class="muted center">시간이 끝나면 자동으로 마감돼요</p></div>`;
  }

  function viewChoice(q) {
    const elig = eligKeys(q), counts = {};
    let answered = 0;
    elig.forEach((k) => { const v = GB.validAnswer(game, answers[k]); if (v != null) { answered++; counts[v] = (counts[v] || 0) + 1; } });
    const correct = elig.filter((k) => GB.validAnswer(game, answers[k]) === q.answer).length;
    const willOut = q.round === 'revival' ? 0 : (correct === 0 ? 0 : elig.length - correct);
    return `<div class="card">${qHead(q, '마감됨')}
      <div class="hcounts">${GB.options(q).map((o) => `<div class="${o === q.answer ? 'ok' : ''}"><b>${esc(o)}</b> ${counts[o] || 0}명</div>`).join('')}
        <div>무응답 ${elig.length - answered}명</div></div>
      <p class="muted">${q.round === 'revival' ? revMsg(correct) : correct === 0 ? (game.testMode ? '정답자 0명 · 테스트 모드라 모두 탈락 후 다음 문제에서 복귀' : aliveKeys().length > 1 && GB.suddenQ ? '정답자 0명 → 전원 탈락, 지금 생존자끼리 서든데스' : '정답자 0명 → 그대로 생존') : `정답자 ${correct}명 생존 · ${willOut}명 탈락 예정`}</p>
      <button class="btn btn-gold big" data-act="revealChoice">🔓 정답 공개</button></div>`;
  }

  /* 주관식 체크는 DB(game/checks)에도 저장 → 진행폰을 새로고침해도 유지 */
  function loadChecks(q) {
    if (!checks[q.id]) {
      const saved = (game.checks && game.checks[q.id]) || {};
      checks[q.id] = {};
      Object.entries(saved).forEach(([k, v]) => { checks[q.id][GB.unkey(k)] = !!v; });
    }
    return checks[q.id];
  }
  function saveChecks(q, keys) {
    const upd = {};
    keys.forEach((k) => { upd[GB.keyOf(k)] = !!checks[q.id][k]; });
    GB.ref('game/checks/' + q.id).update(upd).catch(() => {});
  }
  // 패자부활 인원 제한: 맞힌 사람 중 빨리 낸 순
  function capRevive(q, correct, as) {
    const cap = Number(S.revivalMaxRevive) || 0;
    if (q.round !== 'revival' || !cap || correct.length <= cap) return correct;
    return correct.slice().sort((a, b) => ((as[a] && as[a].at) || Infinity) - ((as[b] && as[b].at) || Infinity)).slice(0, cap);
  }
  // 처음 참가자가 '생존 N명 이하' 기준보다 많을 때만 패자부활전 (3명 테스트에서 1명 탈락하자마자 열리지 않게)
  const bigGame = () => Object.values(players).filter((p) => !p.late).length > (Number(S.revivalMaxAlive) || 0);
  const revMsg = (n) => { const cap = Number(S.revivalMaxRevive) || 0; return cap && n > cap ? `정답자 ${n}명 중 빨리 낸 ${cap}명이 부활해요` : `정답자 ${n}명이 부활해요`; };

  /* 주관식: 비슷한 답끼리 묶어서 보여 주고 체크 */
  function textData(q) {
    const elig = eligKeys(q), map = {};
    let answered = 0;
    elig.forEach((k) => {
      const v = GB.validAnswer(game, answers[k]);
      if (v == null || String(v).trim() === '') return;
      answered++;
      const key = GB.normalize(v) || String(v);
      const it = (map[key] = map[key] || { key, count: 0, raws: {}, pids: [] });
      it.count++; it.raws[v] = (it.raws[v] || 0) + 1; it.pids.push(k);
    });
    const ck = loadChecks(q);
    Object.keys(map).forEach((key) => { if (ck[key] === undefined) ck[key] = GB.matchesAccept(q, key, !!game.strict); });
    return { elig, answered, clusters: GB.cluster(Object.values(map)), ck, map };
  }
  function viewText(q) {
    const d = textData(q);
    const correct = Object.values(d.map).filter((v) => d.ck[v.key]).reduce((s, v) => s + v.count, 0);
    const willOut = q.round === 'revival' ? 0 : (correct === 0 ? 0 : d.elig.length - correct);
    const rows = d.clusters.map((c, ci) => {
      const allOn = c.variants.every((v) => d.ck[v.key]);
      return `<div class="cluster ${allOn ? 'on' : ''}">
        <label class="cl-head"><input type="checkbox" data-act="ckCluster" data-ci="${ci}" ${allOn ? 'checked' : ''}>
          <span>묶음 ${ci + 1}</span><b>${c.count}명</b></label>
        ${c.variants.map((v) => `<label class="variant ${d.ck[v.key] ? 'on' : ''}">
          <input type="checkbox" data-act="ckVariant" data-key="${esc(v.key)}" ${d.ck[v.key] ? 'checked' : ''}>
          <span class="raw">${Object.keys(v.raws).map(esc).join(' / ')}</span><b>${v.count}</b></label>`).join('')}
      </div>`;
    }).join('');
    return `<div class="card">${qHead(q, '마감됨 · 채점')}
      <p class="muted">정답으로 인정할 답을 체크하세요. (미리 체크된 건 정답 후보)</p>
      <div class="clusters">${rows || '<p>응답이 없어요</p>'}</div>
      <div class="sumline">정답 <b>${correct}</b>명 · 오답 ${d.answered - correct}명 · 무응답 ${d.elig.length - d.answered}명</div>
      <p class="muted">${q.round === 'revival' ? revMsg(correct) : correct === 0 ? (game.testMode ? '정답자 0명 · 테스트 모드라 모두 탈락 후 다음 문제에서 복귀' : aliveKeys().length > 1 && GB.suddenQ ? '정답자 0명 → 전원 탈락, 지금 생존자끼리 서든데스' : '정답자 0명 → 그대로 생존') : `${willOut}명 탈락 예정`}</p>
      <button class="btn btn-gold big" data-act="revealText">✅ 판정 확정 & 정답 공개</button></div>`;
  }

  function numberData(q) {
    const elig = eligKeys(q);
    const list = elig.map((k) => {
      const a = answers[k], v = GB.validAnswer(game, a), n = v == null ? null : GB.parseNumber(v);
      return { k, name: nameOf(k), v, n, at: a ? a.at : Infinity, diff: n == null ? Infinity : GB.numDiff(q, n) };
    }).sort((a, b) => a.diff - b.diff || a.at - b.at);
    return { elig, list };
  }
  const fmt = (x) => (Math.round(x * 100) / 100).toString();
  function viewNumber(q) {
    const d = numberData(q);
    const w = d.list.find((x) => x.n != null);
    return `<div class="card">${qHead(q, '마감됨')}
      <ol class="numlist">${d.list.map((x) => `<li class="${w && x.k === w.k ? 'win' : ''}">
        <span>${esc(x.name)}</span><b>${x.n == null ? (x.v != null && String(x.v).trim() ? `숫자 아님: ${esc(x.v)}` : '무응답') : esc(fmt(x.n) + (q.unit || ''))}</b>
        <small>${x.n == null ? '' : '차이 ' + fmt(x.diff)}</small></li>`).join('')}</ol>
      <p class="muted">같은 차이면 먼저 낸 사람이 위예요</p>
      ${w ? `<button class="btn btn-gold big" data-act="revealNumber">🏆 결과 공개 — ${esc(w.name)}</button>`
          : '<p>숫자 응답이 없어요. 아래 참가자 목록에서 직접 정리하거나 다시 출제하세요.</p>'}</div>`;
  }

  function viewReveal(q, r) {
    const after = aliveKeys().length, dead = deadKeys().length;
    const n = nextMain();
    const btns = [];
    const allMode = !!game.endAll && !game.testMode; // 모든 문제를 맞혀야 골든벨
    const solo = after === 1 && !game.testMode && (!allMode || !n); // 1명 남음 → 골든벨 (모든 문제 모드는 문제가 남으면 계속)
    if (r.failed) {
      btns.push(`<button class="btn btn-gold big" data-act="bellFail" data-pid="${esc(r.failed)}">🏁 결과 발표 — 최후의 1인 ${esc(nameOf(r.failed))} (골든벨 실패)</button>`);
    } else if (q.round === 'sudden' && r.winnerPid && game.gbFail) {
      btns.push(`<button class="btn btn-gold big" data-act="bellFail" data-pid="${esc(r.winnerPid)}">🏁 최후의 1인 발표 — ${esc(r.winnerName)} (골든벨 실패)</button>`);
    } else if (q.round === 'sudden' && r.winnerPid) {
      btns.push(`<button class="btn btn-gold big" data-act="bell" data-pid="${esc(r.winnerPid)}">🔔 우승자 발표 — ${esc(r.winnerName)}</button>`);
    } else if (solo) {
      const k = aliveKeys()[0];
      btns.push(`<button class="btn btn-gold big" data-act="bell" data-pid="${esc(k)}">🔔 골든벨 울리기 — ${esc(nameOf(k))}</button>`);
    }
    const ended = (solo && q.round !== 'sudden') || !!r.toSudden || !!r.failed; // 게임 끝 / 전원 오답 = 바로 서든데스 / 최후의 1인 실패
    const beforeFinal = !n || n.round === 'final'; // 마지막 문제 바로 앞(또는 남은 문제 없음)에는 패자부활 안 함
    const canRev = !ended && !beforeFinal && GB.revivalQ && !game.revivalUsed && dead > 0 && after <= S.revivalMaxAlive && bigGame() && q.round !== 'sudden';
    // 진행폰(수동)은 조건과 상관없이 진행자가 원하면 열 수 있음 (조건이 맞으면 강조) · 자동 진행은 조건대로
    const canRevAny = !AUTO && !beforeFinal && !r.toSudden && !r.failed && GB.revivalQ && !game.revivalUsed && dead > 0 && q.round !== 'sudden' && q.round !== 'revival';
    if (canRev) btns.push(`<button class="btn btn-revive big" data-act="open" data-q="${GB.revivalQ.id}">♻️ 패자부활전 실행 (탈락자 ${dead}명)</button>`);
    else if (canRevAny) btns.push(`<button class="btn btn-ghost big" data-act="open" data-q="${GB.revivalQ.id}">♻️ 지금 패자부활전 열기 (선택 · 탈락자 ${dead}명)</button>`);
    if (!ended && n && q.round !== 'sudden') btns.push(`<button class="btn ${after === 1 && !allMode ? 'btn-ghost' : 'btn-gold'} big" data-act="open" data-q="${n.id}">▶ ${after === 1 && allMode ? '최후의 1인 도전 · ' : ''}다음 문제 — ${esc(GB.qNumber(n))} ${n.round === 'final' ? '(마지막)' : ''}</button>`);
    if ((r.toSudden || !n) && (after > 1 || game.testMode) && GB.suddenQ && q.round !== 'sudden') btns.push(`<button class="btn btn-gold big" data-act="open" data-q="${GB.suddenQ.id}">⚡ 서든데스 시작 (${after}명)</button>`);
    let sum = '';
    if (q.round === 'revival') sum = `부활 ${r.revived || 0}명` + (r.revCorrect > (r.revived || 0) ? ` (정답 ${r.revCorrect}명 중 빠른 순)` : '');
    else if (q.type === 'number') sum = r.winnerName ? `가장 가까운 사람: ${esc(r.winnerName)} (${esc(r.winnerAnswer)})` : '';
    else sum = r.failed ? '최후의 1인 오답 → 골든벨 실패' : r.toSudden ? `전원 오답 → 골든벨 실패! 직전 생존자 ${after}명이 최후의 1인 서든데스로` : r.allWrong ? '전원 오답 → 모두 생존' : `탈락 ${r.eliminated || 0}명`;
    if (game.testMode) sum += ' · 🧪 테스트 모드라서 끝까지 진행합니다';
    return `<div class="card">${qHead(q, '공개됨')}
      <p class="sumline">${sum} · 지금 생존 <b>${after}</b>명</p>
      ${!GB.revivalQ || game.revivalUsed ? '' : `<p class="muted">패자부활(한 판에 한 번): 생존 ${S.revivalMaxAlive}명 이하가 되면 추천 ${canRev ? '✅ 지금 추천' : `(지금 생존 ${after}명 · 탈락자 ${dead}명)`} · 진행자가 원하면 언제든 열 수 있어요</p>`}
      ${appealsHtml(q)}
      <div class="btns">${btns.join('') || '<p>남은 문제가 없어요. 아래 도구에서 문제를 고르세요.</p>'}</div>
      ${game.undo && game.undo.qid === q.id ? '<button class="btn btn-ghost undo" data-act="undo">↩️ 판정 되돌리기 (채점 화면으로)</button>' : ''}</div>`;
  }

  function appealsHtml(q) {
    const list = Object.entries(appeals);
    if (!list.length) return (q.type === 'number' || q.round === 'revival') ? '' : '<p class="muted small">탈락자가 이의신청하면 여기에 떠요</p>';
    const pend = list.filter(([, a]) => a.status === 'pending');
    return `<div class="appeals"><h4>🙋 이의신청 ${pend.length ? `<b>${pend.length}건 대기</b>` : '처리 완료'}</h4>
      ${list.sort(([, a], [, b]) => (a.at || 0) - (b.at || 0)).map(([k, a]) => `
        <div class="ap ${a.status}">
          <div class="ap-who"><b>${esc(a.name)}</b> <span>낸 답: ${a.v ? esc(a.v) : '(무응답)'}</span></div>
          ${a.status === 'pending' ? `<div class="ap-btns">
            <button class="btn btn-gold" data-act="apOk" data-pid="${esc(k)}">인정 · 부활</button>
            <button class="btn btn-ghost" data-act="apNo" data-pid="${esc(k)}">반려</button></div>`
          : `<div class="ap-st">${a.status === 'accepted' ? '✅ 인정됨' : '반려됨'}</div>`}
        </div>`).join('')}
      <p class="muted small">정답: <b>${esc(GB.answerText(q))}</b> · 다음 문제를 열면 이의신청이 닫혀요</p></div>`;
  }
  async function appealOk(el) {
    const k = el.dataset.pid, a = appeals[k], q = curQ();
    if (!a || !q || !players[k]) return;
    if (!confirm(`${a.name}님의 이의신청을 인정할까요? (답을 정답으로 처리)\n낸 답: ${a.v || '(무응답)'}`)) return;
    const upd = {};
    upd[`appeals/${q.id}/${k}/status`] = 'accepted';
    const p = players[k], r0 = game.reveal || {};
    if (p.alive && (r0.toSudden || r0.failed)) {
      // 전원 오답(골든벨 실패)이었는데 이 사람 답이 맞다고 인정 → 나머지는 탈락, 골든벨 실패·서든데스 취소
      const others = Object.keys(players).filter((x) => x !== k && players[x].alive && players[x].appealOk !== q.id);
      others.forEach((x) => {
        if (!(game.undo && game.undo.prev && game.undo.prev[x])) upd[`game/undo/prev/${x}`] = { alive: true, out: players[x].out || null, rev: players[x].rev || null };
        upd[`players/${x}/alive`] = false; upd[`players/${x}/out`] = q.id;
      });
      upd[`players/${k}/appealOk`] = q.id;
      const after = Object.values(players).filter((x) => x.alive).length - others.length;
      Object.assign(upd, { 'game/reveal/toSudden': null, 'game/reveal/failed': null, 'game/reveal/allWrong': false, 'game/gbFail': null,
        'game/reveal/eliminated': (r0.eliminated || 0) + others.length, 'game/reveal/after': after, 'game/reveal/names': null,
        'game/appealNote': { id: GB.now(), qid: q.id, after, kind: 'fix' } });
      await GB.ref().update(upd); return;
    }
    if (p.alive) { await GB.ref().update(upd); return; } // 이미 살아 있으면 표시만
    // 판정 되돌리기 때 이 사람도 원래대로 돌아가도록 이전 상태 기록
    if (!(game.undo && game.undo.prev && game.undo.prev[k])) {
      upd[`game/undo/prev/${k}`] = { alive: false, out: p.out || null, rev: p.rev || null };
    }
    upd[`players/${k}/alive`] = true; upd[`players/${k}/out`] = null; upd[`players/${k}/late`] = false;
    upd[`players/${k}/appealOk`] = q.id;
    const after = Object.values(players).filter((x) => x.alive).length + 1;
    upd['game/reveal/after'] = after;
    if (game.reveal && game.reveal.eliminated) upd['game/reveal/eliminated'] = Math.max(0, game.reveal.eliminated - 1);
    upd['game/reveal/names'] = null; // TV 이름 칩 갱신 안 함 (이름 노출 방지)
    upd['game/appealNote'] = { id: GB.now(), qid: q.id, after };
    await GB.ref().update(upd);
  }
  async function appealNo(el) {
    const k = el.dataset.pid, a = appeals[k];
    if (!a || !confirm(`${a.name}님의 이의신청을 반려할까요?`)) return;
    await GB.ref(`appeals/${game.qid}/${k}/status`).set('rejected');
  }

  function viewWinner() {
    const w = game.winner || {};
    return `<div class="card"><h2>🏆 우승: ${esc(w.name || '')}</h2>
      <button class="btn btn-ghost big" data-act="replay">🔁 TV 우승 연출 다시 보기</button>
      ${game.reveal ? '<button class="btn btn-ghost" data-act="unbell">↩️ 우승 발표 취소 (실수로 눌렀을 때)</button>' : ''}
      <p class="muted">리허설이 끝났다면 아래 ‘게임 초기화’를 쓰세요</p></div>`;
  }

  /* ---------- 참가자 목록 ---------- */
  function renderPlayers() {
    const list = entries().sort(([, a], [, b]) => (b.alive - a.alive) || a.name.localeCompare(b.name, 'ko'));
    $('#plist-count').textContent = `${list.length}명`;
    $('#plist').innerHTML = list.map(([k, p]) => `
      <li class="${p.alive ? 'alive' : 'dead'}" data-act="toggle" data-pid="${esc(k)}">
        <i class="dot ${online[k] ? 'on' : ''}"></i><span class="nm">${esc(p.name)}</span>
        <span class="st">${p.alive ? '생존' : p.late ? '관전(늦은 입장)' : '탈락' + (p.out ? ` · ${esc(labelOf(p.out))}` : '')}${p.rev ? ' · 부활' : ''}</span>
      </li>`).join('') || '<li class="muted">아직 아무도 없어요</li>';
  }
  const labelOf = (id) => { const q = GB.qById(String(id).replace('@prev', '')); return q ? (GB.qNumber(q) || GB.roundLabel(q)) : id; };

  /* ---------- 동작 ---------- */
  async function openQ(id) {
    const q = GB.qById(id); if (!q) return;
    const joined = Object.values(players).filter((p) => p.alive).length; // 생존(참여 가능) 인원
    if ((game.phase || 'lobby') === 'lobby' && !joined) { // 참가자 없이 시작하면 아무도 못 푸는 게임이 됨
      if (AUTO || !confirm('참여할 수 있는 참가자가 없어요 (입장 0명 또는 모두 탈락 상태). 그래도 시작할까요?')) return;
    }
    if ((game.phase === 'question' || game.phase === 'locked') && game.qid !== id) {
      const cq = GB.qById(game.qid);
      if (!confirm(`지금 진행 중인 문제가 판정 없이 넘어가요.\n(${cq ? cq.q.slice(0, 30) : ''}…)\n계속할까요?`)) return;
    }
    const pend = game.phase === 'reveal' ? Object.values(appeals).filter((a) => a.status === 'pending').length : 0;
    if (pend && !confirm(`아직 처리 안 한 이의신청이 ${pend}건 있어요.\n다음 문제를 열면 이의신청이 닫혀요. 계속할까요?`)) return;
    let ov = Number($('#time-override').value);
    if (ov > 0) ov = Math.max(3, Math.min(180, Math.round(ov)));
    const dur = ov > 0 ? ov : GB.duration(q);
    $('#time-override').value = '';
    const clr = { ['answers/' + q.id]: null, ['appeals/' + q.id]: null };
    const outHere = Object.entries(players).filter(([, p]) => p.out === q.id && !p.alive);
    if (outHere.length && q.round !== 'revival' && confirm(`이 문제로 처음에 탈락한 ${outHere.length}명을 살려서 다시 풀게 할까요?\n[취소]를 누르면 그대로 탈락 상태로 진행해요.`)) {
      outHere.forEach(([k]) => { clr[`players/${k}/alive`] = true; clr[`players/${k}/out`] = null; });
    }
    Object.entries(players).forEach(([k, p]) => {
      if (p.appealOk === q.id) clr[`players/${k}/appealOk`] = null;
      // 같은 문제를 다시 낼 때: 처음 출제 때 탈락·부활 기록이 이번 결과로 보이지 않게
      if (p.out === q.id && clr[`players/${k}/alive`] !== true) clr[`players/${k}/out`] = q.id + '@prev';
      if (p.rev === q.id) clr[`players/${k}/rev`] = q.id + '@prev';
    });
    // 테스트 모드: 일반 문제를 열 때 탈락자를 모두 되살려 혼자서도 끝까지 (패자부활·서든데스는 그대로)
    if (game.testMode && q.round !== 'revival') {
      Object.entries(players).forEach(([k, p]) => { if (!p.alive && clr[`players/${k}/alive`] !== true) { clr[`players/${k}/alive`] = true; clr[`players/${k}/out`] = null; clr[`players/${k}/late`] = false; } });
    }
    await GB.ref().update(clr);
    const start = GB.now() + (Number(S.readySeconds) || 0) * 1000;
    const upd = { used: Array.from(new Set([...(game.used || []), q.id])).slice(-200), autoNote: null, phase: 'question', gbFail: q.round === 'sudden' ? (game.gbFail || null) : null, qid: q.id, seq: (game.seq || 0) + 1, startAt: start, deadline: start + dur * 1000, duration: dur, reveal: null, winner: null, undo: null, showRules: null, checks: null, showQR: null };
    delete checks[q.id];
    const mi = GB.mainList.indexOf(q);
    if (mi >= 0) upd.mainIdx = Math.max(game.mainIdx || 0, mi + 1);
    if (q.round === 'revival') upd.revivalUsed = true;
    await GB.ref('game').update(upd);
  }

  async function freshData(q) {
    // 마감 직전에 누른 답이 늦게 도착할 수 있어 마감+4초까지 기다렸다가 집계
    const wait = (game.deadline || 0) + 4200 - GB.now();
    if (wait > 0) {
      clearTimeout(slowTimer); document.body.classList.add('collecting');
      await new Promise((r) => setTimeout(r, Math.min(wait, 4500)));
      document.body.classList.remove('collecting'); startSlow();
    }
    const g = (await GB.ref('game').get()).val() || {};
    if (g.phase !== 'locked' || g.qid !== q.id) throw new Error('이미 다른 기기에서 공개했거나 문제가 바뀌었어요. 화면을 확인하세요.');
    const [ps, as] = await Promise.all([GB.ref('players').get(), GB.ref('answers/' + q.id).get()]);
    return { ps: ps.val() || {}, as: as.val() || {} };
  }

  // 판정 결과를 한 번에 저장 (탈락/부활 처리 + TV 공개 데이터)
  async function commit(q, ps, elig, correctKeys, extra) {
    const upd = {};
    const before = Object.values(ps).filter((p) => p.alive).length;
    let eliminated = 0, revived = 0, allWrong = false, toSudden = false, failed = null;
    const ok = new Set(correctKeys);
    if (q.round === 'revival') {
      ok.forEach((k) => { upd[`players/${k}/alive`] = true; upd[`players/${k}/rev`] = q.id; revived++; });
    } else if (ok.size === 0 && elig.length > 0 && !game.testMode) { // 테스트 모드는 틀리면 그대로 탈락 (다음 문제에서 되살아남)
      allWrong = true;
      // 2명 이상이 전부 틀리면 전원 탈락 → 그 생존자들끼리 바로 서든데스 (서든데스 문제가 없으면 예전처럼 전원 생존)
      toSudden = elig.length > 1 && q.round !== 'sudden' && !!GB.suddenQ;
      if (elig.length === 1 && game.endAll && q.round !== 'sudden') failed = elig[0]; // 모든 문제 모드: 최후의 1인이 틀리면 도전 실패
    } else {
      elig.filter((k) => !ok.has(k)).forEach((k) => { upd[`players/${k}/alive`] = false; upd[`players/${k}/out`] = q.id; eliminated++; });
    }
    const aliveAfter = Object.keys(ps).filter((k) => upd[`players/${k}/alive`] !== undefined ? upd[`players/${k}/alive`] : ps[k].alive);
    const after = aliveAfter.length;
    // 되돌리기용: 바뀌는 사람의 이전 상태만 저장
    const prev = {};
    Object.keys(upd).forEach((path) => {
      const k = path.split('/')[1];
      if (!prev[k]) prev[k] = { alive: !!ps[k].alive, out: ps[k].out || null, rev: ps[k].rev || null };
    });
    if (toSudden) upd['game/gbFail'] = true; // 골든벨 실패 → 서든데스 우승자는 '최후의 1인'
    upd['game/undo'] = { qid: q.id, prev: Object.keys(prev).length ? prev : null };
    upd['game/phase'] = 'reveal';
    upd['game/reveal'] = Object.assign({
      qid: q.id, round: q.round, correct: GB.answerText(q), note: q.note || '', accepts: q.type === 'text' ? GB.acceptShow(q) : null,
      eligible: elig.length, before, after, eliminated, revived, allWrong, toSudden: toSudden || null, failed,
      names: after <= S.showNamesAtOrBelow ? aliveAfter.map((k) => ps[k].name) : null, test: game.testMode || null
    }, extra || {});
    await GB.ref().update(upd);
  }

  async function revealChoice() {
    const q = curQ(); const { ps, as } = await freshData(q);
    const elig = Object.keys(ps).filter((k) => GB.eligible(q, ps[k]));
    const counts = {}; let answered = 0;
    elig.forEach((k) => { const v = GB.validAnswer(game, as[k]); if (v != null) { answered++; const ck = GB.keyOf(v); counts[ck] = (counts[ck] || 0) + 1; } });
    const correct = elig.filter((k) => GB.validAnswer(game, as[k]) === q.answer);
    await commit(q, ps, elig, capRevive(q, correct, as), { counts, answered, revCorrect: correct.length });
  }

  async function revealText() {
    const q = curQ(); const { ps, as } = await freshData(q);
    const ck = loadChecks(q);
    const elig = Object.keys(ps).filter((k) => GB.eligible(q, ps[k]));
    const correct = elig.filter((k) => {
      const v = GB.validAnswer(game, as[k]);
      if (v == null || String(v).trim() === '') return false;
      const key = GB.normalize(v) || String(v);
      return ck[key] !== undefined ? ck[key] : GB.matchesAccept(q, key, !!game.strict);
    });
    await commit(q, ps, elig, capRevive(q, correct, as), { revCorrect: correct.length });
  }

  async function revealNumber() {
    const q = curQ(); const { ps, as } = await freshData(q);
    answers = as;
    const d = numberData(q);
    const w = d.list.find((x) => x.n != null); if (!w) return;
    const showList = d.elig.length <= S.showNamesAtOrBelow;
    const tie = d.list.filter((x) => x.n != null && x.diff === w.diff).length;
    await commit(q, ps, d.elig, [w.k], {
      tie,
      winnerPid: w.k, winnerName: w.name, winnerAnswer: fmt(w.n) + (q.unit || ''),
      list: showList ? d.list.filter((x) => x.n != null).map((x, i) => ({ name: i === 0 ? x.name : '', v: fmt(x.n) + (q.unit || ''), diff: fmt(x.diff) })) : null
    });
  }

  async function ringBell(pid, fail) {
    const p = players[pid]; if (!p) return;
    if (fail) { if (!confirm(`${p.name}님을 최후의 1인(골든벨 실패)으로 발표할까요?`)) return; return GB.ref('game').update({ phase: 'winner', winner: { pid, name: p.name, fail: true }, seq: (game.seq || 0) + 1 }); }
    const pend = Object.values(appeals).filter((a) => a.status === 'pending').length;
    if (pend && !confirm(`아직 처리 안 한 이의신청이 ${pend}건 있어요. 그래도 우승자를 발표할까요?`)) return;
    const nAlive = aliveKeys().length;
    if (nAlive > 1 && !confirm(`아직 생존자가 ${nAlive}명이에요 (진행자가 생존으로 바꾼 사람 포함).\n그래도 ${p.name}님을 우승자로 발표할까요?`)) return;
    if (!p.alive && !confirm(`${p.name}님은 지금 탈락 상태예요. 그래도 우승자로 발표할까요?`)) return;
    if (!pend && nAlive <= 1 && p.alive && !confirm(`${p.name}님을 우승자로 발표할까요?`)) return;
    await GB.ref('game').update({ phase: 'winner', winner: { pid, name: p.name }, seq: (game.seq || 0) + 1 });
  }

  async function togglePlayer(pid) {
    const p = players[pid]; if (!p) return;
    const to = !p.alive;
    if (!confirm(`${p.name}님을 ${to ? '생존(부활)' : '탈락'} 처리할까요?`)) return;
    const cur = (await GB.ref('players/' + pid).get()).val();
    if (!cur || !cur.name) return alert('그 참가자는 방금 나갔어요 (닉네임 변경 등)');
    const upd = {};
    // 공개 화면에서 바꾸면 판정 되돌리기 때 함께 원래대로
    if (game.phase === 'reveal' && game.undo && game.undo.qid === game.qid && !(game.undo.prev && game.undo.prev[pid])) {
      upd[`game/undo/prev/${pid}`] = { alive: !!cur.alive, out: cur.out || null, rev: cur.rev || null };
    }
    Object.entries(to ? { alive: true, late: false, out: null } : { alive: false, late: false }).forEach(([k, v]) => { upd[`players/${pid}/${k}`] = v; });
    await GB.ref().update(upd);
  }

  async function undoReveal() {
    const u = game.undo;
    if (!u || u.qid !== game.qid) return;
    if (!confirm('이 문제의 판정을 취소하고 채점 화면으로 돌아갈까요?\n(탈락·부활 처리가 원래대로 돌아가요)')) return;
    const upd = {};
    Object.entries(u.prev || {}).forEach(([k, p]) => {
      if (!players[k]) return;
      upd[`players/${k}/alive`] = !!p.alive; upd[`players/${k}/out`] = p.out || null; upd[`players/${k}/rev`] = p.rev || null;
    });
    const q = curQ();
    if (q && q.round === 'revival') upd['game/revivalUsed'] = true;
    // 이 문제에서 이의신청으로 부활한 사람은 판정을 다시 하므로 기록만 지움
    Object.entries(players).forEach(([k, p]) => { if (p.appealOk === game.qid) upd[`players/${k}/appealOk`] = null; });
    if (!q || q.round !== 'sudden') upd['game/gbFail'] = null; // 전원 오답 판정을 되돌리면 골든벨 실패도 취소
    upd[`appeals/${game.qid}`] = null;
    upd['game/phase'] = 'locked'; upd['game/reveal'] = null; upd['game/undo'] = null;
    upd['game/seq'] = (game.seq || 0) + 1;
    await GB.ref().update(upd);
    GB.unlockAudio(); GB.sound('undo');
  }
  async function changeSetup(el) {
    if (game.phase !== 'lobby') return;
    const st = Object.assign(GB.defaultSetup(), game.setup || {});
    const k = el.dataset.k;
    if (k === 'difficulty') st.difficulty = el.dataset.v;
    else if (k === 'ox' || k === 'text') {
      const max = (k === 'ox' ? GB.bankOX : GB.bankText).length;
      st[k] = Math.max(0, Math.min(max, (Number(st[k]) || 0) + Number(el.dataset.d)));
    }
    await GB.ref('game').update({ setup: st, playlist: GB.buildPlaylist(st), extras: game.extras || GB.pickExtras() });
  }
  async function reroll() {
    const st = Object.assign(GB.defaultSetup(), game.setup || {});
    await GB.ref('game').update({ setup: st, playlist: GB.buildPlaylist(st), extras: game.extras || GB.pickExtras() });
  }
  // 초기화할 때 같은 조건으로 문제를 새로 뽑음 (리허설에서 본 문제가 본게임에 그대로 나오지 않게)
  const keepSetup = () => {
    const setup = Object.assign(GB.defaultSetup(), game.setup || {});
    const used = GB.nextUsed(game);
    return { phase: 'lobby', seq: (game.seq || 0) + 1, setup, used, playlist: GB.buildPlaylist(setup, used), extras: GB.pickExtras(game.extras), cheersOff: game.cheersOff || null, msgOff: game.msgOff || null, msgAnon: game.msgAnon || null, auto: game.auto != null ? game.auto : null, testMode: game.testMode || null, strict: game.strict || null, endAll: game.endAll || null };
  };

  async function resetKeep() {
    if (!confirm('참가자는 그대로 두고 모두 생존 상태로 처음부터 다시 할까요?')) return;
    const upd = { answers: null, cheers: null, cheerMsgs: null };
    upd.appeals = null;
    Object.keys(players).forEach((k) => { upd[`players/${k}/alive`] = true; upd[`players/${k}/out`] = null; upd[`players/${k}/rev`] = null; upd[`players/${k}/late`] = false; upd[`players/${k}/appealOk`] = null; });
    upd.game = keepSetup();
    Object.keys(checks).forEach((k) => delete checks[k]);
    await GB.ref().update(upd);
  }
  async function resetAll() {
    if (!confirm('⚠️ 게임 초기화: 참가자·답·진행 상태를 모두 지워요. (리허설 후 사용)')) return;
    if (!confirm('정말 모두 지울까요? 참가자는 다시 입장해야 해요.')) return;
    Object.keys(checks).forEach((k) => delete checks[k]);
    await GB.ref().set({ game: Object.assign(keepSetup(), { testMode: null }) }); // 모두 지우기 = 테스트 모드도 끔
  }

  const ACTIONS = {
    open: (el) => openQ(el.dataset.q),
    close: () => confirm('지금 마감할까요? (아직 답을 못 낸 사람은 무응답 처리)') && GB.ref('game').update({ phase: 'locked', deadline: Math.min(game.deadline || Infinity, GB.now()) }),
    revealChoice, revealText, revealNumber, setup: changeSetup, reroll, undo: undoReveal, apOk: appealOk, apNo: appealNo,
    rules: () => GB.ref('game/showRules').set(game.showRules ? null : true),
    bell: (el) => ringBell(el.dataset.pid),
    bellFail: (el) => ringBell(el.dataset.pid, true),
    replay: () => GB.ref('game/seq').set((game.seq || 0) + 1),
    toggle: (el) => togglePlayer(el.dataset.pid),
    openPicked: () => { const id = $('#q-pick').value; if (id && confirm('이 문제를 지금 열까요?')) return openQ(id); },
    toLobby: () => GB.ref('game/showQR').set(game.showQR ? null : true),
    cheers: () => GB.ref().update({ 'game/cheersOff': game.cheersOff ? null : true, cheers: null }),
    testMode: () => GB.ref('game/testMode').set(game.testMode ? null : true),
    unbell: () => confirm('우승 발표를 취소하고 정답 공개 화면으로 돌아갈까요?') && GB.ref('game').update({ phase: 'reveal', winner: null, seq: (game.seq || 0) + 1 }),
    resetKeep, resetAll,
    autoOff: () => confirm('수동 진행으로 바꿀까요? 이제 진행폰에서 직접 공개·다음 문제를 눌러야 해요.') && GB.ref('game').update({ auto: false, autoNextAt: null, autoPause: null }),
    autoOn: () => confirm('자동 진행으로 바꿀까요? TV가 알아서 공개하고 다음 문제로 넘겨요. (이의신청은 받지 않아요)') && GB.ref('game/auto').set(true),
  };

  document.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.tagName === 'INPUT') return;
    const fn = ACTIONS[el.dataset.act]; if (!fn) return;
    if (busy) return;
    busy = true; document.body.classList.add('busy');
    // 연결이 느려 0.7초 넘게 걸리면 '전송 중' 표시 (와이파이가 끊기면 다시 연결될 때 자동 전송됨)
    startSlow();
    try { await fn(el); } catch (err) { alert('오류: ' + err.message); } finally {
      clearTimeout(slowTimer); slowTimer = null; busy = false; document.body.classList.remove('busy', 'pending');
    }
  });
  document.addEventListener('toggle', (e) => { if (e.target.id === 'preview') previewOpen = e.target.open; }, true);
  // 주관식 체크박스 · 마지막 문제 포함
  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset.act2 === 'final' && game.phase === 'lobby') {
      const st = Object.assign(GB.defaultSetup(), game.setup || {}, { includeFinal: el.checked });
      GB.ref('game').update({ setup: st, playlist: GB.buildPlaylist(st), extras: game.extras || GB.pickExtras() });
      return;
    }
    const q = curQ(); if (!q || !el.dataset.act) return;
    const ck = loadChecks(q);
    const changed = [];
    if (el.dataset.act === 'ckVariant') { ck[el.dataset.key] = el.checked; changed.push(el.dataset.key); }
    if (el.dataset.act === 'ckCluster') {
      const d = textData(q); const c = d.clusters[Number(el.dataset.ci)];
      if (c) c.variants.forEach((v) => { ck[v.key] = el.checked; changed.push(v.key); });
    }
    if (changed.length) saveChecks(q, changed);
    const y = window.scrollY; renderMain(true); window.scrollTo(0, y);
  });

  /* 도구: 문제 직접 고르기 */
  $('#q-pick').innerHTML = GB.questions.map((q) =>
    `<option value="${q.id}">${esc((q.round === 'ox' ? 'OX' : q.round === 'text' ? '주관식' : GB.roundLabel(q)) + (q.level ? '·' + GB.LEVEL[GB.levelOf(q)] : '') + ' | ' + q.q.slice(0, 24))}</option>`).join('');
  $('#time-hint').textContent = `기본: OX ${S.timeOX}초 · 주관식 ${S.timeText}초 · 서든데스 ${S.timeNumber}초`;

  // 모두 답을 내면 3초 뒤로 마감을 당김 (그 3초 동안은 답을 바꿀 수 있음)
  function earlyClose() {
    if (game.phase !== 'question' || !game.deadline || game.earlyAt === game.seq) return;
    if (AUTO && !(GB.isAuto(game) && leaseOk)) return; // TV 안 자동 창은 자동 진행일 때만
    const q = curQ(); if (!q) return;
    const now = GB.now(); if (now < (game.startAt || 0)) return;
    const elig = eligKeys(q); if (!elig.length || answeredCount(q) < elig.length) return;
    const newDl = now + 3000; if (game.deadline - newDl < 1000) return;
    const seq = game.seq;
    GB.ref('game').transaction((g) => {
      if (!g || g.phase !== 'question' || g.seq !== seq || g.earlyAt === seq) return;
      if (g.deadline > newDl) { g.deadline = newDl; g.earlyAt = seq; }
      return g;
    }).catch(() => {});
  }

  /* 카운트다운 표시 + 자동 마감 */
  setInterval(() => {
    earlyClose();
    GB.lockIfDue(game);
    const el = $('#h-sec');
    if (el && game.phase === 'question') {
      const pre = game.startAt - GB.now();
      el.textContent = pre > 0 ? '준비 ' + Math.ceil(pre / 1000) : Math.max(0, Math.ceil((game.deadline - GB.now()) / 1000));
    }
  }, 250);
  document.addEventListener('click', () => { GB.unlockAudio(); GB.keepAwake(); }, { once: true });
  /* ---------- 자동 진행 엔진 (AUTO 창에서만 동작) ---------- */
  const AT = Object.assign({ suspense: 1.5, showOX: 9, showText: 12, showRevival: 10, showSudden: 9 }, S.autoTiming || {});
  const DRV = Math.random().toString(36).slice(2);
  let gameLoaded = false, playersLoaded = false, emptySince = 0, suddenRetry = 0; // 서버 데이터를 다 받기 전엔 아무 판단도 안 함
  let leaseOk = false, autoBusy = false, waitKey = '', waitUntil = 0, pausedAt = 0, skipReq = false, lastCmd = 0;
  function renewLease() { // TV가 두 대 열려도 한 대만 진행하도록
    const ref = GB.ref('autoLease');
    Promise.resolve(ref.transaction((l) => {
      const now = GB.now();
      if (!l || l.id === DRV || now - (l.at || 0) > 8000) return { id: DRV, at: now };
      return undefined;
    })).catch(() => {}).then(() => ref.get()).then((s) => { const v = s && s.val(); leaseOk = !!(v && v.id === DRV); }).catch(() => {});
  }
  function showFor(q) {
    if (!q) return AT.showOX;
    if (q.round === 'revival') return AT.showRevival;
    if (q.round === 'sudden') return AT.showSudden;
    return q.type === 'text' ? AT.showText : AT.showOX;
  }
  async function autoStep() {
    const ph = game.phase || 'lobby', q = curQ();
    if (ph === 'locked' && q) {
      if (q.type === 'text') await revealText();
      else if (q.type === 'number') {
        await revealNumber();
        const g = (await GB.ref('game').get()).val() || {};
        if (g.phase === 'locked' && g.qid === q.id) { // 숫자 답이 하나도 없으면 다시 출제 (테스트 모드면 바로 끝)
          if (game.testMode && aliveKeys().length) { await ringBell(aliveKeys()[0]); return; }
          suddenRetry = (suddenRetry || 0) + 1;
          if (suddenRetry > 2) { // 두 번 다시 내도 아무도 안 내면 멈추고 진행자에게 맡김 (무한 반복 방지)
            suddenRetry = 0;
            await GB.ref('game').update({ autoPause: true, autoNote: '서든데스에 아무도 숫자를 안 냈어요 · P로 다시 내기 / S로 초기화' });
            return;
          }
          await openQ(q.id);
        } else suddenRetry = 0;
      } else await revealChoice();
      return;
    }
    if (ph === 'reveal') {
      const r = game.reveal || {}, alive = aliveKeys(), dead = deadKeys().length, n = nextMain();
      const allMode = !!game.endAll && !game.testMode;
      if (r.failed) return ringBell(r.failed, true);
      if (q && q.round === 'sudden' && r.winnerPid) return ringBell(r.winnerPid, !!game.gbFail);
      if (alive.length === 1 && !game.testMode && (!allMode || !n)) return ringBell(alive[0]);
      if (r.toSudden && GB.suddenQ && alive.length > 1) return openQ(GB.suddenQ.id); // 전원 오답 → 바로 서든데스
      if (!Object.keys(players).length) return; // 참가자가 하나도 없으면 멈춤 (탈락만 있으면 테스트 모드가 되살림)
      if (!alive.length && !game.testMode) return;
      if (GB.revivalQ && !game.revivalUsed && dead > 0 && alive.length <= S.revivalMaxAlive && bigGame() && n && n.round !== 'final' && (!q || q.round !== 'sudden')) return openQ(GB.revivalQ.id);
      if (n && (!q || q.round !== 'sudden')) return openQ(n.id);
      if (GB.suddenQ) return openQ(GB.suddenQ.id);
    }
  }
  async function autoTick() {
    if (!AUTO || autoBusy || !gameLoaded || !playersLoaded || !GB.isAuto(game) || !leaseOk) return;
    const ph = game.phase || 'lobby', q = curQ(), now = GB.now();
    const key = ph + ':' + (game.seq || 0) + ':' + (game.qid || '');
    if (key !== waitKey) {
      waitKey = key; skipReq = false;
      if (ph === 'locked') waitUntil = (game.deadline || now) + 4300 + AT.suspense * 1000;
      else if (ph === 'reveal') waitUntil = now + showFor(q) * 1000;
      else waitUntil = 0;
      const nextAt = ph === 'reveal' ? waitUntil : null;
      if ((game.autoNextAt || null) !== nextAt) GB.ref('game/autoNextAt').set(nextAt).catch(() => {});
    }
    if (game.autoPause) { if (!pausedAt) pausedAt = now; return; }
    if (pausedAt) { waitUntil += now - pausedAt; pausedAt = 0; if (ph === 'reveal') GB.ref('game/autoNextAt').set(waitUntil).catch(() => {}); }
    // 참여할 사람이 0명이면 기다리지 않고 바로 대기 화면으로 (테스트 모드는 참가자 기록만 있으면 되살려서 계속)
    if (ph !== 'lobby' && ph !== 'winner') {
      const ps = Object.values(players), aliveN = ps.filter((p) => p.alive).length;
      const qq = curQ(), revEligible = qq && qq.round === 'revival' ? ps.filter((p) => !p.alive && !p.late).length : 0;
      const empty = !aliveN && !revEligible && !(game.testMode && ps.length);
      if (!empty) emptySince = 0;
      else if (!emptySince) emptySince = now; // 순간적인 빈 목록에 속지 않게 2초 동안 계속 0명일 때만
      if (empty && now - emptySince >= 2000) {
        emptySince = 0;
        autoBusy = true;
        GB.ref('game').set(Object.assign(keepSetup(), { emptyEnd: GB.now() })).catch(() => {}).finally(() => { autoBusy = false; });
        return;
      }
    }
    if (ph !== 'locked' && ph !== 'reveal') return;
    // 처리 안 한 이의신청이 있으면 최대 60초까지 다음으로 안 넘어감 (TV에서 인정/반려)
    if (ph === 'reveal' && Object.values(appeals).some((a) => a.status === 'pending') && now < waitUntil + 60000) { if (game.autoNote !== '🙋 이의신청 처리 대기 중') GB.ref('game/autoNote').set('🙋 이의신청 처리 대기 중').catch(() => {}); return; }
    if (game.autoNote === '🙋 이의신청 처리 대기 중') GB.ref('game/autoNote').set(null).catch(() => {});
    if (now < waitUntil && !(skipReq && ph === 'reveal')) return;
    autoBusy = true;
    try { await autoStep(); } catch (e) { console.warn('[자동 진행]', e.message); waitUntil = GB.now() + 3000; } finally { autoBusy = false; }
  }
  function autoCommand(c) { // TV에서 보낸 명령 (시작 · 넘기기)
    if (!c || !c.at || c.at <= lastCmd) return;
    lastCmd = c.at;
    if (!AUTO || !leaseOk || !gameLoaded || !playersLoaded || !GB.isAuto(game) || GB.now() - c.at > 10000) return;
    if (c.c === 'start' && (game.phase || 'lobby') === 'lobby' && GB.mainList.length && !autoBusy) {
      autoBusy = true; openQ(GB.mainList[0].id).catch((e) => console.warn(e)).finally(() => { autoBusy = false; });
    }
    if (c.c === 'skip' && game.phase === 'reveal') skipReq = true;
    // TV에서 이의신청 처리 (자동 진행일 때)
    if ((c.c === 'apOk' || c.c === 'apNo') && c.pid && game.phase === 'reveal' && appeals[c.pid] && appeals[c.pid].status === 'pending' && !autoBusy) {
      autoBusy = true;
      (c.c === 'apOk' ? appealOk : appealNo)({ dataset: { pid: c.pid } }).catch((e) => console.warn(e)).finally(() => { autoBusy = false; waitUntil = Math.max(waitUntil, GB.now() + 4000); });
    }
  }
  if (AUTO) {
    renewLease(); setInterval(renewLease, 3000);
    setInterval(autoTick, 400);
  }

  function startSync() {
  if (AUTO) GB.ref('autoCmd').on('value', (s) => autoCommand(s.val()));
  GB.ref('game').on('value', (s) => {
    game = s.val() || { phase: 'lobby' }; gameLoaded = true;
    GB.applyPlaylist(game);
    // 처음 열었을 때 출제 목록이 없으면 기본 구성으로 만들어 둠
    if (!seeded && (!game.playlist || !game.setup) && (game.phase || 'lobby') === 'lobby') {
      seeded = true;
      const setup = Object.assign(GB.defaultSetup(), game.setup || {});
      GB.ref('game').update({ phase: 'lobby', setup, playlist: GB.buildPlaylist(setup), extras: GB.pickExtras() });
    }
    seeded = true;
    watchAnswers(); renderMain(); renderStatus();
  });
  GB.ref('players').on('value', (s) => { players = s.val() || {}; playersLoaded = true; renderStatus(); renderPlayers(); renderMain(true); });
  GB.ref('online').on('value', (s) => { online = s.val() || {}; renderStatus(); renderPlayers(); });
  }
  startSync();
})();
