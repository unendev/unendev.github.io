(function () {
  'use strict';

  const THEME_KEY = 'drive_sprint_theme_v1';
  const DEADLINE = new Date('2027-02-02T23:59:59+08:00');
  const DATA = window.DRIVE_DATA;

  const state = {
    tab: 'bank',
    // lights
    lMode: 'exam',
    lQueue: [],
    lIdx: 0,
    lPhase: 'idle', // idle | speaking | answering | done | finished
    lTimer: null,
    lRemain: 5,
    lResults: []
  };

  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove('show'), 1400);
  }

  function updateCountdown() {
    const now = new Date();
    const diffDays = Math.ceil((DEADLINE.getTime() - now.getTime()) / 86400000);
    document.getElementById('countdownBadge').textContent =
      diffDays >= 0 ? `距到期 ${diffDays} 天` : '已到期';
  }

  // Tabs
  function switchTab(tab) {
    state.tab = tab;
    document.querySelectorAll('.tab').forEach(btn => {
      const active = btn.dataset.tab === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    const isLights = tab === 'lights';
    const isTopics = tab === 'topics';
    const isBank = tab === 'bank';
    document.getElementById('panel-lights').classList.toggle('active', isLights);
    const topicsPanel = document.getElementById('panel-topics');
    if (topicsPanel) topicsPanel.classList.toggle('active', isTopics);
    const bankPanel = document.getElementById('panel-bank');
    if (bankPanel) bankPanel.classList.toggle('active', isBank);
    document.getElementById('ratingBar').style.display = isBank ? 'block' : 'none';
    if (isBank && window.BANK_UI) {
      window.BANK_UI.onShow();
    }
  }

  document.querySelectorAll('.tab').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // ===== LIGHTS ENGINE =====
  const ACT_LABELS = {
    low: '近光灯',
    high: '远光灯',
    flash: '远近光交替',
    hazard: '示廓灯 + 双闪'
  };

  function stopSpeech() {
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (_) {}
    }
  }

  function clearLightTimer() {
    if (state.lTimer) {
      clearInterval(state.lTimer);
      state.lTimer = null;
    }
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function buildLightQueue() {
    if (state.lMode === 'all') {
      return DATA.lights.slice();
    }
    const highs = shuffle(DATA.lights.filter(x => x.ans === 'high')).slice(0, 1);
    const hazards = shuffle(DATA.lights.filter(x => x.ans === 'hazard')).slice(0, 1);
    const rest = shuffle(DATA.lights.filter(x => !highs.includes(x) && !hazards.includes(x))).slice(0, 3);
    return shuffle([...highs, ...hazards, ...rest]);
  }

  function setLightBtnsState(selected, correct) {
    document.querySelectorAll('.light-btn').forEach(b => {
      b.classList.remove('correct', 'wrong');
      if (correct && b.dataset.act === correct) b.classList.add('correct');
      if (selected && b.dataset.act === selected && selected !== correct) b.classList.add('wrong');
    });
  }

  function startLightRound() {
    stopSpeech();
    clearLightTimer();
    state.lQueue = buildLightQueue();
    state.lIdx = 0;
    state.lResults = [];
    document.getElementById('lightSummary').style.display = 'none';
    askCurrentLight();
  }

  function startCountdown() {
    clearLightTimer();
    state.lPhase = 'answering';
    state.lRemain = 5;
    const timerEl = document.getElementById('lightTimer');
    const statusEl = document.getElementById('lightStatus');
    timerEl.textContent = `${state.lRemain}s`;
    timerEl.classList.remove('urgent');
    statusEl.className = 'light-status';
    statusEl.textContent = '播报完成，请在 5 秒内选择灯光操作。';

    state.lTimer = setInterval(() => {
      state.lRemain -= 1;
      timerEl.textContent = `${Math.max(state.lRemain, 0)}s`;
      if (state.lRemain <= 2) timerEl.classList.add('urgent');
      if (state.lRemain <= 0) {
        clearLightTimer();
        finishLightItem(null, 'timeout');
      }
    }, 1000);
  }

  function askCurrentLight() {
    stopSpeech();
    clearLightTimer();
    setLightBtnsState(null, null);
    const item = state.lQueue[state.lIdx];
    document.getElementById('lightProgress').textContent = `第 ${state.lIdx + 1} / ${state.lQueue.length} 题`;
    document.getElementById('lightPrompt').textContent = item.q;
    document.getElementById('lightNextBtn').style.display = 'none';
    document.getElementById('lightReplayBtn').style.display = 'inline-block';
    document.getElementById('lightTimer').classList.remove('urgent');

    const statusEl = document.getElementById('lightStatus');
    const useVoice = document.getElementById('voiceToggle').checked && ('speechSynthesis' in window);

    if (useVoice) {
      state.lPhase = 'speaking';
      document.getElementById('lightTimer').textContent = '播报中';
      statusEl.className = 'light-status warn';
      statusEl.textContent = '正在播报，请听完再动手（防抢答判定）。';
      const utt = new SpeechSynthesisUtterance(item.q);
      utt.lang = 'zh-CN';
      utt.rate = 1.05;
      let started = false;
      const goAnswer = () => {
        if (started || state.lPhase !== 'speaking') return;
        started = true;
        startCountdown();
      };
      utt.onend = goAnswer;
      utt.onerror = goAnswer;
      try {
        window.speechSynthesis.speak(utt);
      } catch (_) {
        goAnswer();
      }
      // Fallback if browser speech never fires onend
      setTimeout(goAnswer, Math.max(2400, item.q.length * 260));
    } else {
      startCountdown();
    }
  }

  function finishLightItem(picked, reason) {
    stopSpeech();
    clearLightTimer();
    const item = state.lQueue[state.lIdx];
    state.lPhase = 'done';
    const ok = picked === item.ans && reason === 'ok';
    state.lResults.push({ q: item.q, ans: item.ans, picked, reason, ok, tip: item.tip });
    setLightBtnsState(picked, item.ans);

    const statusEl = document.getElementById('lightStatus');
    if (reason === 'rush') {
      statusEl.className = 'light-status bad';
      statusEl.textContent = `抢答判定（未听完播报即操作）。正确应为：${ACT_LABELS[item.ans]}。${item.tip}`;
    } else if (reason === 'timeout') {
      statusEl.className = 'light-status bad';
      statusEl.textContent = `超时（超过 5 秒）。正确应为：${ACT_LABELS[item.ans]}。${item.tip}`;
    } else if (ok) {
      statusEl.className = 'light-status ok';
      statusEl.textContent = `正确：${ACT_LABELS[item.ans]}。${item.tip}`;
    } else {
      statusEl.className = 'light-status bad';
      statusEl.textContent = `错误，你选了「${ACT_LABELS[picked]}」，正确应为「${ACT_LABELS[item.ans]}」。${item.tip}`;
    }

    const nextBtn = document.getElementById('lightNextBtn');
    nextBtn.style.display = 'inline-block';
    nextBtn.textContent = state.lIdx + 1 >= state.lQueue.length ? '查看成绩' : '下一题';
  }

  function renderLightSummary() {
    state.lPhase = 'finished';
    const okCount = state.lResults.filter(r => r.ok).length;
    const total = state.lResults.length;
    const passed = okCount === total;
    const box = document.getElementById('lightSummary');
    box.style.display = 'block';
    box.innerHTML =
      `<div class="row-between" style="margin-bottom:8px">` +
      `<div class="section-title">本轮结果：${okCount} / ${total} 题正确（${passed ? '通过' : '需重练'}）</div>` +
      `<button class="btn-secondary small" id="retryLightBtn">再来一轮</button></div>` +
      state.lResults.map((r, i) => {
        const tag = r.ok ? '<span class="tag-ok">正确</span>' :
          `<span class="tag-bad">${r.reason === 'rush' ? '抢答' : r.reason === 'timeout' ? '超时' : '错误'}</span>`;
        const pickedTxt = r.picked ? ACT_LABELS[r.picked] : '未操作';
        return `<div class="summary-item">${i + 1}. ${r.q} — ${tag}（你选：${pickedTxt} / 正确：${ACT_LABELS[r.ans]}）</div>`;
      }).join('');
    document.getElementById('retryLightBtn').addEventListener('click', startLightRound);
    document.getElementById('lightNextBtn').style.display = 'none';
    document.getElementById('lightReplayBtn').style.display = 'none';
    document.getElementById('lightTimer').textContent = '结束';
    document.getElementById('lightPrompt').textContent = passed ? '本轮灯光全部正确。' : '有失误，建议重点复盘红字项。';
  }

  document.querySelectorAll('[data-lmode]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.lMode = btn.dataset.lmode;
      document.querySelectorAll('[data-lmode]').forEach(b => b.classList.toggle('active', b === btn));
      document.getElementById('lightModeDesc').textContent = state.lMode === 'exam'
        ? '随机 5 题，听完语音再动手，每题限时 5 秒'
        : '全部 14 条标准提示逐条过一遍';
    });
  });

  document.getElementById('lightStartBtn').addEventListener('click', startLightRound);
  document.getElementById('lightReplayBtn').addEventListener('click', () => {
    if (state.lQueue[state.lIdx]) askCurrentLight();
  });
  document.getElementById('lightNextBtn').addEventListener('click', () => {
    if (state.lIdx + 1 >= state.lQueue.length) {
      renderLightSummary();
    } else {
      state.lIdx += 1;
      askCurrentLight();
    }
  });

  document.querySelectorAll('.light-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (state.lPhase === 'idle' || state.lPhase === 'finished') {
        showToast('请先点击「开始一轮」');
        return;
      }
      if (state.lPhase === 'done') return;
      if (state.lPhase === 'speaking') {
        finishLightItem(btn.dataset.act, 'rush');
        return;
      }
      finishLightItem(btn.dataset.act, 'ok');
    });
  });

  // ===== RATING & KEYBOARD (BANK) =====
  document.querySelectorAll('.rate-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if (state.tab === 'bank' && window.BANK_UI) {
        window.BANK_UI.rate(btn.dataset.rate);
      }
    });
  });

  window.addEventListener('keydown', (e) => {
    if (state.tab !== 'bank') return;
    if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (window.BANK_UI) {
      window.BANK_UI.handleKey(e);
    }
  });

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const btn = document.getElementById('themeToggle');
    if (btn) btn.textContent = theme === 'dark' ? '日间' : '夜间';
  }

  function initTheme() {
    let saved = '';
    try { saved = localStorage.getItem(THEME_KEY) || ''; } catch (_) {}
    const theme = saved === 'dark' || saved === 'light'
      ? saved
      : (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    applyTheme(theme);
    const btn = document.getElementById('themeToggle');
    if (btn) {
      btn.addEventListener('click', () => {
        const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        try { localStorage.setItem(THEME_KEY, next); } catch (_) {}
      });
    }
  }

  initTheme();
  updateCountdown();
  // Ensure bank renders on load once s4_bank_ui.js registers window.BANK_UI
  setTimeout(() => switchTab('bank'), 0);
})();
