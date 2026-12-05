/* =========================================================
   참가자폰 — 닉네임 입장 · 답 내기 · 내 결과 · 관전 모드
   같은 닉네임으로 다시 들어오면 상태가 이어집니다 (폰에 닉네임 저장).
   ========================================================= */
(function () {
  'use strict';
  const { $, $$, esc } = GB;
  const S = GB.S;
  if (!GB.phoneGate('player')) return; // PC에서 열면 안내만
  const app = $('#app');
  const LS = 'goldenbell_name';
  // 이 폰을 구별하는 표식 (같은 닉네임을 다른 사람이 쓰는 걸 막기 위함)
  let DEV = localStorage.getItem('goldenbell_dev');
  if (!DEV) { DEV = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('goldenbell_dev', DEV); }

  let cheerBar = null, lastCheer = 0, msgSheet = null, lastMsg = 0; // 응원 버튼 · 응원글
  let sendState = null, apSending = false; // 서버가 실제로 받았는지 (로컬 반영과 구분)
  let pid = null, me = null, game = { phase: 'lobby' }, myAns = null, myAppeal = null, apRef = null, apQ = null;
  let myAnsRef = null, myAnsQ = null, key = '', fxKey = '', renderTimer = null;
  let meRef = null, gameRef = null;

  document.addEventListener('click', () => { GB.unlockAudio(); GB.keepAwake(); }, { once: true });

  const saved = localStorage.getItem(LS);
  if (saved) enter(saved, true); else showJoin();

  /* ---------- 입장 ---------- */
  function showJoin(msg) {
    detach(); cheerUpdate(false);
    app.innerHTML = `
    <div class="p-screen join">
      <div class="bell">🔔</div>
      <h1>${esc(GB.QUIZ.title)}</h1>
      <p class="sub">${esc(GB.QUIZ.subtitle || '')}</p>
      <form id="jf" autocomplete="off">
        <input id="nick" maxlength="24" placeholder="닉네임 (최대 12자)" enterkeyhint="go" value="${esc(localStorage.getItem(LS) || '')}">
        <button class="btn btn-gold big" type="submit">입장하기</button>
      </form>
      <p class="err">${esc(msg || '')}</p>
      <p class="hint">화면이 꺼지거나 새로고침해도<br>같은 닉네임으로 들어오면 이어서 할 수 있어요</p>
    </div>`;
    $('#jf').onsubmit = (e) => {
      e.preventDefault();
      const n = $('#nick').value.trim();
      if (!n) { const e = $('.err', app); if (e) e.textContent = '닉네임을 입력해 주세요'; return; }
      enter(n, false);
    };
  }

  async function enter(name, auto) {
    name = Array.from(String(name).trim()).slice(0, 12).join('').trim();
    if (!name) return showJoin('닉네임을 입력해 주세요');
    const k = GB.playerKey(name);
    if (/^(__proto__|constructor|prototype|hasownproperty|tostring|valueof)$/.test(k)) return showJoin('이 닉네임은 쓸 수 없어요. 다른 닉네임을 써 주세요');
    app.innerHTML = '<div class="p-screen center"><div class="spinner"></div><p>접속 중…</p></div>';
    try {
      const snap = await GB.ref('players/' + k).get();
      if (snap.exists()) {
        const rec = snap.val() || {};
        if (rec.dev && rec.dev !== DEV) {
          // 다른 폰에서 쓰는 닉네임: 폰을 바꾼 본인만 이어받도록 분명하게 확인
          if (!confirm(`"${name}"은(는) 다른 폰에서 이미 쓰고 있는 닉네임이에요.\n\n폰을 바꾼 본인이 맞을 때만 [확인]을 누르세요.\n처음 들어오는 거라면 [취소]를 누르고 다른 닉네임을 쓰세요.`)) {
            localStorage.removeItem(LS);
            return showJoin('이미 쓰고 있는 닉네임이에요. 다른 닉네임을 입력해 주세요');
          }
          await GB.ref('players/' + k + '/dev').set(DEV);
        } else if (!rec.dev) {
          await GB.ref('players/' + k + '/dev').set(DEV);
        }
      } else {
        const g = (await GB.ref('game').get()).val() || { phase: 'lobby' };
        const late = !!(g.phase && g.phase !== 'lobby');
        await GB.ref('players/' + k).set({ name, alive: !late, late, dev: DEV, joinedAt: GB.TS });
      }
    } catch (err) {
      return showJoin('접속하지 못했어요. 인터넷 연결을 확인해 주세요.');
    }
    pid = k; localStorage.setItem(LS, name);
    attach();
  }

  function onConnected(s) {
    if (!s.val() || !pid) return;
    const r = GB.ref('online/' + pid);
    r.onDisconnect().remove();
    r.set(true);
  }
  function attach() {
    GB.keepAwake();
    GB.db.ref('.info/connected').on('value', onConnected);
    meRef = GB.ref('players/' + pid);
    meRef.on('value', (s) => {
      me = s.val();
      if (!me) { pid = null; return showJoin('게임이 초기화되었어요. 다시 입장해 주세요.'); }
      if (me.dev && me.dev !== DEV) { pid = null; localStorage.removeItem(LS); return showJoin('이 닉네임을 다른 폰에서 이어받았어요. 이 폰에서는 다른 닉네임으로 들어와 주세요.'); }
      schedule();
    });
    gameRef = GB.ref('game');
    gameRef.on('value', (s) => { game = s.val() || { phase: 'lobby' }; GB.applyPlaylist(game); watchMyAnswer(); schedule(); });
  }
  function detach() {
    GB.db.ref('.info/connected').off('value', onConnected);
    if (meRef) meRef.off(); if (gameRef) gameRef.off(); if (myAnsRef) myAnsRef.off(); if (apRef) apRef.off();
    apRef = null; apQ = null;
    meRef = gameRef = myAnsRef = null; myAnsQ = null; me = null; key = '';
  }

  // 내 이의신청 상태 (정답 공개 단계에서만)
  function watchMyAppeal() {
    const q = game.phase === 'reveal' ? game.qid : null;
    if (q === apQ) return;
    if (apRef) apRef.off();
    apQ = q; myAppeal = null; apRef = null;
    if (q && pid) {
      apRef = GB.ref(`appeals/${q}/${pid}`);
      apRef.on('value', (s) => { myAppeal = s.val(); schedule(); });
    }
  }
  function watchMyAnswer() {
    watchMyAppeal();
    const q = ['question', 'locked', 'reveal'].includes(game.phase) ? game.qid : null;
    if (q === myAnsQ) return;
    if (myAnsRef) myAnsRef.off();
    myAnsQ = q; myAns = null; myAnsRef = null; sendState = null;
    if (q && pid) {
      myAnsRef = GB.ref(`answers/${q}/${pid}`);
      myAnsRef.on('value', (s) => { myAns = s.val(); if (game.phase === 'question') updateMine(); else { key = ''; schedule(); } });
    }
  }

  // 게임 상태와 내 상태가 거의 동시에 바뀌므로 잠깐 모았다가 한 번에 그림
  function schedule() { clearTimeout(renderTimer); renderTimer = setTimeout(render, 80); }

  /* ---------- 화면 ---------- */
  function topbar() {
    return `<div class="p-top"><span class="me">${esc(me.name)}</span>
      <span class="state ${me.alive ? 'alive' : 'spect'}">${me.alive ? '생존' : '👀 관전'}</span></div>`;
  }

  /* ---------- 응원 이모티콘 (익명) ---------- */
  function cheerUpdate(show) {
    const list = S.cheers || [];
    const emo = list.length > 0 && !game.cheersOff;
    // 응원글: 대기·정답 공개·우승 화면에서만 (문제·마감 중에는 답을 흘릴 수 있어 막음)
    const msgOk = S.cheerText !== false && !game.msgOff && ['lobby', 'reveal', 'winner'].includes(game.phase || 'lobby');
    show = show && (emo || msgOk);
    document.body.classList.toggle('cheer-on', !!show);
    if (!show) { if (cheerBar) cheerBar.hidden = true; closeMsg(); return; }
    if (!cheerBar) {
      cheerBar = document.createElement('div'); cheerBar.className = 'cheer-bar';
      cheerBar.innerHTML = list.map((e, i) => `<button type="button" data-ci="${i}" aria-label="응원 ${esc(e)}">${esc(e)}</button>`).join('') +
        '<button type="button" class="msg-btn" data-msg="1" aria-label="응원글 쓰기">💬</button>';
      cheerBar.addEventListener('click', (ev) => {
        if (ev.target.closest('[data-msg]')) { openMsg(); return; }
        const b = ev.target.closest('[data-ci]'); if (!b) return;
        const now = Date.now();
        if (now - lastCheer < 1200) { b.classList.add('wait'); setTimeout(() => b.classList.remove('wait'), 300); return; }
        lastCheer = now;
        GB.restartAnim(b, 'sent');
        try { const r = GB.ref('cheers'); if (typeof r.push === 'function') r.push({ e: Number(b.dataset.ci), t: GB.TS }).catch(() => {}); } catch (e) { /* 응원은 실패해도 조용히 */ }
      });
      document.body.appendChild(cheerBar);
    }
    cheerBar.hidden = false;
    cheerBar.querySelectorAll('[data-ci]').forEach((x) => { x.hidden = !emo; });
    const mb = cheerBar.querySelector('[data-msg]'); if (mb) mb.hidden = !msgOk;
    if (!msgOk) closeMsg();
  }
  /* 응원글 (이름 없이 TV에 잠깐 떠요) */
  function closeMsg() { if (msgSheet) { msgSheet.remove(); msgSheet = null; } }
  function openMsg() {
    if (msgSheet) { closeMsg(); return; }
    const wait = Math.ceil((lastMsg + 15000 - Date.now()) / 1000);
    if (wait > 0) { toast(`응원글은 ${wait}초 뒤에 다시 쓸 수 있어요`); return; }
    msgSheet = document.createElement('form'); msgSheet.className = 'msg-sheet'; msgSheet.autocomplete = 'off';
    msgSheet.innerHTML = `<p>💬 응원글 · ${game.msgAnon ? '<b>이름 없이</b>' : `<b>${esc(me && me.name ? me.name : '내 이름')}</b> 이름과 함께`} TV에 잠깐 떠요</p>
      <div class="msg-row"><input maxlength="30" placeholder="예: 다들 파이팅! 🥃" enterkeyhint="send"><button type="submit" class="btn btn-gold">보내기</button></div>
      <button type="button" class="msg-cancel">닫기</button>`;
    document.body.appendChild(msgSheet);
    const inp = msgSheet.querySelector('input'); setTimeout(() => inp.focus(), 50);
    msgSheet.querySelector('.msg-cancel').onclick = closeMsg;
    msgSheet.onsubmit = (e) => {
      e.preventDefault();
      const m = inp.value.replace(/\s+/g, ' ').trim().slice(0, 30);
      if (!m) { inp.focus(); return; }
      lastMsg = Date.now();
      try { const r = GB.ref('cheerMsgs'); if (typeof r.push === 'function') r.push({ m, n: me && me.name ? String(me.name).slice(0, 12) : null, t: GB.TS }).catch(() => {}); } catch (err) { /* 조용히 */ }
      closeMsg(); toast(game.msgAnon ? 'TV에 띄웠어요 (이름 없이)' : 'TV에 띄웠어요');
    };
  }
  function render() {
    if (!me || !pid) { cheerUpdate(false); return; }
    // 답을 내야 하는 동안에는 응원 버튼을 숨김 (관전·대기·마감·공개·우승 때만)
    { const q0 = GB.qById(game.qid); cheerUpdate(!(game.phase === 'question' && q0 && GB.eligible(q0, me)) && !(!q0 && game.phase !== 'lobby' && game.phase !== 'winner' && game.qid)); }
    const q = GB.qById(game.qid);
    const elig = q ? GB.eligible(q, me) : false;
    const k = [game.phase, game.seq || 0, elig ? 1 : 0, me.alive ? 1 : 0, game.showRules ? 1 : 0, myAppeal ? myAppeal.status : '', me.appealOk || ''].join(':');
    if (k === key) { updateMine(); return; }
    key = k;
    if (game.phase === 'winner') return viewWinner();
    if (!q && game.phase !== 'lobby' && game.phase !== 'winner' && game.qid) return viewStale();
    if (!q || game.phase === 'lobby') return viewLobby();
    if (game.phase === 'question') return elig ? viewAnswer(q) : viewSpectate(q);
    if (game.phase === 'locked') return viewLocked(q, elig);
    if (game.phase === 'reveal') return viewReveal(q);
  }

  function viewStale() {
    app.innerHTML = `${topbar()}
    <div class="p-screen center"><div class="pulse-ring">🔄</div>
      <h2>새로고침이 필요해요</h2><p>문제 파일이 예전 것이에요. 화면을 아래로 당기거나 새로고침해 주세요.</p>
      <button class="btn btn-gold big" id="reload">새로고침</button></div>`;
    $('#reload').onclick = () => location.reload();
  }

  function viewLobby() {
    app.innerHTML = `${topbar()}
    <div class="p-screen center">
      <div class="pulse-ring">🥃</div>
      <h2>${esc(me.name)}님, 입장 완료!</h2>
      <p>${me.late ? '게임이 이미 진행 중이라 관전으로 함께해요' : '곧 시작해요. TV를 봐 주세요'}</p>
      <details class="p-rules" ${game.showRules ? 'open' : ''}><summary>📋 게임 규칙</summary>
        <ol>${GB.rulesList(game).map((r) => `<li>${esc(r)}</li>`).join('')}</ol></details>
      <p class="muted small">이 화면은 그대로 두셔도 돼요</p>
      ${game.phase === 'lobby' || !game.qid ? '<button class="link" id="rename">닉네임 바꾸기</button>' : ''}
    </div>`;
    const rn = $('#rename');
    if (rn) rn.onclick = async () => {
      if (!confirm('닉네임을 바꿀까요?')) return;
      const k = pid; detach();
      await GB.ref('players/' + k).remove(); await GB.ref('online/' + k).remove();
      localStorage.removeItem(LS); showJoin();
    };
  }

  const cdHtml = () => `<div class="cd"><div class="cd-bar"><i></i></div><span class="cd-sec">-</span></div>`;
  const roundHtml = (q) => `<div class="p-round r-${q.round}">${esc(GB.roundLabel(q))} <span>${esc(GB.qNumber(q))}</span></div>`;

  function viewAnswer(q) {
    let input = '';
    if (GB.isChoice(q)) {
      input = `<div class="choice t-${q.type}">${GB.options(q).map((o) =>
        `<button class="ch" data-v="${esc(o)}"><span>${esc(o)}</span></button>`).join('')}</div>`;
    } else {
      const num = q.type === 'number';
      input = `<form class="txt" id="tf" autocomplete="off">
        <div class="in-wrap"><input id="ans" maxlength="40" autocapitalize="off" autocorrect="off" spellcheck="false" ${num ? 'inputmode="text" placeholder="숫자로 입력 (예: 1887, 26만)"' : 'placeholder="정답 입력"'} enterkeyhint="send">
        ${num && q.unit ? `<span class="unit">${esc(q.unit)}</span>` : ''}</div>
        <button class="btn btn-gold big" type="submit">제출</button></form>`;
    }
    app.innerHTML = `${topbar()}
    <div class="p-q">
      ${cdHtml()}${roundHtml(q)}
      <div class="p-qtext">${esc(q.q)}</div>
      ${q.round === 'revival' ? `<div class="rev-banner">♻️ 패자부활 기회! ${Number(S.revivalMaxRevive) > 0 ? `빨리 맞힌 ${S.revivalMaxRevive}명이 부활해요` : '맞히면 부활해요'}</div>` : ''}
      ${input}
      <div class="mine"></div>
      <div class="p-ready"><span></span></div>
    </div>`;
    $$('.ch', app).forEach((b) => { b.onclick = () => submit(b.dataset.v); });
    const tf = $('#tf');
    if (tf) tf.onsubmit = (e) => {
      e.preventDefault();
      const v = $('#ans').value.trim();
      if (!v) return;
      if (q.type === 'number' && GB.parseNumber(v) == null) { $('#ans').blur(); return toast('숫자로 입력해 주세요 (예: 1887, 26만)'); }
      submit(v);
      $('#ans').blur();
    };
    updateMine();
  }

  function viewSpectate(q) {
    app.innerHTML = `${topbar()}
    <div class="p-q spect">
      <div class="spect-banner">👀 관전 모드 · 함께 맞혀 보세요</div>
      ${cdHtml()}${roundHtml(q)}
      <div class="p-qtext">${esc(q.q)}</div>
      ${GB.isChoice(q) ? `<div class="choice t-${q.type} ghost">${GB.options(q).map((o) => `<div class="ch"><span>${esc(o)}</span></div>`).join('')}</div>` : ''}
      <p class="muted center">${q.round === 'revival' ? (me.late ? '패자부활 문제예요 · 함께 맞혀 봐요' : '이번 문제는 탈락자만 풀어요 · 응원해 주세요!') : me.late ? '이번 판은 관전으로 함께해요' : (GB.revivalQ && !game.revivalUsed && q.round !== 'sudden' && q.round !== 'final') ? '패자부활전이 열리면 다시 도전할 수 있어요' : '끝까지 함께 맞혀 봐요'}</p>
      <div class="p-ready"><span></span></div>
    </div>`;
  }

  function viewLocked(q, elig) {
    app.innerHTML = `${topbar()}
    <div class="p-screen center">
      <div class="stamp">마감!</div>
      ${elig ? `<p>내 답</p><div class="my-final">${myAns ? esc(myAns.v) : '미제출'}</div>${myAns && GB.validAnswer(game, myAns) == null ? '<p class="muted small">⚠️ 마감 뒤에 도착해 인정되지 않을 수 있어요</p>' : ''}` : '<p>정답 공개를 기다리는 중</p>'}
      <p class="muted">결과는 TV에서 함께 확인해요</p>
    </div>`;
    const vk = 'L:' + (game.seq || 0);
    if (vk !== fxKey) { fxKey = vk; GB.vibrate(40); }
  }

  function resultOf(q) {
    const r = game.reveal || {};
    if (me.appealOk === q.id) return 'appealok';
    if (me.out === q.id) return q.round === 'sudden' ? 'sdout' : 'out';
    if (me.rev === q.id) return 'rev';
    if (q.round === 'revival') return (!me.alive && myAns) ? (myAns.v === q.answer ? 'revslow' : 'revfail') : 'spect';
    if (!me.alive) return 'spect';
    if (q.round === 'sudden') return r.winnerPid === pid ? 'win' : 'ok';
    if (r.failed) return r.failed === pid ? 'failed' : 'spect';
    return r.toSudden ? 'tosudden' : r.allWrong ? 'saved' : 'ok';
  }

  function viewReveal(q) {
    const r = game.reveal || {};
    const res = resultOf(q);
    const V = {
      ok: ['✅', '정답! 생존', 'good', r.test ? '🧪 테스트 모드라서 끝까지 진행합니다' : '다음 문제도 화이팅'],
      failed: ['💧', '아쉽게 골든벨 실패', 'bad', '그래도 오늘의 최후의 1인이에요!'],
      tosudden: ['😢', '아쉽게도 골든벨 실패!', 'gold', '방금 남아 있던 사람끼리 서든데스로 최후의 1인을 가려요'],
      win: ['🏆', '가장 가까웠어요!', 'gold', '곧 우승자 발표!'],
      saved: ['😮', r.eligible === 1 ? '마지막 생존자!' : '전원 오답이라 모두 생존!', 'good', '운이 좋았어요'],
      out: ['💧', '아쉽게 탈락', 'bad', r.test ? '🧪 테스트 모드라 다음 문제에 다시 참여해요' : (GB.revivalQ && !game.revivalUsed) ? '관전 모드로 바뀌어요 · 패자부활 기회가 올 수 있어요!' : '관전 모드로 함께 즐겨요'],
      sdout: ['🥈', '아깝다!', 'bad', '정답에 가장 가까운 한 명이 우승해요'],
      rev: ['🎉', '부활 성공!', 'gold', '다시 생존자로 돌아왔어요'],
      revfail: ['😢', '부활 실패', 'bad', '관전 모드로 함께 즐겨요'],
      revslow: ['😮', '정답! 하지만 한발 늦었어요', 'bad', '빨리 낸 순서로 부활 인원이 정해졌어요'],
      appealok: ['🙋', '이의신청 인정!', 'gold', '다시 생존자로 돌아왔어요'],
      spect: ['👀', '정답 공개', 'neutral', '']
    }[res];
    app.innerHTML = `${topbar()}
    <div class="p-screen center res-${V[2]}">
      <div class="res-emoji">${V[0]}</div>
      <h2 class="res-title">${V[1]}</h2>
      <div class="res-answer"><small>정답</small><b>${esc(r.correct || GB.answerText(q))}</b></div>
      ${r.note ? `<p class="res-note">💡 ${esc(r.note)}</p>` : ''}
      ${myAns && res !== 'spect' ? `<p class="muted">내 답: ${esc(myAns.v)}${GB.validAnswer(game, myAns) == null ? ' (마감 뒤 도착 · 무효)' : ''}</p>` : ''}
      ${myAns && ['out', 'tosudden', 'failed'].includes(res) && GB.validAnswer(game, myAns) != null && GB.wrongWhy(q, myAns.v, !!game.strict) ? `<p class="res-why">❌ ${esc(GB.wrongWhy(q, myAns.v, !!game.strict))}</p>` : ''}
      ${V[3] ? `<p>${esc(V[3])}</p>` : ''}
      ${appealHtml(q, res)}
    </div>`;
    const ab = $('#appeal', app);
    if (ab) ab.onclick = sendAppeal;
    const fk = (game.seq || 0) + ':' + res;
    if (fk !== fxKey) {
      fxKey = fk;
      if (res === 'ok' || res === 'saved') GB.vibrate(80);
      if (res === 'out' || res === 'revfail' || res === 'revslow' || res === 'sdout') GB.vibrate([250, 100, 250]);
      if (res === 'rev' || res === 'win' || res === 'appealok') { GB.vibrate([60, 60, 60, 60, 200]); GB.confetti(60); }
    }
  }

  /* ---------- 이의신청 ---------- */
  const canAppeal = (q, res) => game.phase === 'reveal' && ['out', 'tosudden', 'failed'].includes(res) && q.type !== 'number' && q.round !== 'revival';
  function appealHtml(q, res) {
    if (myAppeal && myAppeal.status === 'pending') return apSending ? '<div class="appeal-state">⏳ 이의신청 보내는 중… (연결 확인 중)</div>' : '<div class="appeal-state">🙋 이의신청 접수됨 · 진행자가 확인하고 있어요</div>';
    if (myAppeal && myAppeal.status === 'rejected') return '<div class="appeal-state no">이의신청이 반려됐어요 · 관전으로 함께해요</div>';
    if (!canAppeal(q, res)) return '';
    return '<button class="btn btn-ghost appeal-btn" id="appeal">🙋 이의신청 (내 답도 맞아요!)</button><p class="muted small">진행자만 볼 수 있어요</p>';
  }
  async function sendAppeal() {
    if (!confirm('이의신청할까요?\n진행자가 내 답을 다시 확인해요. (TV에 이름은 나오지 않아요)')) return;
    apSending = true; key = ''; schedule();
    try {
      await GB.ref(`appeals/${game.qid}/${pid}`).set({ name: me.name, v: myAns && myAns.v != null ? String(myAns.v) : '', at: GB.TS, status: 'pending' });
      GB.vibrate(40);
    } catch (e) { toast('전송 실패 · 다시 눌러 주세요'); }
    apSending = false; key = ''; schedule();
  }

  function viewWinner() {
    const w = game.winner || {};
    const mine = w.pid === pid;
    app.innerHTML = `
    <div class="p-screen center winner ${mine ? 'mine' : ''}">
      <div class="bell-swing">${w.fail ? '🏅' : '🔔'}</div>
      ${w.fail ? (mine ? '<h1>최후의 1인!</h1><h2>골든벨은 아쉽게 놓쳤어요</h2>' : `<p>오늘의 최후의 1인</p><h1>${esc(w.name || '')}</h1>`) : mine ? '<h1>골든벨!</h1><h2>우승을 축하해요!</h2>' : `<p>오늘의 골든벨</p><h1>${esc(w.name || '')}</h1>`}
      ${S.prizeText ? `<p class="prize">${esc(S.prizeText)}</p>` : ''}
      <p class="muted">함께해 주셔서 고마워요 🥃</p>
    </div>`;
    const fk = 'w:' + (game.seq || 0);
    if (fk !== fxKey) { fxKey = fk; GB.confetti(mine ? 140 : 50); if (mine) GB.vibrate([100, 50, 100, 50, 400]); }
  }

  /* ---------- 답 내기 ---------- */
  function canAnswer() {
    const now = GB.now();
    return game.phase === 'question' && now >= game.startAt && now <= game.deadline;
  }
  async function submit(v) {
    if (!canAnswer()) return toast(GB.now() < game.startAt ? '아직이에요! 곧 시작해요' : '시간이 끝났어요');
    GB.vibrate(25);
    // 같은 답을 다시 눌러도 다시 보내지 않음 (낸 시각 유지 · 새로고침 뒤에도). 전송 실패했을 때만 다시 보냄
    if (myAns && myAns.v === v && !(sendState && sendState.v === v && sendState.failed)) return;
    const ct = GB.now();
    const token = { v, sent: false };
    sendState = token;
    myAns = { v, at: ct }; updateMine();
    try {
      await GB.ref(`answers/${game.qid}/${pid}`).set({ v, at: GB.TS, ct }); // 서버 확인 뒤에야 끝남
      if (sendState === token) { token.sent = true; updateMine(); }
    } catch (e) { if (sendState === token) token.failed = true; toast('전송 실패 · 다시 눌러 주세요'); updateMine(); }
  }
  function updateMine() {
    if (game.phase !== 'question') return;
    $$('.ch[data-v]', app).forEach((b) => b.classList.toggle('sel', !!myAns && b.dataset.v === myAns.v));
    const m = $('.mine', app);
    if (m) {
      const q = GB.qById(game.qid);
      m.innerHTML = myAns
        ? (GB.isChoice(q) ? `<b>${esc(myAns.v)}</b> 선택` : `제출: <b>${esc(myAns.v)}</b>`) + (sendState && sendState.v === myAns.v && sendState.failed ? ' · <span class="sending">전송 실패 · 한 번 더 눌러 주세요</span>' : sendState && sendState.v === myAns.v && !sendState.sent ? ' · <span class="sending">전송 중… (연결 확인 중)</span>' : ' · <span class="sent">✓ 전송됨</span>') + '<br><small>마감 전까지 바꿀 수 있어요</small>'
        : '';
    }
  }
  function toast(t) {
    const el = document.createElement('div');
    el.className = 'toast'; el.textContent = t;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1800);
  }

  /* ---------- 카운트다운 ---------- */
  function loop() {
    requestAnimationFrame(loop);
    if (game.phase !== 'question') return;
    const now = GB.now(), pre = game.startAt - now;
    const ready = $('.p-ready', app);
    if (ready) {
      ready.classList.toggle('on', pre > 0);
      if (pre > 0) ready.firstElementChild.textContent = Math.ceil(pre / 1000);
    }
    const durMs = (game.duration || 10) * 1000;
    const remain = Math.max(0, Math.min(durMs, game.deadline - now));
    const bar = $('.cd-bar i', app), sec = $('.cd-sec', app);
    if (bar) bar.style.width = (remain / durMs * 100) + '%';
    if (sec) sec.textContent = pre > 0 ? '준비' : Math.ceil(remain / 1000) + '초';
    const cd = $('.cd', app); if (cd) cd.classList.toggle('urgent', pre <= 0 && remain <= 5000);
    const closed = !canAnswer();
    $$('.ch[data-v], #tf button, #ans', app).forEach((el) => { el.disabled = closed; });
  }
  requestAnimationFrame(loop);
})();
