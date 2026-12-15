import * as THREE from '../vendor/three.module.min.js';
import { SoundEngine } from './audio.js';

// Prototype C: "The Final Statement" — 1v1 Director-Led Low-Poly Psychological Interrogation
// Zero visible stat bars. Body language, water glass, tapping fingers, and camera cuts ARE the UI.
const sound = new SoundEngine();

const el = {
  viewport: document.getElementById('viewport-3d'),
  stageLabel: document.getElementById('stage-label'),
  speakerName: document.getElementById('speaker-name'),
  stageCue: document.getElementById('stage-cue'),
  dialogueText: document.getElementById('dialogue-text'),
  choicesRow: document.getElementById('choices-row'),
  btnMute: document.getElementById('btn-mute'),
  btnReset: document.getElementById('btn-reset'),
  ovEnd: document.getElementById('ov-end'),
  endKicker: document.getElementById('end-kicker'),
  endTitle: document.getElementById('end-title'),
  endBody: document.getElementById('end-body'),
  btnAgain: document.getElementById('btn-again'),
};

// === Three.js Cold Rainy Interrogation Room ===
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1017);
scene.fog = new THREE.FogExp2(0x0b1017, 0.08);

const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 45);
const camPos = new THREE.Vector3(0, 1.92, 3.2);
const camLook = new THREE.Vector3(0, 1.48, -0.75);
const desiredPos = camPos.clone();
const desiredLook = camLook.clone();
camera.position.copy(camPos);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
el.viewport.appendChild(renderer.domElement);

// Restrained Cold-vs-Warm Lighting (Slate Blue Window + Warm Desk Lamp)
scene.add(new THREE.HemisphereLight(0x455c78, 0x141210, 0.72));

const windowBlue = new THREE.DirectionalLight(0x6389b8, 1.35);
windowBlue.position.set(-3.2, 3.8, -3.5);
scene.add(windowBlue);

const deskLampLight = new THREE.SpotLight(0xffcf94, 24, 10, Math.PI / 2.8, 0.62, 1.4);
deskLampLight.position.set(1.35, 2.35, 0.65);
deskLampLight.castShadow = true;
deskLampLight.shadow.mapSize.set(1024, 1024);
scene.add(deskLampLight);

const lampTarget = new THREE.Object3D();
lampTarget.position.set(0, 1.1, -0.5);
scene.add(lampTarget);
deskLampLight.target = lampTarget;

// Back Wall & Rainy Tall Window
const wallMat = new THREE.MeshStandardMaterial({ color: 0x161d26, roughness: 0.9, flatShading: true });
const backWall = new THREE.Mesh(new THREE.BoxGeometry(10, 6, 0.3), wallMat);
backWall.position.set(0, 2.5, -2.8);
backWall.receiveShadow = true;
scene.add(backWall);

// Window Frame & Rain Pane (left-back)
const windowPane = new THREE.Mesh(
  new THREE.PlaneGeometry(1.7, 2.6),
  new THREE.MeshBasicMaterial({ color: 0x162538 })
);
windowPane.position.set(-2.1, 2.35, -2.62);
scene.add(windowPane);

// Animated Rain Streaks behind window
const rainCount = 70;
const rainGeo = new THREE.BufferGeometry();
const rainPos = new Float32Array(rainCount * 3);
for (let i = 0; i < rainCount; i++) {
  rainPos[i * 3] = -2.9 + Math.random() * 1.6;
  rainPos[i * 3 + 1] = 1.1 + Math.random() * 2.5;
  rainPos[i * 3 + 2] = -2.58;
}
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rainPoints = new THREE.Points(
  rainGeo,
  new THREE.PointsMaterial({ color: 0x8fb4db, size: 0.045, transparent: true, opacity: 0.55 })
);
scene.add(rainPoints);

// Walnut Interrogation Table
const woodMat = new THREE.MeshStandardMaterial({ color: 0x261a12, roughness: 0.72, flatShading: true });
const table = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 1.9), woodMat);
table.position.set(0, 0.92, 0.1);
table.receiveShadow = true;
scene.add(table);

// Desk Props: Manila Dossier + Glass of Water + Desk Lamp
const dossier = new THREE.Mesh(
  new THREE.BoxGeometry(0.46, 0.025, 0.62),
  new THREE.MeshStandardMaterial({ color: 0xa68d65, roughness: 0.85, flatShading: true })
);
dossier.position.set(-0.62, 1.005, 0.32);
dossier.rotation.y = 0.18;
scene.add(dossier);

