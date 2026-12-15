import {
  createRng,
  generateSeedCode,
  generateCase,
  buildProofSummary,
  RELIC_POOL,
} from './logic-engine.js';
import { Courtroom3D } from './courtroom-3d.js';
import { SoundEngine } from './audio.js';

const sound = new SoundEngine();

const state = {
  seed: '',
  rng: null,
  act: 1,
  maxActs: 5,
  endless: false,
  credibility: 3,
  maxCredibility: 3,
  ap: 3,
  maxAp: 3,
  score: 0,
  casesSolved: 0,
  relics: [], // array of relic objects
  pocketWatchUsed: false,
  currentCase: null,
  selectedIndex: 0,
  isAnimatingVerdict: false,
  pendingNextAction: null, // 'relic' | 'next_case' | 'victory' | 'defeat'
};

// DOM References
const el = {
  viewport: document.getElementById('viewport-3d'),
  actPill: document.getElementById('act-pill'),
  caseTitle: document.getElementById('case-title'),
  modifierBadge: document.getElementById('modifier-badge'),
  credPips: document.getElementById('cred-pips'),
  apPips: document.getElementById('ap-pips'),
  apNum: document.getElementById('ap-num'),
  scoreVal: document.getElementById('score-val'),
  btnSeed: document.getElementById('btn-seed'),
  btnMute: document.getElementById('btn-mute'),
  btnRestart: document.getElementById('btn-restart'),
  crimeDesc: document.getElementById('crime-desc'),
  evidenceList: document.getElementById('evidence-list'),
  suspectMiniList: document.getElementById('suspect-mini-list'),
  selName: document.getElementById('sel-name'),
  selRole: document.getElementById('sel-role'),
  selRoman: document.getElementById('sel-roman'),
  btnMarkCleared: document.getElementById('btn-mark-cleared'),
  btnMarkSuspect: document.getElementById('btn-mark-suspect'),
  selLoc: document.getElementById('sel-loc'),
  selItem: document.getElementById('sel-item'),
  selInitStmt: document.getElementById('sel-init-stmt'),
  selTruthBadge: document.getElementById('sel-truth-badge'),
  crossBox: document.getElementById('cross-box'),
  selCrossStmt: document.getElementById('sel-cross-stmt'),
  btnCross: document.getElementById('btn-cross'),
  btnVerdict: document.getElementById('btn-verdict'),
  verdictLabel: document.getElementById('verdict-label'),
  speedBonusHint: document.getElementById('speed-bonus-hint'),
  relicsStrip: document.getElementById('relics-strip'),
  toast: document.getElementById('toast'),
  modalTitle: document.getElementById('modal-title'),
  seedInput: document.getElementById('seed-input'),
  btnStartRun: document.getElementById('btn-start-run'),
  modalVerdict: document.getElementById('modal-verdict'),
  verdictKicker: document.getElementById('verdict-kicker'),
  verdictTitle: document.getElementById('verdict-title'),
  verdictSub: document.getElementById('verdict-sub'),
  proofList: document.getElementById('proof-list'),
  btnVerdictNext: document.getElementById('btn-verdict-next'),
  modalRelic: document.getElementById('modal-relic'),
  relicDraftGrid: document.getElementById('relic-draft-grid'),
  btnSkipRelic: document.getElementById('btn-skip-relic'),
  modalEnd: document.getElementById('modal-end'),
  endKicker: document.getElementById('end-kicker'),
  endTitle: document.getElementById('end-title'),
  endSub: document.getElementById('end-sub'),
  endStats: document.getElementById('end-stats'),
  btnEndless: document.getElementById('btn-endless'),
  btnNewRun: document.getElementById('btn-new-run'),
};

let toastTimer = null;
function showToast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2400);
}

function hasRelic(id) {
  return state.relics.some((r) => r.id === id);
}

// Initialize 3D Courtroom
const courtroom = new Courtroom3D(el.viewport, {
  onSelectSuspect: (idx) => {
    selectSuspect(idx, true);
  },
});

