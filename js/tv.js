/* =========================================================
   TV 화면(게임판) — 문제 · 카운트다운 · 생존자 수 · 정답 공개 연출
   ※ 틀린 사람 이름은 띄우지 않음. 생존자가 settings.showNamesAtOrBelow 이하일 때만 생존자 이름 표시
   ========================================================= */
(function () {
  'use strict';
  const { $, $$, esc } = GB;
  const S = GB.S;
  const app = $('#app');
  const RING = 2 * Math.PI * 52;

  let game = { phase: 'lobby' }, players = {}, answers = {};
  let earlyShown = null;
  let frozenAlive = null, lastNote = null, ansQ = null, ansRef = null, renderedKey = '', lastSec = null, timers = [], barsReady = false, lastBeat = 0, finalsPlayed = false, aliveHold = null;

  /* 첫 터치: 소리 켜기 + 전체화면 + 화면 꺼짐 방지 */
  const ov = $('#start-overlay');
  ov.addEventListener('click', () => {
    GB.unlockAudio(); GB.keepAwake();
    const el = document.documentElement;
    if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
    ov.remove();
  });

  // DB 구독은 파일 맨 끝(startSync)에서 시작: 모든 함수가 준비된 뒤에 콜백이 오도록

  function watchAnswers() {
    const qid = (game.phase === 'question' || game.phase === 'locked') ? game.qid : null;
    if (qid === ansQ) return;
    if (ansRef) ansRef.off();
    ansQ = qid; answers = {}; ansRef = null;
    if (qid) {
      ansRef = GB.ref('answers/' + qid);
      ansRef.on('value', (s) => { answers = s.val() || {}; live(); });
    }
  }

  const alive = () => Object.values(players).filter((p) => p.alive);
  function stats(q) {
    const elig = Object.entries(players).filter(([, p]) => GB.eligible(q, p));
    let answered = 0; const counts = {};
    elig.forEach(([k]) => {
      const v = GB.validAnswer(game, answers[k]);
      if (v == null || v === '') return;
      answered++; counts[v] = (counts[v] || 0) + 1;
    });
    return { elig: elig.length, answered, counts };
  }
  const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));

  /* ---------- 화면 그리기 ---------- */
  function render() {
    const key = game.phase + ':' + (game.seq || 0) + (game.phase === 'lobby' && game.showRules ? ':rules' : '') + (game.phase === 'lobby' && GB.isAuto(game) ? ':auto' : '') + (game.phase === 'lobby' && game.strict ? ':strict' : '') + (game.phase === 'lobby' && game.endAll ? ':endAll' : '');
    if (key === renderedKey) { live(); return; }
    renderedKey = key; lastSec = null; barsReady = false; aliveHold = null; clearTimers();
    // 마감 화면에서는 생존자 목록을 마감 순간 값으로 고정 (공개 전에 결과가 먼저 비치지 않게)
    frozenAlive = null;
    const q = GB.qById(game.qid);
    document.body.dataset.phase = game.phase;
    document.body.dataset.rules = (game.phase === 'lobby' && game.showRules) ? '1' : '';
    if (game.phase === 'winner') renderWinner();
    else if (game.phase === 'lobby' && game.showRules) renderRules();
    else if (!q || game.phase === 'lobby') renderLobby();
    else if (game.phase === 'question') renderQuestion(q);
    else if (game.phase === 'locked') renderLocked(q);
    else if (game.phase === 'reveal') renderReveal(q, game.reveal || {});
    live();
  }

  function header(q) {
    return `<header class="tv-head">
      <span class="round r-${q.round}">${esc(GB.roundLabel(q))}</span>
      <span class="qnum">${esc(GB.qNumber(q))}</span>
      <span class="alive-pill">생존 <b class="v-alive">0</b>명</span>
    </header>`;
  }
  function optsHtml(q) {
    if (!GB.isChoice(q)) return '';
    return `<div class="opts t-${q.type}">${GB.options(q).map((o) => `
      <div class="opt" data-v="${esc(o)}">
        <span class="mark m-${esc(o)}">${esc(o)}</span>
        <div class="bar"><i></i></div><span class="pct"></span>
      </div>`).join('')}</div>`;
  }

  function renderLobby() {
    const url = new URL('./', location.href).href;
    app.innerHTML = `
    <div class="tv-lobby">
      <div class="lobby-left">
        <div class="bell-big">🔔</div>
        <h1 class="title">${esc(GB.QUIZ.title)}</h1>
        <p class="subtitle">${esc(GB.QUIZ.subtitle || '')}</p>
        <div class="lobby-count"><b id="joined">0</b><span>명 입장</span></div>
        <p class="setup-info" id="setup-info"></p>
        <p class="hint" id="lobby-hint">${GB.isAuto(game) ? '' : '진행자가 시작하면 문제가 나와요'}</p>
        <div class="auto-ctl">${GB.isAuto(game) ? '<button type="button" class="btn btn-gold" data-tv="start">▶ 게임 시작 <small>Enter</small></button>' : ''}<button type="button" class="btn btn-ghost" data-tv="rules">📋 규칙 <small>R</small></button><button type="button" class="btn btn-ghost" data-tv="settings">⚙️ 설정 <small>S</small></button></div>
        <div id="lobby-names" class="chips"></div>
      </div>
      <div class="lobby-right">
        <div class="qr-card"><div id="qr"></div></div>
        <div class="join-url">${esc(url.replace(/^https?:\/\//, ''))}</div>
        <p class="hint">폰 카메라로 QR을 찍어 입장하세요</p>
      </div>
    </div>`;
    try {
      const qr = window.qrcode(0, 'M');
      qr.addData(url); qr.make();
      $('#qr').innerHTML = qr.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
    } catch (e) {
      $('#qr').innerHTML = '<p class="qr-fallback">QR을 만들지 못했어요<br>아래 주소로 접속하세요</p>';
    }
  }

  function renderRules() {
    const total = GB.mainList.length;
    app.innerHTML = `
    <div class="tv-rules">
      <h1 class="rules-title">🔔 게임 규칙</h1>
      <ol class="rules">${GB.rulesList(game).map((r, i) => `<li style="animation-delay:${0.3 + i * 0.35}s"><span>${i + 1}</span>${esc(r)}</li>`).join('')}</ol>
      <p class="rules-foot">${total ? `오늘은 총 <b>${total}</b>문제 · ` : ''}마지막 1명에게 골든벨이 울립니다!</p>
    </div>`;
    GB.sound('ready');
  }

  function renderQuestion(q) {

    const hint = q.type === 'text' ? '✍️ 폰에 답을 입력하세요'
      : q.type === 'number' ? '🔢 숫자로 답하세요 · 정답에 가장 가까운 사람이 우승!'
      : q.round === 'revival' ? (Number(S.revivalMaxRevive) > 0 ? `♻️ 탈락자만 도전! 빨리 맞힌 ${S.revivalMaxRevive}명 부활` : '♻️ 탈락자만 도전! 맞히면 부활') : '';
    app.innerHTML = `
    <div class="tv-stage phase-question r-${q.round}">
      ${header(q)}
      <div class="finals-banner"></div>
      <div class="qtext anim-in ${GB.lenClass(q.q)}">${esc(q.q)}</div>
      ${optsHtml(q)}
      ${hint ? `<div class="input-hint">${hint}</div>` : ''}
      <div class="tv-foot">
        <div class="timer"><svg viewBox="0 0 120 120"><circle class="track" cx="60" cy="60" r="52"/>
          <circle class="prog" cx="60" cy="60" r="52" style="stroke-dasharray:${RING};stroke-dashoffset:0"/></svg>
          <span class="sec">-</span></div>
        <div class="foot-stats">
          <div class="answered">응답 <b class="v-answered">0</b> / <b class="v-elig">0</b></div>
          ${q.round === 'revival' ? '<div class="who">탈락자 도전 중!</div>' : ''}
        </div>
      </div>
      <div class="survivor-names chips"></div>
      <div class="ready"><span></span><small>준비</small></div>
    </div>`;
  }

  function renderLocked(q) {
    app.innerHTML = `
    <div class="tv-stage phase-locked r-${q.round}">
      ${header(q)}
      <div class="qtext small ${GB.lenClass(q.q)}">${esc(q.q)}</div>
      ${GB.isChoice(q) ? optsHtml(q) : `<div class="judging"><div class="dots3"><i></i><i></i><i></i></div>
        <p>${q.type === 'number' ? '정답에 가장 가까운 사람은…' : '채점 중'}</p></div>`}
      <div class="tv-foot"><div class="foot-stats">
        <div class="answered">응답 <b class="v-answered">0</b> / <b class="v-elig">0</b></div></div></div>
      <div class="survivor-names chips"></div>
      <div class="stamp">마감!</div>
    </div>`;
    GB.sound('lock');
    if (GB.isChoice(q)) later(700, () => { barsReady = true; const st = stats(q); fillBars(q, st.counts, st.answered, null); });
  }

  function fillBars(q, counts, total, correct) {
    GB.options(q).forEach((o) => {
      const el = $$('.opt', app).find((e) => e.dataset.v === o);
      if (!el) return;
      const n = counts[o] || 0, p = total ? Math.round(n * 100 / total) : 0;
      el.querySelector('.bar i').style.width = p + '%';
      el.querySelector('.pct').textContent = p + '%';
      if (correct != null) el.classList.add(o === correct ? 'correct' : 'wrong');
    });
  }

  function renderReveal(q, r) {
    const isNum = q.type === 'number';
    aliveHold = r.before != null ? r.before : null; // 연출 전까지 상단 생존 수를 이전 값으로
    const cnt = {}; Object.entries(r.counts || {}).forEach(([k, v]) => { cnt[GB.unkey(k)] = v; });
    r = Object.assign({}, r, { counts: cnt });
    app.innerHTML = `
    <div class="tv-stage phase-reveal r-${q.round}">
      ${header(q)}
      <div class="qtext small ${GB.lenClass(q.q)}">${esc(q.q)}</div>
      ${GB.isChoice(q) ? optsHtml(q) : ''}
      <div class="answer-card"><span class="lbl">정답</span><span class="ans">${esc(r.correct || GB.answerText(q))}</span></div>
      ${r.accepts && r.accepts.length > 1 ? `<div class="note accepts">✅ 정답 인정: ${r.accepts.map(esc).join(' · ')}${game.strict ? ' (엄격 모드)' : ' · 띄어쓰기 상관없음'}</div>` : ''}
      ${r.note ? `<div class="note">${esc(r.note)}</div>` : ''}
      <div class="result-panel">
        ${isNum ? '<div class="sd-result"></div>' : `
        <div class="dots"></div>
        <div class="result-line"><span class="big-num">${r.before || 0}</span><span class="unit">명 ${r.toSudden ? '서든데스' : '생존'}</span></div>`}
        <div class="result-msg"></div>
        <div class="chips names"></div>
      </div>
    </div>`;
    if (GB.isChoice(q)) fillBars(q, r.counts || {}, r.answered || 0, null);
    later(200, () => { GB.sound('correct'); $('.answer-card', app).classList.add('show');
      if (GB.isChoice(q)) fillBars(q, r.counts || {}, r.answered || 0, q.answer); });
    const latest = () => (game.reveal && game.reveal.qid === r.qid) ? Object.assign({}, r, { after: game.reveal.after, eliminated: game.reveal.eliminated }) : r;
    if (isNum) later(1600, () => showSudden(latest()));
    else later(1600, () => showSurvivors(q, latest()));
  }

  function makeDots(q, r) {
    const el = $('.dots', app); if (!el) return;
    const isRev = q.round === 'revival';
    const total = isRev ? (r.before || 0) + (r.eligible || 0) : (r.before || 0);
    const cap = Math.min(total, 60), scale = total ? cap / total : 1;
    const nAlive = Math.round((r.before || 0) * scale);
    const nChange = Math.round((isRev ? r.revived : (r.allWrong ? 0 : r.eliminated)) * scale || 0);
    el.innerHTML = Array.from({ length: cap }, (_, i) => `<i class="${i < nAlive ? 'alive' : 'dead'}"></i>`).join('');
    const pool = $$(isRev ? 'i.dead' : 'i.alive', el).sort(() => Math.random() - 0.5).slice(0, nChange);
    pool.forEach((d, i) => setTimeout(() => d.classList.add(isRev ? 'revive' : 'out'), 80 + i * 60));
    if (!isRev) setTimeout(() => $$('i.alive:not(.out)', el).forEach((d) => d.classList.add('safe')), 300 + nChange * 60);
  }

  function showSurvivors(q, r) {
    aliveHold = null; live();
    makeDots(q, r);
    const num = $('.big-num', app), msg = $('.result-msg', app);
    GB.rollNumber(num, r.before || 0, r.after || 0, 1400);
    let text = '', cls = '';
    if (q.round === 'revival') {
      text = r.revived ? (r.revCorrect > r.revived ? `🎉 정답 ${r.revCorrect}명 중 빨리 낸 ${r.revived}명 부활!` : `🎉 ${r.revived}명 부활!`) : '아쉽게도 부활자가 없어요';
      cls = r.revived ? 'good' : '';
      if (r.revived) GB.sound('revive');
    } else if (!r.eligible) {
      text = '참가자가 없어요 · 폰으로 입장해 주세요'; cls = '';
    } else if (r.allWrong) {
      if (r.toSudden) { text = '😢 전원 오답 · 아쉽게도 골든벨 실패! → 최후의 1인을 가리는 서든데스!!'; cls = 'bad'; GB.sound('wrong'); GB.restartAnim($('.tv-stage', app), 'shake'); }
      else if (r.failed) { text = '💧 오답! 아쉽게 골든벨 도전 실패'; cls = 'bad'; GB.sound('wrong'); GB.restartAnim($('.tv-stage', app), 'shake'); }
      else { text = r.eligible === 1 ? '🔔 마지막 생존자 · 골든벨!' : '😮 전원 오답! 모두 살려 드립니다'; cls = 'good'; GB.sound('revive'); }
    } else if (r.eliminated) {
      text = r.eligible === 1 ? '💧 오답 · 탈락' : `${r.eliminated}명 탈락`; cls = 'bad'; GB.sound('wrong');
      if (r.test) text += ' · 🧪 다음 문제에 다시 참여';
      GB.restartAnim($('.tv-stage', app), 'shake');
    } else {
      text = r.eligible === 1 ? '🎉 정답!' : '🎉 전원 정답!'; cls = 'good'; GB.sound('revive');
    }
    if (r.after === 1 && r.eligible > 1 && !r.test) text += game.endAll ? ' · 최후의 1인! 남은 문제를 다 맞히면 골든벨' : ' · 최후의 1인!';
    if (r.test && r.after <= 1 && q.round !== 'sudden' && q.round !== 'revival' && !r.eliminated) text += ' · 🧪 테스트 모드라서 끝까지 진행합니다';
    msg.textContent = text; msg.className = 'result-msg show ' + cls;
    if (r.names && r.names.length) {
      later(1500, () => {
        const box = $('.names', app);
        box.innerHTML = r.names.map((n, i) => `<span class="chip gold" style="animation-delay:${i * 0.25}s">${esc(n)}</span>`).join('');
        if (r.after === 1) GB.confetti(60);
      });
    }
  }

  function showSudden(r) {
    aliveHold = null; live();
    const box = $('.sd-result', app), msg = $('.result-msg', app);
    if (r.list && r.list.length) {
      box.innerHTML = r.list.map((x, i) => `
        <div class="sd-row ${i === 0 ? 'win' : ''}" style="animation-delay:${(r.list.length - 1 - i) * 0.6}s">
          <span class="rank">${i + 1}</span><span class="nm">${x.name ? esc(x.name) : '<span class="anon">결승 진출자</span>'}</span>
          <span class="val">${esc(x.v)}</span><span class="diff">차이 ${esc(x.diff)}</span></div>`).join('');
    } else if (r.winnerName) {
      box.innerHTML = `<div class="sd-row win"><span class="rank">1</span><span class="nm">${esc(r.winnerName)}</span>
        <span class="val">${esc(r.winnerAnswer)}</span></div>`;
    }
    later(r.list ? r.list.length * 600 + 300 : 600, () => {
      msg.textContent = !r.winnerName ? '응답이 없어요' : r.tie > 1 ? `가장 가까운 답 ${r.tie}명 중 가장 먼저 낸 ${r.winnerName}!` : `가장 가까운 답! ${r.winnerName}`;
      msg.className = 'result-msg show good'; GB.sound('correct');
    });
  }

  function renderWinner() {
    const w = game.winner || {};
    if (w.fail) {
      app.innerHTML = `
    <div class="tv-stage phase-winner">
      <div class="gb-title">최후의 1인</div>
      <div class="winner-name ${Array.from(w.name || '').length > 8 ? 'long' : ''}">${esc(w.name || '')}</div>
      <div class="winner-sub">아쉽게 골든벨은 놓쳤지만 오늘 끝까지 살아남은 한 사람! 🥃</div>
    </div>`;
      GB.sound('fanfare'); later(300, () => GB.confetti(60));
      return;
    }
    app.innerHTML = `
    <div class="tv-stage phase-winner">
      <div class="rays"></div>
      <div class="bell-swing">🔔</div>
      <div class="gb-title">골 든 벨 !</div>
      <div class="winner-name ${Array.from(w.name || '').length > 8 ? 'long' : ''}">${esc(w.name || '')}</div>
      <div class="winner-sub">${esc(S.prizeText || '축하합니다! 오늘의 골든벨 주인공 🥃')}</div>
    </div>`;
    GB.sound('bell');
    later(2800, () => GB.sound('fanfare'));
    later(400, () => GB.confetti(160));
    later(3200, () => GB.confetti(100));
  }

  /* ---------- 실시간 숫자 갱신 ---------- */
  // 게임 도중 QR 겹쳐 띄우기 (늦게 온 사람용)
  function qrOverlay() {
    let ov2 = document.getElementById('qr-overlay');
    // 결승(2~3명) 화면에서는 이름 칩을 가리지 않게 QR을 숨김
    const finalsNow = game.phase !== 'lobby' && GB.isFinals(alive().length);
    if ((game.showQR && game.phase !== 'lobby' && !finalsNow) || (game.phase === 'lobby' && game.showRules)) {
      if (!ov2) {
        const url = new URL('./', location.href).href;
        ov2 = document.createElement('div'); ov2.id = 'qr-overlay';
        let svg = '';
        try { const qr = window.qrcode(0, 'M'); qr.addData(url); qr.make(); svg = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); } catch (e) { /* 주소만 */ }
        ov2.innerHTML = `<div class="qo-card">${svg}</div><div class="qo-txt">${game.phase === 'lobby' ? '아직 안 들어오셨다면<br>QR로 입장' : '늦게 오신 분은 QR로 입장<br><small>관전으로 함께해요</small>'}</div>`;
        document.body.appendChild(ov2);
      }
    } else if (ov2) ov2.remove();
  }

  function live() {
    qrOverlay();
    // 마감~공개 사이: 이번 문제 판정으로 바뀐 사람은 공개 전 상태로 계산 (스포일러 방지), 진행자가 손으로 바꾼 건 바로 반영
    const al = game.phase === 'locked'
      ? Object.values(players).filter((p) => (p.alive && p.rev !== game.qid) || (!p.alive && p.out === game.qid))
      : alive();
    $$('.v-alive', app).forEach((e) => { e.textContent = aliveHold != null ? aliveHold : al.length; });
    const joined = $('#joined');
    const si = $('#setup-info');
    if (si) {
      const st = game.setup || {};
      si.textContent = GB.mainList.length ? `총 ${GB.mainList.length}문제 · ${GB.DIFF[st.difficulty] || ''}` : '';
    }
    if (joined) {
      joined.textContent = Object.keys(players).length;
      const names = $('#lobby-names');
      if (names) names.innerHTML = S.lobbyShowNames
        ? Object.values(players).map((p) => `<span class="chip">${esc(p.name)}</span>`).join('') : '';
    }
    const q = GB.qById(game.qid);
    if (q && (game.phase === 'question' || game.phase === 'locked')) {
      const st = stats(q);
      $$('.v-answered', app).forEach((e) => { e.textContent = st.answered; });
      $$('.v-elig', app).forEach((e) => { e.textContent = st.elig; });
      // 결승 연출 (생존자 수가 들어오는 대로 갱신)
      const stage = $('.phase-question', app);
      if (stage) {
        // 처음부터 2~3명이면(소규모·테스트) 결승 연출 안 함 — 탈락자가 나와서 2~3명이 됐을 때만
        const total = Object.values(players).filter((p) => !p.late).length;
        const fin = GB.isFinals(al.length) && al.length < total && q.round !== 'revival';
        stage.classList.toggle('finals', fin);
        const fb = $('.finals-banner', stage);
        if (fb) fb.textContent = fin ? `🔥 최후의 ${al.length}인` : '';
        const rs = $('.ready small', stage); if (rs) rs.textContent = q.round === 'final' ? '마지막 문제' : '준비';
        if (fin && finalsPlayed !== game.seq) { finalsPlayed = game.seq; GB.sound('finals'); }
      }
      const box = $('.survivor-names', app);
      if (box) box.innerHTML = (al.length && al.length <= S.showNamesAtOrBelow && q.round !== 'revival')
        ? al.map((p) => `<span class="chip gold">${esc(p.name)}</span>`).join('') : '';
      if (game.phase === 'locked' && GB.isChoice(q) && barsReady) fillBars(q, st.counts, st.answered, null);
    }
  }

  /* ---------- 카운트다운 ---------- */
  function loop() {
    requestAnimationFrame(loop);
    if (game.phase !== 'question') return;
    const now = GB.now();
    const ready = $('.ready', app);
    const pre = game.startAt - now;
    if (ready) {
      if (pre > 0) {
        const n = Math.ceil(pre / 1000);
        ready.classList.add('on');
        if (ready.dataset.n !== String(n)) {
          ready.dataset.n = n; ready.firstElementChild.textContent = n;
          GB.restartAnim(ready.firstElementChild, 'zoom'); GB.sound('ready');
        }
      } else if (ready.classList.contains('on') || ready.dataset.started !== String(game.seq)) {
        ready.classList.remove('on'); ready.dataset.started = String(game.seq);
        if (pre > -1500) GB.sound('start'); // 새로고침해서 들어온 경우엔 '땡' 생략
      }
    }
    const durMs = (game.duration || 10) * 1000;
    const remain = Math.max(0, Math.min(durMs, game.deadline - now));
    const sec = Math.ceil(remain / 1000);
    const secEl = $('.sec', app), prog = $('.prog', app), timer = $('.timer', app);
    if (secEl && String(sec) !== secEl.textContent) {
      secEl.textContent = sec;
      if (pre <= 0 && sec <= 5 && sec > 0 && lastSec !== sec) { GB.sound('tick'); GB.restartAnim(timer, 'beat'); }
      GB.restartAnim($('.tv-stage', app), pre <= 0 && sec <= 5 && sec > 0 ? 'urgent-flash' : 'noop');
      lastSec = sec;
    }
    if (prog) prog.style.strokeDashoffset = RING * (1 - remain / durMs);
    if (timer) timer.classList.toggle('urgent', pre <= 0 && sec <= 5);
    // 심장 박동 긴장음: 평소 1초, 마지막 5초는 0.5초 간격
    if (S.tension !== false && pre <= 0 && remain > 0) {
      const gap = sec <= 5 ? 500 : 1000;
      if (now - lastBeat >= gap) { lastBeat = now; GB.sound('beat'); }
    }
  }
  requestAnimationFrame(loop);
  setInterval(() => GB.lockIfDue(game), 400);
  /* ---------- 응원 이모티콘 (익명, 화면 양옆에서 떠오름) ---------- */
  let cheerLayer = null;
  function spawnCheer(emo) {
    if (game.cheersOff) return;
    if (!cheerLayer) { cheerLayer = document.createElement('div'); cheerLayer.id = 'cheer-layer'; document.body.appendChild(cheerLayer); }
    if (cheerLayer.childElementCount > 40) return; // 너무 많으면 건너뜀
    const el = document.createElement('span');
    el.className = 'cheer'; el.textContent = emo;
    const left = Math.random() < 0.5 ? 1 + Math.random() * 8 : 91 + Math.random() * 7; // 양옆 띠에서만 (문제 글자 안 가리게)
    el.style.left = left + 'vw';
    el.style.setProperty('--dx', (Math.random() * 6 - 3).toFixed(1) + 'vw');
    el.style.setProperty('--s', (0.8 + Math.random() * 0.6).toFixed(2));
    el.style.animationDuration = (2.8 + Math.random() * 1.4).toFixed(2) + 's';
    cheerLayer.appendChild(el);
    el.addEventListener('animationend', () => el.remove());
    setTimeout(() => el.remove(), 5000);
  }
  function watchCheers() {
    const list = S.cheers || [];
    if (!list.length) return;
    try {
      const r = GB.ref('cheers');
      if (typeof r.limitToLast !== 'function') return;
      r.limitToLast(30).on('child_added', (s) => {
        const v = s.val();
        if (!v || typeof v.e !== 'number' || !list[v.e]) return;
        if (Math.abs(GB.now() - (Number(v.t) || 0)) > 6000) return; // 새로 들어온 것만
        spawnCheer(list[v.e]);
      });
    } catch (e) { /* 응원은 없어도 게임 진행엔 지장 없음 */ }
  }
  /* ---------- 설정 창 (대기 화면에서 S 또는 ⚙️) : 시작 전에 정하는 것 모음 ---------- */
  let setEl = null;
  function toggleSettings(force) {
    if (!setEl) {
      setEl = document.createElement('div'); setEl.id = 'tv-settings'; setEl.hidden = true;
      document.body.appendChild(setEl);
      setEl.addEventListener('click', (e) => { const b = e.target.closest('[data-st]'); if (b) { b.blur(); settingAct(b.dataset.st, b.dataset.v); } else if (e.target === setEl) toggleSettings(false); });
    }
    const open = force != null ? force : setEl.hidden;
    setEl.hidden = !open;
    if (open) renderSettings();
  }
  let hostQRCache = '';
  function hostQR() { // 진행폰 주소 QR (설정 창에서만 보임)
    if (hostQRCache) return hostQRCache;
    const url = location.href.split('#')[0].split('?')[0].replace(/[^/]*$/, '') + 'host.html';
    try { const q = window.qrcode(0, 'M'); q.addData(url); q.make(); hostQRCache = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); } catch (e) { hostQRCache = `<small>${esc(url)}</small>`; }
    return hostQRCache;
  }
  function renderSettings() {
    if (!setEl || setEl.hidden) return;
    const idle = ['lobby', 'winner'].includes(game.phase || 'lobby'); // 게임 중에는 문제 구성은 못 바꿈
    const st = Object.assign(GB.defaultSetup(), game.setup || {});
    const auto = GB.isAuto(game), ids = GB.playlistIds(game);
    const seg = (key, opts, cur) => `<div class="st-seg">${opts.map(([v, l]) => `<button type="button" data-st="${key}" data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    const step = (label, key, max) => `<div class="st-step"><span>${label}</span><button type="button" data-st="${key}" data-v="-1" ${st[key] <= 0 ? 'disabled' : ''}>−</button><b>${st[key]}</b><button type="button" data-st="${key}" data-v="1" ${st[key] >= max ? 'disabled' : ''}>＋</button><small>/ ${max}</small></div>`;
    setEl.innerHTML = `<div class="st-box" role="dialog" aria-label="설정">
      <div class="st-head"><h2>⚙️ 설정</h2><button type="button" class="st-close" data-st="close">닫기 <small>Esc</small></button></div>
      <div class="st-grid">
        <section><h3>진행 방식</h3>${seg('auto', [['1', '🤖 자동 (진행폰 없이)'], ['0', '📱 수동 (진행폰이 진행)']], auto ? 1 : 0)}
          <p class="st-help">${auto ? 'TV가 알아서 공개하고 다음 문제로 넘겨요. 이의신청은 받지 않아요.' : '진행폰(host.html)으로 시작·공개·다음 문제를 직접 눌러요. 이의신청을 받을 수 있어요.'}</p></section>
        <section><h3>테스트 모드</h3>${seg('test', [['1', '🧪 켜기'], ['0', '끄기']], game.testMode ? 1 : 0)}
          <p class="st-help">혼자서도 끝까지 진행돼요. 생존자가 1명이어도 우승으로 끝내지 않고, 탈락자는 다음 문제에 다시 참여해요.</p></section>
        <section><h3>골든벨 조건</h3>${seg('endAll', [['0', '🏆 최후의 1인'], ['1', '🔔 모든 문제 맞히기']], game.endAll ? 1 : 0)}
          <p class="st-help">${game.endAll ? '1명이 남아도 남은 문제를 계속 풀어요. 마지막 문제까지 다 맞혀야 골든벨! 틀리면 ‘최후의 1인’으로 끝나요.' : '생존자가 1명 남는 순간 그 사람이 골든벨! (남은 문제는 안 풀어요)'}</p></section>
        <section><h3>주관식 채점</h3>${seg('strict', [['0', '너그럽게'], ['1', '🎯 엄격 모드']], game.strict ? 1 : 0)}
          <p class="st-help">${game.strict ? '정답 목록에 있는 표기만 정답 (띄어쓰기·대소문자만 무시). 예: ‘돈 페리뇽’ ✗' : '정답 목록 + 핵심 단어가 들어간 답도 정답. 예: ‘돈 페리뇽’ ✓ (페리뇽 포함)'} 수동 진행이면 진행폰 체크로 최종 판정해요.</p></section>
        <section><h3>응원</h3>${(S.cheers || []).length ? `<p class="st-label">이모티콘</p>${seg('cheers', [['1', '🎉 켜기'], ['0', '끄기']], game.cheersOff ? 0 : 1)}` : ''}
          ${S.cheerText !== false ? `<p class="st-label">응원글 (이름 없이 · 문제 푸는 동안엔 안 보임)</p>${seg('msg', [['1', '💬 켜기'], ['0', '끄기']], game.msgOff ? 0 : 1)}${game.msgOff ? '' : seg('msgName', [['1', '🙋 이름 표시'], ['0', '익명']], game.msgAnon ? 0 : 1)}` : ''}</section>
        ${!idle ? '<section class="wide"><h3>문제 구성</h3><p class="st-help">게임 진행 중이에요. 문제 구성은 대기 화면에서 바꿀 수 있어요. 지금 게임을 멈추려면 아래 초기화를 누르세요.</p></section>' : ''}${!idle ? '' : `<section class="wide"><h3>문제 구성</h3>
          <div class="st-steps">${step('OX', 'ox', GB.bankOX.length)}${step('주관식', 'text', GB.bankText.length)}</div>
          ${seg('cat', Object.entries(GB.CATS), st.cat || 'drink')}
          ${seg('difficulty', Object.entries(GB.DIFF), st.difficulty)}
          ${GB.finalQ ? seg('final', [['1', '마지막 문제 넣기'], ['0', '마지막 문제 빼기']], st.includeFinal ? 1 : 0) : ''}
          <p class="st-sum">총 <b>${ids.length}</b>문제 · 예상 약 ${GB.estimateMinutes(ids)}분 <button type="button" data-st="reroll">🔀 다시 뽑기</button></p></section>`}
        <section><h3>📱 진행폰 연결</h3><div class="st-host"><div class="st-qr">${hostQR()}</div>
          <p class="st-help">진행자 폰으로 찍으면 진행폰 화면이 열려요. 자동 진행이면 진행폰 없이도 돼요. <b>참가자에게는 보여 주지 마세요.</b></p></div></section>
        <section><h3>초기화</h3><div class="st-row"><button type="button" data-st="resetKeep">↺ 처음부터 (참가자 유지)</button><button type="button" class="danger" data-st="resetAll">🧹 모두 지우기</button></div>
          <p class="st-help">리허설이 끝나면 🧹로 참가자까지 지우세요. (🧹는 테스트 모드도 꺼요)</p></section>
      </div></div>`;
  }
  const keepSetupTV = () => {
    const setup = Object.assign(GB.defaultSetup(), game.setup || {});
    const used = GB.nextUsed(game);
    return { phase: 'lobby', seq: (game.seq || 0) + 1, setup, used, playlist: GB.buildPlaylist(setup, used), extras: GB.pickExtras(game.extras), cheersOff: game.cheersOff || null, msgOff: game.msgOff || null, msgAnon: game.msgAnon || null, auto: game.auto != null ? game.auto : null, testMode: game.testMode || null, strict: game.strict || null, endAll: game.endAll || null };
  };
  async function settingAct(k, v) {
    const idle = ['lobby', 'winner'].includes(game.phase || 'lobby');
    if (!idle && ['ox', 'text', 'difficulty', 'final', 'reroll'].includes(k)) return; // 게임 중엔 문제 구성 변경 불가
    const st = Object.assign(GB.defaultSetup(), game.setup || {});
    const saveSetup = () => GB.ref('game').update({ setup: st, playlist: GB.buildPlaylist(st), extras: game.extras || GB.pickExtras() });
    try {
      if (k === 'close') return toggleSettings(false);
      if (k === 'auto') {
        if (v === '0' && GB.isAuto(game) && !confirm('수동 진행으로 바꿀까요?\n이제 진행폰(host.html)에서 직접 시작·공개·다음 문제를 눌러야 해요.\n진행폰이 없으면 게임이 멈춰요.')) return;
        return GB.ref('game').update({ auto: v === '1', autoNextAt: null, autoPause: null });
      }
      if (k === 'test') return GB.ref('game/testMode').set(v === '1' ? true : null);
      if (k === 'endAll') return GB.ref('game/endAll').set(v === '1' ? true : null);
      if (k === 'strict') return GB.ref('game/strict').set(v === '1' ? true : null);
      if (k === 'cheers') return GB.ref().update({ 'game/cheersOff': v === '1' ? null : true, cheers: null });
      if (k === 'msg') return GB.ref().update({ 'game/msgOff': v === '1' ? null : true, cheerMsgs: null });
      if (k === 'msgName') return GB.ref('game/msgAnon').set(v === '1' ? null : true);
      if (k === 'ox' || k === 'text') { const max = (k === 'ox' ? GB.bankOX : GB.bankText).length; st[k] = Math.max(0, Math.min(max, (Number(st[k]) || 0) + Number(v))); return saveSetup(); }
      if (k === 'difficulty') { st.difficulty = v; return saveSetup(); }
      if (k === 'cat') { st.cat = v; return GB.ref('game').update({ setup: st, playlist: GB.buildPlaylist(st), extras: GB.pickExtras() }); }
      if (k === 'final') { st.includeFinal = v === '1'; return saveSetup(); }
      if (k === 'reroll') return saveSetup();
      if (k === 'resetKeep') {
        if (!confirm('참가자는 그대로 두고 모두 생존 상태로 처음부터 다시 할까요?')) return;
        const upd = { answers: null, appeals: null, cheers: null, cheerMsgs: null };
        Object.keys(players).forEach((p) => { upd[`players/${p}/alive`] = true; upd[`players/${p}/out`] = null; upd[`players/${p}/rev`] = null; upd[`players/${p}/late`] = false; upd[`players/${p}/appealOk`] = null; });
        upd.game = keepSetupTV();
        return GB.ref().update(upd);
      }
      if (k === 'resetAll') {
        if (!confirm('⚠️ 참가자·답·진행 상태를 모두 지울까요? 참가자는 다시 입장해야 해요.')) return;
        return GB.ref().set({ game: Object.assign(keepSetupTV(), { testMode: null }) }); // 모두 지우기 = 테스트 모드도 끔
      }
    } catch (e) { console.warn(e); }
  }

  /* ---------- 자동 진행: 숨은 진행 창 + TV 조작 (Enter·클릭·P·R) ---------- */
  // 자동 진행(진행폰 없음)일 때 이의신청을 TV에서 처리 — 이름은 안 보이고 낸 답만
  let tvApQ = null, tvApRef = null, tvAps = {};
  function watchTvAppeals() {
    const q = game.phase === 'reveal' && GB.isAuto(game) ? game.qid : null;
    if (q !== tvApQ) {
      if (tvApRef) tvApRef.off();
      tvApQ = q; tvAps = {}; tvApRef = null;
      if (q) { tvApRef = GB.ref('appeals/' + q); tvApRef.on('value', (s) => { tvAps = s.val() || {}; renderTvAppeals(); }); }
    }
    renderTvAppeals();
  }
  function renderTvAppeals() {
    let box = document.getElementById('tv-appeals');
    const pend = tvApQ ? Object.entries(tvAps).filter(([, a]) => a.status === 'pending') : [];
    if (!pend.length) { if (box) box.remove(); return; }
    if (!box) {
      box = document.createElement('div'); box.id = 'tv-appeals'; document.body.appendChild(box);
      box.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
      box.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-ap]'); if (!b) return;
        b.disabled = true;
        GB.ref('autoCmd').set({ c: b.dataset.ap, pid: b.dataset.pid, at: GB.now() }).catch(() => {});
      });
      GB.sound('appeal');
    }
    const q = GB.qById(tvApQ);
    box.innerHTML = `<h3>🙋 이의신청 ${pend.length}건 <small>정답: ${esc(q ? GB.answerText(q) : '')}</small></h3>
      ${pend.map(([k, a]) => `<div class="tap"><span>낸 답: <b>${esc(a.v || '(무응답)')}</b></span>
        <button type="button" data-ap="apOk" data-pid="${esc(k)}">✅ 인정</button><button type="button" data-ap="apNo" data-pid="${esc(k)}">✖ 반려</button></div>`).join('')}
      <p>마우스로 눌러 주세요 · 처리할 때까지 다음 문제로 안 넘어가요 (최대 1분)</p>`;
  }

  function autoInit() {
    const f = document.createElement('iframe');
    f.src = 'host.html?pc=1&auto=1'; f.title = '자동 진행'; f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
    f.style.cssText = 'position:fixed;width:1px;height:1px;left:-10px;top:-10px;border:0;opacity:0;pointer-events:none';
    document.body.appendChild(f);
    const chip = document.createElement('div'); chip.id = 'auto-chip'; chip.hidden = true; document.body.appendChild(chip);
    const wchip = document.createElement('button'); wchip.type = 'button'; wchip.id = 'winner-chip'; wchip.dataset.tv = 'settings'; wchip.innerHTML = '⚙️ 다시 하기·설정 <small>S</small>'; wchip.hidden = true; document.body.appendChild(wchip);
    const tchip = document.createElement('div'); tchip.id = 'test-chip'; tchip.textContent = '🧪 테스트 모드라서 끝까지 진행합니다'; tchip.hidden = true; document.body.appendChild(tchip);
    const tvNotice = (t) => {
      let n = document.getElementById('tv-notice');
      if (!n) { n = document.createElement('div'); n.id = 'tv-notice'; document.body.appendChild(n); }
      n.textContent = t; n.classList.remove('show'); void n.offsetWidth; n.classList.add('show');
      clearTimeout(n._t); n._t = setTimeout(() => n.classList.remove('show'), 3500);
    };
    window.__tvNotice = tvNotice;
    const cmd = (c) => GB.ref('autoCmd').set({ c, at: GB.now() }).catch(() => {});
    const act = (k) => {
      const ph = game.phase || 'lobby';
      if (k === 'settings') { toggleSettings(); return; }
      if (k === 'rules' && ph === 'lobby') { GB.ref('game/showRules').set(game.showRules ? null : true); return; }
      if (k === 'test') { if (ph === 'lobby') GB.ref('game/testMode').set(game.testMode ? null : true); return; }
      if (!GB.isAuto(game)) return;
      if (k === 'start' && ph === 'lobby') { if (!Object.values(players).some((p) => p.alive)) { tvNotice('참여할 참가자가 없어요 · 폰으로 QR을 찍어 입장해 주세요'); return; } cmd('start'); }
      else if (k === 'start' && ph === 'reveal') cmd('skip');
      else if (k === 'rules' && ph === 'lobby') GB.ref('game/showRules').set(game.showRules ? null : true);
      else if (k === 'pause' && (ph === 'reveal' || ph === 'locked')) GB.ref('game').update({ autoPause: game.autoPause ? null : true, autoNote: null });
    };
    document.addEventListener('keydown', (e) => {
      if (ov && document.body.contains(ov)) { e.preventDefault(); ov.click(); return; } // 첫 키 = 소리 켜기 (리모컨·키보드)
      // 한/영 상태와 상관없이 '키 위치'로 인식 (한글 입력 중이면 e.key가 'Process'로 올 수 있음)
      const c = e.code || '', k = e.key;
      const is = (code, ...keys) => c === code || keys.includes(k);
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return; // 꾹 누름·단축키(Ctrl+Shift+R 등)는 무시
      const settingsOpen = setEl && !setEl.hidden;
      if (settingsOpen && !is('Escape', 'Escape') && !is('KeyS', 's', 'S', 'ㄴ')) return; // 설정 창이 열려 있으면 다른 키는 무시
      if (is('Enter', 'Enter') || is('NumpadEnter') || is('Space', ' ') || is('ArrowRight', 'ArrowRight') || is('PageDown', 'PageDown')) { e.preventDefault(); act('start'); }
      else if (is('KeyP', 'p', 'P', 'ㅔ')) act('pause');
      else if (is('KeyR', 'r', 'R', 'ㄱ')) act('rules');
      else if (is('KeyT', 't', 'T', 'ㅅ')) act('test');
      else if (is('KeyS', 's', 'S', 'ㄴ')) act('settings');
      else if (is('Escape', 'Escape') && settingsOpen) toggleSettings(false);
    });
    document.addEventListener('click', (e) => { const b = e.target.closest('[data-tv]'); if (b) { act(b.dataset.tv); b.blur(); } });
    // 버튼을 누른 뒤 포커스가 남으면 Enter·Space가 그 버튼을 한 번 더 눌러 두 번 동작함 → 포커스를 남기지 않음
    document.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
    // 공개 화면: 다음까지 남은 시간 / 일시정지 표시
    setInterval(() => {
      tchip.hidden = !game.testMode || game.phase === 'winner';
      // 설정 버튼은 항상 (마우스로 눌러도 됨): 우승 화면에선 크게, 나머지는 작게
      wchip.hidden = !!(setEl && !setEl.hidden);
      const wtxt = game.phase === 'winner' ? '⚙️ 다시 하기·설정 <small>S</small>' : '⚙️ <small>S</small>';
      if (wchip.innerHTML !== wtxt) wchip.innerHTML = wtxt;
      const on = GB.isAuto(game) && (game.phase === 'reveal' || game.phase === 'locked');
      if (!on) { chip.hidden = true; return; }
      chip.hidden = false;
      if (game.autoPause) { chip.className = 'paused'; chip.textContent = game.autoNote ? '⏸ ' + game.autoNote : '⏸ 일시정지 · P로 계속'; return; }
      chip.className = '';
      const left = game.phase === 'reveal' && game.autoNextAt ? Math.max(0, Math.ceil((game.autoNextAt - GB.now()) / 1000)) : null;
      chip.textContent = left != null ? `🤖 다음까지 ${left}초 · Enter 넘기기 · P 멈춤` : '🤖 자동 진행 · P 멈춤';
    }, 250);
  }
  /* 응원글: 오른쪽 아래에 최대 3개까지 쌓였다 사라짐 (이름 없음) */
  let msgBox = null;
  function showMsg(text, name) {
    if (game.msgOff || S.cheerText === false) return;
    if (!['lobby', 'reveal', 'winner'].includes(game.phase || 'lobby')) return; // 문제·마감 중에는 안 띄움
    if (!msgBox) { msgBox = document.createElement('div'); msgBox.id = 'msg-box'; document.body.appendChild(msgBox); }
    const el = document.createElement('div'); el.className = 'tv-msg';
    el.innerHTML = '<span>💬</span>' + (name && !game.msgAnon ? `<b class="msg-name">${esc(String(name).slice(0, 12))}</b>` : '') + esc(String(text).slice(0, 30));
    msgBox.appendChild(el);
    while (msgBox.children.length > 3) msgBox.firstElementChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 600); }, 7000);
  }
  function watchMsgs() {
    if (S.cheerText === false) return;
    try {
      const r = GB.ref('cheerMsgs');
      if (typeof r.limitToLast !== 'function') return;
      r.limitToLast(10).on('child_added', (s) => {
        const v = s.val();
        if (!v || typeof v.m !== 'string' || !v.m.trim()) return;
        if (Math.abs(GB.now() - (Number(v.t) || 0)) > 8000) return;
        showMsg(v.m, v.n);
      });
    } catch (e) { /* 없어도 진행엔 지장 없음 */ }
  }
  function startSync() {
  watchCheers();
  watchMsgs();
  autoInit();
  GB.ref('game').on('value', (s) => {
    game = s.val() || { phase: 'lobby' }; GB.applyPlaylist(game); watchAnswers(); render(); renderSettings(); watchTvAppeals();
    if (game.phase === 'question' && game.earlyAt === game.seq && earlyShown !== game.seq) { // 모두 답함 → 마감 당김 안내
      earlyShown = game.seq;
      $$('.tv-toast', app).forEach((e) => e.remove());
      const t = document.createElement('div'); t.className = 'tv-toast'; t.textContent = '✅ 모두 답했어요 · 3초 뒤 마감!';
      app.appendChild(t); setTimeout(() => t.remove(), 3200);
    }
    if ((game.phase === 'question' || game.phase === 'locked') && msgBox) msgBox.innerHTML = ''; // 문제가 시작되면 남은 응원글은 바로 지움
    if (game.phase === 'lobby' && game.emptyEnd && GB.now() - game.emptyEnd < 8000 && window.__tvNotice) window.__tvNotice('참여할 참가자가 없어 대기 화면으로 돌아왔어요 · 폰으로 입장해 주세요');
    // 이의신청 인정 알림 (이름 없이)
    const note = game.appealNote;
    if (lastNote === null) lastNote = note ? note.id : 0;
    else if (note && note.id !== lastNote) {
      lastNote = note.id;
      if (game.phase === 'reveal' && note.qid === game.qid) {
        aliveHold = null; live();
        // 결과판 숫자·문구도 새 생존 수로
        const setBig = () => { const bn = $('.big-num', app); if (bn && note.after != null) bn.textContent = note.after; };
        setBig(); later(1700, setBig); // 숫자 굴리기 연출이 끝난 뒤에도 새 값 유지
        const rm = $('.result-msg', app), r2 = game.reveal || {};
        const un = $('.result-line .unit', app); if (un) un.textContent = '명 생존';
        if (rm && r2.eliminated != null && !r2.allWrong && r2.round !== 'revival') { rm.textContent = r2.eliminated ? `${r2.eliminated}명 탈락` : (r2.eligible === 1 ? '🎉 정답!' : '🎉 전원 정답!'); rm.className = 'result-msg show ' + (r2.eliminated ? 'bad' : 'good'); }
        else if (rm) rm.textContent = rm.textContent.replace(/ · 최후의 1인!.*$/, '');
        const nb = $('.names', app); if (nb) nb.innerHTML = ''; // 이름 칩은 지움 (누가 살아났는지 안 보이게)
        if (r2.round !== 'revival' && r2.eliminated != null) { // 탈락 점도 줄이기
          const outs = $$('.dots i.out', app), dotsN = $$('.dots i', app).length;
          const want = r2.eliminated ? Math.max(1, Math.round(r2.eliminated * dotsN / Math.max(r2.before || 1, 1))) : 0;
          outs.slice(0, Math.max(0, outs.length - want)).forEach((d) => { d.classList.remove('out'); d.classList.add('safe'); });
          $$('.dots i.alive:not(.out)', app).slice(0, Math.max(0, want - outs.length)).forEach((d) => { d.classList.remove('safe'); d.classList.add('out'); });
        }
        $$('.tv-toast', app).forEach((e) => e.remove());
        const t = document.createElement('div');
        t.className = 'tv-toast'; t.textContent = note.kind === 'fix' ? '🙋 이의신청 인정 · 정답자가 나와 골든벨 실패 취소!' : '🙋 이의신청 인정 · 1명 다시 생존';
        app.appendChild(t); setTimeout(() => t.remove(), 4200);
        GB.sound('revive');
      }
    }
  });
  GB.ref('players').on('value', (s) => {
    const before = Object.keys(players).length;
    players = s.val() || {};
    if (game.phase === 'lobby' && Object.keys(players).length > before && before > 0) GB.sound('join');
    live();
  });
  }
  startSync();
})();