const glassCup = new THREE.Mesh(
  new THREE.CylinderGeometry(0.068, 0.056, 0.17, 8),
  new THREE.MeshStandardMaterial({ color: 0xa6c4d4, roughness: 0.18, metalness: 0.1, transparent: true, opacity: 0.75, flatShading: true })
);
const cupRestPos = new THREE.Vector3(0.46, 1.075, -0.18);
glassCup.position.copy(cupRestPos);
scene.add(glassCup);

// Small brass desk lamp on right corner
const lampStand = new THREE.Mesh(
  new THREE.CylinderGeometry(0.03, 0.12, 0.55, 7),
  new THREE.MeshStandardMaterial({ color: 0x2a2e36, metalness: 0.7, roughness: 0.4, flatShading: true })
);
lampStand.position.set(1.28, 1.26, 0.45);
scene.add(lampStand);

// === Articulated Low-Poly Suspect: Private Secretary Lynn ===
const suspect = new THREE.Group();
suspect.position.set(0, 0.2, -0.82);

const coatMat = new THREE.MeshStandardMaterial({ color: 0x232933, roughness: 0.82, flatShading: true });
const shirtMat = new THREE.MeshStandardMaterial({ color: 0xd9d2c3, roughness: 0.7, flatShading: true });
const skinMat = new THREE.MeshStandardMaterial({ color: 0xd8c3ab, roughness: 0.58, flatShading: true });
const hairMat = new THREE.MeshStandardMaterial({ color: 0x1b1918, roughness: 0.85, flatShading: true });

const torsoGroup = new THREE.Group();
torsoGroup.position.y = 0.82;
const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.78, 7), coatMat);
torso.position.y = 0.36;
torso.castShadow = true;
torsoGroup.add(torso);

const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 0.08), shirtMat);
shirt.position.set(0, 0.58, 0.25);
torsoGroup.add(shirt);

// Articulated Head
const headGroup = new THREE.Group();
headGroup.position.set(0, 0.96, 0.04);
const headMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 1), skinMat);
headMesh.scale.set(0.86, 1.12, 0.94);
headMesh.castShadow = true;
headGroup.add(headMesh);

const hair = new THREE.Mesh(new THREE.IcosahedronGeometry(0.23, 1), hairMat);
hair.scale.set(0.92, 0.72, 1.0);
hair.position.set(0, 0.11, -0.04);
headGroup.add(hair);

const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 0.2 });
[-0.072, 0.072].forEach((ex) => {
  const eye = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.022, 0.02), eyeMat);
  eye.position.set(ex, 0.02, 0.195);
  headGroup.add(eye);
});
torsoGroup.add(headGroup);
suspect.add(torsoGroup);

// Articulated Hands resting on the table (expressive tells!)
const leftHand = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.055, 0.16), skinMat);
leftHand.position.set(-0.32, 0.82, 0.55);
const rightHand = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.055, 0.16), skinMat);
const rightHandRest = new THREE.Vector3(0.32, 0.82, 0.55);
rightHand.position.copy(rightHandRest);
suspect.add(leftHand, rightHand);
scene.add(suspect);

// === Camera Director & Posture System ===
let currentPosture = 'calm'; // 'calm' | 'evasive' | 'tapping' | 'cup' | 'jolted'
let joltTimer = 0;

function setCameraShot(shot) {
  const labels = { medium: '中景 · 对峙', closeup: '近景 · 逼视', hands: '特写 · 桌面与手部', wide: '远景 · 沉默' };
  el.stageCue.textContent = labels[shot] || '中景';
  if (shot === 'medium') {
    desiredPos.set(0, 1.9, 3.05);
    desiredLook.set(0, 1.52, -0.75);
  } else if (shot === 'closeup') {
    desiredPos.set(0.18, 1.84, 1.45);
    desiredLook.set(0, 1.72, -0.78);
  } else if (shot === 'hands') {
    desiredPos.set(0.65, 1.56, 1.38);
    desiredLook.set(0.18, 1.02, -0.18);
  } else if (shot === 'wide') {
    desiredPos.set(-0.55, 2.08, 3.85);
    desiredLook.set(0, 1.48, -0.8);
  }
}

function setPosture(p) {
  currentPosture = p;
  if (p === 'jolted') {
    joltTimer = 0.7;
    sound.playTableSlam();
  }
}