function startRun(customSeed) {
  const seed = (customSeed || '').trim().toUpperCase() || generateSeedCode();
  state.seed = seed;
  state.rng = createRng(seed);
  state.act = 1;
  state.endless = false;
  state.credibility = 3;
  state.maxCredibility = 3;
  state.score = 0;
  state.casesSolved = 0;
  state.relics = [];
  state.pocketWatchUsed = false;
  state.isAnimatingVerdict = false;

  el.btnSeed.textContent = seed;
  el.modalTitle.classList.add('hidden');
  el.modalEnd.classList.add('hidden');
  el.modalVerdict.classList.add('hidden');
  el.modalRelic.classList.add('hidden');

  startCase(1);
}

function startCase(actNum) {
  state.act = actNum;
  const c = generateCase(state.rng, actNum);
  state.currentCase = c;
  state.isAnimatingVerdict = false;

  // Base AP = 3 + modifier + Quill relic
  let baseAp = 3 + (c.modifier.apDelta || 0) + (hasRelic('quill') ? 1 : 0);
  state.maxAp = Math.max(2, baseAp);
  state.ap = state.maxAp;

  // Apply start-of-case Relic effects
  // 1. Darkroom Developer: auto-reveal first evidence
  if (hasRelic('developer') && c.evidence.length > 0) {
    revealEvidenceAt(0, true);
  }

  // 2. Brass Pendulum: mark 1 random suspect's initial statement truth/lie
  if (hasRelic('pendulum')) {
    const idx = Math.floor(state.rng() * 4);
    c.suspects[idx].truthBadge = idx === c.culprit ? 'lie' : 'truth';
  }

  // 3. Jury Letter: auto-clear 1 innocent suspect
  if (hasRelic('jury_letter')) {
    const innocents = c.suspects.filter((s) => s.index !== c.culprit);
    const chosen = innocents[Math.floor(state.rng() * innocents.length)];
    chosen.forcedCleared = true;
    chosen.playerMark = 'cleared';
  }

  // Load 3D models & sync marks
  courtroom.loadSuspects(c.suspects);
  courtroom.setCredibilityTilt(state.credibility, state.maxCredibility);
  c.suspects.forEach((s) => {
    if (s.playerMark !== 'none') {
      courtroom.setSuspectMark(s.index, s.playerMark);
    }
  });

  state.selectedIndex = 0;
  renderAll();
  showToast(`第 ${actNum} 幕开庭：${c.title}`);
}

function selectSuspect(idx, from3D = false) {
  if (!state.currentCase || state.isAnimatingVerdict) return;
  if (idx < 0 || idx >= 4) return;
  state.selectedIndex = idx;
  if (!from3D) {
    courtroom.selectSuspect(idx);
  }
  sound.playSpotlight();
  renderAll();
}

function revealEvidenceAt(evIdx, free = false) {
  const c = state.currentCase;
  if (!c || state.isAnimatingVerdict) return;
  const ev = c.evidence[evIdx];
  if (!ev || ev.revealed) return;

  if (!free) {
    if (state.ap <= 0) {
      showToast('行动点已耗尽，请根据现有线索宣判');
      return;
    }
    state.ap -= 1;
    sound.playPaper();
  }

  ev.revealed = true;

  // Apply direct objective fact reveals to suspect cards
  if (ev.type === 'reveal_loc') {
    c.suspects[ev.target].locationRevealed = true;
  } else if (ev.type === 'reveal_item') {
    c.suspects[ev.target].itemRevealed = true;
  } else if (ev.type === 'innocent_alibi') {
    c.suspects[ev.target].forcedCleared = true;
    c.suspects[ev.target].playerMark = 'cleared';
    courtroom.setSuspectMark(ev.target, 'cleared');
  }

  if (!free) renderAll();
}

function crossExamineSelected() {
  const c = state.currentCase;
  if (!c || state.isAnimatingVerdict) return;
  const s = c.suspects[state.selectedIndex];
  if (s.crossExamined) return;
  if (state.ap <= 0) {
    showToast('行动点已耗尽，请直接宣判');
    return;
  }

  state.ap -= 1;
  s.crossExamined = true;
  // Always reveal real location; Magnifier relic reveals BOTH location and item!
  if (hasRelic('magnifier')) {
    s.locationRevealed = true;
    s.itemRevealed = true;
  } else {
    // Reveal whichever aligns best or location first, then item if location was already known
    if (!s.locationRevealed) {
      s.locationRevealed = true;
    } else {
      s.itemRevealed = true;
    }
  }

  sound.playSpotlight();
  courtroom.triggerCrossExamineAnim(s.index);
  showToast(`已质询 ${s.seatLabel} ${s.name}，核实了档案与追问证词`);
  renderAll();
}

