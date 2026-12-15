import {
  createRng,
  generateSeedCode,
  generateCase,
  resolveStare,
  resolvePress,
  resolveConfront,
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
  seals: 3,
  maxSeals: 3,
  extraCandles: 0,
  relics: new Set(),
  relicObjs: [],
  currentCase: null,
  selectedIndex: -1, // -1 = wide overview, 0..3 = focused close-up
  locked: false,
  pendingNext: null,
  liveBpm: 0,
  solvedCount: 0,
};

const el = {
  viewport: document.getElementById('viewport-3d'),
  stampAct: document.getElementById('stamp-act'),
  meterCandles: document.getElementById('meter-candles'),
  meterSeals: document.getElementById('meter-seals'),
  meterSeed: document.getElementById('meter-seed'),
  wideHint: document.getElementById('wide-hint'),
  seatTabs: document.getElementById('seat-tabs'),
  relicLine: document.getElementById('relic-line'),
  speakerName: document.getElementById('speaker-name'),
  speakerMeta: document.getElementById('speaker-meta'),
  dialogueText: document.getElementById('dialogue-text'),
  notesStrip: document.getElementById('notes-strip'),
  bpmVal: document.getElementById('bpm-val'),
  crackVal: document.getElementById('crack-val'),
  ecgCanvas: document.getElementById('ecg-canvas'),
  btnWide: document.getElementById('btn-wide'),
  btnMute: document.getElementById('btn-mute'),
  btnRestart: document.getElementById('btn-restart'),
  btnStare: document.getElementById('btn-stare'),
  btnPress: document.getElementById('btn-press'),
  btnConfront: document.getElementById('btn-confront'),
  btnVerdict: document.getElementById('btn-verdict'),
  ovTitle: document.getElementById('ov-title'),
  btnStart: document.getElementById('btn-start'),
  ovVerdict: document.getElementById('ov-verdict'),
  vdKicker: document.getElementById('vd-kicker'),
  vdTitle: document.getElementById('vd-title'),
  vdBody: document.getElementById('vd-body'),
  btnVdNext: document.getElementById('btn-vd-next'),
  ovRelic: document.getElementById('ov-relic'),
  relicGrid: document.getElementById('relic-grid'),
  ovEnd: document.getElementById('ov-end'),
  endKicker: document.getElementById('end-kicker'),
  endTitle: document.getElementById('end-title'),
  endBody: document.getElementById('end-body'),
  btnEndless: document.getElementById('btn-endless'),
  btnNewRun: document.getElementById('btn-new-run'),
};

// === Typewriter Engine with Indie Voice Blips ===
let typeTimer = null;
function typeDialogue(text, pitch = 155) {
  clearInterval(typeTimer);
  el.dialogueText.textContent = '';
  let i = 0;
  typeTimer = setInterval(() => {
    if (i >= text.length) {
      clearInterval(typeTimer);
      return;
    }
    const ch = text[i];
    el.dialogueText.textContent += ch;
    if (i % 2 === 0 && ch !== ' ' && ch !== '…' && ch !== '，' && ch !== '。') {
      sound.playVoiceBlip(pitch);
    }
    i++;
  }, 24);
}

// === Live Phosphor ECG Oscilloscope Renderer ===
const ecgCtx = el.ecgCanvas.getContext('2d');
const ecgSamples = new Array(74).fill(0);
let ecgPhase = 0;
let lastBeatSound = 0;