// === Hand-Crafted Psychological Interrogation Script (Hidden State Machine) ===
const storyState = {
  guard: 0,
  trust: 0,
  caughtContradiction: false,
  knowsDaughter: false,
};

const NODES = {
  start: {
    shot: 'medium',
    posture: 'calm',
    text: '「我已经把能说的都写在口供里了。昨晚十点整，我端着安眠药进书房，放下杯子就退出来了。离开时，老爷还坐在壁炉前翻账本。」',
    choices: [
      { label: '「你在书房里待了多久？有没有和他说什么？」', next: 'ask_detail', effect: () => { storyState.trust += 1; } },
      { label: '「管家说十点半还在走廊听见了你的声音。」', next: 'drop_butler_early', effect: () => { storyState.guard += 2; storyState.caughtContradiction = true; } },
      { label: '（不说话，只是静静看着他放在桌上的右手）', next: 'silence_stare', effect: () => { storyState.trust += 1; } },
    ],
  },
  ask_detail: {
    shot: 'medium',
    posture: 'calm',
    text: '「不到三分钟。他最近睡不好，脾气暴躁，挥手让我出去，说十点半还要等一个人谈遗嘱的事。我没敢多问。」',
    choices: [
      { label: '「等一个人？他要见谁？」', next: 'ask_visitor', effect: () => { storyState.trust += 1; } },
      { label: '「既然你十点就离开了，为什么管家十点半听见你在走廊？」', next: 'press_butler', effect: () => { storyState.guard += 1; storyState.caughtContradiction = true; } },
      { label: '「昨晚有人在雨后的花园里看见你。」（虚构试探）', next: 'bluff_garden', effect: () => { storyState.guard += 1; } },
    ],
  },
  silence_stare: {
    shot: 'hands',
    posture: 'tapping',
    text: '（窗外雨声渐密。沉默持续了足足十秒，他的右手食指开始无意识地轻敲桌面。）「……您不问点什么吗？时间不多了。」',
    choices: [
      { label: '「你在等我问你十点半的事。」', next: 'press_butler', effect: () => { storyState.caughtContradiction = true; } },
      { label: '「我只是在想，老爷生前对你一向不错，你没理由害他。」', next: 'soft_empathy', effect: () => { storyState.trust += 2; } },
    ],
  },
  drop_butler_early: {
    shot: 'closeup',
    posture: 'cup',
    text: '（他几乎立刻伸手握住了桌上的水杯，却没有喝。）「……老管家耳朵早就背了。昨晚雨那么大，走廊风声大，他听错成别人的脚步很正常。」',
    choices: [
      { label: '「他听见的不是脚步，是你的说话声。」', next: 'corner_voice', effect: () => { storyState.guard += 1; } },
      { label: '「算了，我们聊聊他昨晚本来要见的那个人吧。」', next: 'ask_visitor', effect: () => {} },
    ],
  },
  ask_visitor: {
    shot: 'closeup',
    posture: 'evasive',
    text: '（他的视线微微偏开，望向了雨幕模糊的窗户。）「……那是他的家事。大小姐昨晚回庄园了，父女俩一直因为那笔信托基金闹得很僵。」',
    choices: [
      { label: '「大小姐十点半进了书房，对吗？」', next: 'probe_daughter', effect: () => { storyState.knowsDaughter = true; } },
      { label: '「你在故意把嫌疑引到大小姐身上？」', next: 'accuse_deflect', effect: () => { storyState.guard += 2; } },
    ],
  },
  soft_empathy: {
    shot: 'medium',
    posture: 'evasive',
    text: '（他紧绷的肩膀微微塌了下来。）「……老爷确实资助过我母亲的医药费。可昨晚他逼大小姐签断绝关系协议时，情绪失控得厉害……」',
    choices: [
      { label: '「所以十点半你在走廊里，是在替大小姐善后？」', next: 'probe_daughter', effect: () => { storyState.knowsDaughter = true; storyState.trust += 1; } },
      { label: '「药瓶里的剂量被换过了，是你送进去的。」', next: 'drug_bottle', effect: () => { storyState.guard += 1; } },
    ],
  },
  bluff_garden: {
    shot: 'closeup',
    posture: 'jolted',
    text: '（他猛地抬头直视你，随即嘴角露出一丝极淡的冷意。）「花园？昨晚十点后我连外套都没换，鞋底一滴泥都没有。审讯官，你是在诈我吧。」',
    choices: [
      { label: '「那十点半走廊里的声音，你也说是风声？」', next: 'press_butler', effect: () => { storyState.caughtContradiction = true; } },
      { label: '「我不需要诈你，直接进入最终裁决。」', next: 'final_choice', effect: () => {} },
    ],
  },
  press_butler: {
    shot: 'hands',
    posture: 'cup',
    text: '（他端起玻璃水杯又重重放回原处，指节发白。）「……好吧。我十点半确实又去了一趟书房门口。但我没进去，我只是在门外低声劝里面的人冷静下来。」',
    choices: [
      { label: '「门里面的人，是大小姐吗？」', next: 'probe_daughter', effect: () => { storyState.knowsDaughter = true; } },
      { label: '「你撒了第一次谎，我现在凭什么信你没进书房？」', next: 'corner_voice', effect: () => { storyState.guard += 2; } },
    ],
  },
  corner_voice: {
    shot: 'wide',
    posture: 'evasive',
    text: '（他向后靠进椅背，双手收回膝盖，彻底闭上了防线。）「既然你已经认定我是凶手，我再解释什么都只是狡辩。你想怎么判，就怎么判吧。」',
    choices: [
      { label: '进入最终裁决', next: 'final_choice', effect: () => {} },
    ],
  },
  accuse_deflect: {
    shot: 'closeup',
    posture: 'jolted',
    text: '「我绝没有陷害大小姐的意思！……如果非要有一个人承担昨晚的失手，那药是我端进去的，你们冲我来就行！」',
    choices: [
      { label: '「『失手』？你刚才说的是失手——不是蓄意谋杀。」', next: 'probe_daughter', effect: () => { storyState.knowsDaughter = true; } },
      { label: '进入最终裁决', next: 'final_choice', effect: () => {} },
    ],
  },
  drug_bottle: {
    shot: 'hands',
    posture: 'tapping',
    text: '（手指急促地敲了两下木桌。）「药是家庭医生配的，我没动过手脚！老爷死于心脏骤停，是书房里那场激烈的争吵诱发的——有人摔碎了药瓶！」',
    choices: [
      { label: '「争吵的另一方是大小姐，你在替她顶罪。」', next: 'probe_daughter', effect: () => { storyState.knowsDaughter = true; } },
      { label: '进入最终裁决', next: 'final_choice', effect: () => {} },
    ],
  },
  probe_daughter: {
    shot: 'closeup',
    posture: 'jolted',
    text: '（他盯着你沉默了很久，喉结滚动了一下，终于泄了气。）「……她只是失手推倒了老爷，慌乱中把药瓶扫进了壁炉。我赶到时已经来不及了……是我让她从后门走的，也是我从里面反锁了暗扣。」',
    choices: [
      { label: '进入最终裁决', next: 'final_choice', effect: () => {} },
    ],
  },
  final_choice: {
    shot: 'wide',
    posture: 'calm',
    text: '（审讯室的挂钟敲响整点。你面前的档案袋已经打开，必须写下你的最终裁决。）',
    choices: [
      { label: '裁决一：指控林恩蓄意谋杀庄园主', next: 'END_MURDER' },
      { label: '裁决二：揭穿他作伪证替大小姐顶罪，传唤真正当事人', next: 'END_TRUTH', require: () => storyState.knowsDaughter },
      { label: '裁决三：证据链不足，暂时释放林恩', next: 'END_RELEASE' },
    ],
  },
};