function togglePlayerMark(markType) {
  const c = state.currentCase;
  if (!c || state.isAnimatingVerdict) return;
  const s = c.suspects[state.selectedIndex];
  if (s.forcedCleared && markType !== 'cleared') {
    showToast('该席位已被客观铁证排除');
    return;
  }
  s.playerMark = s.playerMark === markType ? 'none' : markType;
  courtroom.setSuspectMark(s.index, s.playerMark);
  renderAll();
}

function deliverVerdict() {
  const c = state.currentCase;
  if (!c || state.isAnimatingVerdict) return;
  const accusedIdx = state.selectedIndex;
  const accused = c.suspects[accusedIdx];

  if (accused.forcedCleared) {
    showToast('该席位已被铁证排除，无需宣判');
    return;
  }

  state.isAnimatingVerdict = true;
  const isCorrect = accusedIdx === c.culprit;

  // Trigger 3D gavel slam animation, resolve on impact!
  courtroom.triggerGavelSlam(accusedIdx, isCorrect, () => {
    sound.playGavel();

    setTimeout(() => {
      if (isCorrect) {
        sound.playVerdictCorrect();
        state.casesSolved += 1;
        const speedUnit = hasRelic('bounty_seal') ? 50 : 25;
        const speedBonus = state.ap * speedUnit;
        const baseReward = 60 + (c.modifier.scoreBonus || 0);
        const totalGain = baseReward + speedBonus;
        state.score += totalGain;

        let extraMsg = '';
        if (hasRelic('iron_code') && state.ap >= 2 && state.credibility < state.maxCredibility) {
          state.credibility += 1;
          extraMsg = ' 【铁面法典】触发：恢复 1 点公信力。';
        }

        const isFinalVictory = !state.endless && state.act >= state.maxActs;
        state.pendingNextAction = isFinalVictory ? 'victory' : 'relic';

        showVerdictModal({
          correct: true,
          kicker: 'VERDICT UPHELD · 宣判成立',
          title: `真凶落网：${accused.seatLabel} ${accused.role}「${accused.name}」`,
          sub: `基础赏金 +${baseReward}，速决奖励（剩余 ${state.ap} AP）+${speedBonus}，合计 +${totalGain}。${extraMsg}`,
          proofLines: buildProofSummary(c),
          btnText: isFinalVictory ? '查看终审战绩' : '选取法庭圣物',
        });
      } else {
        // Check Pocket Watch relic (first mistake forgiven!)
        if (hasRelic('pocket_watch') && !state.pocketWatchUsed) {
          state.pocketWatchUsed = true;
          sound.playRelic();
          accused.forcedCleared = true;
          accused.playerMark = 'cleared';
          courtroom.setSuspectMark(accusedIdx, 'cleared');
          state.isAnimatingVerdict = false;
          renderAll();
          showToast(`【先知怀表】生效！${accused.seatLabel} 非真凶，已为你免除扣分并排除该席位`);
          return;
        }

        sound.playVerdictWrong();
        state.credibility = Math.max(0, state.credibility - 1);
        courtroom.setCredibilityTilt(state.credibility, state.maxCredibility);

        const isDefeat = state.credibility <= 0;
        const isFinalAct = !state.endless && state.act >= state.maxActs;
        state.pendingNextAction = isDefeat ? 'defeat' : (isFinalAct ? 'victory' : 'next_case');

        showVerdictModal({
          correct: false,
          kicker: 'MISTRIAL · 误判警告',
          title: `宣判失误：${accused.seatLabel}「${accused.name}」实为无辜`,
          sub: isDefeat
            ? '你的法庭公信力已归零，大审判长职务被正式罢免。'
            : `公信力 -1（剩余 ${state.credibility} / ${state.maxCredibility}）。以下是本案完整推理复盘：`,
          proofLines: buildProofSummary(c),
          btnText: isDefeat ? '查看结案报告' : (isFinalAct ? '查看终审战绩' : '进入下一幕'),
        });
      }
      renderAll();
    }, 340);
  });
}

