import { SoundEngine } from './audio.js';
import { BossKeyController } from './bosskey.js';
import { getTodaySeedString, SurfGame } from './game.js';
import { SurfRenderer } from './renderer.js';

const canvas = document.getElementById('game-canvas');
const hudEl = document.getElementById('hud');
const startScreen = document.getElementById('start-screen');
const gameoverScreen = document.getElementById('gameover-screen');
const teacherAlertEl = document.getElementById('teacher-alert');
const surgeAlertEl = document.getElementById('surge-alert');
const resumeBannerEl = document.getElementById('resume-banner');

const hudDistance = document.getElementById('hud-distance');
const hudScore = document.getElementById('hud-score');
const hudComboPill = document.getElementById('hud-combo-pill');
const hudCombo = document.getElementById('hud-combo');
const hudHearts = document.getElementById('hud-hearts');
const hudBoosts = document.getElementById('hud-boosts');
const hudShield = document.getElementById('hud-shield-badge');

const bestDistanceEl = document.getElementById('best-distance');
const bestScoreEl = document.getElementById('best-score');
const toggleGhostEl = document.getElementById('toggle-ghost');

const sound = new SoundEngine();
const game = new SurfGame(sound);
const renderer = new SurfRenderer(canvas);

let waitingResumeAfterBoss = false;

const bossKey = new BossKeyController({
  overlayEl: document.getElementById('boss-overlay'),
  resumeBannerEl,
  onPause: () => {
    sound.setMuted(true);
    if (game.state === 'playing') {
      game.state = 'paused';
    }
  },
  onResumeReady: () => {
    const muteBtn = document.getElementById('btn-mute');
    const isUserMuted = muteBtn.dataset.muted === 'true';
    sound.setMuted(isUserMuted);
    if (game.state === 'paused') {
      waitingResumeAfterBoss = true;
    } else {
      bossKey.hideResumeBanner();
    }
  },
});

const input = {
  left: false,
  right: false,
  up: false,
  down: false,
  pointerActive: false,
  pointerX: 0,
};

function handleResize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  renderer.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  game.resize(w, h);
}

window.addEventListener('resize', handleResize);
handleResize();

function refreshStartBest() {
  bestDistanceEl.textContent = `${game.best.distance} m`;
  bestScoreEl.textContent = `${game.best.score}`;
}
refreshStartBest();

function startRun() {
  game.useGhost = toggleGhostEl.checked;
  startScreen.classList.add('hidden');
  gameoverScreen.classList.add('hidden');
  hudEl.classList.remove('hidden');
  teacherAlertEl.classList.add('hidden');
  surgeAlertEl.classList.add('hidden');
  waitingResumeAfterBoss = false;
  bossKey.hideResumeBanner();
  game.start();
}

function showGameOver() {
  hudEl.classList.add('hidden');
  teacherAlertEl.classList.add('hidden');
  surgeAlertEl.classList.add('hidden');
  gameoverScreen.classList.remove('hidden');

  document.getElementById('gameover-reason').textContent = game.gameoverReason || '本局结束';
  document.getElementById('gameover-rank').textContent = game.getRankTitle();
  document.getElementById('res-distance').textContent = `${game.distanceMeters} m`;
  document.getElementById('res-score').textContent = `${game.score}`;
  document.getElementById('res-escaped').textContent = `${game.escapedTeacherCount} 次`;
  document.getElementById('res-combo').textContent = `${game.maxCombo}`;
  document.getElementById('new-record-banner').classList.toggle('hidden', !game.isNewRecord);
  document.getElementById('copy-feedback').textContent = '';
  refreshStartBest();
}

function updateHud() {
  const p = game.player;
  hudDistance.textContent = `${game.distanceMeters} m`;
  hudScore.textContent = `${game.score}`;

  if (game.combo > 1) {
    hudComboPill.classList.remove('hidden');
    hudCombo.textContent = `x${game.combo}`;
  } else {
    hudComboPill.classList.add('hidden');
  }

  hudHearts.innerHTML = Array.from({ length: p.maxHearts }, (_, i) =>
    `<span class="pip heart ${i < p.hearts ? 'active' : ''}"></span>`
  ).join('');

  hudBoosts.innerHTML = Array.from({ length: p.maxBoosts }, (_, i) =>
    `<span class="pip boost ${i < p.boosts ? 'active' : ''}"></span>`
  ).join('');

  hudShield.classList.toggle('hidden', !p.shield);
  teacherAlertEl.classList.toggle('hidden', !game.teacher.active);
  surgeAlertEl.classList.toggle('hidden', game.teacher.active || game.surgeTimer <= 0);
}

