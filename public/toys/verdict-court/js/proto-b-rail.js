import * as THREE from '../vendor/three.module.min.js';
import { SoundEngine } from './audio.js';

// Prototype B: 7-Notch Mechanical Guillotine Rail + 4 Covered Cup Slots (Buckshot Roulette x Liar's Bar)
const sound = new SoundEngine();

const PROP_DEFS = [
  { id: 'lens', name: '单筒铜镜', desc: '偷看所选暗格下的筹码颜色' },
  { id: 'weight', name: '双倍砝码', desc: '本回合若中红筹，重锤推进 2 格' },
  { id: 'pliers', name: '铁钳抽出', desc: '直接作废并公开所选暗格' },
  { id: 'cuffs', name: '铁手铐', desc: '锁住对面下一回合，你连续行动' },
];

const state = {
  round: 1,
  rail: 0, // -3 (Player loses) .. 0 .. +3 (Opponent shatters!)
  slots: [], // 4 items: { idx, live: bool, opened: bool, peeked: bool, cupGroup, lidMesh, coreMesh, ringMat }
  selectedSlot: -1,
  turn: 'player', // 'player' | 'enemy'
  busy: false,
  doubleNext: false,
  enemyCuffed: false,
  props: [], // array of prop ids
};

const el = {
  viewport: document.getElementById('viewport-3d'),
  stampTitle: document.getElementById('stamp-title'),
  railPos: document.getElementById('rail-pos'),
  mixVal: document.getElementById('mix-val'),
  turnVal: document.getElementById('turn-val'),
  logSpeaker: document.getElementById('log-speaker'),
  logText: document.getElementById('log-text'),
  btnPush: document.getElementById('btn-push'),
  btnSelf: document.getElementById('btn-self'),
  propsRow: document.getElementById('props-row'),
  btnMute: document.getElementById('btn-mute'),
  btnReset: document.getElementById('btn-reset'),
  ovEnd: document.getElementById('ov-end'),
  endKicker: document.getElementById('end-kicker'),
  endTitle: document.getElementById('end-title'),
  endBody: document.getElementById('end-body'),
  btnAgain: document.getElementById('btn-again'),
};

// === Three.js Scene ===
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x06070a);
scene.fog = new THREE.FogExp2(0x06070a, 0.06);

const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 55);
const baseCamPos = new THREE.Vector3(0, 3.85, 5.9);
camera.position.copy(baseCamPos);
camera.lookAt(0, 0.85, -0.6);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
el.viewport.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0x475a7d, 0x16100a, 0.85));
const overheadSpot = new THREE.SpotLight(0xffd79e, 38, 18, Math.PI / 3.0, 0.55, 1.3);
overheadSpot.position.set(0, 6.8, 0.6);
overheadSpot.castShadow = true;
scene.add(overheadSpot);

const woodMat = new THREE.MeshStandardMaterial({ color: 0x20140d, roughness: 0.78, flatShading: true });
const ironMat = new THREE.MeshStandardMaterial({ color: 0x262a33, roughness: 0.45, metalness: 0.72, flatShading: true });
const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a359, roughness: 0.3, metalness: 0.86, flatShading: true });

// Long Scarred Interrogation Table
const table = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.25, 5.8), woodMat);
table.position.set(0, 0, 0.2);
table.receiveShadow = true;
scene.add(table);

// === 7-Notch Mechanical Brass Rail running down center (Z from +2.1 to -2.1) ===
const railGroup = new THREE.Group();
railGroup.position.set(0, 0.14, 0.1);
for (const rx of [-0.28, 0.28]) {
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 4.4), ironMat);
  bar.position.set(rx, 0.04, 0);
  railGroup.add(bar);
}
// 7 notch sleepers (-3 to +3)
for (let n = -3; n <= 3; n++) {
  const nz = -n * 0.66; // +3 is toward opponent (negative Z), -3 is toward player (positive Z)
  const sleeper = new THREE.Mesh(
    new THREE.BoxGeometry(0.84, 0.04, 0.12),
    Math.abs(n) === 3
      ? new THREE.MeshStandardMaterial({ color: 0xa82828, roughness: 0.4, flatShading: true })
      : brassMat
  );
  sleeper.position.set(0, 0.02, nz);
  railGroup.add(sleeper);
}