function tickEcg() {
  requestAnimationFrame(tickEcg);
  const w = el.ecgCanvas.width;
  const h = el.ecgCanvas.height;
  const bpm = state.liveBpm;

  if (bpm > 0) {
    const beatsPerSec = bpm / 60;
    ecgPhase += beatsPerSec * (1 / 60);
    if (ecgPhase >= 1) {
      ecgPhase -= 1;
      const now = performance.now();
      if (bpm >= 112 && now - lastBeatSound > 360 && state.selectedIndex !== -1 && !state.locked) {
        sound.playHeartbeat(bpm >= 135 ? 0.9 : 0.45);
        lastBeatSound = now;
      }
    }
    // Classic P-QRS-T heartbeat spike shape
    let v = 0;
    if (ecgPhase > 0.12 && ecgPhase < 0.16) v = -0.25;
    else if (ecgPhase >= 0.16 && ecgPhase < 0.21) v = 0.95;
    else if (ecgPhase >= 0.21 && ecgPhase < 0.25) v = -0.45;
    else if (ecgPhase >= 0.34 && ecgPhase < 0.44) v = 0.22;
    else v = (Math.random() - 0.5) * 0.05;
    ecgSamples.push(v);
  } else {
    ecgSamples.push((Math.random() - 0.5) * 0.03);
  }
  if (ecgSamples.length > 74) ecgSamples.shift();

  ecgCtx.fillStyle = '#040507';
  ecgCtx.fillRect(0, 0, w, h);

  // Subtle center baseline
  ecgCtx.strokeStyle = 'rgba(255,255,255,0.06)';
  ecgCtx.beginPath();
  ecgCtx.moveTo(0, h / 2);
  ecgCtx.lineTo(w, h / 2);
  ecgCtx.stroke();

  const isDanger = bpm >= 115;
  ecgCtx.strokeStyle = bpm === 0 ? '#3a3e47' : (isDanger ? '#e03c3c' : '#78c28a');
  ecgCtx.lineWidth = 1.6;
  ecgCtx.beginPath();
  for (let i = 0; i < ecgSamples.length; i++) {
    const x = (i / (ecgSamples.length - 1)) * w;
    const y = h / 2 - ecgSamples[i] * (h * 0.4);
    if (i === 0) ecgCtx.moveTo(x, y);
    else ecgCtx.lineTo(x, y);
  }
  ecgCtx.stroke();
}
tickEcg();

// === 3D Low-Poly Courtroom Instance ===
const courtroom = new Courtroom3D(el.viewport, {
  onSelectSuspect: (idx) => focusSeat(idx, true),
  onPullBack: () => pullBack(true),
  onClickGavel: () => {
    if (state.selectedIndex !== -1) {
      deliverVerdict();
    } else {
      typeDialogue('先点击选中一名嫌疑人，再敲下桌上的法槌。', 120);
    }
  },
});

function startRun() {
  state.seed = generateSeedCode();
  state.rng = createRng(state.seed);
  state.act = 1;
  state.endless = false;
  state.seals = 3;
  state.maxSeals = 3;
  state.extraCandles = 0;
  state.relics = new Set();
  state.relicObjs = [];
  state.solvedCount = 0;

  el.ovTitle.classList.add('hidden');
  el.ovEnd.classList.add('hidden');
  el.ovVerdict.classList.add('hidden');
  el.ovRelic.classList.add('hidden');

  startCase(1);
}

function startCase(actNum) {
  state.act = actNum;
  const bonusCandles = (state.relics.has('long_candle') ? 1 : 0) + state.extraCandles;
  const c = generateCase(state.rng, actNum, bonusCandles);
  state.currentCase = c;
  state.selectedIndex = -1;
  state.locked = false;
  state.liveBpm = 0;

  courtroom.loadSuspects(c.suspects);
  courtroom.syncCandles(c.maxCandles, c.candles);
  courtroom.syncSeals(state.maxSeals, state.seals);

  renderUI();
  typeDialogue(c.note, 130);
}

function focusSeat(idx, from3D = false) {
  if (!state.currentCase || state.locked) return;
  if (idx < 0 || idx > 3) return;
  state.selectedIndex = idx;
  if (!from3D) courtroom.focusSuspect(idx);
  sound.playSelect();

  const s = state.currentCase.suspects[idx];
  state.liveBpm = s.lastBpm;
  renderUI();
  typeDialogue(s.lastLine === '……' ? `（${s.seatLabel} ${s.role}「${s.name}」隔着苍白的面具沉默地注视着你。）` : s.lastLine, 140 + idx * 14);
}

function pullBack(from3D = false) {
  if (!state.currentCase || state.locked) return;
  state.selectedIndex = -1;
  state.liveBpm = 0;
  if (!from3D) courtroom.pullBackToWide();
  sound.playSelect();
  renderUI();
  typeDialogue(state.currentCase.note, 125);
}

function spendCandles(cost) {
  const c = state.currentCase;
  c.candles = Math.max(0, c.candles - cost);
  courtroom.syncCandles(c.maxCandles, c.candles);
}

