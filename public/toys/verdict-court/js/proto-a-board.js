import * as THREE from '../vendor/three.module.min.js';
import { SoundEngine } from './audio.js';

// Prototype A: 5x5 Elevated Mechanical Obsidian Board (Inscryption x Into the Breach)
const GRID = 5;
const TILE_STEP = 1.04;
const BOARD_OFFSET = ((GRID - 1) * TILE_STEP) / 2;

const sound = new SoundEngine();

const state = {
  wave: 1,
  maxWaves: 3,
  hp: 3,
  maxHp: 3,
  ap: 2,
  maxAp: 2,
  mode: 'normal', // 'normal' | 'swap'
  swapLeft: 1,
  quakeLeft: 1,
  busy: false,
  tiles: [], // 5x5: { x, z, type: 'normal'|'crack'|'hazard'|'pillar'|'abyss', mesh, accentMesh }
  player: { x: 2, z: 4, mesh: null },
  enemies: [], // { id, x, z, hp, intent: { dx, dz, tx, tz }, mesh, intentMesh }
};

const el = {
  viewport: document.getElementById('viewport-3d'),
  stampTitle: document.getElementById('stamp-title'),
  hpVal: document.getElementById('hp-val'),
  apVal: document.getElementById('ap-val'),
  modeVal: document.getElementById('mode-val'),
  logSpeaker: document.getElementById('log-speaker'),
  logText: document.getElementById('log-text'),
  btnModeAct: document.getElementById('btn-mode-act'),
  btnSwap: document.getElementById('btn-swap'),
  btnQuake: document.getElementById('btn-quake'),
  swapCnt: document.getElementById('swap-cnt'),
  quakeCnt: document.getElementById('quake-cnt'),
  btnEndTurn: document.getElementById('btn-end-turn'),
  btnMute: document.getElementById('btn-mute'),
  btnReset: document.getElementById('btn-reset'),
  ovEnd: document.getElementById('ov-end'),
  endKicker: document.getElementById('end-kicker'),
  endTitle: document.getElementById('end-title'),
  endBody: document.getElementById('end-body'),
  btnAgain: document.getElementById('btn-again'),
};

function gridToWorld(gx, gz) {
  return new THREE.Vector3(gx * TILE_STEP - BOARD_OFFSET, 0, gz * TILE_STEP - BOARD_OFFSET);
}

// === Three.js Seated Tabletop Scene ===
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x06070a);
scene.fog = new THREE.FogExp2(0x06070a, 0.055);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 60);
const baseCamPos = new THREE.Vector3(0, 6.2, 6.4);
camera.position.copy(baseCamPos);
camera.lookAt(0, 0.25, -0.35);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
el.viewport.appendChild(renderer.domElement);

// Lighting
scene.add(new THREE.HemisphereLight(0x4b5e82, 0x17110c, 0.95));
const keySpot = new THREE.SpotLight(0xffdfb0, 42, 22, Math.PI / 3.2, 0.55, 1.3);
keySpot.position.set(0.6, 8.2, 1.8);
keySpot.castShadow = true;
keySpot.shadow.mapSize.set(1024, 1024);
scene.add(keySpot);

const rimLight = new THREE.PointLight(0x883030, 14, 16, 1.5);
rimLight.position.set(0, 3.8, -5.2);
scene.add(rimLight);

// Outer dark timber table framing the sunken abyss under the 5x5 board
const woodMat = new THREE.MeshStandardMaterial({ color: 0x1b120c, roughness: 0.78, flatShading: true });
const brassMat = new THREE.MeshStandardMaterial({ color: 0xc29e58, roughness: 0.32, metalness: 0.84, flatShading: true });

// Table frame borders around the 5x5 abyss pit
const frameSpecs = [
  [0, -0.25, -3.55, 8.6, 0.45, 1.5],
  [0, -0.25, 3.55, 8.6, 0.45, 1.5],
  [-3.55, -0.25, 0, 1.5, 0.45, 5.6],
  [3.55, -0.25, 0, 1.5, 0.45, 5.6],
];
frameSpecs.forEach(([x, y, z, w, h, d]) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), woodMat);
  m.position.set(x, y, z);
  m.receiveShadow = true;
  scene.add(m);
});

// Brass pit rim
const pitRim = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.06, 5.6), new THREE.MeshBasicMaterial({ color: 0x030406 }));
pitRim.position.set(0, -1.6, 0);
scene.add(pitRim);

