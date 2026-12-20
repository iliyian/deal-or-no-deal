(() => {
  'use strict';

  /* =========================================================
     配置：奖金表、轮次与模式
     ========================================================= */
  const VALUES_FULL = [
    1, 10, 50, 100, 200, 500, 1000, 2000, 5000, 10000,
    15000, 20000, 30000, 40000, 50000, 60000, 75000, 100000,
    150000, 200000, 250000, 300000, 400000, 500000, 750000, 1000000
  ];
  const VALUES_QUICK = [1, 100, 500, 1000, 5000, 10000, 25000, 50000, 100000, 200000, 500000, 1000000];
  const ROUNDS_FULL = [6, 5, 4, 3, 2, 1, 1, 1, 1];
  const ROUNDS_QUICK = [4, 3, 2, 1, 1];

  const MODES = {
    standard: { label: '标准赛', count: 26, values: VALUES_FULL, rounds: ROUNDS_FULL },
    quick: { label: '极速赛', count: 12, values: VALUES_QUICK, rounds: ROUNDS_QUICK }
  };

  const STATS_KEY = 'yzqj-stats-v1';
  const SOUND_KEY = 'yzqj-sound-v1';

  /* =========================================================
     工具函数
     ========================================================= */
  const $ = (sel) => document.querySelector(sel);
  const pad2 = (n) => String(n).padStart(2, '0');
  const money = (v) => '¥' + Math.round(v).toLocaleString('en-US');
  const tierOf = (v) => (v >= 100000 ? 'high' : v >= 10000 ? 'mid' : 'low');
  const shuffle = (arr) => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
  const reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* =========================================================
     DOM
     ========================================================= */
  const app = $('#app');
  const stage = $('#stage');
  const introOverlay = $('#introOverlay');
  const resultOverlay = $('#resultOverlay');
  const rulesOverlay = $('#rulesOverlay');
  const startBtn = $('#startBtn');
  const againBtn = $('#againBtn');
  const shareBtn = $('#shareBtn');
  const rulesBtn = $('#rulesBtn');
  const rulesClose = $('#rulesClose');
  const soundBtn = $('#soundBtn');
  const modeBtns = Array.from(document.querySelectorAll('.mode-btn'));
  const introStats = $('#introStats');
  const caseGrid = $('#caseGrid');
  const bankerPanel = $('#bankerPanel');
  const bankerBody = $('#bankerBody');
  const bankerStatus = $('#bankerStatus');
  const board = $('#board');
  const boardMeta = $('#boardMeta');
  const feed = $('#feed');
  const feedMeta = $('#feedMeta');
  const myCase = $('#myCase');
  const myCaseNum = $('#myCaseNum');
  const roundLabel = $('#roundLabel');
  const instruction = $('#instruction');
  const roundSub = $('#roundSub');
  const roundChip = $('#roundChip');
  const remainCount = $('#remainCount');
  const footHint = $('#footHint');
  const statsLine = $('#statsLine');
  const resultEyebrow = $('#resultEyebrow');
  const resultTitle = $('#resultTitle');
  const resultAmount = $('#resultAmount');
  const resultRating = $('#resultRating');
  const resultFacts = $('#resultFacts');
  const toast = $('#toast');
  const confetti = $('#confetti');

  const caseEls = new Map();
  const boardEls = new Map();

  /* =========================================================
     状态
     ========================================================= */
  const state = {
    mode: 'standard',
    phase: 'intro',
    cases: [],
    myCase: null,
    roundIndex: 0,
    openedThisRound: 0,
    needsOpen: 0,
    offer: null,
    lastOffer: null,
    feed: [],
    winnings: null,
    outcome: null,
    chosenCaseId: null,
    busy: false,
    generation: 0,
    soundOn: true
  };

  let stats = { games: 0, deals: 0, best: 0, total: 0, last: 0 };

  /* =========================================================
     声音（WebAudio 合成，无外部资源）
     ========================================================= */
  let audioCtx = null;

  function getCtx() {
    if (!state.soundOn) return null;
    try {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        audioCtx = new AC();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    } catch (e) {
      return null;
    }
  }

  function tone(freq, dur, opts = {}) {
    const ctx = getCtx();
    if (!ctx) return;
    const { type = 'sine', vol = 0.05, delay = 0, slideTo = null } = opts;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.06);
  }

  const sfx = {
    ui() { tone(360, 0.05, { type: 'triangle', vol: 0.02 }); },
    choose() {
      tone(440, 0.1, { type: 'triangle', vol: 0.04 });
      tone(660, 0.16, { type: 'triangle', vol: 0.04, delay: 0.08 });
    },
    open(value) {
      const t = tierOf(value);
      if (t === 'high') {
        [660, 880, 1100, 1320].forEach((f, i) => tone(f, 0.14, { type: 'triangle', vol: 0.045, delay: i * 0.07 }));
      } else if (t === 'mid') {
        tone(520, 0.12, { type: 'triangle', vol: 0.04 });
        tone(700, 0.16, { type: 'triangle', vol: 0.035, delay: 0.08 });
      } else {
        tone(220, 0.16, { type: 'sawtooth', vol: 0.022, slideTo: 150 });
      }
    },
    ring() {
      for (let i = 0; i < 2; i++) {
        tone(760, 0.12, { type: 'square', vol: 0.018, delay: i * 0.3 });
        tone(920, 0.12, { type: 'square', vol: 0.016, delay: i * 0.3 + 0.14 });
      }
    },
    offer() {
      [392, 523, 659].forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.04, delay: i * 0.1 }));
    },
    deal() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.05, delay: i * 0.09 }));
    },
    nodeal() { tone(200, 0.18, { type: 'sawtooth', vol: 0.03, slideTo: 120 }); },
    swap() {
      tone(360, 0.12, { type: 'triangle', vol: 0.035 });
      tone(540, 0.18, { type: 'triangle', vol: 0.035, delay: 0.1 });
    },
    fanfare() {
      [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.24, { type: 'triangle', vol: 0.05, delay: i * 0.1 }));
      [523, 659, 784, 1047].forEach((f) => tone(f, 0.5, { type: 'sine', vol: 0.03, delay: 0.65 }));
    }
  };

  /* =========================================================
     存档
     ========================================================= */
  function loadStats() {
    try {
      const s = JSON.parse(localStorage.getItem(STATS_KEY) || 'null');
      if (s && typeof s === 'object') {
        return {
          games: Math.max(0, Number(s.games) || 0),
          deals: Math.max(0, Number(s.deals) || 0),
          best: Math.max(0, Number(s.best) || 0),
          total: Math.max(0, Number(s.total) || 0),
          last: Math.max(0, Number(s.last) || 0)
        };
      }
    } catch (e) { /* 忽略存档损坏 */ }
    return { games: 0, deals: 0, best: 0, total: 0, last: 0 };
  }
  function saveStats() {
    try { localStorage.setItem(STATS_KEY, JSON.stringify(stats)); } catch (e) { /* 无痕模式等 */ }
  }
  function renderStats() {
    statsLine.textContent = stats.games ? `已玩 ${stats.games} 局 · 最高 ${money(stats.best)}` : '还没开过箱';
    introStats.textContent = stats.games
      ? `已玩 ${stats.games} 局 · 成交 ${stats.deals} 次 · 最高奖金 ${money(stats.best)}`
      : '第一次入座？挑一只箱子，看看银行家会开什么价。';
  }
  function loadSoundPref() {
    try {
      const v = localStorage.getItem(SOUND_KEY);
      return v === null ? true : v === '1';
    } catch (e) { return true; }
  }
  function saveSoundPref() {
    try { localStorage.setItem(SOUND_KEY, state.soundOn ? '1' : '0'); } catch (e) { /* 忽略 */ }
  }
  function updateSoundBtn() {
    soundBtn.textContent = `音效：${state.soundOn ? '开' : '关'}`;
    soundBtn.setAttribute('aria-pressed', String(state.soundOn));
  }

  /* =========================================================
     遮罩层
     ========================================================= */
  function syncInert() {
    app.inert = !introOverlay.hidden || !resultOverlay.hidden || !rulesOverlay.hidden;
  }
  function openOverlay(el) { el.hidden = false; syncInert(); }
  function closeOverlay(el) { el.hidden = true; syncInert(); }

  /* =========================================================
     构建界面
     ========================================================= */
  function buildCases() {
    caseGrid.innerHTML = '';
    caseEls.clear();
    state.cases.forEach((c) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'case';
      btn.dataset.id = String(c.id);
      btn.innerHTML =
        '<span class="case-body">' +
          '<span class="case-face case-face--front">' +
            '<span class="case-handle" aria-hidden="true"></span>' +
            `<span class="case-num">${pad2(c.id)}</span>` +
          '</span>' +
          '<span class="case-face case-face--back">' +
            '<span class="case-amount">?</span>' +
            '<span class="case-small">已开启</span>' +
          '</span>' +
        '</span>';
      btn.setAttribute('aria-label', `${pad2(c.id)} 号箱`);
      caseGrid.appendChild(btn);
      caseEls.set(c.id, btn);
    });
  }

  function buildBoard() {
    board.innerHTML = '';
    boardEls.clear();
    const cfg = MODES[state.mode];
    const sorted = cfg.values.slice().sort((a, b) => a - b);
    board.style.gridTemplateRows = `repeat(${Math.ceil(sorted.length / 2)}, auto)`;
    sorted.forEach((v) => {
      const el = document.createElement('span');
      el.className = `board-item tier-${tierOf(v)}`;
      el.dataset.value = String(v);
      el.textContent = money(v);
      board.appendChild(el);
      boardEls.set(v, el);
    });
  }

  function updateCaseInteractivity() {
    const pickable = state.phase === 'picking' || state.phase === 'opening';
    caseEls.forEach((el, id) => {
      const c = state.cases[id - 1];
      let disabled = false;
      if (c.opened) disabled = true;
      else if (!pickable) disabled = true;
      else if (state.busy) disabled = true;
      else if (state.phase === 'opening' && c.mine) disabled = true;
      el.disabled = disabled;
      el.classList.toggle('is-locked', disabled && !c.opened);
      el.classList.toggle('is-mine', !!c.mine);
      el.classList.toggle('opened', c.opened);
    });
    caseGrid.classList.toggle('is-locked', !pickable);
  }

  function renderMyCase() {
    const mine = state.myCase ? state.cases[state.myCase - 1] : null;
    myCaseNum.textContent = mine ? pad2(mine.id) : '--';
    myCase.classList.toggle('is-set', !!mine);
  }

  function renderBoardState() {
    const openedValues = new Set(state.cases.filter((c) => c.opened).map((c) => c.value));
    const mine = state.myCase ? state.cases[state.myCase - 1] : null;
    boardEls.forEach((el, v) => {
      el.classList.toggle('is-gone', openedValues.has(v));
      el.classList.toggle('is-mine-value', !!(mine && mine.value === v && state.phase === 'over'));
    });
    const remaining = state.cases.filter((c) => !c.opened).length;
    boardMeta.textContent = `剩余 ${remaining} 箱`;
  }

  function renderFeed() {
    if (!state.feed.length) {
      feed.innerHTML = '<li class="feed-empty">银行家还没打来第一通电话。</li>';
      feedMeta.textContent = '尚无记录';
      return;
    }
    feedMeta.textContent = `${state.feed.length} 条`;
    feed.innerHTML = state.feed.map((item) => {
      const cls = item.type === 'offer' ? 'is-offer' : item.type === 'deal' ? 'is-deal' : '';
      return `<li class="${cls}"><span>${escapeHtml(item.label)}</span><span class="feed-amount">${escapeHtml(item.amount)}</span></li>`;
    }).join('');
  }

  function renderStatus() {
    const cfg = MODES[state.mode];
    const totalRounds = cfg.rounds.length;
    const mine = state.myCase ? state.cases[state.myCase - 1] : null;
    roundChip.hidden = true;
    roundChip.classList.remove('is-hot');

    switch (state.phase) {
      case 'intro':
      case 'picking':
        roundLabel.textContent = 'OPENING · 开场';
        instruction.textContent = '选一只箱子，封存你的运气';
        roundSub.textContent = `场上有 ${cfg.count} 只箱子，奖金从 ¥1 到 ¥1,000,000。先挑走一只，它会陪到最后一刻。`;
        footHint.textContent = '点击任意一只手提箱，把它锁定为你的幸运箱。';
        break;

      case 'opening': {
        roundLabel.textContent = `ROUND ${pad2(state.roundIndex + 1)} / ${pad2(totalRounds)} · 开箱`;
        instruction.textContent = `打开 ${state.needsOpen} 只箱子`;
        const leftThis = Math.max(0, state.needsOpen - state.openedThisRound);
        roundSub.textContent = `本轮已开 ${state.openedThisRound} / ${state.needsOpen} 只。开出大额箱会让银行家压低报价。`;
        roundChip.hidden = false;
        remainCount.textContent = String(leftThis);
        roundChip.classList.toggle('is-hot', leftThis <= 1);
        footHint.textContent = leftThis > 0 ? '点击场上任意一只未开启的箱子。' : '本轮开箱完成，等待银行家来电…';
        break;
      }

      case 'thinking':
        roundLabel.textContent = 'THE BANKER CALLS · 来电';
        instruction.textContent = '银行家正在计算报价';
        roundSub.textContent = '电话已经接通，听筒那头传来翻动纸张的声音。';
        footHint.textContent = '报价只在本轮有效，先听听银行家的诚意。';
        break;

      case 'offer':
        roundLabel.textContent = 'THE BANKER CALLS · 来电';
        instruction.textContent = '银行家来电了';
        roundSub.textContent = '成交，还是继续赌？报价只在本轮有效。';
        footHint.textContent = '「成交」直接拿走报价；「不成交」进入下一轮开箱。';
        break;

      case 'swap': {
        roundLabel.textContent = 'FINAL CHOICE · 最终抉择';
        instruction.textContent = '只剩两只箱子';
        const other = state.cases.find((c) => !c.opened && !c.mine);
        roundSub.textContent = `你的 ${pad2(mine.id)} 号箱，与场上的 ${pad2(other ? other.id : 0)} 号箱。换，还是守？`;
        footHint.textContent = '换箱或坚守，选定后两只箱子同时揭晓。';
        break;
      }

      case 'over':
        roundLabel.textContent = 'FINAL CALL · 终局';
        instruction.textContent = '本局结束';
        roundSub.textContent = '结果已经揭晓，银行家在电话那头轻轻放下了听筒。';
        footHint.textContent = '再来一局，试试下一只幸运箱。';
        break;
    }
    renderMyCase();
  }

  /* =========================================================
     银行家面板
     ========================================================= */
  function renderBankerIdle(extraHtml) {
    bankerStatus.textContent = '待机';
    bankerStatus.classList.remove('is-live');
    bankerBody.innerHTML =
      '<div class="banker-idle">' +
        '<div class="phone-icon" aria-hidden="true">☎</div>' +
        `<p>${extraHtml || '银行家正在观察牌面。<br>开完第一轮，电话就会响起。'}</p>` +
      '</div>';
  }

  function renderBankerThinking() {
    bankerStatus.textContent = '通话中';
    bankerStatus.classList.add('is-live');
    bankerBody.innerHTML =
      '<div class="banker-thinking">' +
        '<div class="wave" aria-hidden="true">' + '<span></span>'.repeat(7) + '</div>' +
        '<p class="thinking-text">银行家正在计算报价…</p>' +
        '<p>筹码在指尖转了半圈。</p>' +
      '</div>';
  }

  function animateOfferAmount(target) {
    const el = document.getElementById('offerNumber');
    if (!el) return;
    if (reducedMotion) {
      el.textContent = target.toLocaleString('en-US');
      return;
    }
    const start = performance.now();
    const dur = 750;
    function frame(now) {
      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = Math.round(target * eased).toLocaleString('en-US');
      if (t < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function pickQuote(amount, ev, final) {
    if (final) {
      return pick([
        '「最后一通电话。签字，还是把命运交给两只箱子？」',
        '「银行家把底牌推到了桌子中央。这是最终报价。」',
        '「没有下一轮了。这个数字，就是银行家的全部诚意。」'
      ]);
    }
    const ratio = amount / ev;
    if (ratio > 0.74) {
      return pick([
        '「这个价，已经很有诚意了。」银行家靠在椅背上。',
        '「见好就收吧。」银行家的声音很平静。'
      ]);
    }
    if (ratio < 0.6) {
      return pick([
        '「大奖还在场上，风险也在。」银行家慢条斯理地说。',
        '电话那头传来一声轻笑：「别太贪心。」',
        '银行家压低了报价，像是在试探胆量。'
      ]);
    }
    return pick([
      '「开出的金额越诱人，我的报价就越谨慎。」',
      '银行家拨弄着筹码，给出了一个不上不下的数字。',
      '「成交，还是继续冒险？我只等这一轮。」'
    ]);
  }

  function renderBankerOffer(final) {
    const o = state.offer;
    const quote = pickQuote(o.amount, o.ev, final);
    bankerStatus.textContent = final ? '最终报价' : '报价中';
    bankerStatus.classList.add('is-live');
    bankerBody.innerHTML =
      `<p class="offer-quote">${quote}</p>` +
      '<p class="offer-amount"><span class="cur">¥</span><span id="offerNumber">0</span></p>' +
      `<p class="offer-sub">${final ? '最终报价 · 拒绝后将进入换箱抉择' : `第 ${state.roundIndex + 1} / ${MODES[state.mode].rounds.length} 轮报价`}</p>` +
      '<div class="offer-actions">' +
        '<button type="button" class="btn btn-deal" data-action="deal">成交<small>DEAL</small></button>' +
        '<button type="button" class="btn btn-nodeal" data-action="nodeal">不成交<small>NO DEAL</small></button>' +
      '</div>';
    animateOfferAmount(o.amount);
  }

  function renderBankerRejected(nextText) {
    bankerStatus.textContent = '已拒绝';
    bankerStatus.classList.add('is-live');
    bankerBody.innerHTML =
      '<div class="banker-result">' +
        '<span class="stamp">NO DEAL</span>' +
        `<p>电话挂断了，听筒里只剩忙音。<br>${nextText}</p>` +
      '</div>';
  }

  function renderBankerSwap() {
    const mine = state.cases[state.myCase - 1];
    const other = state.cases.find((c) => !c.opened && !c.mine);
    bankerStatus.textContent = '最终抉择';
    bankerStatus.classList.add('is-live');
    bankerBody.innerHTML =
      '<p class="swap-title">最终抉择</p>' +
      `<p class="swap-desc">桌上只剩 <strong>${pad2(mine.id)} 号</strong> 与 <strong>${pad2(other.id)} 号</strong> 两只箱子。<br>换，还是守？</p>` +
      '<div class="swap-options">' +
        `<button type="button" class="btn btn-deal" data-action="swap">换到 ${pad2(other.id)} 号<small>SWAP</small></button>` +
        `<button type="button" class="btn btn-nodeal" data-action="stay">守住 ${pad2(mine.id)} 号<small>STAY</small></button>` +
      '</div>';
  }

  function renderBankerResolved(kind, winnings) {
    bankerStatus.textContent = '已揭晓';
    bankerStatus.classList.add('is-live');
    let stamp = 'KEEP · 坚守';
    let line = '守住了最初的幸运箱，答案就在里面。';
    if (kind === 'deal') {
      stamp = 'DEAL · 成交';
      line = '银行家把支票推过桌面，这笔交易落锤为定。';
    } else if (kind === 'swap') {
      stamp = 'SWAP · 换箱';
      line = '箱子已经换到手中，命运重新洗了一次牌。';
    }
    bankerBody.innerHTML =
      '<div class="banker-result">' +
        `<span class="stamp">${stamp}</span>` +
        `<p class="big">${money(winnings)}</p>` +
        `<p>${line}</p>` +
      '</div>';
  }

  function scrollToBanker() {
    if (window.innerWidth <= 980) {
      bankerPanel.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
    }
  }

  /* =========================================================
     游戏流程
     ========================================================= */
  function setupGame(modeKey) {
    const mode = MODES[modeKey] ? modeKey : 'standard';
    const cfg = MODES[mode];
    state.mode = mode;
    state.generation++;
    state.phase = 'intro';
    const values = shuffle(cfg.values.slice());
    state.cases = values.map((value, i) => ({ id: i + 1, value, opened: false, mine: false }));
    state.myCase = null;
    state.roundIndex = 0;
    state.openedThisRound = 0;
    state.needsOpen = 0;
    state.offer = null;
    state.lastOffer = null;
    state.feed = [];
    state.winnings = null;
    state.outcome = null;
    state.chosenCaseId = null;
    state.busy = false;
    buildCases();
    buildBoard();
    renderStatus();
    renderBoardState();
    renderFeed();
    renderBankerIdle();
    renderStats();
    updateCaseInteractivity();
  }

  function beginNewGame(modeKey) {
    stopConfetti();
    setupGame(modeKey || state.mode);
    state.phase = 'picking';
    state.generation++;
    renderStatus();
    updateCaseInteractivity();
    renderFeed();
    renderBankerIdle();
    const first = caseGrid.querySelector('.case:not(:disabled)');
    if (first) first.focus({ preventScroll: true });
  }

  function chooseCase(id) {
    if (state.phase !== 'picking' || state.busy) return;
    const c = state.cases[id - 1];
    if (!c || c.opened) return;
    const cfg = MODES[state.mode];
    c.mine = true;
    state.myCase = id;
    state.phase = 'opening';
    state.roundIndex = 0;
    state.openedThisRound = 0;
    state.needsOpen = cfg.rounds[0];
    sfx.choose();
    renderStatus();
    updateCaseInteractivity();
    renderFeed();
    renderBoardState();
  }

  function openCase(id) {
    if (state.phase !== 'opening' || state.busy) return;
    const c = state.cases[id - 1];
    if (!c || c.opened || c.mine) return;
    const el = caseEls.get(id);
    if (!el) return;

    state.busy = true;
    c.opened = true;
    state.openedThisRound++;
    state.feed.unshift({ type: 'open', label: `开启 ${pad2(id)} 号箱`, amount: money(c.value) });

    el.querySelector('.case-amount').textContent = money(c.value);
    el.classList.add(`tier-${tierOf(c.value)}`, 'opened');
    el.setAttribute('aria-label', `${pad2(id)} 号箱，已开出 ${money(c.value)}`);
    sfx.open(c.value);

    updateCaseInteractivity();
    renderBoardState();
    renderFeed();
    renderStatus();

    const gen = state.generation;
    window.setTimeout(() => {
      if (gen !== state.generation) return;
      state.busy = false;
      if (state.phase !== 'opening') return;
      if (state.openedThisRound >= state.needsOpen) {
        afterRound();
      } else {
        updateCaseInteractivity();
        renderStatus();
      }
    }, reducedMotion ? 120 : 560);
  }

  function computeOffer() {
    const rem = state.cases.filter((c) => !c.opened).map((c) => c.value);
    const ev = rem.reduce((a, b) => a + b, 0) / rem.length;
    const totalRounds = MODES[state.mode].rounds.length;
    const progress = Math.min(1, (state.roundIndex + 1) / totalRounds);
    const factor = 0.50 + 0.32 * Math.pow(progress, 0.9);
    const noiseRange = 0.065 * (1 - progress * 0.55);
    const noise = (Math.random() * 2 - 1) * noiseRange;
    const raw = ev * factor * (1 + noise);
    let step = 1;
    if (raw >= 10) step = Math.pow(10, Math.floor(Math.log10(raw)) - 1);
    let amount = Math.max(step, Math.round(raw / step) * step);
    const maxRem = Math.max(...rem);
    amount = Math.min(amount, Math.max(1, Math.round(maxRem * 0.9)));
    amount = Math.max(1, amount);
    return { amount, ev, final: progress >= 1 };
  }

  function afterRound() {
    const cfg = MODES[state.mode];
    const finalRound = state.roundIndex >= cfg.rounds.length - 1;
    state.phase = 'thinking';
    state.offer = computeOffer();
    state.busy = false;
    updateCaseInteractivity();
    renderStatus();
    renderBankerThinking();
    sfx.ring();
    scrollToBanker();

    const gen = state.generation;
    window.setTimeout(() => {
      if (gen !== state.generation || state.phase !== 'thinking') return;
      state.phase = 'offer';
      state.feed.unshift({
        type: 'offer',
        label: `银行家报价 · 第 ${state.roundIndex + 1} 轮${finalRound ? '（最终）' : ''}`,
        amount: money(state.offer.amount)
      });
      renderFeed();
      renderStatus();
      renderBankerOffer(finalRound);
      sfx.offer();
      scrollToBanker();
    }, reducedMotion ? 250 : 1550);
  }

  function acceptDeal() {
    if (state.phase !== 'offer') return;
    state.phase = 'over';
    state.outcome = 'deal';
    state.winnings = state.offer.amount;
    state.lastOffer = state.offer.amount;
    state.feed.unshift({ type: 'deal', label: '成交！银行家支付', amount: money(state.winnings) });

    updateCaseInteractivity();
    renderStatus();
    renderBoardState();
    renderFeed();
    renderBankerResolved('deal', state.winnings);
    sfx.deal();
    recordResult();

    const gen = state.generation;
    window.setTimeout(() => {
      if (gen === state.generation) showResult();
    }, reducedMotion ? 150 : 650);
  }

  function rejectOffer() {
    if (state.phase !== 'offer') return;
    const cfg = MODES[state.mode];
    const isFinal = state.roundIndex >= cfg.rounds.length - 1;
    state.lastOffer = state.offer.amount;
    sfx.nodeal();

    if (isFinal) {
      state.phase = 'swap';
      state.offer = null;
      updateCaseInteractivity();
      renderStatus();
      renderBoardState();
      renderFeed();
      renderBankerSwap();
      sfx.swap();
      scrollToBanker();
    } else {
      state.roundIndex++;
      state.openedThisRound = 0;
      state.needsOpen = cfg.rounds[state.roundIndex];
      state.offer = null;
      state.phase = 'opening';
      updateCaseInteractivity();
      renderStatus();
      renderBoardState();
      renderFeed();
      renderBankerRejected(`第 ${state.roundIndex + 1} 轮：请再打开 ${state.needsOpen} 只箱子。`);
      if (window.innerWidth <= 980) {
        stage.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
      }
    }
  }

  function finishFinal(swap) {
    if (state.phase !== 'swap') return;
    const mine = state.cases[state.myCase - 1];
    const other = state.cases.find((c) => !c.opened && !c.mine);
    if (!other) return;
    const chosen = swap ? other : mine;

    state.phase = 'over';
    state.outcome = swap ? 'swap' : 'keep';
    state.chosenCaseId = chosen.id;
    state.winnings = chosen.value;

    [mine, other].forEach((c, idx) => {
      c.opened = true;
      const el = caseEls.get(c.id);
      if (el) {
        el.querySelector('.case-amount').textContent = money(c.value);
        el.classList.add(`tier-${tierOf(c.value)}`, 'opened');
        el.setAttribute('aria-label', `${pad2(c.id)} 号箱，已开出 ${money(c.value)}`);
      }
      window.setTimeout(() => sfx.open(c.value), idx * 260);
    });

    state.feed.unshift({
      type: 'deal',
      label: swap ? `换箱 · 开出 ${pad2(chosen.id)} 号箱` : `坚守 · 开出 ${pad2(chosen.id)} 号箱`,
      amount: money(state.winnings)
    });

    updateCaseInteractivity();
    renderBoardState();
    renderFeed();
    renderStatus();
    renderBankerResolved(state.outcome, state.winnings);
    recordResult();

    const gen = state.generation;
    window.setTimeout(() => {
      if (gen === state.generation) showResult();
    }, reducedMotion ? 250 : 1000);
  }

  function rateResult() {
    const w = state.winnings;
    const offer = state.lastOffer;
    if (w >= 1000000) return '天选之人 · 百万大奖';
    if (state.outcome === 'deal' && offer >= 300000) return '教科书级谈判';
    if (state.outcome !== 'deal' && offer != null && w > offer) return '赌神附体 · 逆风翻盘';
    if (state.outcome !== 'deal' && offer != null && w < offer) return '孤注一掷 · 惜败半招';
    if (state.outcome === 'deal' && w >= 100000) return '稳健操盘手';
    if (w >= 50000) return '满载而归';
    if (w >= 10000) return '小有斩获';
    if (w >= 1000) return '保底成功';
    return '重在参与';
  }

  function recordResult() {
    stats.games += 1;
    if (state.outcome === 'deal') stats.deals += 1;
    stats.last = state.winnings;
    stats.best = Math.max(stats.best, state.winnings);
    stats.total += state.winnings;
    saveStats();
    renderStats();
  }

  function showResult() {
    const mine = state.cases[state.myCase - 1];
    const dealt = state.outcome === 'deal';
    const offer = state.lastOffer;

    resultEyebrow.textContent = dealt ? 'DEAL ACCEPTED' : 'FINAL REVEAL';
    resultTitle.textContent = dealt ? '成交！' : state.outcome === 'swap' ? '换箱揭晓' : '坚守揭晓';
    resultAmount.textContent = money(state.winnings);
    resultRating.textContent = rateResult();

    const facts = [];
    const add = (label, value, cls = '') => facts.push(
      `<div class="fact"><span class="fact-label">${label}</span><span class="fact-value ${cls}">${value}</span></div>`
    );

    if (dealt) {
      add('你的幸运箱', money(mine.value));
      add('银行家报价', money(offer), 'is-win');
      const diff = mine.value - offer;
      if (diff > 0) add('若坚守到底', `多 ${money(diff)}`, 'is-win');
      else if (diff < 0) add('若坚守到底', `少 ${money(-diff)}`, 'is-bad');
      else add('若坚守到底', '与报价持平');
      add('本局选择', `第 ${state.roundIndex + 1} 轮成交`);
    } else {
      add('银行家最终报价', offer != null ? money(offer) : '—');
      add('最终选择', state.outcome === 'swap' ? `换箱 · ${pad2(state.chosenCaseId)} 号` : `坚守 · ${pad2(mine.id)} 号`);
      add('赢得的箱子', `${pad2(state.chosenCaseId)} 号`, 'is-win');
      if (offer != null) {
        const diff = state.winnings - offer;
        if (diff > 0) add('对比最终报价', `多 ${money(diff)}`, 'is-win');
        else if (diff < 0) add('对比最终报价', `少 ${money(-diff)}`, 'is-bad');
        else add('对比最终报价', '与报价持平');
      }
    }
    resultFacts.innerHTML = facts.join('');

    openOverlay(resultOverlay);
    againBtn.focus({ preventScroll: true });

    if (state.winnings >= 10000) {
      launchConfetti(state.winnings >= 100000 ? 1.5 : 0.9);
      sfx.fanfare();
    }
  }

  /* =========================================================
     彩带
     ========================================================= */
  let confettiRaf = 0;
  function stopConfetti() {
    cancelAnimationFrame(confettiRaf);
    if (confetti) {
      const ctx = confetti.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, confetti.width, confetti.height);
    }
  }
  function launchConfetti(intensity) {
    if (reducedMotion || !confetti) return;
    const ctx = confetti.getContext('2d');
    const w = window.innerWidth;
    const h = window.innerHeight;
    confetti.width = w;
    confetti.height = h;
    const colors = ['#f5cf88', '#ffdf9e', '#d9553f', '#f4e8cf', '#3aa88b', '#c48a3e'];
    const count = Math.round(160 * intensity);
    const particles = Array.from({ length: count }, () => ({
      x: w * (0.15 + Math.random() * 0.7),
      y: h * (0.12 + Math.random() * 0.25),
      vx: (Math.random() - 0.5) * 9,
      vy: -3 - Math.random() * 8,
      g: 0.2 + Math.random() * 0.12,
      size: 4 + Math.random() * 6,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.32,
      color: colors[Math.floor(Math.random() * colors.length)],
      shape: Math.random() < 0.35 ? 'circle' : 'rect'
    }));
    cancelAnimationFrame(confettiRaf);
    const start = performance.now();
    function frame(now) {
      const elapsed = now - start;
      ctx.clearRect(0, 0, w, h);
      particles.forEach((p) => {
        p.vy += p.g;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.max(0, 1 - elapsed / 4200);
        ctx.fillStyle = p.color;
        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
        }
        ctx.restore();
      });
      if (elapsed < 4200) confettiRaf = requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, w, h);
    }
    confettiRaf = requestAnimationFrame(frame);
  }

  /* =========================================================
     提示 / 分享
     ========================================================= */
  let toastTimer = 0;
  function showToast(text) {
    toast.textContent = text;
    toast.classList.add('is-show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('is-show'), 2200);
  }

  function fallbackCopy(text, done) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      done();
    } catch (e) {
      showToast('复制失败，请手动截图');
    }
    ta.remove();
  }

  function shareResult() {
    const cfg = MODES[state.mode];
    const how = state.outcome === 'deal'
      ? `第 ${state.roundIndex + 1} 轮成交`
      : state.outcome === 'swap' ? '换箱到底' : '坚守到底';
    const text = `【一掷千金】${cfg.label} ${cfg.count} 箱：${how}，赢得 ${money(state.winnings)}。银行家最后报价 ${money(state.lastOffer ?? 0)}。`;
    const done = () => showToast('战绩已复制，去炫耀吧');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else {
      fallbackCopy(text, done);
    }
  }

  /* =========================================================
     模式切换
     ========================================================= */
  function refreshModeButtons() {
    modeBtns.forEach((btn) => {
      const active = btn.dataset.mode === state.mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  /* =========================================================
     事件绑定
     ========================================================= */
  caseGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('.case');
    if (!btn || btn.disabled) return;
    const id = Number(btn.dataset.id);
    if (state.phase === 'picking') chooseCase(id);
    else if (state.phase === 'opening') openCase(id);
  });

  bankerBody.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === 'deal') acceptDeal();
    else if (action === 'nodeal') rejectOffer();
    else if (action === 'swap') finishFinal(true);
    else if (action === 'stay') finishFinal(false);
  });

  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mode;
      if (!MODES[mode] || mode === state.mode) return;
      setupGame(mode);
      refreshModeButtons();
      sfx.ui();
    });
  });

  startBtn.addEventListener('click', () => {
    sfx.choose();
    closeOverlay(introOverlay);
    beginNewGame(state.mode);
  });

  againBtn.addEventListener('click', () => {
    sfx.ui();
    closeOverlay(resultOverlay);
    beginNewGame(state.mode);
  });

  shareBtn.addEventListener('click', shareResult);

  soundBtn.addEventListener('click', () => {
    state.soundOn = !state.soundOn;
    saveSoundPref();
    updateSoundBtn();
    if (state.soundOn) sfx.ui();
  });

  rulesBtn.addEventListener('click', () => {
    openOverlay(rulesOverlay);
    rulesClose.focus({ preventScroll: true });
  });
  rulesClose.addEventListener('click', () => closeOverlay(rulesOverlay));
  rulesOverlay.addEventListener('click', (e) => {
    if (e.target === rulesOverlay) closeOverlay(rulesOverlay);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !rulesOverlay.hidden) closeOverlay(rulesOverlay);
  });

  /* =========================================================
     启动
     ========================================================= */
  function init() {
    state.soundOn = loadSoundPref();
    stats = loadStats();
    updateSoundBtn();
    renderStats();
    setupGame('standard');
    refreshModeButtons();
    syncInert();
    window.setTimeout(() => startBtn.focus({ preventScroll: true }), 80);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