// Heavy Bronze Pendulum Guillotine Carriage sliding on the rail!
const carriage = new THREE.Group();
carriage.position.set(0, 0.1, 0);
const sled = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.48), ironMat);
sled.castShadow = true;
carriage.add(sled);

const archL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, 0.1), brassMat);
archL.position.set(-0.32, 0.54, 0);
const archR = archL.clone();
archR.position.x = 0.32;
const archTop = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.1, 0.12), brassMat);
archTop.position.set(0, 1.06, 0);
carriage.add(archL, archR, archTop);

// Crimson-edged bronze blade
const blade = new THREE.Mesh(
  new THREE.BoxGeometry(0.56, 0.32, 0.04),
  new THREE.MeshStandardMaterial({ color: 0xb82c2c, emissive: 0x5c1111, roughness: 0.25, metalness: 0.78, flatShading: true })
);
blade.position.set(0, 0.68, 0);
blade.castShadow = true;
carriage.add(blade);
railGroup.add(carriage);
scene.add(railGroup);

// === Masked Opponent sitting at far end (z = -3.1) ===
const oppGroup = new THREE.Group();
oppGroup.position.set(0, -0.1, -3.15);
const oppBody = new THREE.Mesh(
  new THREE.ConeGeometry(0.88, 2.2, 7),
  new THREE.MeshStandardMaterial({ color: 0x26171d, roughness: 0.85, flatShading: true })
);
oppBody.position.y = 1.05;
oppGroup.add(oppBody);

const oppHead = new THREE.Group();
oppHead.position.set(0, 2.25, 0.08);
const oppMask = new THREE.Mesh(
  new THREE.IcosahedronGeometry(0.4, 1),
  new THREE.MeshStandardMaterial({ color: 0xded6c4, roughness: 0.42, flatShading: true })
);
oppMask.scale.set(0.86, 1.15, 0.9);
oppHead.add(oppMask);
const oppEyeMat = new THREE.MeshStandardMaterial({ color: 0x050507, emissive: 0x000000, emissiveIntensity: 0 });
[-0.13, 0.13].forEach((ex) => {
  const e = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), oppEyeMat);
  e.position.set(ex, 0.04, 0.34);
  oppHead.add(e);
});
oppGroup.add(oppHead);
scene.add(oppGroup);

// === 4 Physical Covered Brass Cup Slots flanking the rail ===
const cupsRoot = new THREE.Group();
scene.add(cupsRoot);
let cupHitMeshes = [];
let shake = 0;

function buildSlots(liveCount) {
  while (cupsRoot.children.length > 0) cupsRoot.remove(cupsRoot.children[0]);
  cupHitMeshes = [];
  state.slots = [];
  state.selectedSlot = -1;

  // Shuffle 4 tokens
  const flags = [true, true, true, true].map((_, i) => i < liveCount);
  for (let i = flags.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [flags[i], flags[j]] = [flags[j], flags[i]];
  }

  // 2 on left of rail, 2 on right of rail
  const coords = [
    [-1.75, 0.14, 0.85],
    [-1.45, 0.14, -0.55],
    [1.45, 0.14, -0.55],
    [1.75, 0.14, 0.85],
  ];

  flags.forEach((isLive, idx) => {
    const g = new THREE.Group();
    g.position.set(...coords[idx]);

    // Base saucer
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.06, 8), ironMat);
    saucer.position.y = 0.03;
    g.add(saucer);

    // Selection ring
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xd4b06a, transparent: true, opacity: 0.18 });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.44, 0.5, 8), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.065;
    g.add(ring);

    // Inner token: glowing crimson crystal (LIVE) vs dull ash stone (BLANK)
    const coreMat = new THREE.MeshStandardMaterial({
      color: isLive ? 0xd93030 : 0x5a5f6b,
      emissive: isLive ? 0x6b1111 : 0x000000,
      roughness: 0.35,
      flatShading: true,
    });
    const coreMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), coreMat);
    coreMesh.position.y = 0.22;
    g.add(coreMesh);

    // Physical Brass Cup Cover (lifts up when opened or peeked!)
    const lidMat = new THREE.MeshStandardMaterial({ color: 0x30261d, roughness: 0.55, metalness: 0.5, flatShading: true });
    const lidMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 0.5, 8), lidMat);
    lidMesh.position.y = 0.3;
    lidMesh.castShadow = true;
    lidMesh.userData.slotIdx = idx;
    g.add(lidMesh);
    cupHitMeshes.push(lidMesh);

    cupsRoot.add(g);
    state.slots.push({
      idx,
      live: isLive,
      opened: false,
      peeked: false,
      targetLidY: 0.3,
      lidMesh,
      ringMat,
      coreMesh,
    });
  });
}