function showVerdictModal({ kicker, title, sub, proofLines, btnText }) {
  el.verdictKicker.textContent = kicker;
  el.verdictTitle.textContent = title;
  el.verdictSub.textContent = sub;
  el.proofList.innerHTML = proofLines.map((line) => `<div>${escapeHtml(line)}</div>`).join('');
  el.btnVerdictNext.textContent = btnText;
  el.modalVerdict.classList.remove('hidden');
}

function openRelicDraft() {
  const ownedIds = new Set(state.relics.map((r) => r.id));
  const available = RELIC_POOL.filter((r) => !ownedIds.has(r.id));

  if (available.length === 0) {
    state.score += 40;
    showToast('已集齐全部圣物，转为 +40 赏金');
    startCase(state.act + 1);
    return;
  }

  // Deterministic pick of up to 3 relics
  const pool = available.slice();
  const picks = [];
  while (picks.length < 3 && pool.length > 0) {
    const idx = Math.floor(state.rng() * pool.length);
    picks.push(pool.splice(idx, 1)[0]);
  }

  el.relicDraftGrid.innerHTML = '';
  picks.forEach((relic) => {
    const btn = document.createElement('button');
    btn.className = 'relic-option';
    btn.innerHTML = `
      <span class="relic-opt-tag">${escapeHtml(relic.tag)}</span>
      <span class="relic-opt-name">${escapeHtml(relic.name)}</span>
      <span class="relic-opt-desc">${escapeHtml(relic.desc)}</span>
    `;
    btn.addEventListener('click', () => {
      state.relics.push(relic);
      sound.playRelic();
      el.modalRelic.classList.add('hidden');
      showToast(`已获得圣物：${relic.name}`);
      startCase(state.act + 1);
    });
    el.relicDraftGrid.appendChild(btn);
  });

  el.modalRelic.classList.remove('hidden');
}

function showEndModal(victory) {
  el.endKicker.textContent = victory ? 'TOUR COMPLETE · 巡回终审闭幕' : 'IMPEACHED · 法庭罢免';
  el.endTitle.textContent = victory ? '黑曜石天平归于平衡' : '公信力耗尽，审判中止';
  el.endSub.textContent = victory
    ? `你在种子 ${state.seed} 中顺利完成 5 幕巡回庭审，捍卫了黑曜石法庭的威严。`
    : `你在第 ${state.act} 幕因连续误判失去公信力。可以沿用相同种子复盘，或开启全新一局。`;

  el.endStats.innerHTML = `
    <div>本局种子：<strong>${escapeHtml(state.seed)}</strong></div>
    <div>成功破获案件：<strong>${state.casesSolved}</strong> 宗</div>
    <div>最终累计赏金：<strong>${state.score}</strong></div>
    <div>持有法庭圣物：<strong>${state.relics.length ? state.relics.map((r) => r.name).join('、') : '无'}</strong></div>
  `;

  el.btnEndless.style.display = victory ? 'inline-block' : 'none';
  el.modalEnd.classList.remove('hidden');
}