// Masked Obsidian Dealer sitting across the board
const dealerGroup = new THREE.Group();
dealerGroup.position.set(0, 0.0, -4.1);
const dealerCloak = new THREE.Mesh(
  new THREE.ConeGeometry(0.95, 2.4, 7),
  new THREE.MeshStandardMaterial({ color: 0x161820, roughness: 0.85, flatShading: true })
);
dealerCloak.position.y = 1.1;
dealerGroup.add(dealerCloak);

const dealerHead = new THREE.Group();
dealerHead.position.set(0, 2.38, 0.08);
const dealerMask = new THREE.Mesh(
  new THREE.IcosahedronGeometry(0.42, 1),
  new THREE.MeshStandardMaterial({ color: 0xded6c4, roughness: 0.4, flatShading: true })
);
dealerMask.scale.set(0.86, 1.14, 0.9);
dealerHead.add(dealerMask);

const dealerEyeMat = new THREE.MeshStandardMaterial({ color: 0x050507, emissive: 0xd93838, emissiveIntensity: 1.5 });
[-0.14, 0.14].forEach((ex) => {
  const eye = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), dealerEyeMat);
  eye.position.set(ex, 0.04, 0.35);
  dealerHead.add(eye);
});
dealerGroup.add(dealerHead);
scene.add(dealerGroup);

// Diegetic Brass Balance Scale (left table edge)
const scaleGroup = new THREE.Group();
scaleGroup.position.set(-3.45, -0.02, 0.4);
const sStem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 1.1, 7), brassMat);
sStem.position.y = 0.55;
scaleGroup.add(sStem);
const scaleBeam = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.04, 0.04), brassMat);
scaleBeam.position.y = 1.08;
scaleGroup.add(scaleBeam);
scene.add(scaleGroup);

// Dynamic Groups
const boardGroup = new THREE.Group();
const pieceGroup = new THREE.Group();
const fxGroup = new THREE.Group();
scene.add(boardGroup, pieceGroup, fxGroup);

let hitTiles = [];
let fallingMeshes = [];
let shake = 0;

function clearGroup(g) {
  while (g.children.length > 0) g.remove(g.children[0]);
}

function makePlayerMesh() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xe6decb, roughness: 0.35, metalness: 0.15, flatShading: true });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.18, 7), brassMat);
  base.position.y = 0.09;
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.72, 6), mat);
  body.position.y = 0.52;
  const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), brassMat);
  crown.position.y = 0.96;
  g.add(base, body, crown);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

function makeEnemyMesh() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x8f2222, roughness: 0.5, metalness: 0.2, flatShading: true });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.33, 0.16, 6), new THREE.MeshStandardMaterial({ color: 0x1a1c22, flatShading: true }));
  base.position.y = 0.08;
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.28, 0.65, 6), mat);
  body.position.y = 0.48;
  const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.17, 0), new THREE.MeshStandardMaterial({ color: 0xd9cfc0, flatShading: true }));
  head.position.y = 0.9;
  g.add(base, body, head);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

function setLog(speaker, msg) {
  el.logSpeaker.textContent = speaker;
  el.logText.textContent = msg;
}

function startRun() {
  state.wave = 1;
  state.hp = 3;
  state.maxHp = 3;
  el.ovEnd.classList.add('hidden');
  buildWave(1);
}