function setLog(speaker, msg) {
  el.logSpeaker.textContent = speaker;
  el.logText.textContent = msg;
}

function startRun() {
  state.round = 1;
  state.rail = 0;
  state.props = [];
  state.enemyCuffed = false;
  state.doubleNext = false;
  oppMask.visible = true;
  el.ovEnd.classList.add('hidden');
  startRound(1);
}

function startRound(roundNum) {
  state.round = roundNum;
  state.turn = 'player';
  state.busy = false;
  state.doubleNext = false;
  state.enemyCuffed = false;

  const liveCount = Math.random() < 0.5 ? 2 : 3;
  buildSlots(liveCount);

  // Grant 2 random props (max 4 held)
  for (let i = 0; i < 2; i++) {
    if (state.props.length < 4) {
      const def = PROP_DEFS[Math.floor(Math.random() * PROP_DEFS.length)];
      state.props.push(def.id);
    }
  }

  sound.playTableSlam();
  renderHUD();
  setLog('审讯赌桌', `第 ${roundNum} 轮装填完毕：${liveCount} 枚红实筹 · ${4 - liveCount} 枚灰空筹。点选铜盖锁定目标。`);
}

function selectSlot(idx) {
  if (state.busy || state.turn !== 'player') return;
  const s = state.slots[idx];
  if (!s || s.opened) return;
  state.selectedSlot = idx;
  sound.playSelect();
  renderHUD();
}

function openSlot(idx, targetWho) {
  // targetWho: 'opponent' | 'player'
  const s = state.slots[idx];
  if (!s || s.opened) return;
  s.opened = true;
  s.targetLidY = 1.45;
  state.selectedSlot = -1;
  state.busy = true;
  renderHUD();

  const step = state.doubleNext ? 2 : 1;
  state.doubleNext = false;

  setTimeout(() => {
    if (s.live) {
      sound.playGavel();
      shake = 0.24;
      if (targetWho === 'opponent') {
        state.rail = Math.min(3, state.rail + step);
        setLog('红实命中！', `盖下是赤红铁证！断头重锤轰然向对面推进 +${step} 格（当前 ${state.rail}）！`);
      } else {
        state.rail = Math.max(-3, state.rail - step);
        setLog('自赌失手！', `盖下竟是赤红铁证！重锤反噬向你逼近 -${step} 格（当前 ${state.rail}）！`);
      }
      if (checkEnd()) return;
      advanceTurn(false);
    } else {
      sound.playCrack();
      if (targetWho === 'player' && state.turn === 'player') {
        setLog('灰空连动！', '盖下是空灰筹——你赌赢了！保留回合，继续由你行动。');
        advanceTurn(true);
      } else if (targetWho === 'opponent' && state.turn === 'enemy') {
        setLog('对面自赌成功', '对面掀开空灰筹，它保留了行动权！');
        advanceTurn(true);
      } else {
        setLog('空筹落空', '盖下是空灰筹，重锤纹丝不动，换边行动。');
        advanceTurn(false);
      }
    }
  }, 380);
}

function checkEnd() {
  if (state.rail >= 3) {
    sound.playShatter();
    oppMask.visible = false;
    el.endKicker.textContent = 'MASK SHATTERED';
    el.endTitle.textContent = '断头重锤压垮对面';
    el.endBody.innerHTML = `你在第 ${state.round} 轮将机械重锤推至终点 +3，击碎了面具人的防线。`;
    el.ovEnd.classList.remove('hidden');
    renderHUD();
    return true;
  }
  if (state.rail <= -3) {
    sound.playWrongChord();
    el.endKicker.textContent = 'CRUSHED';
    el.endTitle.textContent = '重锤已抵近你的喉咙';
    el.endBody.innerHTML = '刻度退至 -3，你输掉了这场暗室赌局。';
    el.ovEnd.classList.remove('hidden');
    renderHUD();
    return true;
  }
  return false;
}

