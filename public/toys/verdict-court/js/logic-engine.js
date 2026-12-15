// Psychological Closing-In Interrogation Engine (Low-Poly Indie Edition)
// Core Loop: Probe with STARE / PRESS / CONFRONT to close in on the culprit via BPM,
// directional leaks, and porcelain mask cracks before your candles burn out.

export function createRng(seedStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateSeedCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'CR-';
  for (let i = 0; i < 5; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

function shuffle(rng, arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const ACT_CONFIGS = [
  { act: 1, title: '第一幕 · 暗室初审', candles: 5, calmLiar: false, nervousInnocent: false, note: '四人之中必有一名真凶。观察心率、裂痕与言语破绽，步步逼近。' },
  { act: 2, title: '第二幕 · 冷静惯犯', candles: 5, calmLiar: true, nervousInnocent: false, note: '警告：本案真凶受过反审讯训练，单纯直视时心率伪装极深。' },
  { act: 3, title: '第三幕 · 惊弓之鸟', candles: 5, calmLiar: false, nervousInnocent: true, note: '警告：无辜者中混入一名神经质症候群，被直视时会产生虚假高心率。' },
  { act: 4, title: '第四幕 · 残烛逼供', candles: 4, calmLiar: true, nervousInnocent: false, note: '警告：仅剩 4 根审讯蜡烛，且真凶擅长压抑心率。' },
  { act: 5, title: '终幕 · 黑曜石死寂', candles: 4, calmLiar: true, nervousInnocent: true, note: '终局审讯：惯犯伪装与神经质干扰并存，唯有施压与对质方能撕破面具。' },
];

export const SUSPECT_ROLES = [
  { role: '钟表匠', name: '维克多', hat: 'monocle', cloakColor: 0x2a3542, accentColor: 0xc2a05a },
  { role: '歌剧女伶', name: '克拉拉', hat: 'widebrim', cloakColor: 0x4d1f2b, accentColor: 0xd19f6a },
  { role: '典当行主', name: '奥斯瓦尔德', hat: 'tophat', cloakColor: 0x222e27, accentColor: 0xb08e4a },
  { role: '守夜人', name: '格雷', hat: 'hood', cloakColor: 0x242633, accentColor: 0x8296a8 },
  { role: '落魄贵族', name: '塞巴斯蒂安', hat: 'crown', cloakColor: 0x35233d, accentColor: 0xc9a44b },
  { role: '外科医师', name: '海伦娜', hat: 'beret', cloakColor: 0x1b3036, accentColor: 0x8fb3ae },
];

export const RELIC_POOL = [
  {
    id: 'stethoscope',
    name: '黄铜听诊器',
    desc: '【直视】穿透惯犯伪装，直接捕获真凶的真实高危心率。',
  },
  {
    id: 'long_candle',
    name: '长明蜡烛',
    desc: '每幕开局额外多点亮 1 根审讯蜡烛（+1 回合）。',
  },
  {
    id: 'convex_lens',
    name: '聚光凸镜',
    desc: '【施压】对真凶造成的面具裂痕额外 +1，更快击穿心理防线。',
  },
  {
    id: 'sedative',
    name: '镇静安瓿',
    desc: '抚平神经质无辜者的虚假高心率，且【施压】不再令无辜者失语。',
  },
  {
    id: 'heavy_gavel',
    name: '铁箍法槌',
    desc: '【对质】误判无辜者时，仅消耗 1 根蜡烛而非 2 根。',
  },
  {
    id: 'wax_seal',
    name: '血蜡重铸',
    desc: '立刻修复 1 枚碎裂的血印（若满印则令本局蜡烛上限 +1）。',
  },
];

const CULPRIT_STARE_LINES = [
  '……把灯移开。你这样盯着看，能看出什么？',
  '我什么都没做。只是这里太闷了，让我喘不过气。',
  '你走得太近了……我听见法槌的声音了。',
  '别再看我的眼睛。去看别人吧，真的不是我。',
];

const CULPRIT_PRESS_LINES = [
  '不是我！我都说了不是我！去审{target}号，案发时他最不对劲！',
  '你拍桌子也没用！一定是{target}号栽赃给我！',
  '住口！……{target}号刚才一直在冷笑，你为什么不逼问他？',
];

const CULPRIT_BROKEN_LINES = [
  '……够了！别再照了！……是我干的……面具下面全是血……',
  '哈……哈哈哈……你终于还是逼到这一步了……敲锤吧！',
];

const INNOCENT_ADJ_LINES = [
  '我坐在这里动都没动……不过刚才灯晃过来时，我身旁那个人呼吸突然停了。',
  '别盯着我。你听不到吗？就坐在我隔壁的那位，刚才指甲刮到木头了。',
  '我发誓我清白……真凶离我很近，就在我旁边，我能感觉到他的寒意。',
];

const INNOCENT_FAR_LINES = [
  '灯照在我脸上很烫，但我的心跳很稳。你要找的人不在这边。',
  '我离案发时最远，也没听见身旁有异响。去另一头看看吧。',
  '你可以随便查我。真正发抖的人，离我隔着好几个席位。',
];

const INNOCENT_NERVOUS_LINES = [
  '对不起、对不起！我天生怕黑怕光……但真的不是我干的！',
  '我的手在抖是因为太冷了！别把我的害怕当成认罪！',
];

const INNOCENT_PRESS_DIR_LEFT = [
  '我发誓不是我！刚才熄灯前，我眼角瞥见真凶在我的【左侧】！',
  '别再拍桌子了！人真的在我【左边】那几个席位里！',
];

const INNOCENT_PRESS_DIR_RIGHT = [
  '我发誓不是我！刚才熄灯前，我眼角瞥见真凶在我的【右侧】！',
  '别再拍桌子了！真凶一定在我【右边】那几个席位里！',
];

const INNOCENT_CONFRONT_WRONG = [
  '你疯了！没有任何裂痕你也要逼死无辜者吗？！',
  '荒谬！你连真凶的伪装都没敲碎，就敢这样污蔑我！',
];

export function generateCase(rng, actNumber, extraCandles = 0) {
  const cfg = ACT_CONFIGS[Math.min(actNumber - 1, ACT_CONFIGS.length - 1)];
  const roles = shuffle(rng, SUSPECT_ROLES).slice(0, 4);
  const culprit = Math.floor(rng() * 4);

  const innocents = [0, 1, 2, 3].filter((i) => i !== culprit);
  const nervousIdx = cfg.nervousInnocent ? pick(rng, innocents) : -1;

  const suspects = roles.map((r, idx) => ({
    index: idx,
    seatLabel: `${idx + 1}号`,
    roman: ['I', 'II', 'III', 'IV'][idx],
    role: r.role,
    name: r.name,
    hat: r.hat,
    cloakColor: r.cloakColor,
    accentColor: r.accentColor,
    isCulprit: idx === culprit,
    isCalmLiar: idx === culprit && cfg.calmLiar,
    isNervous: idx === nervousIdx,
    cracks: 0, // 0..4 (only Culprit develops guilty mask cracks!)
    lastBpm: 70 + Math.floor(rng() * 8),
    pressCount: 0,
    fainted: false,
    shattered: false,
    lastLine: '……',
    notes: [], // short behavioral tags observed by player
  }));

  return {
    actNumber,
    title: cfg.title,
    note: cfg.note,
    maxCandles: cfg.candles + extraCandles,
    candles: cfg.candles + extraCandles,
    culprit,
    suspects,
  };
}

export function resolveStare(rng, caseData, idx, relics) {
  const s = caseData.suspects[idx];
  const hasSteth = relics.has('stethoscope');
  const hasSed = relics.has('sedative');

  if (s.fainted) {
    return {
      candlesCost: 1,
      bpm: 62,
      line: '（对方已经吓得低头失语，问不出任何反应。）',
      twitch: 0.1,
      cracksAdded: 0,
      tag: '失语',
    };
  }

  if (s.isCulprit) {
    const muffled = s.isCalmLiar && !hasSteth;
    const bpm = muffled
      ? 96 + Math.floor(rng() * 14) // 96..109 disguised
      : 126 + Math.floor(rng() * 20); // 126..145 high panic
    const cracksAdded = s.cracks < 4 ? 1 : 0;
    s.cracks = Math.min(4, s.cracks + cracksAdded);
    s.lastBpm = bpm;
    const line = s.cracks >= 4 ? pick(rng, CULPRIT_BROKEN_LINES) : pick(rng, CULPRIT_STARE_LINES);
    s.lastLine = line;
    const tag = muffled ? `心率 ${bpm}（偏紧）` : `心率 ${bpm} · 面具微裂`;
    if (!s.notes.includes(tag)) s.notes.push(tag);
    return { candlesCost: 1, bpm, line, twitch: muffled ? 0.35 : 0.75, cracksAdded, tag };
  }

  // Innocent
  const dist = Math.abs(idx - caseData.culprit);
  if (s.isNervous && !hasSed) {
    const bpm = 104 + Math.floor(rng() * 14);
    s.lastBpm = bpm;
    const line = pick(rng, INNOCENT_NERVOUS_LINES);
    s.lastLine = line;
    const tag = `心率 ${bpm}（慌乱）`;
    if (!s.notes.includes(tag)) s.notes.push(tag);
    return { candlesCost: 1, bpm, line, twitch: 0.5, cracksAdded: 0, tag };
  }

  if (dist === 1) {
    const bpm = 86 + Math.floor(rng() * 12);
    s.lastBpm = bpm;
    const line = pick(rng, INNOCENT_ADJ_LINES);
    s.lastLine = line;
    const tag = `心率 ${bpm} · 感知隔壁异动`;
    if (!s.notes.includes(tag)) s.notes.push(tag);
    return { candlesCost: 1, bpm, line, twitch: 0.25, cracksAdded: 0, tag };
  }

  const bpm = 65 + Math.floor(rng() * 11);
  s.lastBpm = bpm;
  const line = pick(rng, INNOCENT_FAR_LINES);
  s.lastLine = line;
  const tag = `心率 ${bpm} · 平稳`;
  if (!s.notes.includes(tag)) s.notes.push(tag);
  return { candlesCost: 1, bpm, line, twitch: 0.08, cracksAdded: 0, tag };
}

export function resolvePress(rng, caseData, idx, relics) {
  const s = caseData.suspects[idx];
  const hasLens = relics.has('convex_lens');
  const hasSed = relics.has('sedative');

  if (s.fainted) {
    return {
      candlesCost: 1,
      bpm: 60,
      line: '（对方缩在阴影里不再开口。）',
      twitch: 0.05,
      cracksAdded: 0,
      tag: '失语',
    };
  }

  s.pressCount += 1;

  if (s.isCulprit) {
    const add = hasLens ? 3 : 2;
    const prev = s.cracks;
    s.cracks = Math.min(4, s.cracks + add);
    const cracksAdded = s.cracks - prev;
    const bpm = 142 + Math.floor(rng() * 24);
    s.lastBpm = bpm;

    const scapegoat = pick(rng, [0, 1, 2, 3].filter((i) => i !== idx));
    const line = s.cracks >= 4
      ? pick(rng, CULPRIT_BROKEN_LINES)
      : pick(rng, CULPRIT_PRESS_LINES).replace('{target}', String(scapegoat + 1));
    s.lastLine = line;
    const tag = `剧震 ${bpm} BPM · 裂痕 +${cracksAdded}`;
    s.notes.push(tag);
    return { candlesCost: 1, bpm, line, twitch: 1.0, cracksAdded, tag };
  }

  // Innocent pressed
  if (s.pressCount >= 2 && !hasSed) {
    s.fainted = true;
    s.lastBpm = 62;
    const line = '（过度施压令无辜者当场崩溃失语，面具依然完好无损。）';
    s.lastLine = line;
    s.notes.push('崩溃失语');
    return { candlesCost: 1, bpm: 62, line, twitch: 0.4, cracksAdded: 0, tag: '崩溃失语' };
  }

  const bpm = 94 + Math.floor(rng() * 14);
  s.lastBpm = bpm;
  const culpritIsLeft = caseData.culprit < idx;
  const line = culpritIsLeft ? pick(rng, INNOCENT_PRESS_DIR_LEFT) : pick(rng, INNOCENT_PRESS_DIR_RIGHT);
  s.lastLine = line;
  const tag = culpritIsLeft ? '证言：真凶在左侧' : '证言：真凶在右侧';
  if (!s.notes.includes(tag)) s.notes.push(tag);
  return { candlesCost: 1, bpm, line, twitch: 0.45, cracksAdded: 0, tag };
}

export function resolveConfront(rng, caseData, idx, relics) {
  const s = caseData.suspects[idx];
  const hasHeavyGavel = relics.has('heavy_gavel');

  if (s.isCulprit) {
    const prev = s.cracks;
    s.cracks = 4;
    const bpm = 172 + Math.floor(rng() * 16);
    s.lastBpm = bpm;
    const line = pick(rng, CULPRIT_BROKEN_LINES);
    s.lastLine = line;
    s.notes.push('伪装彻底击穿');
    return {
      candlesCost: 1,
      bpm,
      line,
      twitch: 1.35,
      cracksAdded: 4 - prev,
      broken: true,
      backfired: false,
      tag: '伪装击穿！',
    };
  }

  // Backfired on an Innocent!
  const cost = hasHeavyGavel ? 1 : 2;
  const bpm = 108 + Math.floor(rng() * 12);
  s.lastBpm = bpm;
  const line = pick(rng, INNOCENT_CONFRONT_WRONG);
  s.lastLine = line;
  s.notes.push('对质落空');

  // Real culprit regains a little composure
  const realCulprit = caseData.suspects[caseData.culprit];
  if (realCulprit.cracks > 0) {
    realCulprit.cracks -= 1;
  }

  return {
    candlesCost: cost,
    bpm,
    line,
    twitch: 0.6,
    cracksAdded: 0,
    broken: false,
    backfired: true,
    tag: `对质落空 (-${cost} 烛)`,
  };
}