function buildWave(waveNum) {
  state.wave = waveNum;
  state.ap = state.maxAp;
  state.mode = 'normal';
  state.swapLeft = 1;
  state.quakeLeft = 1;
  state.busy = false;
  fallingMeshes = [];

  clearGroup(boardGroup);
  clearGroup(pieceGroup);
  clearGroup(fxGroup);
  hitTiles = [];
  state.tiles = [];
  state.enemies = [];

  // Build 5x5 mechanical board with non-ordinary terrain!
  for (let z = 0; z < GRID; z++) {
    state.tiles[z] = [];
    for (let x = 0; x < GRID; x++) {
      let type = 'normal';
      // Deterministic interesting layouts per wave
      if ((x === 1 && z === 2) || (x === 3 && z === 2)) type = 'pillar';
      else if ((x === 2 && z === 1) || (x === 0 && z === 3) || (x === 4 && z === 1)) type = 'crack';
      else if ((x === 2 && z === 2) || (waveNum >= 2 && (x === 1 && z === 0 || x === 3 && z === 3))) type = 'hazard';

      const tileObj = createTileMesh(x, z, type);
      state.tiles[z][x] = tileObj;
    }
  }

  // Spawn Player at bottom-center (2, 4)
  state.player.x = 2;
  state.player.z = 4;
  state.player.mesh = makePlayerMesh();
  const pPos = gridToWorld(2, 4);
  state.player.mesh.position.set(pPos.x, 0.14, pPos.z);
  pieceGroup.add(state.player.mesh);

  // Spawn Enemies (wave 1: 2 enemies, wave 2: 3, wave 3: 4)
  const spawnCoords = [
    [1, 0],
    [3, 0],
    [0, 1],
    [4, 2],
  ].slice(0, Math.min(4, waveNum + 1));

  spawnCoords.forEach(([ex, ez], idx) => {
    const mesh = makeEnemyMesh();
    const wp = gridToWorld(ex, ez);
    mesh.position.set(wp.x, 0.14, wp.z);
    pieceGroup.add(mesh);

    const intentRing = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.42, 6),
      new THREE.MeshBasicMaterial({ color: 0xe34545, side: THREE.DoubleSide })
    );
    intentRing.rotation.x = -Math.PI / 2;
    intentRing.position.y = 0.18;
    fxGroup.add(intentRing);

    state.enemies.push({
      id: idx,
      x: ex,
      z: ez,
      hp: waveNum >= 3 && idx === 0 ? 3 : 2,
      mesh,
      intentMesh: intentRing,
      intent: { tx: ex, tz: ez },
    });
  });

  computeEnemyIntents();
  updateHighlights();
  renderHUD();
  setLog('黑曜石庄家', `第 ${waveNum} 幕开局：将敌棋推下棋盘边缘、撞向石柱，或留在赤红处刑格上。`);
}

function createTileMesh(x, z, type) {
  const wp = gridToWorld(x, z);
  const group = new THREE.Group();
  group.position.set(wp.x, 0, wp.z);

  let col = 0x191d26;
  if (type === 'crack') col = 0x2c2218;
  if (type === 'hazard') col = 0x3b1518;

  const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.62, metalness: 0.18, flatShading: true });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.24, 0.94), mat);
  slab.position.y = 0;
  slab.receiveShadow = true;
  slab.userData = { gx: x, gz: z };
  group.add(slab);
  hitTiles.push(slab);

  // Hover/valid highlight border
  const hlMat = new THREE.MeshBasicMaterial({ color: 0xd4b06a, transparent: true, opacity: 0, side: THREE.DoubleSide });
  const hl = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.44, 4), hlMat);
  hl.rotation.x = -Math.PI / 2;
  hl.rotation.z = Math.PI / 4;
  hl.position.y = 0.135;
  group.add(hl);

  let pillarMesh = null;
  if (type === 'pillar') {
    pillarMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.32, 0.95, 6),
      new THREE.MeshStandardMaterial({ color: 0x2b303c, roughness: 0.7, flatShading: true })
    );
    pillarMesh.position.y = 0.56;
    pillarMesh.castShadow = true;
    group.add(pillarMesh);
  } else if (type === 'crack') {
    const cr = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.02, 0.07),
      new THREE.MeshBasicMaterial({ color: 0xd4a656 })
    );
    cr.position.y = 0.13;
    cr.rotation.y = 0.5;
    group.add(cr);
  } else if (type === 'hazard') {
    const hz = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      new THREE.MeshBasicMaterial({ color: 0xd93838 })
    );
    hz.position.y = 0.16;
    group.add(hz);
  }

  boardGroup.add(group);
  return { x, z, type, group, slab, mat, hlMat, pillarMesh };
}

function getEnemyAt(x, z) {
  return state.enemies.find((e) => e.x === x && e.z === z);
}

function isTileWalkable(x, z) {
  if (x < 0 || x >= GRID || z < 0 || z >= GRID) return false;
  const t = state.tiles[z][x];
  return t.type !== 'pillar' && t.type !== 'abyss';
}

function computeEnemyIntents() {
  for (const e of state.enemies) {
    // Move 1 step toward player (or attack if already adjacent)
    const dx = state.player.x - e.x;
    const dz = state.player.z - e.z;
    if (Math.abs(dx) + Math.abs(dz) === 1) {
      e.intent = { tx: state.player.x, tz: state.player.z, isAttack: true };
    } else {
      let sx = 0, sz = 0;
      if (Math.abs(dx) >= Math.abs(dz)) sx = Math.sign(dx);
      else sz = Math.sign(dz);
      let tx = e.x + sx;
      let tz = e.z + sz;
      if (!isTileWalkable(tx, tz) || getEnemyAt(tx, tz)) {
        // Fallback orthogonal axis
        tx = e.x + (sx === 0 ? Math.sign(dx) : 0);
        tz = e.z + (sz === 0 ? Math.sign(dz) : 0);
      }
      if (!isTileWalkable(tx, tz)) {
        tx = e.x;
        tz = e.z;
      }
      e.intent = { tx, tz, isAttack: tx === state.player.x && tz === state.player.z };
    }
    const wp = gridToWorld(e.intent.tx, e.intent.tz);
    e.intentMesh.position.set(wp.x, 0.16, wp.z);
  }
}