function advanceTurn(keepTurn) {
  const remaining = state.slots.filter((s) => !s.opened);
  if (remaining.length === 0) {
    setTimeout(() => startRound(state.round + 1), 850);
    return;
  }

  if (!keepTurn) {
    if (state.turn === 'player') {
      if (state.enemyCuffed) {
        state.enemyCuffed = false;
        setLog('铁手铐生效', '对面被锁在椅上无法动弹，继续由你行动！');
      } else {
        state.turn = 'enemy';
      }
    } else {
      state.turn = 'player';
    }
  }

  state.busy = false;
  renderHUD();

  if (state.turn === 'enemy') {
    state.busy = true;
    renderHUD();
    setTimeout(runEnemyAI, 950);
  }
}

function runEnemyAI() {
  const closed = state.slots.filter((s) => !s.opened);
  if (closed.length === 0) return;
  const liveLeft = closed.filter((s) => s.live).length;
  const pick = closed[Math.floor(Math.random() * closed.length)];
  // Smart simple probability: if live >= blank, push toward player; else risk self!
  const target = liveLeft >= closed.length - liveLeft ? 'player' : 'opponent';
  setLog('对面面具人', target === 'player' ? `「我选 ${pick.idx + 1} 号暗格……指向你。」` : `「我选 ${pick.idx + 1} 号暗格……赌它是空的。」`);
  setTimeout(() => openSlot(pick.idx, target), 550);
}

function useProp(propIdx) {
  if (state.busy || state.turn !== 'player') return;
  const id = state.props[propIdx];
  if (!id) return;

  if (id === 'lens') {
    if (state.selectedSlot === -1) {
      setLog('单筒铜镜', '先点选一个未翻开的铜盖，再用铜镜偷看。');
      return;
    }
    const s = state.slots[state.selectedSlot];
    state.props.splice(propIdx, 1);
    s.peeked = true;
    s.targetLidY = 0.65;
    setTimeout(() => { if (!s.opened) s.targetLidY = 0.3; }, 1100);
    sound.playSelect();
    setLog('单筒铜镜', `偷看结果：${s.idx + 1} 号暗格下是【${s.live ? '赤红铁证（实）' : '灰暗空筹（空）'}】！`);
  } else if (id === 'weight') {
    state.props.splice(propIdx, 1);
    state.doubleNext = true;
    sound.playTableSlam();
    setLog('双倍砝码', '已压上重砝码！本回合只要中红，重锤直接推进 2 格！');
  } else if (id === 'pliers') {
    if (state.selectedSlot === -1) {
      setLog('铁钳抽出', '先点选一个铜盖，再将其直接抽出作废。');
      return;
    }
    const s = state.slots[state.selectedSlot];
    state.props.splice(propIdx, 1);
    s.opened = true;
    s.targetLidY = 1.45;
    state.selectedSlot = -1;
    sound.playCrack();
    setLog('铁钳抽出', `已作废 ${s.idx + 1} 号暗格——里面原本是【${s.live ? '赤红铁证' : '灰暗空筹'}】。`);
    if (state.slots.every((x) => x.opened)) {
      state.busy = true;
      setTimeout(() => startRound(state.round + 1), 850);
    }
  } else if (id === 'cuffs') {
    state.props.splice(propIdx, 1);
    state.enemyCuffed = true;
    sound.playCrack();
    setLog('铁手铐', '已拷住对面面具人！下一次换边时它将被跳过。');
  }
  renderHUD();
}