function doStare() {
  const c = state.currentCase;
  if (!c || state.locked || state.selectedIndex === -1) return;
  if (c.candles <= 0) {
    typeDialogue('桌上的审讯蜡烛已全部熄灭。你必须立刻落槌宣判！', 110);
    return;
  }

  const idx = state.selectedIndex;
  const res = resolveStare(state.rng, c, idx, state.relics);
  spendCandles(res.candlesCost);

  const s = c.suspects[idx];
  state.liveBpm = res.bpm;
  courtroom.updateSuspectVisuals(idx, {
    cracks: s.cracks,
    twitch: res.twitch,
  });

  if (res.cracksAdded > 0) sound.playCrack();
  else sound.playHeartbeat(res.bpm >= 100 ? 0.75 : 0.4);

  renderUI();
  typeDialogue(res.line, 140 + idx * 14);
}

function doPress() {
  const c = state.currentCase;
  if (!c || state.locked || state.selectedIndex === -1) return;
  if (c.candles <= 0) {
    typeDialogue('桌上的审讯蜡烛已全部熄灭。你必须立刻落槌宣判！', 110);
    return;
  }

  const idx = state.selectedIndex;
  const res = resolvePress(state.rng, c, idx, state.relics);
  spendCandles(res.candlesCost);

  const s = c.suspects[idx];
  state.liveBpm = res.bpm;
  sound.playTableSlam();
  if (res.cracksAdded > 0) setTimeout(() => sound.playCrack(), 110);

  courtroom.updateSuspectVisuals(idx, {
    cracks: s.cracks,
    fainted: s.fainted,
    twitch: res.twitch,
    flash: true,
  });

  renderUI();
  typeDialogue(res.line, 145 + idx * 14);
}

function doConfront() {
  const c = state.currentCase;
  if (!c || state.locked || state.selectedIndex === -1) return;
  if (c.candles <= 0) {
    typeDialogue('桌上的审讯蜡烛已全部熄灭。你必须立刻落槌宣判！', 110);
    return;
  }

  const idx = state.selectedIndex;
  const res = resolveConfront(state.rng, c, idx, state.relics);
  spendCandles(res.candlesCost);

  const s = c.suspects[idx];
  state.liveBpm = res.bpm;

  if (res.broken) {
    sound.playTableSlam();
    setTimeout(() => sound.playCrack(), 90);
    setTimeout(() => sound.playCrack(), 200);
  } else {
    sound.playWrongChord();
  }

  // Sync culprit cracks too (in case backfire calmed them down)
  courtroom.updateSuspectVisuals(c.culprit, { cracks: c.suspects[c.culprit].cracks });
  courtroom.updateSuspectVisuals(idx, {
    cracks: s.cracks,
    twitch: res.twitch,
    flash: true,
  });

  renderUI();
  typeDialogue(res.line, 135 + idx * 14);
}