function updateHighlights() {
  for (let z = 0; z < GRID; z++) {
    for (let x = 0; x < GRID; x++) {
      const tile = state.tiles[z][x];
      tile.hlMat.opacity = 0;
      if (tile.type === 'abyss' || state.ap <= 0 || state.busy) continue;

      const dist = Math.abs(x - state.player.x) + Math.abs(z - state.player.z);
      const enemy = getEnemyAt(x, z);

      if (state.mode === 'swap') {
        if (enemy) {
          tile.hlMat.color.setHex(0x58b3a8);
          tile.hlMat.opacity = 0.85;
        }
      } else {
        if (enemy && dist === 1) {
          // Adjacent enemy -> Click to SHOVE!
          tile.hlMat.color.setHex(0xe34f4f);
          tile.hlMat.opacity = 0.9;
        } else if (!enemy && dist > 0 && dist <= 2 && tile.type !== 'pillar') {
          // Valid move tile
          tile.hlMat.color.setHex(0xd4b06a);
          tile.hlMat.opacity = 0.55;
        }
      }
    }
  }
}

function collapseTile(x, z) {
  const tile = state.tiles[z][x];
  if (!tile || tile.type === 'abyss') return;
  tile.type = 'abyss';
  sound.playCrack();
  fallingMeshes.push({ mesh: tile.group, vy: -0.5, rot: 1.5 });
}

function damageEnemy(enemy, dmg, reason) {
  enemy.hp -= dmg;
  shake = 0.16;
  if (enemy.hp <= 0) {
    sound.playShatter();
    pieceGroup.remove(enemy.mesh);
    fxGroup.remove(enemy.intentMesh);
    state.enemies = state.enemies.filter((e) => e !== enemy);
    setLog('棋盘反馈', `${reason}——敌棋粉碎！`);
  } else {
    sound.playTableSlam();
    setLog('棋盘反馈', `${reason}（敌棋剩余 ${enemy.hp} 血）。`);
  }
}

function shoveEnemy(enemy, dx, dz) {
  const nx = enemy.x + dx;
  const nz = enemy.z + dz;
  sound.playTableSlam();
  shake = 0.18;

  // Shoved off board or into abyss -> INSTANT FALL KILL!
  if (nx < 0 || nx >= GRID || nz < 0 || nz >= GRID || state.tiles[nz][nx].type === 'abyss') {
    const fallPos = gridToWorld(nx, nz);
    enemy.mesh.position.set(fallPos.x, 0.14, fallPos.z);
    fallingMeshes.push({ mesh: enemy.mesh, vy: 1.2, rot: 6.5 });
    fxGroup.remove(enemy.intentMesh);
    state.enemies = state.enemies.filter((e) => e !== enemy);
    sound.playShatter();
    setLog('深渊坠杀', '重击推撞！敌棋直接坠入棋盘深渊！');
    return;
  }

  const targetTile = state.tiles[nz][nx];
  const otherEnemy = getEnemyAt(nx, nz);

  if (targetTile.type === 'pillar') {
    damageEnemy(enemy, 2, '敌棋狠狠撞上石柱');
    return;
  }
  if (otherEnemy) {
    damageEnemy(enemy, 1, '双棋剧烈相撞');
    damageEnemy(otherEnemy, 1, '连锁撞击');
    return;
  }

  // Move enemy into new tile
  enemy.x = nx;
  enemy.z = nz;
  const wp = gridToWorld(nx, nz);
  enemy.mesh.position.set(wp.x, 0.14, wp.z);

  if (targetTile.type === 'crack') {
    collapseTile(nx, nz);
    fallingMeshes.push({ mesh: enemy.mesh, vy: 0.6, rot: 5.5 });
    fxGroup.remove(enemy.intentMesh);
    state.enemies = state.enemies.filter((e) => e !== enemy);
    sound.playShatter();
    setLog('裂砖塌陷', '裂纹石砖承重崩塌，敌棋一同坠落！');
  } else if (targetTile.type === 'hazard') {
    damageEnemy(enemy, 2, '敌棋被推入赤红处刑格');
  } else {
    damageEnemy(enemy, 1, '推撞击退');
  }
}