let typeTimer = null;
function typeText(str) {
  clearInterval(typeTimer);
  el.dialogueText.textContent = '';
  let i = 0;
  typeTimer = setInterval(() => {
    if (i >= str.length) { clearInterval(typeTimer); return; }
    const ch = str[i];
    el.dialogueText.textContent += ch;
    if (i % 2 === 0 && ch !== '…' && ch !== '，' && ch !== '。' && ch !== ' ') {
      sound.playVoiceBlip(138);
    }
    i++;
  }, 24);
}

function goNode(nodeId) {
  if (nodeId.startsWith('END_')) {
    showEnding(nodeId);
    return;
  }
  const node = NODES[nodeId];
  setCameraShot(node.shot);
  setPosture(node.posture);
  typeText(node.text);

  el.choicesRow.innerHTML = '';
  node.choices.forEach((ch, idx) => {
    if (ch.require && !ch.require()) return;
    const btn = document.createElement('button');
    btn.className = 'indie-btn' + (nodeId === 'final_choice' && idx === 0 ? ' danger' : '');
    btn.innerHTML = `<span>${ch.label}</span><span class="k">${idx + 1}</span>`;
    btn.addEventListener('click', () => {
      sound.playSelect();
      if (ch.effect) ch.effect();
      goNode(ch.next);
    });
    el.choicesRow.appendChild(btn);
  });
}

