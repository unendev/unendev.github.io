(function () {
  'use strict';

  const STORAGE_KEY = 'drive_sprint_s4_bank_v1';
  const TS_STORAGE_KEY = 'drive_sprint_s4_ts_v1';
  const USER_NOTES_KEY = 'drive_sprint_s4_user_notes_v1';
  const USER_NOTES_TS_KEY = 'drive_sprint_s4_user_notes_ts_v1';
  const USER_NOTES_CLEARED_KEY = 'drive_sprint_s4_user_notes_cleared_v1';
  const UI_STORAGE_KEY = 'drive_sprint_s4_ui_v1';
  const TOKEN_STORAGE_KEY = 'drive_sprint_gh_token_v1';
  const GIST_ID = '68fd08219909fb55147e2482f121ce4e';
  const GIST_FILE = 'drive-sprint-state.json';
  const BANK = Array.isArray(window.S4_BANK) ? window.S4_BANK : [];
  const META = window.S4_BANK_META || { version: '', count: BANK.length };

  const savedUi = loadUiState();
  const st = {
    filter: savedUi.filter || 'multi',
    cursor: 0,
    cursors: savedUi.cursors || {},
    progress: loadProgress(),
    progressTs: loadProgressTs(),
    userNotes: loadJsonMap(USER_NOTES_KEY),
    userNotesTs: loadJsonMap(USER_NOTES_TS_KEY),
    userNotesClearedAt: (() => { try { return Number(localStorage.getItem(USER_NOTES_CLEARED_KEY) || 0); } catch (_) { return 0; } })(),
    wrongPicks: {},
    answered: false,
    pickedMulti: new Set(),
    mockMode: false,
    mockList: [],
    mockAnswers: {}
  };
  st.cursor = resolveCursorForFilter(st.filter);

  function loadJsonMap(key) {
    try {
      const raw = localStorage.getItem(key);
      const obj = raw ? JSON.parse(raw) : {};
      return obj && typeof obj === 'object' ? obj : {};
    } catch (_) {
      return {};
    }
  }

  function loadProgress() {
    return loadJsonMap(STORAGE_KEY);
  }

  function loadProgressTs() {
    return loadJsonMap(TS_STORAGE_KEY);
  }

  let userNoteSaveTimer = null;
  function saveUserNotes(immediate) {
    try {
      localStorage.setItem(USER_NOTES_KEY, JSON.stringify(st.userNotes));
      localStorage.setItem(USER_NOTES_TS_KEY, JSON.stringify(st.userNotesTs));
    } catch (_) {}
    clearTimeout(userNoteSaveTimer);
    if (immediate) {
      pushStateToServer();
    } else {
      userNoteSaveTimer = setTimeout(() => pushStateToServer(), 500);
    }
  }

  function loadUiState() {
    try {
      const raw = localStorage.getItem(UI_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  let syncTimer = null;
  let cloudTimer = null;
  const IS_LOCAL_SYNC = location.hostname !== 'unendev.github.io' && location.protocol.startsWith('http');

  function getCloudToken() {
    try { return (localStorage.getItem(TOKEN_STORAGE_KEY) || '').trim(); } catch (_) { return ''; }
  }

  function setCloudStatus(msg) {
    const el = document.getElementById('cloudSyncStatus');
    if (el) el.textContent = msg;
  }

  function nowTimeLabel() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function pushStateToCloud(immediate) {
    const token = getCloudToken();
    if (!token) return Promise.resolve(false);
    const run = () => {
      setCloudStatus('云同步：正在保存...');
      const payload = {
        progress: st.progress,
        progressTs: st.progressTs,
        userNotes: st.userNotes,
        userNotesTs: st.userNotesTs,
        userNotesClearedAt: st.userNotesClearedAt,
        wrongPicks: st.wrongPicks,
        ui: { filter: st.filter, cursors: st.cursors },
        updatedAt: new Date().toISOString()
      };
      return fetch(`https://api.github.com/gists/${GIST_ID}`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/vnd.github+json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          files: {
            [GIST_FILE]: { content: JSON.stringify(payload, null, 2) }
          }
        })
      })
        .then(r => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          setCloudStatus(`云同步：已保存 ${nowTimeLabel()}（${Object.keys(st.progress).length} 题）`);
          return true;
        })
        .catch(err => {
          setCloudStatus(`云同步失败：${err.message || '网络异常'}`);
          return false;
        });
    };
    clearTimeout(cloudTimer);
    if (immediate) return run();
    cloudTimer = setTimeout(run, 800);
    return Promise.resolve(true);
  }

  function mergeRemoteData(data) {
    if (!data || typeof data !== 'object') return { changed: 0, total: 0 };
    const remoteP = data.progress && typeof data.progress === 'object' ? data.progress : {};
    const remoteTs = data.progressTs && typeof data.progressTs === 'object' ? data.progressTs : {};
    let changed = 0;
    Object.keys(remoteP).forEach(id => {
      const rTs = Number(remoteTs[id] || 0);
      const lTs = Number(st.progressTs[id] || 0);
      const shouldTake = !(id in st.progress) || rTs > lTs || (rTs === 0 && lTs === 0);
      if (shouldTake) {
        if (st.progress[id] !== remoteP[id]) changed++;
        st.progress[id] = remoteP[id];
        if (rTs > 0) st.progressTs[id] = rTs;
      }
    });
    const remoteW = data.wrongPicks && typeof data.wrongPicks === 'object' ? data.wrongPicks : {};
    Object.keys(remoteW).forEach(id => {
      if (remoteW[id]) st.wrongPicks[id] = remoteW[id];
    });
    const remoteUN = data.userNotes && typeof data.userNotes === 'object' ? data.userNotes : {};
    const remoteUNTs = data.userNotesTs && typeof data.userNotesTs === 'object' ? data.userNotesTs : {};
    const remoteClearedAt = Number(data.userNotesClearedAt || 0);
    if (remoteClearedAt > st.userNotesClearedAt) {
      st.userNotesClearedAt = remoteClearedAt;
      Object.keys(st.userNotes).forEach(id => {
        const lTs = Number(st.userNotesTs[id] || 0);
        if (lTs <= remoteClearedAt) {
          delete st.userNotes[id];
          delete st.userNotesTs[id];
        }
      });
      try { localStorage.setItem(USER_NOTES_CLEARED_KEY, String(st.userNotesClearedAt)); } catch (_) {}
    }
    Object.keys(remoteUN).forEach(id => {
      const rTs = Number(remoteUNTs[id] || 0);
      const lTs = Number(st.userNotesTs[id] || 0);
      if (rTs > st.userNotesClearedAt && (!(id in st.userNotes) || rTs > lTs)) {
        if (remoteUN[id]) st.userNotes[id] = remoteUN[id];
        else delete st.userNotes[id];
        if (rTs > 0) st.userNotesTs[id] = rTs;
      }
    });
    if (data.ui && typeof data.ui === 'object') {
      if (data.ui.cursors && typeof data.ui.cursors === 'object') {
        st.cursors = Object.assign({}, st.cursors, data.ui.cursors);
      }
      if (data.ui.filter) st.filter = data.ui.filter;
    }
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(st.progress)); } catch (_) {}
    try { localStorage.setItem(TS_STORAGE_KEY, JSON.stringify(st.progressTs)); } catch (_) {}
    try { localStorage.setItem(USER_NOTES_KEY, JSON.stringify(st.userNotes)); } catch (_) {}
    try { localStorage.setItem(USER_NOTES_TS_KEY, JSON.stringify(st.userNotesTs)); } catch (_) {}
    try { localStorage.setItem(UI_STORAGE_KEY, JSON.stringify({ filter: st.filter, cursors: st.cursors })); } catch (_) {}
    st.cursor = resolveCursorForFilter(st.filter);
    render();
    return { changed, total: Object.keys(remoteP).length };
  }

  function pullStateFromCloud(showToastOnDone) {
    const token = getCloudToken();
    if (!token) {
      setCloudStatus('云同步：未配置 Token（仅本机保存）');
      return Promise.resolve(false);
    }
    setCloudStatus('云同步：正在拉取...');
    return fetch(`https://api.github.com/gists/${GIST_ID}?_=${Date.now()}`, {
      cache: 'no-store',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/vnd.github+json'
      }
    })
      .then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(gist => {
        const file = gist && gist.files && gist.files[GIST_FILE];
        if (!file || !file.content) throw new Error('未找到云端进度文件');
        const data = JSON.parse(file.content);
        const res = mergeRemoteData(data);
        setCloudStatus(`云同步：已连接 ${nowTimeLabel()}（${Object.keys(st.progress).length} 题）`);
        if (showToastOnDone) toast(`已从云端拉取 ${res.total} 题（更新 ${res.changed} 题）`);
        // If local had more entries than remote, push merged state back
        if (Object.keys(st.progress).length > res.total) {
          pushStateToCloud(false);
        }
        return true;
      })
      .catch(err => {
        setCloudStatus(`云同步失败：${err.message || '请检查 Token'}`);
        if (showToastOnDone) toast('云端拉取失败，请检查 Token');
        return false;
      });
  }

  function pushStateToServer() {
    pushStateToCloud(false);
    if (!IS_LOCAL_SYNC) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      fetch('/api/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          progress: st.progress,
          wrongPicks: st.wrongPicks,
          ui: { filter: st.filter, cursors: st.cursors }
        })
      }).catch(() => {});
    }, 150);
  }

  function saveUiState() {
    try {
      localStorage.setItem(UI_STORAGE_KEY, JSON.stringify({
        filter: st.filter,
        cursors: st.cursors
      }));
    } catch (_) {}
    pushStateToServer();
  }

  function listForFilter(f) {
    if (f === 'all') return BANK;
    if (f === 'mistakes') return BANK.filter(q => { const s = statusOf(q.id); return s === 'hard' || s === 'fuzzy'; });
    if (f === 'hard') return BANK.filter(q => statusOf(q.id) === 'hard');
    if (f === 'fuzzy') return BANK.filter(q => statusOf(q.id) === 'fuzzy');
    if (f === 'mastered') return BANK.filter(q => statusOf(q.id) === 'mastered');
    if (f === 'multi') return BANK.filter(q => q.tx === 3);
    if (f === 'err20_only') return BANK.filter(q => q.tx !== 3 && q.err >= 20).slice().sort((a, b) => b.err - a.err);
    if (f === 'rest') return BANK.filter(q => q.tx !== 3 && q.err < 20);
    const rank = { hard: 0, fuzzy: 1, unseen: 2 };
    return BANK
      .filter(q => statusOf(q.id) !== 'mastered')
      .sort((a, b) => rank[statusOf(a.id)] - rank[statusOf(b.id)]);
  }

  function resolveCursorForFilter(f) {
    const list = listForFilter(f);
    if (list.length === 0) return 0;
    const saved = st.cursors[f];
    // For mastered/hard/fuzzy lists, just clamp saved index
    if (f === 'mistakes' || f === 'hard' || f === 'fuzzy' || f === 'mastered') {
      if (saved && saved.id !== undefined) {
        const idx = list.findIndex(q => q.id === saved.id);
        if (idx >= 0) return idx;
      }
      return 0;
    }
    // For study stage lists (multi / err20_only / rest / all):
    // Always prioritize the first unseen question so the user never gets trapped
    // re-doing old fuzzy/hard items after a refresh or cross-device sync.
    if (f !== 'queue') {
      const firstUnseen = list.findIndex(q => statusOf(q.id) === 'unseen');
      if (firstUnseen >= 0) return firstUnseen;
    }
    // Once every question in this stage has been seen, resume saved non-mastered item
    if (saved && saved.id !== undefined) {
      const idx = list.findIndex(q => q.id === saved.id);
      if (idx >= 0 && statusOf(list[idx].id) !== 'mastered') {
        return idx;
      }
      if (idx >= 0) {
        for (let i = idx + 1; i < list.length; i++) {
          if (statusOf(list[i].id) !== 'mastered') return i;
        }
      }
    }
    const firstUnmastered = list.findIndex(q => statusOf(q.id) !== 'mastered');
    return firstUnmastered >= 0 ? firstUnmastered : 0;
  }

  function rememberPosition() {
    if (st.mockMode) return;
    const list = currentList();
    const q = list[st.cursor];
    if (q) {
      st.cursors[st.filter] = { id: q.id, index: st.cursor };
      saveUiState();
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(st.progress));
      localStorage.setItem(TS_STORAGE_KEY, JSON.stringify(st.progressTs));
    } catch (_) {}
    pushStateToServer();
  }

  function toast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 1400);
  }

  function statusOf(id) {
    return st.progress[id] || 'unseen';
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function txLabel(tx) {
    return tx === 1 ? '判断' : tx === 2 ? '单选' : '多选';
  }

  function optKey(optText, idx) {
    const m = /^([A-D])[、.\s]/.exec(optText);
    if (m) return m[1];
    if (optText === '对' || optText === '错') return optText;
    return String.fromCharCode(65 + idx);
  }

  function currentList() {
    if (st.mockMode) return st.mockList;
    return listForFilter(st.filter);
  }

  function renderStats() {
    const c = { hard: 0, fuzzy: 0, mastered: 0, unseen: 0 };
    BANK.forEach(q => { c[statusOf(q.id)] += 1; });
    document.getElementById('bkHard').textContent = c.hard;
    document.getElementById('bkFuzzy').textContent = c.fuzzy;
    document.getElementById('bkMastered').textContent = c.mastered;
    document.getElementById('bkUnseen').textContent = c.unseen;
    const total = Math.max(BANK.length, 1);
    document.getElementById('bkPbMastered').style.width = `${(c.mastered / total) * 100}%`;
    document.getElementById('bkPbFuzzy').style.width = `${(c.fuzzy / total) * 100}%`;
    document.getElementById('bkPbHard').style.width = `${(c.hard / total) * 100}%`;
  }

  function render() {
    document.getElementById('bankTitle').textContent = st.mockMode
      ? '科四全真模拟（50 题 / 90 分及格）'
      : `元贝驾考科四全题库（${BANK.length} 题 · ${META.version}）`;

    renderStats();

    document.querySelectorAll('#bankFilterRow .pill').forEach(p => {
      p.classList.toggle('active', !st.mockMode && p.dataset.bfilter === st.filter);
    });

    const list = currentList();
    const area = document.getElementById('bankCardArea');
    const empty = document.getElementById('bankEmpty');

    if (list.length === 0) {
      area.style.display = 'none';
      empty.style.display = 'block';
      document.getElementById('bankEmptyDesc').textContent =
        st.filter === 'queue' ? '所有题目都已标记为稳过，可以去做「50 题模拟」。' : '当前筛选下没有题目。';
      return;
    }

    area.style.display = 'block';
    empty.style.display = 'none';

    if (st.cursor >= list.length) st.cursor = 0;
    if (st.cursor < 0) st.cursor = list.length - 1;

    const q = list[st.cursor];
    const s = statusOf(q.id);
    const sLabel = { unseen: '未刷', hard: '不会', fuzzy: '模糊', mastered: '稳过' }[s];
    const errTxt = q.err > 0 ? `错误率 ${q.err}%` : '';

    document.getElementById('bkMeta').textContent =
      [txLabel(q.tx), sLabel, errTxt].filter(Boolean).join(' · ');
    document.getElementById('bkIndex').textContent = `${st.cursor + 1} / ${list.length}`;
    document.getElementById('bkStem').textContent = q.q;

    const imgWrap = document.getElementById('bkImgWrap');
    const imgEl = document.getElementById('bkImg');
    if (q.img) {
      imgWrap.style.display = 'block';
      if (imgEl.getAttribute('src') !== q.img) imgEl.setAttribute('src', q.img);
    } else {
      imgWrap.style.display = 'none';
      imgEl.removeAttribute('src');
    }

    const optsBox = document.getElementById('bkOpts');
    optsBox.innerHTML = '';
    const savedMockPick = st.mockMode ? st.mockAnswers[q.id] : null;
    const isAnswered = st.answered || (st.mockMode && savedMockPick !== undefined);

    q.opts.forEach((optText, idx) => {
      const key = optKey(optText, idx);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bank-opt';
      btn.textContent = optText;
      btn.dataset.key = key;

      if (q.tx === 3 && !isAnswered && st.pickedMulti.has(key)) {
        btn.classList.add('selected');
      }
      if (isAnswered) {
        const isCorrectKey = q.a.includes(key);
        if (isCorrectKey) btn.classList.add('correct');
        const pickedSet = st.mockMode
          ? new Set(String(savedMockPick || '').split(''))
          : (q.tx === 3 ? st.pickedMulti : new Set(st._lastSingle ? [st._lastSingle] : []));
        if (pickedSet.has(key) && !isCorrectKey) btn.classList.add('wrong');
      }

      btn.addEventListener('click', () => onOptionClick(q, key));
      optsBox.appendChild(btn);
    });

    const submitRow = document.getElementById('bkSubmitRow');
    submitRow.style.display = (q.tx === 3 && !isAnswered) ? 'block' : 'none';

    const fb = document.getElementById('bkFeedback');
    if (isAnswered) {
      const userAns = st.mockMode
        ? String(savedMockPick || '')
        : (q.tx === 3 ? Array.from(st.pickedMulti).sort().join('') : (st._lastSingle || ''));
      const ok = userAns === q.a;
      fb.style.display = 'block';
      fb.className = 'bank-feedback ' + (ok ? 'ok' : (userAns ? 'bad' : ''));
      const statusTxt = !userAns
        ? `已显示答案：${q.a}`
        : ok ? `回答正确（${q.a}）` : `回答错误（你选 ${userAns}，正确 ${q.a}）`;
      const extra = [];
      if (q.err > 0) extra.push(`全网错误率 ${q.err}%`);
      if (q.t > 0) extra.push(`平均耗时 ${q.t}s`);
      if (q.tag) extra.push(`考点：${q.tag}`);
      const headTxt = `${statusTxt}${extra.length ? ' · ' + extra.join(' · ') : ''}`;
      const note = (window.S4_NOTES || {})[q.id];
      fb.textContent = '';
      const headEl = document.createElement('div');
      headEl.textContent = headTxt;
      fb.appendChild(headEl);
      if (note) {
        const noteEl = document.createElement('div');
        noteEl.className = 'bank-note';
        noteEl.textContent = note;
        fb.appendChild(noteEl);
      }
    } else {
      fb.style.display = 'none';
    }

    const userNoteInput = document.getElementById('bkUserNote');
    const userNoteClear = document.getElementById('bkVoiceClearBtn');
    if (userNoteInput && document.activeElement !== userNoteInput) {
      const val = st.userNotes[q.id] || '';
      userNoteInput.value = val;
      userNoteInput.dataset.qid = q.id;
      if (userNoteClear) userNoteClear.style.display = val ? 'inline-block' : 'none';
    } else if (userNoteClear && userNoteInput) {
      userNoteClear.style.display = userNoteInput.value.trim() ? 'inline-block' : 'none';
    }

    if (st.mockMode) {
      const done = Object.keys(st.mockAnswers).length;
      document.getElementById('bkPrevBtn').textContent = '上一题';
      document.getElementById('bkNextBtn').textContent = done >= st.mockList.length ? '交卷算分' : '下一题';
    } else {
      document.getElementById('bkNextBtn').textContent = '下一题';
    }
  }

  function recordAuto(q, ok, userAns) {
    if (!ok) {
      st.progress[q.id] = 'hard';
      st.progressTs[q.id] = Date.now();
      if (userAns) st.wrongPicks[q.id] = userAns;
      saveProgress();
      rememberPosition();
    } else if (statusOf(q.id) === 'unseen') {
      st.progress[q.id] = 'mastered';
      st.progressTs[q.id] = Date.now();
      saveProgress();
      rememberPosition();
    }
  }

  function onOptionClick(q, key) {
    if (st.answered && !st.mockMode) return;
    if (st.mockMode && st.mockAnswers[q.id] !== undefined) return;

    if (q.tx === 3) {
      if (st.pickedMulti.has(key)) st.pickedMulti.delete(key);
      else st.pickedMulti.add(key);
      render();
      return;
    }

    st._lastSingle = key;
    st.answered = true;
    const ok = key === q.a;
    if (st.mockMode) st.mockAnswers[q.id] = key;
    recordAuto(q, ok, key);
    render();
    if (ok && !st.mockMode) {
      toast('正确，已记为稳过（可随时点底部改标）');
    } else if (!ok) {
      toast('答错，已自动标「不会」');
    }
  }

  function submitMulti() {
    const list = currentList();
    if (list.length === 0) return;
    const q = list[st.cursor];
    if (q.tx !== 3) return;
    if (st.pickedMulti.size === 0) {
      toast('请先勾选至少一个选项');
      return;
    }
    const ans = Array.from(st.pickedMulti).sort().join('');
    st.answered = true;
    const ok = ans === q.a;
    if (st.mockMode) st.mockAnswers[q.id] = ans;
    recordAuto(q, ok, ans);
    render();
    toast(ok ? '多选全对，已记为稳过' : '多选有误，已自动标「不会」');
  }

  function go(delta) {
    stopVoiceRec();
    const list = currentList();
    if (list.length === 0) return;
    if (st.mockMode && delta > 0 && Object.keys(st.mockAnswers).length >= st.mockList.length && st.cursor === list.length - 1) {
      showMockSummary();
      return;
    }
    st.cursor = (st.cursor + delta + list.length) % list.length;
    st.answered = false;
    st.pickedMulti = new Set();
    st._lastSingle = '';
    rememberPosition();
    render();
  }

  function showMockSummary() {
    let correct = 0;
    const wrongs = [];
    st.mockList.forEach((q, idx) => {
      const picked = st.mockAnswers[q.id] || '未作答';
      if (picked === q.a) correct += 1;
      else wrongs.push({ idx: idx + 1, q, picked });
    });
    const score = correct * 2;
    const box = document.getElementById('bankMockSummary');
    box.style.display = 'block';
    box.innerHTML =
      `<div class="row-between" style="margin-bottom:8px">` +
      `<div class="section-title">模拟成绩：${score} 分（${correct} / 50 题，${score >= 90 ? '及格' : '未及格'}）</div>` +
      `<button class="btn-secondary small" id="exitMockBtn">返回刷题</button></div>` +
      (wrongs.length === 0
        ? '<div class="muted">全部正确。</div>'
        : wrongs.map(w =>
            `<div class="summary-item">${w.idx}. [${txLabel(w.q.tx)}] ${w.q.q} — <span class="tag-bad">你选 ${w.picked} / 正确 ${w.q.a}</span></div>`
          ).join(''));
    document.getElementById('exitMockBtn').addEventListener('click', () => {
      st.mockMode = false;
      box.style.display = 'none';
      st.cursor = 0;
      st.answered = false;
      st.pickedMulti = new Set();
      render();
    });
    toast(`交卷：${score} 分`);
  }

  function startMock() {
    const judges = shuffle(BANK.filter(q => q.tx === 1)).slice(0, 20);
    const singles = shuffle(BANK.filter(q => q.tx === 2)).slice(0, 20);
    const multis = shuffle(BANK.filter(q => q.tx === 3)).slice(0, 10);
    st.mockList = [...judges, ...singles, ...multis];
    st.mockAnswers = {};
    st.mockMode = true;
    st.cursor = 0;
    st.answered = false;
    st.pickedMulti = new Set();
    st._lastSingle = '';
    document.getElementById('bankMockSummary').style.display = 'none';
    render();
    toast('已生成 50 题模拟卷（20判断+20单选+10多选）');
  }

  function rate(rating) {
    stopVoiceRec();
    const list = currentList();
    if (list.length === 0) return;
    const q = list[st.cursor];
    st.progress[q.id] = rating;
    st.progressTs[q.id] = Date.now();
    saveProgress();
    toast('已标记：' + ({ hard: '不会', fuzzy: '模糊', mastered: '稳过' }[rating]));
    st.answered = false;
    st.pickedMulti = new Set();
    st._lastSingle = '';
    if (!st.mockMode) {
      const nextList = currentList();
      if (nextList.length === 0) {
        st.cursor = 0;
      } else {
        const stillHere = nextList.some(item => item.id === q.id);
        st.cursor = (stillHere ? st.cursor + 1 : st.cursor) % nextList.length;
      }
    } else {
      st.cursor = (st.cursor + 1) % list.length;
    }
    rememberPosition();
    render();
  }

  function handleKey(e) {
    if (e.key === '1') rate('hard');
    else if (e.key === '2') rate('fuzzy');
    else if (e.key === '3') rate('mastered');
    else if (e.key === 'ArrowRight') go(1);
    else if (e.key === 'ArrowLeft') go(-1);
  }

  // Per-question voice dictation & personal confusion notes
  const bkUserNoteEl = document.getElementById('bkUserNote');
  const bkVoiceBtn = document.getElementById('bkVoiceBtn');
  const bkVoiceClearBtn = document.getElementById('bkVoiceClearBtn');

  function updateCurrentUserNote(text, immediate) {
    const list = currentList();
    if (list.length === 0) return;
    const q = list[st.cursor];
    const clean = String(text || '').trim();
    if (clean) st.userNotes[q.id] = clean;
    else delete st.userNotes[q.id];
    st.userNotesTs[q.id] = Date.now();
    if (bkVoiceClearBtn) bkVoiceClearBtn.style.display = clean ? 'inline-block' : 'none';
    saveUserNotes(immediate);
  }

  if (bkUserNoteEl) {
    bkUserNoteEl.addEventListener('input', () => {
      updateCurrentUserNote(bkUserNoteEl.value, false);
    });
  }
  if (bkVoiceClearBtn && bkUserNoteEl) {
    bkVoiceClearBtn.addEventListener('click', () => {
      bkUserNoteEl.value = '';
      updateCurrentUserNote('', true);
      toast('已清空本题卡点');
    });
  }

  let activeRec = null;
  let activeVoiceQid = null;
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

  function stopVoiceRec() {
    if (activeRec) {
      try { activeRec.stop(); } catch (_) {}
      activeRec = null;
    }
    if (bkVoiceBtn) {
      bkVoiceBtn.classList.remove('recording');
      bkVoiceBtn.textContent = '语音输入';
    }
  }

  if (bkVoiceBtn && bkUserNoteEl) {
    bkVoiceBtn.addEventListener('click', () => {
      if (activeRec) {
        stopVoiceRec();
        return;
      }
      if (!SpeechRec) {
        toast('当前浏览器不支持直录，请点输入框用键盘麦克风');
        bkUserNoteEl.focus();
        return;
      }
      const list = currentList();
      if (list.length === 0) return;
      activeVoiceQid = list[st.cursor].id;
      const baseText = (st.userNotes[activeVoiceQid] || '').trim();
      let finalChunk = '';
      try {
        const rec = new SpeechRec();
        rec.lang = 'zh-CN';
        rec.interimResults = true;
        rec.continuous = true;
        rec.onresult = (event) => {
          let interim = '';
          let added = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const t = event.results[i][0].transcript;
            if (event.results[i].isFinal) added += t;
            else interim += t;
          }
          if (added) finalChunk += added;
          const combined = [baseText, (finalChunk + interim).trim()].filter(Boolean).join(baseText ? '；' : '');
          if (bkUserNoteEl.dataset.qid === activeVoiceQid) {
            bkUserNoteEl.value = combined;
          }
          st.userNotes[activeVoiceQid] = combined;
          st.userNotesTs[activeVoiceQid] = Date.now();
          if (bkVoiceClearBtn) bkVoiceClearBtn.style.display = combined ? 'inline-block' : 'none';
        };
        rec.onerror = (e) => {
          stopVoiceRec();
          toast(e && e.error === 'not-allowed' ? '麦克风权限被拒绝' : '语音识别中断，可用键盘麦克风');
        };
        rec.onend = () => {
          stopVoiceRec();
          saveUserNotes(true);
          if (st.userNotes[activeVoiceQid]) toast('卡点已记录并同步');
        };
        activeRec = rec;
        rec.start();
        bkVoiceBtn.classList.add('recording');
        bkVoiceBtn.textContent = '停止录音';
      } catch (_) {
        stopVoiceRec();
        toast('无法启动录音，请用键盘麦克风');
        bkUserNoteEl.focus();
      }
    });
  }

  // Bind UI events
  document.getElementById('bkSubmitBtn').addEventListener('click', submitMulti);
  document.getElementById('bkPrevBtn').addEventListener('click', () => go(-1));
  document.getElementById('bkNextBtn').addEventListener('click', () => go(1));
  document.getElementById('bkShowAnsBtn').addEventListener('click', () => {
    st.answered = true;
    render();
  });
  const SYNC_CODE_MAP = { hard: 'h', fuzzy: 'f', mastered: 'm' };
  const SYNC_CODE_REV = { h: 'hard', f: 'fuzzy', m: 'mastered', hard: 'hard', fuzzy: 'fuzzy', mastered: 'mastered' };

  function buildSyncPayload() {
    const p = {};
    Object.keys(st.progress).forEach(id => {
      const code = SYNC_CODE_MAP[st.progress[id]];
      if (code) p[id] = code;
    });
    const out = { v: 1, p };
    if (Object.keys(st.wrongPicks || {}).length) out.w = st.wrongPicks;
    if (st.filter || (st.cursors && Object.keys(st.cursors).length)) {
      out.u = { filter: st.filter, cursors: st.cursors };
    }
    return JSON.stringify(out);
  }

  function copyText(text, okMsg) {
    const done = () => toast(okMsg);
    const fallback = () => {
      const ta = document.getElementById('bankSyncText');
      if (ta) {
        ta.value = text;
        ta.focus();
        ta.select();
      }
      try {
        document.execCommand('copy');
        done();
      } catch (_) {
        toast('已填入框内，长按全选复制');
      }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else {
      fallback();
    }
  }

  function parseSyncPayload(raw) {
    const text = String(raw || '').trim();
    if (!text) return null;
    if (text.startsWith('{')) {
      const obj = JSON.parse(text);
      const srcP = obj.p || obj.progress || {};
      const progress = {};
      Object.keys(srcP).forEach(id => {
        const s = SYNC_CODE_REV[srcP[id]];
        if (s) progress[id] = s;
      });
      const wrongPicks = (obj.w || obj.wrongPicks || {});
      const ui = obj.u || obj.ui || null;
      return { progress, wrongPicks, ui };
    }
    // Support legacy text format: 不会(N): id1,id2 / 模糊(N): id1,id2
    const progress = {};
    let matched = 0;
    const hardMatch = text.match(/不会[^:：\n]*[:：]\s*([a-zA-Z0-9_,\s]+)/);
    if (hardMatch) {
      hardMatch[1].split(/[\s,]+/).filter(Boolean).forEach(id => {
        if (/^yb_/.test(id)) { progress[id] = 'hard'; matched++; }
      });
    }
    const fuzzyMatch = text.match(/模糊[^:：\n]*[:：]\s*([a-zA-Z0-9_,\s]+)/);
    if (fuzzyMatch) {
      fuzzyMatch[1].split(/[\s,]+/).filter(Boolean).forEach(id => {
        if (/^yb_/.test(id)) { progress[id] = 'fuzzy'; matched++; }
      });
    }
    return matched > 0 ? { progress, wrongPicks: {}, ui: null } : null;
  }

  const syncBtn = document.getElementById('bankSyncBtn');
  const syncPanel = document.getElementById('bankSyncPanel');
  const syncText = document.getElementById('bankSyncText');
  const cloudTokenInput = document.getElementById('cloudTokenInput');
  const cloudTokenSaveBtn = document.getElementById('cloudTokenSaveBtn');
  const cloudPullBtn = document.getElementById('cloudPullBtn');
  const cloudPushBtn = document.getElementById('cloudPushBtn');
  const cloudDisconnectBtn = document.getElementById('cloudDisconnectBtn');

  if (cloudTokenInput) {
    cloudTokenInput.value = getCloudToken();
  }
  if (cloudTokenSaveBtn && cloudTokenInput) {
    cloudTokenSaveBtn.addEventListener('click', () => {
      const val = cloudTokenInput.value.trim();
      if (!val) {
        toast('请先粘贴 Token');
        return;
      }
      try { localStorage.setItem(TOKEN_STORAGE_KEY, val); } catch (_) {}
      pullStateFromCloud(true);
    });
  }
  if (cloudPullBtn) {
    cloudPullBtn.addEventListener('click', () => pullStateFromCloud(true));
  }
  if (cloudPushBtn) {
    cloudPushBtn.addEventListener('click', () => {
      if (!getCloudToken()) {
        toast('请先配置 Token');
        return;
      }
      pushStateToCloud(true).then(ok => {
        toast(ok ? '已保存到云端' : '云端保存失败');
      });
    });
  }
  if (cloudDisconnectBtn && cloudTokenInput) {
    cloudDisconnectBtn.addEventListener('click', () => {
      try { localStorage.removeItem(TOKEN_STORAGE_KEY); } catch (_) {}
      cloudTokenInput.value = '';
      setCloudStatus('云同步：未配置 Token（仅本机保存）');
      toast('已清除本机 Token');
    });
  }

  if (syncBtn && syncPanel) {
    syncBtn.addEventListener('click', () => {
      syncPanel.style.display = syncPanel.style.display === 'none' ? 'block' : 'none';
    });
  }
  const syncCloseBtn = document.getElementById('bankSyncCloseBtn');
  if (syncCloseBtn && syncPanel) {
    syncCloseBtn.addEventListener('click', () => { syncPanel.style.display = 'none'; });
  }
  const syncExportBtn = document.getElementById('bankSyncExportBtn');
  if (syncExportBtn && syncText) {
    syncExportBtn.addEventListener('click', () => {
      const count = Object.keys(st.progress).length;
      if (count === 0) {
        toast('暂无进度可导出');
        return;
      }
      const payload = buildSyncPayload();
      syncText.value = payload;
      copyText(payload, `已导出并复制 ${count} 题进度`);
    });
  }
  const syncImportBtn = document.getElementById('bankSyncImportBtn');
  if (syncImportBtn && syncText) {
    syncImportBtn.addEventListener('click', () => {
      let parsed = null;
      try {
        parsed = parseSyncPayload(syncText.value);
      } catch (_) {
        toast('格式无效，请粘贴完整同步码');
        return;
      }
      if (!parsed || Object.keys(parsed.progress).length === 0) {
        toast('未识别到有效进度');
        return;
      }
      let changed = 0;
      Object.keys(parsed.progress).forEach(id => {
        if (st.progress[id] !== parsed.progress[id]) {
          st.progress[id] = parsed.progress[id];
          changed++;
        }
      });
      Object.keys(parsed.wrongPicks || {}).forEach(id => {
        if (parsed.wrongPicks[id]) st.wrongPicks[id] = parsed.wrongPicks[id];
      });
      if (parsed.ui) {
        if (parsed.ui.cursors && typeof parsed.ui.cursors === 'object') {
          st.cursors = Object.assign({}, st.cursors, parsed.ui.cursors);
        }
        if (parsed.ui.filter) st.filter = parsed.ui.filter;
      }
      saveProgress();
      saveUiState();
      st.cursor = resolveCursorForFilter(st.filter);
      st.answered = false;
      st.pickedMulti = new Set();
      render();
      toast(`已合并 ${Object.keys(parsed.progress).length} 题（更新 ${changed} 题）`);
      syncText.value = '';
      if (syncPanel) syncPanel.style.display = 'none';
    });
  }
  document.getElementById('bankMockBtn').addEventListener('click', () => {
    const userNoteInput = document.getElementById('bkUserNote');
    const userNoteClear = document.getElementById('bkVoiceClearBtn');
    if (userNoteInput && document.activeElement !== userNoteInput) {
      const val = st.userNotes[q.id] || '';
      userNoteInput.value = val;
      userNoteInput.dataset.qid = q.id;
      if (userNoteClear) userNoteClear.style.display = val ? 'inline-block' : 'none';
    } else if (userNoteClear && userNoteInput) {
      userNoteClear.style.display = userNoteInput.value.trim() ? 'inline-block' : 'none';
    }

    if (st.mockMode) {
      if (Object.keys(st.mockAnswers).length > 0 && window.confirm('现在交卷算分？（取消则重新抽一套）')) {
        showMockSummary();
        return;
      }
    }
    startMock();
  });
  document.getElementById('bankResetBtn').addEventListener('click', () => {
    if (!window.confirm('确定清空「科四全题库 1623 题」的全部掌握度记录？')) return;
    st.progress = {};
    saveProgress();
    st.cursors = {};
    saveUiState();
    st.mockMode = false;
    st.cursor = 0;
    st.answered = false;
    st.pickedMulti = new Set();
    document.getElementById('bankMockSummary').style.display = 'none';
    render();
    toast('已重置全题库进度');
  });
  document.getElementById('bkShowAllBtn').addEventListener('click', () => {
    st.mockMode = false;
    st.filter = 'all';
    st.cursor = 0;
    st.answered = false;
    render();
  });
  document.querySelectorAll('#bankFilterRow .pill').forEach(btn => {
    btn.addEventListener('click', () => {
      st.mockMode = false;
      document.getElementById('bankMockSummary').style.display = 'none';
      st.filter = btn.dataset.bfilter;
      st.cursor = resolveCursorForFilter(st.filter);
      st.answered = false;
      st.pickedMulti = new Set();
      st._lastSingle = '';
      rememberPosition();
      render();
    });
  });

  function pullStateFromServer() {
    if (!IS_LOCAL_SYNC) return;
    fetch('/api/state', { cache: 'no-store' })
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (!data) return;
        const remoteCount = Object.keys(data.progress || {}).length;
        const localCount = Object.keys(st.progress || {}).length;
        if (remoteCount > 0) {
          st.progress = data.progress;
          if (data.wrongPicks && typeof data.wrongPicks === 'object') st.wrongPicks = data.wrongPicks;
          try { localStorage.setItem(STORAGE_KEY, JSON.stringify(st.progress)); } catch (_) {}
          if (data.ui && data.ui.filter) st.filter = data.ui.filter;
          if (data.ui && data.ui.cursors) st.cursors = data.ui.cursors;
          try { localStorage.setItem(UI_STORAGE_KEY, JSON.stringify({ filter: st.filter, cursors: st.cursors })); } catch (_) {}
          st.cursor = resolveCursorForFilter(st.filter);
          render();
        } else if (localCount > 0) {
          pushStateToServer();
        }
      })
      .catch(() => {});
  }

  if (getCloudToken()) {
    pullStateFromCloud(false);
  } else {
    setCloudStatus('云同步：未配置 Token（仅本机保存）');
    pullStateFromServer();
  }

  window.BANK_UI = { onShow: render, rate, handleKey };
})();