function handleTileClick(gx, gz) {
  if (state.busy || state.ap <= 0) return;
  const tile = state.tiles[gz][gx];
  if (!tile || tile.type === 'abyss') return;

  const enemy = getEnemyAt(gx, gz);

  // Swap Prop Mode
  if (state.mode === 'swap') {
    if (!enemy || state.swapLeft <= 0) return;
    state.swapLeft -= 1;
    const px = state.player.x, pz = state.player.z;
    state.player.x = enemy.x;
    state.player.z = enemy.z;
    enemy.x = px;
    enemy.z = pz;
    const pwp = gridToWorld(state.player.x, state.player.z);
    const ewp = gridToWorld(enemy.x, enemy.z);
    state.player.mesh.position.set(pwp.x, 0.14, pwp.z);
    enemy.mesh.position.set(ewp.x, 0.14, ewp.z);
    state.mode = 'normal';
    sound.playSelect();
    setLog('器具：换位符', '瞬间移形换位！现在可以趁势推撞。');
    postPlayerAction();
    return;
  }

  const dist = Math.abs(gx - state.player.x) + Math.abs(gz - state.player.z);

  // Adjacent Enemy -> SHOVE
  if (enemy && dist === 1) {
    state.ap -= 1;
    shoveEnemy(enemy, gx - state.player.x, gz - state.player.z);
    postPlayerAction();
    return;
  }

  // Empty walkable tile within 2 steps -> MOVE
  if (!enemy && dist > 0 && dist <= 2 && tile.type !== 'pillar') {
    const prevTile = state.tiles[state.player.z][state.player.x];
    if (prevTile.type === 'crack') collapseTile(prevTile.x, prevTile.z);

    state.ap -= 1;
    state.player.x = gx;
    state.player.z = gz;
    const wp = gridToWorld(gx, gz);
    state.player.mesh.position.set(wp.x, 0.14, wp.z);
    sound.playSelect();
    setLog('行动', `移动至 (${gx + 1}, ${gz + 1})。`);
    postPlayerAction();
  }
}

function useQuake() {
  if (state.busy || state.quakeLeft <= 0) return;
  const adj = state.enemies.filter((e) => Math.abs(e.x - state.player.x) + Math.abs(e.z - state.player.z) === 1);
  if (adj.length === 0) {
    setLog('器具：震荡锤', '四周没有相邻敌棋，先靠过去再敲锤。');
    return;
  }
  state.quakeLeft -= 1;
  sound.playGavel();
  adj.forEach((e) => shoveEnemy(e, e.x - state.player.x, e.z - state.player.z));
  postPlayerAction();
}

function postPlayerAction() {
  if (state.enemies.length === 0) {
    state.busy = true;
    renderHUD();
    setTimeout(() => {
      if (state.wave >= state.maxWaves) {
        el.endKicker.textContent = 'OBSIDIAN BOARD CONQUERED';
        el.endTitle.textContent = '三幕棋局全胜';
        el.endBody.innerHTML = '黑曜石庄家的棋子尽数坠入深渊。这种<strong>带地形塌陷与推撞连锁的立体机关盘</strong>很适合继续往肉鸽遗物与棋子构筑扩展。';
        el.ovEnd.classList.remove('hidden');
      } else {
        buildWave(state.wave + 1);
      }
    }, 650);
    return;
  }
  computeEnemyIntents();
  updateHighlights();
  renderHUD();
}

