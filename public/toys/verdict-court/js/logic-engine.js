// Deterministic Procedural Logic Deduction Engine & Roguelike Relic System
// Every generated case is mathematically verified to have a unique culprit.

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
  let out = 'VC-';
  for (let i = 0; i < 6; i++) {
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

export const CASE_THEMES = [
  {
    title: '雾港钟楼密室失窃案',
    crime: '午夜钟声响起前，总督府的「海图密匣」于反锁的顶层失踪。',
    locations: ['钟楼顶层', '档案馆', '雾港长廊', '地下酒窖'],
    items: ['黄铜钥匙', '焦黑信笺', '银质怀表', '蓝墨印章'],
  },
  {
    title: '红丝绒歌剧院毒酒案',
    crime: '首席赞助人在包厢饮下雪莉酒后倒地，幕间休场时无人离开剧场。',
    locations: ['二楼包厢', '化妆后台', '乐池暗道', '前厅廊柱'],
    items: ['空水晶瓶', '带血手套', '剧场通行证', '银制酒壶'],
  },
  {
    title: '黑曜石契约焚毁案',
    crime: '商会金库内的三份地契在停电十分钟内化为灰烬，火源就在屋内。',
    locations: ['金库外厅', '账房隔间', '煤气配电室', '露台楼梯'],
    items: ['打火火石', '油渍手帕', '备用门卡', '加密账本'],
  },
  {
    title: '午夜快车孤证失踪案',
    crime: '跨越海峡的头等车厢内，装有匿名证词的火漆卷宗被人调包。',
    locations: ['头等餐车', '行李车厢', '观景尾厢', '乘务员室'],
    items: ['火漆印模', '剪票铜钳', '俄文电报', '折断钢笔'],
  },
  {
    title: '旧灯塔守夜人遇袭案',
    crime: '暴风雨夜灯塔光束熄灭十二分钟，值班台留下半枚泥泞鞋印。',
    locations: ['灯塔透镜室', '无线电间', '海岸栈桥', '燃料储藏室'],
    items: ['浸水手电', '信号旗索', '黄铜罗盘', '磨损扳手'],
  },
  {
    title: '拍卖行赝品调包案',
    crime: '落槌前五分钟，展柜中的「月光石胸针」被换成了玻璃仿制品。',
    locations: ['拍卖主厅', '恒温藏品室', 'VIP 休息室', '监控暗室'],
    items: ['钻石割刀', '绒布礼盒', '高倍目镜', '伪造估价单'],
  },
];

export const SUSPECT_ARCHETYPES = [
  { role: '钟表匠', name: '维克多', hat: 'monocle', cloakColor: 0x2c3e50, accentColor: 0xc9a461 },
  { role: '歌剧女伶', name: '克拉拉', hat: 'widebrim', cloakColor: 0x5c2434, accentColor: 0xd9a773 },
  { role: '典当行主', name: '奥斯瓦尔德', hat: 'tophat', cloakColor: 0x26332c, accentColor: 0xb89650 },
  { role: '守夜人', name: '格雷', hat: 'hood', cloakColor: 0x2b2d3b, accentColor: 0x8ea4b8 },
  { role: '落魄贵族', name: '塞巴斯蒂安', hat: 'crown', cloakColor: 0x3f2a47, accentColor: 0xd4af37 },
  { role: '外科医师', name: '海伦娜', hat: 'beret', cloakColor: 0x1f3a40, accentColor: 0x9ec5c0 },
  { role: '古籍修复师', name: '马修', hat: 'tophat', cloakColor: 0x453224, accentColor: 0xc99c62 },
  { role: '船运代理', name: '伊琳娜', hat: 'widebrim', cloakColor: 0x202b3d, accentColor: 0xa6b9cc },
];

export const ACT_MODIFIERS = [
  {
    id: 'standard',
    act: 1,
    name: '常规听证',
    desc: '标准庭审程序：1 名真凶必撒谎，3 名无辜者必说真话。',
    apDelta: 0,
    hideOneInitial: false,
    scoreBonus: 0,
  },
  {
    id: 'blackout',
    act: 2,
    name: '雾夜封锁',
    desc: '开庭前卷宗受潮，1 份物证信封被额外加密，但胜诉赏金 +20。',
    apDelta: 0,
    hideOneInitial: false,
    scoreBonus: 20,
  },
  {
    id: 'tight_schedule',
    act: 3,
    name: '紧急开庭',
    desc: '审讯时间紧缩，本案初始行动点 -1（最低 2 点），胜诉赏金 +35。',
    apDelta: -1,
    hideOneInitial: false,
    scoreBonus: 35,
  },
  {
    id: 'hostile_court',
    act: 4,
    name: '高压陪审团',
    desc: '舆论紧绷，善用圣物与交叉质询找出逻辑破绽，胜诉赏金 +50。',
    apDelta: 0,
    hideOneInitial: false,
    scoreBonus: 50,
  },
  {
    id: 'grand_verdict',
    act: 5,
    name: '黑曜石终审',
    desc: '最高法庭终局裁决，错判将令威信重创，胜诉即完成本轮巡回！',
    apDelta: 0,
    hideOneInitial: false,
    scoreBonus: 80,
  },
];

export const RELIC_POOL = [
  {
    id: 'quill',
    name: '速记羽笔',
    tag: '行动',
    desc: '每场庭审的初始审讯行动点（AP）+1。',
  },
  {
    id: 'developer',
    name: '暗室显影液',
    tag: '物证',
    desc: '每场庭审开局时，自动免费拆封第 1 份客观物证。',
  },
  {
    id: 'pendulum',
    name: '黄铜测谎摆',
    tag: '洞察',
    desc: '每案开局自动标出 1 名嫌疑人的初始证词真伪（真/伪印记）。',
  },
  {
    id: 'magnifier',
    name: '微表情目镜',
    tag: '质询',
    desc: '交叉质询嫌疑人时，同时暴露其真实【行踪】与【携带物】。',
  },
  {
    id: 'iron_code',
    name: '铁面法典',
    tag: '速决',
    desc: '若在剩余行动点 ≥ 2 时提前宣判且抓获真凶，恢复 1 点公信力。',
  },
  {
    id: 'pocket_watch',
    name: '先知怀表',
    tag: '容错',
    desc: '本局首次误判真凶时不扣除公信力，改为当庭排除该嫌疑人并继续审理。',
  },
  {
    id: 'jury_letter',
    name: '陪审团密信',
    tag: '排除',
    desc: '每场庭审开始时，自动秘密排除 1 名无辜嫌疑人。',
  },
  {
    id: 'bounty_seal',
    name: '双倍悬赏印',
    tag: '赏金',
    desc: '每剩余 1 点行动点提前宣判答对时，速决赏金翻倍（+50/点）。',
  },
];

// Build a structured logical statement spoken by `speaker` that matches truthiness `shouldBeTrue`
// under the true world (culprit, realLocations, realItems).
function makeCandidateStatements(rng, speaker, culprit, locations, items, realLocations, realItems) {
  const shouldBeTrue = speaker !== culprit;
  const others = [0, 1, 2, 3].filter((i) => i !== speaker);
  const candidates = [];

  // 1. Accuse innocent: "X号是清白的" -> P(h) = (k !== h)
  for (const k of others) {
    const isTrueInWorld = k !== culprit;
    if (isTrueInWorld === shouldBeTrue) {
      candidates.push({
        kind: 'rel',
        speaker,
        text: `${k + 1}号是清白的，我可以作证。`,
        evalRel: (h) => k !== h,
        isFactClaim: false,
      });
    }
  }

  // 2. Accuse guilty: "真凶就是X号" -> P(h) = (k === h)
  for (const k of others) {
    const isTrueInWorld = k === culprit;
    if (isTrueInWorld === shouldBeTrue) {
      candidates.push({
        kind: 'rel',
        speaker,
        text: `不必多问了，真凶就是${k + 1}号。`,
        evalRel: (h) => k === h,
        isFactClaim: false,
      });
    }
  }

  // 3. Pair contains culprit: "真凶在 A号 和 B号 之中" -> P(h) = (h === a || h === b)
  for (let a = 0; a < 4; a++) {
    for (let b = a + 1; b < 4; b++) {
      if (a === speaker || b === speaker) continue;
      const isTrueInWorld = culprit === a || culprit === b;
      if (isTrueInWorld === shouldBeTrue) {
        candidates.push({
          kind: 'rel',
          speaker,
          text: `我敢肯定，真凶就在${a + 1}号和${b + 1}号之间。`,
          evalRel: (h) => h === a || h === b,
          isFactClaim: false,
        });
      }
    }
  }

  // 4. Pair both innocent: "A号 和 B号 都是无辜的" -> P(h) = (h !== a && h !== b)
  for (let a = 0; a < 4; a++) {
    for (let b = a + 1; b < 4; b++) {
      if (a === speaker || b === speaker) continue;
      const isTrueInWorld = culprit !== a && culprit !== b;
      if (isTrueInWorld === shouldBeTrue) {
        candidates.push({
          kind: 'rel',
          speaker,
          text: `${a + 1}号和${b + 1}号当时都在视线内，他们都是清白的。`,
          evalRel: (h) => h !== a && h !== b,
          isFactClaim: false,
        });
      }
    }
  }

  // 5. Adjacent seat claim
  const adjTrue = Math.abs(culprit - speaker) === 1;
  if (adjTrue === shouldBeTrue) {
    candidates.push({
      kind: 'rel',
      speaker,
      text: `真凶此刻就坐在与我相邻的席位上。`,
      evalRel: (h) => Math.abs(h - speaker) === 1,
      isFactClaim: false,
    });
  }
  const notAdjTrue = Math.abs(culprit - speaker) !== 1;
  if (notAdjTrue === shouldBeTrue) {
    candidates.push({
      kind: 'rel',
      speaker,
      text: `真凶并不坐在我身旁相邻的席位。`,
      evalRel: (h) => Math.abs(h - speaker) !== 1,
      isFactClaim: false,
    });
  }

  // 6. Seat parity claim
  for (const wantEven of [true, false]) {
    const isTrueInWorld = ((culprit + 1) % 2 === 0) === wantEven;
    if (isTrueInWorld === shouldBeTrue) {
      candidates.push({
        kind: 'rel',
        speaker,
        text: `直觉告诉我，真凶坐在${wantEven ? '偶数' : '奇数'}号席位（${wantEven ? '2号或4号' : '1号或3号'}）。`,
        evalRel: (h) => ((h + 1) % 2 === 0) === wantEven,
        isFactClaim: false,
      });
    }
  }

  // 7. Self location claim (Fact claim — verifiable once speaker's location is revealed!)
  const claimedLoc = shouldBeTrue
    ? realLocations[speaker]
    : pick(rng, locations.filter((l) => l !== realLocations[speaker]));
  candidates.push({
    kind: 'fact_loc',
    speaker,
    claimedValue: claimedLoc,
    text: `案发时我一直待在【${claimedLoc}】，绝未离开半步。`,
    isFactClaim: true,
  });

  // 8. Self item claim (Fact claim — verifiable once speaker's item is revealed!)
  const claimedItem = shouldBeTrue
    ? realItems[speaker]
    : pick(rng, items.filter((it) => it !== realItems[speaker]));
  candidates.push({
    kind: 'fact_item',
    speaker,
    claimedValue: claimedItem,
    text: `我今晚随身只带着【${claimedItem}】，你可以搜查。`,
    isFactClaim: true,
  });

  return shuffle(rng, candidates);
}

// Given a set of known testimonies, known forensic clues, and known revealed attributes,
// compute which culprit hypotheses h in [0,1,2,3] are mathematically consistent.
export function solveConsistentCulprits({
  statements,
  evidenceList,
  revealedLocations, // Map or object: idx -> loc string
  revealedItems,     // Map or object: idx -> item string
  realLocations,
  realItems,
  knownCleared = [],
}) {
  const valid = [];

  for (let h = 0; h < 4; h++) {
    if (knownCleared.includes(h)) continue;
    let ok = true;

    // 1. Check all visible statements
    for (const st of statements) {
      const speakerIsInnocent = st.speaker !== h;

      if (st.kind === 'rel') {
        const propVal = st.evalRel(h);
        if (propVal !== speakerIsInnocent) {
          ok = false;
          break;
        }
      } else if (st.kind === 'fact_loc') {
        if (revealedLocations[st.speaker] !== undefined) {
          const propVal = revealedLocations[st.speaker] === st.claimedValue;
          if (propVal !== speakerIsInnocent) {
            ok = false;
            break;
          }
        }
      } else if (st.kind === 'fact_item') {
        if (revealedItems[st.speaker] !== undefined) {
          const propVal = revealedItems[st.speaker] === st.claimedValue;
          if (propVal !== speakerIsInnocent) {
            ok = false;
            break;
          }
        } else {
          // Since items are unique across the 4 suspects, if ANOTHER suspect is revealed to hold claimedValue,
          // then st.speaker CANNOT hold claimedValue -> propVal is definitely FALSE!
          const otherHolder = Object.entries(revealedItems).find(
            ([idx, val]) => Number(idx) !== st.speaker && val === st.claimedValue
          );
          if (otherHolder) {
            const propVal = false;
            if (propVal !== speakerIsInnocent) {
              ok = false;
              break;
            }
          }
        }
      }
    }

    if (!ok) continue;

    // 2. Check all revealed forensic evidence (100% objective truth)
    for (const ev of evidenceList) {
      if (ev.type === 'culprit_item') {
        // Culprit MUST hold ev.value. If h's item is revealed and !== ev.value -> invalid.
        if (revealedItems[h] !== undefined && revealedItems[h] !== ev.value) {
          ok = false;
          break;
        }
        // If someone else k !== h is revealed to hold ev.value -> h cannot hold it!
        const holder = Object.entries(revealedItems).find(([, val]) => val === ev.value);
        if (holder && Number(holder[0]) !== h) {
          ok = false;
          break;
        }
      } else if (ev.type === 'culprit_loc') {
        if (revealedLocations[h] !== undefined && revealedLocations[h] !== ev.value) {
          ok = false;
          break;
        }
      } else if (ev.type === 'innocent_alibi') {
        if (h === ev.target) {
          ok = false;
          break;
        }
      }
    }

    if (ok) valid.push(h);
  }

  return valid;
}

export function generateCase(rng, actNumber) {
  const modifier = ACT_MODIFIERS[Math.min(actNumber - 1, ACT_MODIFIERS.length - 1)];
  const theme = pick(rng, CASE_THEMES);

  // Retry loop guarantees 100% mathematically unique, non-trivial puzzle
  for (let attempt = 0; attempt < 120; attempt++) {
    const archetypes = shuffle(rng, SUSPECT_ARCHETYPES).slice(0, 4);
    const culprit = Math.floor(rng() * 4);
    const realItems = shuffle(rng, theme.items);
    // Assign locations: 3 distinct + 1 shared or 4 distinct so location clues are meaningful
    const realLocations = shuffle(rng, theme.locations);

    const initialStatements = [];
    const crossStatements = [];

    for (let i = 0; i < 4; i++) {
      const cands = makeCandidateStatements(
        rng,
        i,
        culprit,
        theme.locations,
        theme.items,
        realLocations,
        realItems
      );
      const relCands = cands.filter((c) => !c.isFactClaim);
      const factCands = cands.filter((c) => c.isFactClaim);

      // Mix initial statements: roughly 2 relational + 2 factual (varies by attempt)
      const useFactInitial = (i % 2 === 1) ? factCands.length > 0 : rng() < 0.35;
      const initStmt = useFactInitial && factCands.length > 0
        ? factCands[0]
        : (relCands[0] || cands[0]);

      // Cross-exam statement should be different from initial
      const crossPool = cands.filter((c) => c.text !== initStmt.text);
      const crossStmt = crossPool.find((c) => c.isFactClaim !== initStmt.isFactClaim) || crossPool[0];

      initialStatements.push(initStmt);
      crossStatements.push(crossStmt);
    }

    // Build 3 Objective Forensic Clues (100% True)
    const innocents = shuffle(rng, [0, 1, 2, 3].filter((i) => i !== culprit));
    const evPool = [
      {
        id: 'ev_culprit_item',
        label: '物证封袋 A · 痕检报告',
        type: 'culprit_item',
        value: realItems[culprit],
        text: `痕检科确认：案发现场遗留了【${realItems[culprit]}】的微痕，真凶必然携带此物。`,
      },
      {
        id: 'ev_culprit_loc',
        label: '物证封袋 B · 动线勘查',
        type: 'culprit_loc',
        value: realLocations[culprit],
        text: `现场勘查确认：案发瞬间，真凶一定身处【${realLocations[culprit]}】。`,
      },
      {
        id: 'ev_alibi',
        label: '物证封袋 C · 不在场证明',
        type: 'innocent_alibi',
        target: innocents[0],
        text: `铁证核验：多名独立目击者证实，${innocents[0] + 1}号在案发瞬间拥有绝对不在场证明（必清白）。`,
      },
      {
        id: 'ev_loc_check',
        label: '物证封袋 D · 门禁记录',
        type: 'reveal_loc',
        target: culprit,
        value: realLocations[culprit],
        text: `门禁与值班登记证实：${culprit + 1}号在案发时段实际位于【${realLocations[culprit]}】。`,
      },
      {
        id: 'ev_item_check',
        label: '物证封袋 E · 搜身清单',
        type: 'reveal_item',
        target: culprit,
        value: realItems[culprit],
        text: `入庭搜身登记证实：${culprit + 1}号随身携带着【${realItems[culprit]}】。`,
      },
    ];

    // Pick 3 distinct evidence envelopes that complement the statements
    const chosenEvidence = shuffle(rng, evPool).slice(0, 3).map((ev, idx) => ({
      ...ev,
      envelopeLabel: ['卷宗封袋 I', '卷宗封袋 II', '卷宗封袋 III'][idx],
      revealed: false,
    }));

    // Verify Non-Triviality on Turn 0 (only initial statements, no revealed facts)
    const initValid = solveConsistentCulprits({
      statements: initialStatements,
      evidenceList: [],
      revealedLocations: {},
      revealedItems: {},
      realLocations,
      realItems,
    });

    // Must still include the true culprit and have at least 2 candidates initially (unless rare)
    if (!initValid.includes(culprit) || initValid.length < 2) {
      continue;
    }

    // Verify Full Solvability (if player unlocks all cross-exams + all evidence)
    const allLocs = { 0: realLocations[0], 1: realLocations[1], 2: realLocations[2], 3: realLocations[3] };
    const allItems = { 0: realItems[0], 1: realItems[1], 2: realItems[2], 3: realItems[3] };
    const fullValid = solveConsistentCulprits({
      statements: [...initialStatements, ...crossStatements],
      evidenceList: chosenEvidence,
      revealedLocations: allLocs,
      revealedItems: allItems,
      realLocations,
      realItems,
    });

    if (fullValid.length !== 1 || fullValid[0] !== culprit) {
      continue;
    }

    // Build suspects array
    const suspects = archetypes.map((arch, idx) => ({
      index: idx,
      seatLabel: `${idx + 1}号`,
      roman: ['I', 'II', 'III', 'IV'][idx],
      role: arch.role,
      name: arch.name,
      hat: arch.hat,
      cloakColor: arch.cloakColor,
      accentColor: arch.accentColor,
      realLocation: realLocations[idx],
      realItem: realItems[idx],
      initialStatement: initialStatements[idx],
      crossStatement: crossStatements[idx],
      crossExamined: false,
      locationRevealed: false,
      itemRevealed: false,
      truthBadge: null, // set by Pendulum relic: 'truth' | 'lie' | null
      playerMark: 'none', // 'none' | 'cleared' | 'suspect'
      forcedCleared: false, // set by Jury Letter or Pocket Watch
    }));

    return {
      actNumber,
      modifier,
      title: theme.title,
      crime: theme.crime,
      culprit,
      suspects,
      evidence: chosenEvidence,
      initialCandidateCount: initValid.length,
    };
  }

  // Fallback (mathematically unreachable under 120 retries, but safe)
  throw new Error('Failed to generate unique deduction case');
}

export function buildProofSummary(caseData) {
  const c = caseData.suspects[caseData.culprit];
  const lines = [];
  lines.push(`真凶身份：${c.seatLabel} · ${c.role}「${c.name}」（真实行踪：${c.realLocation} ｜ 携带物：${c.realItem}）。`);
  lines.push(`核心谎言：${c.seatLabel}的初始证词「${c.initialStatement.text}」为假；追问证词「${c.crossStatement.text}」亦为假。`);

  // Highlight one innocent's corroboration
  const helper = caseData.suspects.find((s) => s.index !== caseData.culprit && s.initialStatement.kind === 'rel');
  if (helper) {
    lines.push(`旁证印证：无辜者 ${helper.seatLabel}（${helper.role}）的证词「${helper.initialStatement.text}」为真，直接收束了嫌疑范围。`);
  }

  const keyEv = caseData.evidence.find((e) => e.type === 'culprit_item' || e.type === 'culprit_loc');
  if (keyEv) {
    lines.push(`客观物证：${keyEv.text}`);
  }
  return lines;
}