function deliverVerdict() {
  const c = state.currentCase;
  if (!c || state.locked || state.selectedIndex === -1) return;

  state.locked = true;
  const accusedIdx = state.selectedIndex;
  const accused = c.suspects[accusedIdx];
  const realCulprit = c.suspects[c.culprit];
  const isCorrect = accusedIdx === c.culprit;

  renderUI();

  courtroom.triggerVerdictSequence(accusedIdx, c.culprit, isCorrect, () => {
    sound.playGavel();
    if (isCorrect) {
      setTimeout(() => sound.playShatter(), 80);
    } else {
      setTimeout(() => sound.playWrongChord(), 120);
    }

    setTimeout(() => {
      if (isCorrect) {
        state.solvedCount += 1;
        const finishedTour = !state.endless && state.act >= state.maxActs;
        state.pendingNext = finishedTour ? 'victory' : 'relic';

        el.vdKicker.textContent = 'MASK SHATTERED · 审判成立';
        el.vdTitle.textContent = `真凶击穿：${accused.seatLabel} ${accused.name}`;
        el.vdBody.innerHTML =
          `瓷面具在落槌声中炸裂。<strong>${accused.seatLabel}（${accused.role}）</strong>正是藏在阴影里的真凶。<br /><br />` +
          `本案剩余蜡烛：<strong>${c.candles} / ${c.maxCandles}</strong>。`;
        el.btnVdNext.textContent = finishedTour ? '查看终审结局' : '选取审讯器具';
      } else {
        state.seals = Math.max(0, state.seals - 1);
        courtroom.syncSeals(state.maxSeals, state.seals);

        const dead = state.seals <= 0;
        const finishedTour = !state.endless && state.act >= state.maxActs;
        state.pendingNext = dead ? 'defeat' : (finishedTour ? 'victory' : 'next_case');

        el.vdKicker.textContent = 'MISTRIAL · 血印碎裂';
        el.vdTitle.textContent = `误判无辜：${accused.seatLabel} ${accused.name}`;
        el.vdBody.innerHTML =
          `桌上一枚血蜡印应声碎裂。真正的凶手是阴影中冷笑的 <strong>${realCulprit.seatLabel} · ${realCulprit.role}「${realCulprit.name}」</strong>。<br /><br />` +
          (dead ? '你的血印已全部耗尽，暗室审判终止。' : `剩余血印：<strong>${state.seals} / ${state.maxSeals}</strong>。`);
        el.btnVdNext.textContent = dead ? '查看结局' : (finishedTour ? '查看终审结局' : '进入下一幕');
      }
      el.ovVerdict.classList.remove('hidden');
      renderUI();
    }, 680);
  });
}

function openRelicAltar() {
  const pool = RELIC_POOL.filter((r) => !state.relics.has(r.id) || r.id === 'wax_seal');
  const picks = [];
  const copy = pool.slice();
  while (picks.length < 3 && copy.length > 0) {
    const i = Math.floor(state.rng() * copy.length);
    picks.push(copy.splice(i, 1)[0]);
  }

  el.relicGrid.innerHTML = '';
  picks.forEach((relic) => {
    const btn = document.createElement('button');
    btn.className = 'relic-card';
    btn.innerHTML = `
      <div class="relic-name">${relic.name}</div>
      <div class="relic-desc">${relic.desc}</div>
    `;
    btn.addEventListener('click', () => {
      sound.playSelect();
      if (relic.id === 'wax_seal') {
        if (state.seals < state.maxSeals) {
          state.seals += 1;
        } else {
          state.extraCandles += 1;
        }
      } else {
        state.relics.add(relic.id);
        state.relicObjs.push(relic);
      }
      el.ovRelic.classList.add('hidden');
      startCase(state.act + 1);
    });
    el.relicGrid.appendChild(btn);
  });

  el.ovRelic.classList.remove('hidden');
}

function showEnd(victory) {
  el.endKicker.textContent = victory ? 'THE ROOM FALLS SILENT' : 'THE GAVEL BREAKS';
  el.endTitle.textContent = victory ? '五幕终审完成' : '血印尽碎，你被免职';
  el.endBody.innerHTML =
    `本局种子：<strong>${state.seed}</strong><br />` +
    `击穿真凶总数：<strong>${state.solvedCount}</strong><br />` +
    `桌面器具：<strong>${state.relicObjs.length ? state.relicObjs.map((r) => r.name).join(' / ') : '无'}</strong>`;
  el.btnEndless.style.display = victory ? 'inline-block' : 'none';
  el.ovEnd.classList.remove('hidden');
}