function renderAll() {
  const c = state.currentCase;
  if (!c) return;

  // Top Bar
  el.actPill.textContent = state.endless ? `ENDLESS · ACT ${state.act}` : `ACT ${state.act} / ${state.maxActs}`;
  el.caseTitle.textContent = c.title;
  el.modifierBadge.textContent = c.modifier.name;
  el.modifierBadge.title = c.modifier.desc;
  el.scoreVal.textContent = String(state.score);
  el.apNum.textContent = String(state.ap);

  // Credibility Pips
  el.credPips.innerHTML = '';
  for (let i = 0; i < state.maxCredibility; i++) {
    const pip = document.createElement('span');
    pip.className = 'pip' + (i < state.credibility ? ' cred-on' : '');
    el.credPips.appendChild(pip);
  }

  // AP Pips
  el.apPips.innerHTML = '';
  for (let i = 0; i < state.maxAp; i++) {
    const pip = document.createElement('span');
    pip.className = 'pip' + (i < state.ap ? ' ap-on' : '');
    el.apPips.appendChild(pip);
  }

  // Crime Description
  el.crimeDesc.textContent = c.crime;

  // Evidence Envelopes
  el.evidenceList.innerHTML = '';
  c.evidence.forEach((ev, idx) => {
    const btn = document.createElement('button');
    btn.className = 'evidence-item' + (ev.revealed ? ' revealed' : '');
    btn.disabled = !ev.revealed && (state.ap <= 0 || state.isAnimatingVerdict);
    btn.innerHTML = `
      <div class="ev-top">
        <span>${escapeHtml(ev.envelopeLabel)}</span>
        <span>${ev.revealed ? '已拆封' : '点击拆封 (-1 AP)'}</span>
      </div>
      <div class="ev-body">${ev.revealed ? escapeHtml(ev.text) : '火漆密封的客观物证报告（100% 真实）'}</div>
    `;
    if (!ev.revealed) {
      btn.addEventListener('click', () => revealEvidenceAt(idx, false));
    }
    el.evidenceList.appendChild(btn);
  });

  // 4-Suspect Mini List
  el.suspectMiniList.innerHTML = '';
  c.suspects.forEach((s) => {
    const btn = document.createElement('button');
    const markCls = s.playerMark === 'cleared' ? ' mark-cleared' : (s.playerMark === 'suspect' ? ' mark-suspect' : '');
    btn.className = 'suspect-mini' + (s.index === state.selectedIndex ? ' active' : '') + markCls;

    let badgeHtml = '';
    if (s.forcedCleared) {
      badgeHtml = '<span class="truth-pill is-truth">铁证清白</span>';
    } else if (s.truthBadge === 'truth') {
      badgeHtml = '<span class="truth-pill is-truth">测谎：真</span>';
    } else if (s.truthBadge === 'lie') {
      badgeHtml = '<span class="truth-pill is-lie">测谎：伪</span>';
    } else if (s.playerMark === 'cleared') {
      badgeHtml = '<span style="font-size:11px;color:var(--teal);">已排除</span>';
    } else if (s.playerMark === 'suspect') {
      badgeHtml = '<span style="font-size:11px;color:var(--crimson-bright);">重点怀疑</span>';
    }

    btn.innerHTML = `
      <div class="mini-head">
        <span>${escapeHtml(s.seatLabel)} · ${escapeHtml(s.role)} ${escapeHtml(s.name)}</span>
        ${badgeHtml}
      </div>
      <div class="mini-quote">「${escapeHtml(s.initialStatement.text)}」</div>
    `;
    btn.addEventListener('click', () => selectSuspect(s.index, false));
    el.suspectMiniList.appendChild(btn);
  });

  // Right Panel: Selected Suspect Details
  const s = c.suspects[state.selectedIndex];
  el.selName.textContent = `${s.seatLabel} · ${s.name}`;
  el.selRole.textContent = s.role;
  el.selRoman.textContent = `SEAT ${s.roman}`;

  el.btnMarkCleared.className = 'tag-btn' + (s.playerMark === 'cleared' ? ' active-cleared' : '');
  el.btnMarkSuspect.className = 'tag-btn' + (s.playerMark === 'suspect' ? ' active-suspect' : '');

  el.selLoc.textContent = s.locationRevealed ? s.realLocation : '未核实';
  el.selLoc.className = 'fact-val' + (s.locationRevealed ? '' : ' unknown');

  el.selItem.textContent = s.itemRevealed ? s.realItem : '未核实';
  el.selItem.className = 'fact-val' + (s.itemRevealed ? '' : ' unknown');

  el.selInitStmt.textContent = `「${s.initialStatement.text}」`;
  if (s.truthBadge === 'truth') {
    el.selTruthBadge.innerHTML = '<span class="truth-pill is-truth">测谎摆：真话</span>';
  } else if (s.truthBadge === 'lie') {
    el.selTruthBadge.innerHTML = '<span class="truth-pill is-lie">测谎摆：谎言</span>';
  } else {
    el.selTruthBadge.innerHTML = '';
  }

  if (s.crossExamined) {
    el.crossBox.style.display = 'block';
    el.selCrossStmt.textContent = `「${s.crossStatement.text}」`;
    el.btnCross.disabled = true;
    el.btnCross.querySelector('span').textContent = '已完成交叉质询';
  } else {
    el.crossBox.style.display = 'none';
    el.btnCross.disabled = state.ap <= 0 || state.isAnimatingVerdict;
    el.btnCross.querySelector('span').textContent = hasRelic('magnifier')
      ? '交叉质询（追问 + 双重核实）'
      : '交叉质询（追问 + 核实档案）';
  }

  el.verdictLabel.textContent = `敲锤宣判：指认 ${s.seatLabel} 为真凶`;
  const speedUnit = hasRelic('bounty_seal') ? 50 : 25;
  el.speedBonusHint.textContent = state.ap > 0 ? `速决 +${state.ap * speedUnit}` : '';
  el.btnVerdict.disabled = state.isAnimatingVerdict || s.forcedCleared;

  // Relics Strip
  if (state.relics.length === 0) {
    el.relicsStrip.innerHTML = '<span class="relic-empty">尚无法庭圣物（胜诉后 3 选 1 构筑）</span>';
  } else {
    el.relicsStrip.innerHTML = state.relics
      .map((r) => `<span class="relic-chip" title="${escapeHtml(r.desc)}">${escapeHtml(r.name)}</span>`)
      .join('');
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Event Bindings
el.btnStartRun.addEventListener('click', () => startRun(el.seedInput.value));
el.btnRestart.addEventListener('click', () => {
  el.seedInput.value = '';
  el.modalTitle.classList.remove('hidden');
});
el.btnNewRun.addEventListener('click', () => startRun(''));
el.btnEndless.addEventListener('click', () => {
  state.endless = true;
  el.modalEnd.classList.add('hidden');
  openRelicDraft();
});

el.btnSeed.addEventListener('click', () => {
  if (!state.seed) return;
  if (navigator.clipboard) {
    navigator.clipboard.writeText(state.seed).then(() => showToast(`已复制种子：${state.seed}`)).catch(() => {});
  } else {
    showToast(`当前种子：${state.seed}`);
  }
});

el.btnMute.addEventListener('click', () => {
  sound.setMuted(!sound.muted);
  el.btnMute.textContent = sound.muted ? '音效: 关' : '音效: 开';
});

el.btnMarkCleared.addEventListener('click', () => togglePlayerMark('cleared'));
el.btnMarkSuspect.addEventListener('click', () => togglePlayerMark('suspect'));
el.btnCross.addEventListener('click', crossExamineSelected);
el.btnVerdict.addEventListener('click', deliverVerdict);

el.btnVerdictNext.addEventListener('click', () => {
  el.modalVerdict.classList.add('hidden');
  const next = state.pendingNextAction;
  if (next === 'relic') {
    openRelicDraft();
  } else if (next === 'next_case') {
    startCase(state.act + 1);
  } else if (next === 'victory') {
    showEndModal(true);
  } else if (next === 'defeat') {
    showEndModal(false);
  }
});

el.btnSkipRelic.addEventListener('click', () => {
  state.score += 30;
  el.modalRelic.classList.add('hidden');
  showToast('已跳过圣物，获得 +30 赏金');
  startCase(state.act + 1);
});

// Keyboard Shortcuts
window.addEventListener('keydown', (e) => {
  if (document.activeElement === el.seedInput) {
    if (e.key === 'Enter') startRun(el.seedInput.value);
    return;
  }
  const anyModalOpen =
    !el.modalTitle.classList.contains('hidden') ||
    !el.modalVerdict.classList.contains('hidden') ||
    !el.modalRelic.classList.contains('hidden') ||
    !el.modalEnd.classList.contains('hidden');
  if (anyModalOpen) return;

  if (e.key >= '1' && e.key <= '4') {
    selectSuspect(Number(e.key) - 1, false);
  } else if (e.key.toLowerCase() === 'q') {
    crossExamineSelected();
  } else if (e.key.toLowerCase() === 'm') {
    el.btnMute.click();
  }
});

// Preload background 3D scene behind Title Modal so it looks dramatic immediately!
state.rng = createRng('PREVIEW-COURT');
const previewCase = generateCase(state.rng, 1);
courtroom.loadSuspects(previewCase.suspects);