// 按钮事件
const modeDailyBtn = document.getElementById('mode-daily');
const modeRandomBtn = document.getElementById('mode-random');
modeDailyBtn.addEventListener('click', () => {
  game.mode = 'daily';
  modeDailyBtn.classList.add('active');
  modeRandomBtn.classList.remove('active');
});
modeRandomBtn.addEventListener('click', () => {
  game.mode = 'random';
  modeRandomBtn.classList.add('active');
  modeDailyBtn.classList.remove('active');
});

document.getElementById('btn-start').addEventListener('click', startRun);
document.getElementById('btn-retry').addEventListener('click', startRun);
document.getElementById('btn-boss').addEventListener('click', () => bossKey.toggle());
document.getElementById('btn-boss-exit').addEventListener('click', () => bossKey.deactivate());

const muteBtn = document.getElementById('btn-mute');
muteBtn.dataset.muted = 'false';
muteBtn.addEventListener('click', () => {
  const nextMuted = muteBtn.dataset.muted !== 'true';
  muteBtn.dataset.muted = String(nextMuted);
  muteBtn.textContent = nextMuted ? '音效: 关' : '音效: 开';
  sound.setMuted(nextMuted);
});

document.getElementById('btn-copy-result').addEventListener('click', async () => {
  const modeTag = game.mode === 'daily' ? `每日挑战 ${getTodaySeedString()}` : '自由赛道';
  const text = `【LabSurf 机房摸鱼冲浪 · ${modeTag}】我在课上滑了 ${game.distanceMeters}m，得分 ${game.score}，甩开老师 ${game.escapedTeacherCount} 次，获得称号「${game.getRankTitle()}」！`;
  const fb = document.getElementById('copy-feedback');
  try {
    await navigator.clipboard.writeText(text);
    fb.textContent = '战绩已复制，快去群里晒分吧';
  } catch {
    fb.textContent = text;
  }
});

// 键盘控制
window.addEventListener('keydown', (e) => {
  const code = e.code;

  // 老板键优先级最高（当焦点在伪装编辑器内时，Esc 或 B 切回；若正在输入代码字符，仅 Esc 切回，避免打字误触）
  if (bossKey.active) {
    if (code === 'Escape' || (code === 'KeyB' && document.activeElement?.className !== 'vscode-editor')) {
      e.preventDefault();
      bossKey.deactivate();
    }
    return;
  }

  if (code === 'KeyB' || code === 'Escape') {
    e.preventDefault();
    bossKey.activate();
    return;
  }

  if (waitingResumeAfterBoss) {
    waitingResumeAfterBoss = false;
    bossKey.hideResumeBanner();
    game.state = 'playing';
  }

  if (code === 'KeyM') {
    muteBtn.click();
    return;
  }

  if (code === 'Space') {
    if (game.state === 'idle' || game.state === 'gameover') {
      e.preventDefault();
      startRun();
      return;
    }
    if (game.state === 'playing') {
      e.preventDefault();
      game.jump();
    }
  }

  if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyE') {
    game.activateBoost();
  }

  if (code === 'ArrowLeft' || code === 'KeyA') {
    input.left = true;
    input.pointerActive = false;
  }
  if (code === 'ArrowRight' || code === 'KeyD') {
    input.right = true;
    input.pointerActive = false;
  }
  if (code === 'ArrowUp' || code === 'KeyW') input.up = true;
  if (code === 'ArrowDown' || code === 'KeyS') input.down = true;
});

window.addEventListener('keyup', (e) => {
  const code = e.code;
  if (code === 'ArrowLeft' || code === 'KeyA') input.left = false;
  if (code === 'ArrowRight' || code === 'KeyD') input.right = false;
  if (code === 'ArrowUp' || code === 'KeyW') input.up = false;
  if (code === 'ArrowDown' || code === 'KeyS') input.down = false;
});

// 鼠标 / 触控跟随
canvas.addEventListener('pointermove', (e) => {
  if (game.state !== 'playing') return;
  input.pointerActive = true;
  input.pointerX = e.clientX;
});

canvas.addEventListener('pointerdown', (e) => {
  if (waitingResumeAfterBoss) {
    waitingResumeAfterBoss = false;
    bossKey.hideResumeBanner();
    game.state = 'playing';
    return;
  }
  if (game.state !== 'playing') return;
  if (e.button === 2) {
    game.activateBoost();
  } else {
    game.jump();
  }
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// 主循环
let lastTs = performance.now();
function loop(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;

  if (game.state === 'playing') {
    game.update(dt, input);
    updateHud();
    if (game.state === 'gameover') {
      showGameOver();
    }
  }

  renderer.render(game, ts / 1000);
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