function renderHUD() {
  const closed = state.slots.filter((s) => !s.opened);
  const liveLeft = closed.filter((s) => s.live).length;
  el.stampTitle.textContent = `PROTOTYPE B // 断头滑轨 · ROUND ${state.round}`;
  el.railPos.textContent = `${state.rail > 0 ? '+' : ''}${state.rail} / ±3`;
  el.mixVal.textContent = `剩余 ${liveLeft} 红实 · ${closed.length - liveLeft} 灰空`;
  el.turnVal.textContent = state.turn === 'player' ? (state.doubleNext ? '你的回合（双倍砝码）' : '你的回合') : '对面思考中...';

  const canAct = !state.busy && state.turn === 'player' && state.selectedSlot !== -1;
  el.btnPush.disabled = !canAct;
  el.btnSelf.disabled = !canAct;

  // Render props row
  el.propsRow.innerHTML = '';
  if (state.props.length === 0) {
    const empty = document.createElement('button');
    empty.className = 'indie-btn';
    empty.disabled = true;
    empty.innerHTML = '<span>本轮暂无剩余桌面器具</span><span class="k">PROP</span>';
    el.propsRow.appendChild(empty);
  } else {
    state.props.forEach((pid, i) => {
      const def = PROP_DEFS.find((d) => d.id === pid);
      const b = document.createElement('button');
      b.className = 'indie-btn';
      b.disabled = state.busy || state.turn !== 'player';
      b.title = def.desc;
      b.innerHTML = `<span>器具：${def.name}</span><span class="k">点击使用</span>`;
      b.addEventListener('click', () => useProp(i));
      el.propsRow.appendChild(b);
    });
  }
}

// Raycast clicking on 3D cups
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  const r = renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
  pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(cupHitMeshes, false);
  if (hits.length > 0) selectSlot(hits[0].object.userData.slotIdx);
});

el.btnPush.addEventListener('click', () => { if (state.selectedSlot !== -1) openSlot(state.selectedSlot, 'opponent'); });
el.btnSelf.addEventListener('click', () => { if (state.selectedSlot !== -1) openSlot(state.selectedSlot, 'player'); });
el.btnReset.addEventListener('click', startRun);
el.btnAgain.addEventListener('click', startRun);
el.btnMute.addEventListener('click', () => {
  sound.setMuted(!sound.muted);
  el.btnMute.textContent = sound.muted ? '[音效:关]' : '[音效:开]';
});

window.addEventListener('keydown', (e) => {
  if (e.key >= '1' && e.key <= '4') selectSlot(Number(e.key) - 1);
  else if (e.key.toLowerCase() === 'q' && !el.btnPush.disabled) el.btnPush.click();
  else if (e.key.toLowerCase() === 'w' && !el.btnSelf.disabled) el.btnSelf.click();
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  // Slide carriage smoothly to notch
  const targetZ = -state.rail * 0.66;
  carriage.position.z = THREE.MathUtils.lerp(carriage.position.z, targetZ, dt * 7);

  // Opponent reacts physically to how close the blade is!
  const dangerRatio = Math.max(0, state.rail / 3);
  oppHead.position.x = dangerRatio > 0.3 ? Math.sin(t * 42) * 0.025 * dangerRatio : 0;
  oppHead.rotation.x = THREE.MathUtils.lerp(oppHead.rotation.x, dangerRatio > 0.6 ? -0.18 : Math.sin(t * 1.1) * 0.05, dt * 5);
  oppEyeMat.emissive.setHex(state.rail <= -1 ? 0xd93838 : 0x000000);
  oppEyeMat.emissiveIntensity = state.rail <= -1 ? 2.0 : 0;

  // Animate cup lids & selection rings
  for (const s of state.slots) {
    s.lidMesh.position.y = THREE.MathUtils.lerp(s.lidMesh.position.y, s.targetLidY, dt * 8);
    s.coreMesh.rotation.y = t * 1.6;
    const isSel = s.idx === state.selectedSlot;
    s.ringMat.opacity = THREE.MathUtils.lerp(s.ringMat.opacity, isSel ? 0.95 : (s.opened ? 0.05 : 0.22), dt * 8);
  }

  // Camera shake
  const camPos = baseCamPos.clone();
  if (shake > 0.002) {
    camPos.x += (Math.random() - 0.5) * shake;
    camPos.y += (Math.random() - 0.5) * shake;
    shake *= Math.pow(0.02, dt);
  }
  camera.position.lerp(camPos, dt * 10);
  camera.lookAt(0, 0.85, -0.6);

  renderer.render(scene, camera);
}

startRun();
animate();