function renderUI() {
  const c = state.currentCase;
  if (!c) return;

  el.stampAct.textContent = state.endless
    ? `ENDLESS · ACT ${String(state.act).padStart(2, '0')}`
    : `ACT ${String(state.act).padStart(2, '0')} / 05 — ${c.title}`;
  el.meterCandles.textContent = `${c.candles} / ${c.maxCandles}`;
  el.meterSeals.textContent = state.seals > 0 ? Array(state.seals).fill('I').join(' ') : '0';
  el.meterSeed.textContent = state.seed;

  el.wideHint.style.opacity = state.selectedIndex === -1 ? '1' : '0';
  el.relicLine.textContent = state.relicObjs.length
    ? `桌面器具：${state.relicObjs.map((r) => r.name).join(' · ')}`
    : '桌面器具：无';

  // Seat tabs
  el.seatTabs.innerHTML = '';
  c.suspects.forEach((s) => {
    const b = document.createElement('button');
    b.className = 'seat-tab' +
      (s.index === state.selectedIndex ? ' active' : '') +
      (s.cracks > 0 ? ' has-cracks' : '');
    b.textContent = `${s.roman} · ${s.role}${s.cracks > 0 ? ` [裂${s.cracks}]` : ''}`;
    b.addEventListener('click', () => focusSeat(s.index, false));
    el.seatTabs.appendChild(b);
  });

  if (state.selectedIndex === -1) {
    el.speakerName.textContent = '审判长席位';
    el.speakerMeta.textContent = '全景审视中';
    el.notesStrip.textContent = c.candles === 0 ? '蜡烛已尽：请选中一名嫌疑人并敲锤宣判。' : '点击 3D 面具人或下方席位推近逼问。';
    el.bpmVal.textContent = '-- BPM';
    el.bpmVal.className = 'bpm-val';
    el.crackVal.textContent = '- / 4';
  } else {
    const s = c.suspects[state.selectedIndex];
    el.speakerName.textContent = `${s.seatLabel} · ${s.name}`;
    el.speakerMeta.textContent = `${s.role}${s.fainted ? '（失语）' : ''}`;
    el.notesStrip.textContent = s.notes.length ? `记录：${s.notes.slice(-3).join(' ｜ ')}` : '尚未逼问此人。';
    el.bpmVal.textContent = `${state.liveBpm} BPM`;
    el.bpmVal.className = 'bpm-val' + (state.liveBpm >= 115 ? ' danger' : '');
    el.crackVal.textContent = `${s.cracks} / 4`;
  }

  const canAct = !state.locked && state.selectedIndex !== -1 && c.candles > 0;
  el.btnStare.disabled = !canAct;
  el.btnPress.disabled = !canAct;
  el.btnConfront.disabled = !canAct;
  el.btnVerdict.disabled = state.locked || state.selectedIndex === -1;
}

// Event bindings
el.btnStart.addEventListener('click', startRun);
el.btnRestart.addEventListener('click', () => el.ovTitle.classList.remove('hidden'));
el.btnNewRun.addEventListener('click', startRun);
el.btnWide.addEventListener('click', () => pullBack(false));
el.btnMute.addEventListener('click', () => {
  sound.setMuted(!sound.muted);
  el.btnMute.textContent = sound.muted ? '[音效:关]' : '[音效:开]';
});

el.btnStare.addEventListener('click', doStare);
el.btnPress.addEventListener('click', doPress);
el.btnConfront.addEventListener('click', doConfront);
el.btnVerdict.addEventListener('click', deliverVerdict);

el.btnVdNext.addEventListener('click', () => {
  el.ovVerdict.classList.add('hidden');
  if (state.pendingNext === 'relic') openRelicAltar();
  else if (state.pendingNext === 'next_case') startCase(state.act + 1);
  else if (state.pendingNext === 'victory') showEnd(true);
  else if (state.pendingNext === 'defeat') showEnd(false);
});

el.btnEndless.addEventListener('click', () => {
  state.endless = true;
  el.ovEnd.classList.add('hidden');
  openRelicAltar();
});

// Keyboard controls
window.addEventListener('keydown', (e) => {
  const modalOpen =
    !el.ovTitle.classList.contains('hidden') ||
    !el.ovVerdict.classList.contains('hidden') ||
    !el.ovRelic.classList.contains('hidden') ||
    !el.ovEnd.classList.contains('hidden');
  if (modalOpen) return;

  if (e.key >= '1' && e.key <= '4') focusSeat(Number(e.key) - 1, false);
  else if (e.key === 'Escape') pullBack(false);
  else if (e.key.toLowerCase() === 'q') doStare();
  else if (e.key.toLowerCase() === 'w') doPress();
  else if (e.key.toLowerCase() === 'e') doConfront();
  else if (e.code === 'Space') {
    e.preventDefault();
    deliverVerdict();
  }
});

// Background 3D preview behind Title Slab
state.rng = createRng('PREVIEW');
const prev = generateCase(state.rng, 1, 0);
courtroom.loadSuspects(prev.suspects);
courtroom.syncCandles(5, 5);
courtroom.syncSeals(3, 3);