function showEnding(endId) {
  sound.playGavel();
  if (endId === 'END_TRUTH') {
    el.endKicker.textContent = 'ENDING 01 // 真相揭穿';
    el.endTitle.textContent = '他撒谎，是为了保护另一个人';
    el.endBody.innerHTML =
      '你没有被“找凶手”的惯性带偏，而是通过节奏控制与微动作观察，逼出了林恩隐瞒十点半行踪的真正动机：<strong>替失手致死的大小姐顶罪并伪造密室</strong>。';
  } else if (endId === 'END_MURDER') {
    el.endKicker.textContent = 'ENDING 02 // 替罪羊落网';
    el.endTitle.textContent = '你签下了他最想要的认罪书';
    el.endBody.innerHTML =
      '林恩平静地在谋杀指控上签了字。你以为自己破了案，却正好落入他用沉默与零星破绽布下的局——<strong>真正的当事人在雨夜里全身而退</strong>。';
  } else {
    el.endKicker.textContent = 'ENDING 03 // 悬案搁置';
    el.endTitle.textContent = '他滴水不漏地走出了审讯室';
    el.endBody.innerHTML =
      '由于过早暴露底牌或未能触及核心秘密，你在整点钟声敲响时无法形成有效指控。林恩起身向你微鞠一躬，消失在雨幕中。';
  }
  el.ovEnd.classList.remove('hidden');
}

function restart() {
  storyState.guard = 0;
  storyState.trust = 0;
  storyState.caughtContradiction = false;
  storyState.knowsDaughter = false;
  el.ovEnd.classList.add('hidden');
  goNode('start');
}

el.btnReset.addEventListener('click', restart);
el.btnAgain.addEventListener('click', restart);
el.btnMute.addEventListener('click', () => {
  sound.setMuted(!sound.muted);
  el.btnMute.textContent = sound.muted ? '[音效:关]' : '[音效:开]';
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// === Animation Loop (Postures, Rain, Multi-Camera Director) ===
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  // Smooth Camera Director transitions
  camera.position.lerp(desiredPos, 1 - Math.exp(-4.2 * dt));
  camLook.lerp(desiredLook, 1 - Math.exp(-4.5 * dt));
  camera.lookAt(camLook);

  // Rain streaks falling outside window
  const arr = rainPoints.geometry.attributes.position.array;
  for (let i = 0; i < rainCount; i++) {
    arr[i * 3 + 1] -= 3.6 * dt;
    if (arr[i * 3 + 1] < 1.05) arr[i * 3 + 1] = 3.6;
  }
  rainPoints.geometry.attributes.position.needsUpdate = true;

  // Character Breathing & Choreographed Postures
  torsoGroup.position.y = 0.82 + Math.sin(t * 1.7) * 0.012;

  let headYaw = 0, headPitch = 0, leanZ = 0;
  let handTarget = rightHandRest.clone();
  let cupTarget = cupRestPos.clone();

  if (currentPosture === 'evasive') {
    headYaw = -0.45;
    headPitch = 0.14;
    leanZ = -0.04;
  } else if (currentPosture === 'tapping') {
    headPitch = 0.08;
    handTarget.y = rightHandRest.y + Math.abs(Math.sin(t * 9.5)) * 0.045;
  } else if (currentPosture === 'cup') {
    headYaw = 0.16;
    handTarget.set(0.42, 0.88, 0.62);
    cupTarget.set(0.46, 1.15, -0.18);
  } else if (currentPosture === 'jolted') {
    if (joltTimer > 0) joltTimer -= dt;
    headPitch = -0.18;
    leanZ = -0.12;
  }

  headGroup.rotation.y = THREE.MathUtils.lerp(headGroup.rotation.y, headYaw, dt * 5);
  headGroup.rotation.x = THREE.MathUtils.lerp(headGroup.rotation.x, headPitch, dt * 5);
  torsoGroup.position.z = THREE.MathUtils.lerp(torsoGroup.position.z, leanZ, dt * 5);
  rightHand.position.lerp(handTarget, dt * 8);
  glassCup.position.lerp(cupTarget, dt * 6);

  renderer.render(scene, camera);
}

restart();
animate();
