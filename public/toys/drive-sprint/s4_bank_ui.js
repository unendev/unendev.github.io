(function () {
  'use strict';

  const STORAGE_KEY = 'drive_sprint_s4_bank_v1';
  const UI_STORAGE_KEY = 'drive_sprint_s4_ui_v1';
  const BANK = Array.isArray(window.S4_BANK) ? window.S4_BANK : [];
  const META = window.S4_BANK_META || { version: '', count: BANK.length };

  const savedUi = loadUiState();
  const st = {
    filter: savedUi.filter || 'multi',
    cursor: 0,
    cursors: savedUi.cursors || {},
    progress: loadProgress(),
    answered: false,
    pickedMulti: new Set(),
    mockMode: false,
    mockList: [],
    mockAnswers: {}
  };
  st.cursor = resolveCursorForFilter(st.filter);

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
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

  function saveUiState() {
    try {
      localStorage.setItem(UI_STORAGE_KEY, JSON.stringify({
        filter: st.filter,
        cursors: st.cursors
      }));
    } catch (_) {}
  }

  function listForFilter(f) {
    if (f === 'all') return BANK;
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
    if (f === 'hard' || f === 'fuzzy' || f === 'mastered') {
      if (saved && saved.id !== undefined) {
        const idx = list.findIndex(q => q.id === saved.id);
        if (idx >= 0) return idx;
      }
      return 0;
    }
    // For study stage lists (multi / err20_only / rest / all / queue):
    // 1) Try saved question ID; if still not mastered, resume right there
    if (saved && saved.id !== undefined) {
      const idx = list.findIndex(q => q.id === saved.id);
      if (idx >= 0 && statusOf(list[idx].id) !== 'mastered') {
        return idx;
      }
      // If saved question is already mastered, jump to first non-mastered after it
      if (idx >= 0) {
        for (let i = idx + 1; i < list.length; i++) {
          if (statusOf(list[i].id) !== 'mastered') return i;
        }
      }
    }
    // 2) Otherwise jump to the first unseen / non-mastered question
    const firstUnseen = list.findIndex(q => statusOf(q.id) === 'unseen');
    if (firstUnseen >= 0) return firstUnseen;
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
    } catch (_) {}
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

    if (st.mockMode) {
      const done = Object.keys(st.mockAnswers).length;
      document.getElementById('bkPrevBtn').textContent = '上一题';
      document.getElementById('bkNextBtn').textContent = done >= st.mockList.length ? '交卷算分' : '下一题';
    } else {
      document.getElementById('bkNextBtn').textContent = '下一题';
    }
  }

  function recordAuto(q, ok) {
    if (!ok) {
      st.progress[q.id] = 'hard';
      saveProgress();
      rememberPosition();
    } else if (statusOf(q.id) === 'unseen') {
      st.progress[q.id] = 'mastered';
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
    recordAuto(q, ok);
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
    recordAuto(q, ok);
    render();
    toast(ok ? '多选全对，已记为稳过' : '多选有误，已自动标「不会」');
  }

  function go(delta) {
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
    const judges = shuffle(BANK.filter(q => q.tx === 1)).slice(0, 22);
    const singles = shuffle(BANK.filter(q => q.tx === 2)).slice(0, 18);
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
    toast('已生成 50 题模拟卷（22判断+18单选+10多选）');
  }

  function rate(rating) {
    const list = currentList();
    if (list.length === 0) return;
    const q = list[st.cursor];
    st.progress[q.id] = rating;
    saveProgress();
    toast('已标记：' + ({ hard: '不会', fuzzy: '模糊', mastered: '稳过' }[rating]));
    st.answered = false;
    st.pickedMulti = new Set();
    st._lastSingle = '';
    if (!st.mockMode && st.filter === 'queue') {
      const nextList = currentList();
      if (nextList.length === 0) st.cursor = 0;
      else st.cursor = (rating === 'mastered' ? st.cursor : st.cursor + 1) % nextList.length;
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

  // Bind UI events
  document.getElementById('bkSubmitBtn').addEventListener('click', submitMulti);
  document.getElementById('bkPrevBtn').addEventListener('click', () => go(-1));
  document.getElementById('bkNextBtn').addEventListener('click', () => go(1));
  document.getElementById('bkShowAnsBtn').addEventListener('click', () => {
    st.answered = true;
    render();
  });
  function exportMarkedIds() {
    const hardIds = [];
    const fuzzyIds = [];
    BANK.forEach(q => {
      const s = statusOf(q.id);
      if (s === 'hard') hardIds.push(q.id);
      else if (s === 'fuzzy') fuzzyIds.push(q.id);
    });
    const total = hardIds.length + fuzzyIds.length;
    if (total === 0) {
      toast('暂无不会或模糊的题');
      return;
    }
    const lines = [];
    if (hardIds.length) lines.push(`不会(${hardIds.length}): ${hardIds.join(',')}`);
    if (fuzzyIds.length) lines.push(`模糊(${fuzzyIds.length}): ${fuzzyIds.join(',')}`);
    const payload = lines.join('\n');
    const done = () => toast(`已复制 ${total} 道错题`);
    const fallback = () => {
      const ta = document.createElement('textarea');
      ta.value = payload;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        done();
      } catch (_) {
        window.prompt('复制下面内容发给我：', payload);
      }
      document.body.removeChild(ta);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(payload).then(done, fallback);
    } else {
      fallback();
    }
  }

  document.getElementById('bankExportBtn').addEventListener('click', exportMarkedIds);
  document.getElementById('bankMockBtn').addEventListener('click', () => {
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

  window.BANK_UI = { onShow: render, rate, handleKey };
})();