function endPlayerTurn() {
  if (state.busy) return;
  state.busy = true;
  state.mode = 'normal';
  updateHighlights();

  // Execute enemy telegraphed actions sequentially
  let tookHit = false;
  for (const e of state.enemies.slice()) {
    const { tx, tz } = e.intent;
    if (tx === state.player.x && tz === state.player.z) {
      state.hp = Math.max(0, state.hp - 1);
      tookHit = true;
      shake = 0.24;
      sound.playWrongChord();
    } else if (isTileWalkable(tx, tz) && !getEnemyAt(tx, tz)) {
      e.x = tx;
      e.z = tz;
      const wp = gridToWorld(tx, tz);
      e.mesh.position.set(wp.x, 0.14, wp.z);
      if (state.tiles[tz][tx].type === 'hazard') {
        damageEnemy(e, 2, '敌棋误踏处刑红格');
      }
    }
  }

  // Player standing on hazard takes 1 dmg
  if (state.tiles[state.player.z][state.player.x].type === 'hazard') {
    state.hp = Math.max(0, state.hp - 1);
    tookHit = true;
    sound.playWrongChord();
  }

  setTimeout(() => {
    if (state.hp <= 0) {
      el.endKicker.textContent = 'SCALE COLLAPSED';
      el.endTitle.textContent = '天平倾斜，你输掉了棋局';
      el.endBody.innerHTML = `止步于第 ${state.wave} 幕。留意敌方脚下的红色意图圈，善用推撞打断它们的走位。`;
      el.ovEnd.classList.remove('hidden');
      renderHUD();
      return;
    }

    if (state.enemies.length === 0) {
      postPlayerAction();
      return;
    }

    state.ap = state.maxAp;
    state.busy = false;
    computeEnemyIntents();
    updateHighlights();
    renderHUD();
    if (tookHit) setLog('黑曜石庄家', '「你躲得太慢了……天平正在向我倾斜。」');
    else setLog('黑曜石庄家', '轮到你落子。');
  }, 420);
}

function renderHUD() {
  el.stampTitle.textContent = `PROTOTYPE A // 黑曜石机关棋盘 · WAVE ${state.wave} / ${state.maxWaves}`;
  el.hpVal.textContent = state.hp > 0 ? Array(state.hp).fill('I').join(' ') : '0';
  el.apVal.textContent = `${state.ap} / ${state.maxAp}`;
  el.modeVal.textContent = state.mode === 'swap' ? '选择敌棋换位' : '移动 / 推撞';
  el.swapCnt.textContent = `${state.swapLeft}次`;
  el.quakeCnt.textContent = `${state.quakeLeft}次`;
  el.btnSwap.disabled = state.swapLeft <= 0 || state.busy;
  el.btnQuake.disabled = state.quakeLeft <= 0 || state.busy;
  el.btnEndTurn.disabled = state.busy;
  el.btnModeAct.classList.toggle('selected', state.mode === 'normal');
  el.btnSwap.classList.toggle('selected', state.mode === 'swap');
}

// Raycasting
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  const r = renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
  pointer.y = -((e.clientY - r.top) / r.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(hitTiles, false);
  if (hits.length > 0) {
    const { gx, gz } = hits[0].object.userData;
    handleTileClick(gx, gz);
  }
});

// Controls
el.btnModeAct.addEventListener('click', () => { state.mode = 'normal'; updateHighlights(); renderHUD(); });
el.btnSwap.addEventListener('click', () => { state.mode = state.mode === 'swap' ? 'normal' : 'swap'; updateHighlights(); renderHUD(); });
el.btnQuake.addEventListener('click', useQuake);
el.btnEndTurn.addEventListener('click', endPlayerTurn);
el.btnReset.addEventListener('click', startRun);
el.btnAgain.addEventListener('click', startRun);
el.btnMute.addEventListener('click', () => {
  sound.setMuted(!sound.muted);
  el.btnMute.textContent = sound.muted ? '[音效:关]' : '[音效:开]';
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') { e.preventDefault(); endPlayerTurn(); }
  else if (e.key === '1') { state.mode = 'normal'; updateHighlights(); renderHUD(); }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Animation Loop
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  // Dealer subtle ominous sway
  dealerHead.rotation.y = Math.sin(t * 0.9) * 0.14;
  dealerHead.position.y = 2.38 + Math.sin(t * 1.8) * 0.03;

  // Balance scale tilts with HP
  const targetTilt = (state.maxHp - state.hp) * 0.24 + Math.sin(t * 1.5) * 0.03;
  scaleBeam.rotation.z = THREE.MathUtils.lerp(scaleBeam.rotation.z, targetTilt, dt * 4);

  // Camera shake
  const camPos = baseCamPos.clone();
  if (shake > 0.002) {
    camPos.x += (Math.random() - 0.5) * shake;
    camPos.y += (Math.random() - 0.5) * shake;
    shake *= Math.pow(0.02, dt);
  }
  camera.position.lerp(camPos, dt * 10);
  camera.lookAt(0, 0.25, -0.35);

  // Falling abyss pieces
  for (const f of fallingMeshes) {
    f.vy -= 12 * dt;
    f.mesh.position.y += f.vy * dt;
    f.mesh.rotation.x += f.rot * dt;
    f.mesh.rotation.z += f.rot * 0.7 * dt;
  }

  renderer.render(scene, camera);
}

startRun();
animate();
