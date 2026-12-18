/**
 * 记忆台 · 考研错题间隔复测 (纯静态只读网页版)
 * 直接读取同目录 ./study_srs_cards.json，并在浏览器内存 / localStorage 中模拟交互打标与暂存记录
 */

(function () {
  'use strict';

  const SRS_REDLINE_SECONDS = 25 * 60;
  const SUBJECT_STORAGE_KEY = 'memory_active_subject';
  const STATIC_OVERLAY_STORAGE_KEY = 'memory_static_srs_overlay_v1';
  const EXPECTED_CLIENT_VERSION = '2026-12-18c';

  const StaticSrsEngine = (function () {
    const DAILY_REVIEW_CAP = 12;
    const STATUS_ORDER = { R: 0, H: 1, I: 2 };
    const FREQ_ORDER = { 高频: 0, 中频: 1, 低频: 2 };
    const ROI_TIER_ORDER = { A: 0, B: 1, C: 2 };
    const MAIN_POOL_FREQ_EXCEPTIONS = new Set(['408-2010-Q42', 'M1-2020-Q08']);
    const RATING_RULES = {
      R: { status: 'R', resetStreak: true, baseStep: 3 },
      H: { status: 'H', resetStreak: true, baseStep: 8 },
      I: { status: 'I', resetStreak: false, baseStep: 15 },
      M: { status: 'mastered', resetStreak: false, baseStep: 0 }
    };
    const VALID_RATINGS = new Set([...Object.keys(RATING_RULES), 'ACTIVATE']);
    const SPEED_BRUSH_SUBJECT = '408-真题速刷';
    const MATH_SPEED_BRUSH_SUBJECT = '数学一-真题速刷';
    const MIXED_SPEED_SUBJECT = '双科速刷混排';
    const BLIND_TEST_SUBJECT = '2026新卷选填盲测';
    const SPEED_TRICK_SUBJECT = '秒杀排除';
    const SUBJECT_ORDER = ['数学一', MATH_SPEED_BRUSH_SUBJECT, '408', SPEED_BRUSH_SUBJECT, BLIND_TEST_SUBJECT, SPEED_TRICK_SUBJECT, '英语一', '政治', '政治-知识卡片', '政治-还原框架', '政治-肖四速刷', '政治-肖四大题'];
    const SPEED_TIER_KEYS = ['act_obj', 'act_frq', 'hold_obj', 'hold_frq'];

    let storePromise = null;
    let storeCache = null;

    function getLocalDateStr(date = new Date()) {
      const y = date.getFullYear();
      const m = String(date.getMonth() + 1).padStart(2, '0');
      const d = String(date.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }

    function isSkippableLowFreq(card) {
      return card?.frequency === '低频' && !MAIN_POOL_FREQ_EXCEPTIONS.has(card?.id);
    }

    function inferCardSubject(card) {
      if (card && typeof card.subject === 'string' && card.subject.trim()) {
        return card.subject.trim();
      }
      const source = String(card?.source || '');
      const id = String(card?.id || '');
      if (/408/.test(source) || /^408[-_]/i.test(id)) return '408';
      if (/政治/.test(source)) return '政治';
      if (/英语/.test(source)) return '英语一';
      return '数学一';
    }

    function getDeckPolicy(card) {
      const subject = inferCardSubject(card);
      const mode = String(card?.mode || '').trim();
      const isTruthSpeed = subject.endsWith('-真题速刷');
      const isPolSpeed = subject === '政治-肖四速刷' || subject === '政治-肖四大题';
      const isBlindTest = subject === BLIND_TEST_SUBJECT;
      const isSpeedTrick = subject === SPEED_TRICK_SUBJECT;
      const isSpeed = isTruthSpeed || isPolSpeed || isBlindTest || isSpeedTrick;
      return {
        subject,
        isTruthSpeed,
        isSpeed,
        unbrushedFirst: isSpeed || mode === '真题速刷' || mode === '真题大题',
        sinkIndependent: isSpeed,
        holdPendingWriteback: isSpeed,
        clearTodayOnAnyRating: isSpeed
      };
    }

    function isSpeedBrushCard(card) {
      return getDeckPolicy(card).isTruthSpeed;
    }

    function inferCardQuestionKind(card) {
      if (card?.questionType === 'frq') return 'frq';
      if (card?.questionType === 'obj') return 'obj';
      const mode = String(card?.mode || '');
      if (mode.includes('大题')) return 'frq';
      const src = String(card?.source || '');
      if (/(解答题|证明题|综合大题|大题)/.test(src)) return 'frq';
      const m408 = String(card?.id || '').match(/^408-\d{4}-Q(\d{2})$/);
      if (m408 && Number(m408[1]) >= 41) return 'frq';
      return 'obj';
    }

    function inferCardSpeedStage(card) {
      if (card?.pendingWriteback === true) return 'pending_wb';
      const ans = String(card?.answer || '');
      if (card?.writebackVerdict || ans.includes('【针对你本次口述的直击纠偏') || ans.includes('【上轮卡点直答】')) {
        return 'written_back';
      }
      const hasHist = Array.isArray(card?.history) && card.history.length > 0;
      if (!hasHist && !(Number(card?.readyAt) > 0)) return 'unbrushed';
      return 'reviewed_other';
    }

    function matchesCardMode(card, mode = 'all') {
      if (!mode || mode === 'all') return true;
      const m = String(card?.mode || '整题复测');
      if (mode === 'entry') return m.includes('入口') || m === 'entry';
      if (mode === 'full') return !m.includes('入口') && m !== 'entry';
      if (mode === 'm1_2026') return m === '2026数一选填';
      if (mode === '408_2026') return m === '2026-408选择';
      return true;
    }

    function serializeCard(card) {
      return {
        ...card,
        subject: inferCardSubject(card),
        questionType: inferCardQuestionKind(card),
        speedStage: inferCardSpeedStage(card)
      };
    }

    function normalizeSubjectFilter(subject) {
      if (!subject || typeof subject !== 'string') return '';
      const trimmed = subject.trim();
      return !trimmed || trimmed === 'all' || trimmed === '全部' ? '' : trimmed;
    }

    function matchesSubject(card, subjectFilter) {
      if (!subjectFilter) return true;
      if (subjectFilter === MIXED_SPEED_SUBJECT) return isSpeedBrushCard(card);
      if (subjectFilter === SPEED_TRICK_SUBJECT) return Boolean(card?.speedTrick);
      return inferCardSubject(card) === subjectFilter;
    }

    function resolveLastMixedSubject(cards) {
      let bestSeq = -1;
      let bestTs = '';
      let bestSubject = '';
      for (const card of cards || []) {
        if (!isSpeedBrushCard(card) || !Array.isArray(card.history) || !card.history.length) continue;
        const lastEntry = card.history[card.history.length - 1];
        const seq = Number.isFinite(Number(lastEntry?.seq)) ? Number(lastEntry.seq) : -1;
        const ts = String(lastEntry?.timestamp || '');
        const isNewer = seq >= 0 && bestSeq >= 0
          ? seq > bestSeq || (seq === bestSeq && ts > bestTs)
          : ts > bestTs || (ts === bestTs && seq > bestSeq);
        if (isNewer) {
          bestSeq = seq;
          bestTs = ts;
          bestSubject = inferCardSubject(card);
        }
      }
      return bestSubject;
    }

    function zipAlternating(mathCards, otherCards, preferFirstSubject = MATH_SPEED_BRUSH_SUBJECT) {
      const c408First = preferFirstSubject === SPEED_BRUSH_SUBJECT;
      const firstList = c408First ? otherCards : mathCards;
      const secondList = c408First ? mathCards : otherCards;
      const merged = [];
      const maxLen = Math.max(firstList.length, secondList.length);
      for (let i = 0; i < maxLen; i++) {
        if (i < firstList.length) merged.push(firstList[i]);
        if (i < secondList.length) merged.push(secondList[i]);
      }
      return merged;
    }

    function getSpeedTierIndex(card) {
      const holdOffset = card?.pendingWriteback === true ? 2 : 0;
      const kindOffset = inferCardQuestionKind(card) === 'frq' ? 1 : 0;
      return holdOffset + kindOffset;
    }

    function interleaveBySubject(cards, preferFirstSubject = MATH_SPEED_BRUSH_SUBJECT) {
      const buckets = SPEED_TIER_KEYS.map(() => ({ math: [], other: [] }));
      for (const card of cards) {
        const tier = buckets[getSpeedTierIndex(card)];
        if (inferCardSubject(card) === MATH_SPEED_BRUSH_SUBJECT) {
          tier.math.push(card);
        } else {
          tier.other.push(card);
        }
      }
      const merged = [];
      let nextPrefer = preferFirstSubject;
      for (const bucket of buckets) {
        const chunk = zipAlternating(bucket.math, bucket.other, nextPrefer);
        if (chunk.length > 0) {
          merged.push(...chunk);
          const tailSubject = inferCardSubject(chunk[chunk.length - 1]);
          nextPrefer = tailSubject === MATH_SPEED_BRUSH_SUBJECT ? SPEED_BRUSH_SUBJECT : MATH_SPEED_BRUSH_SUBJECT;
        }
      }
      return merged;
    }

    function archiveActiveNote(card, at = getLocalDateStr()) {
      if (!card || typeof card.note !== 'string' || !card.note.trim()) return false;
      if (!Array.isArray(card.resolvedNotes)) card.resolvedNotes = [];
      card.resolvedNotes.push({
        at: card.writebackAt || at,
        ...(card.writebackVerdict ? { verdict: card.writebackVerdict } : {}),
        note: card.note.trim()
      });
      delete card.note;
      delete card.noteUpdatedAt;
      return true;
    }

    function computeSrsStats(cards, today = getLocalDateStr(), subjectFilter = '', cursor = 0, lastMixedSubject = resolveLastMixedSubject(cards)) {
      const normalizedFilter = normalizeSubjectFilter(subjectFilter);
      let reviewedTodayCount = 0;
      let todayElapsedSeconds = 0;
      let masteredCount = 0;
      let activeCount = 0;
      let todayClearedActiveCount = 0;
      let filteredTotal = 0;
      let pendingWritebackCount = 0;

      const subjectMap = new Map();
      for (const name of SUBJECT_ORDER) {
        subjectMap.set(name, { name, totalCount: 0, dueCount: 0, masteredCount: 0 });
      }
      const mixedSpeed = { name: MIXED_SPEED_SUBJECT, totalCount: 0, dueCount: 0, masteredCount: 0 };

      for (const card of cards) {
        const subj = inferCardSubject(card);
        if (!subjectMap.has(subj)) {
          subjectMap.set(subj, { name: subj, totalCount: 0, dueCount: 0, masteredCount: 0 });
        }
        const bucket = subjectMap.get(subj);
        bucket.totalCount++;
        if (card.status === 'mastered') {
          bucket.masteredCount++;
        } else {
          bucket.dueCount++;
        }

        if (card.speedTrick === true) {
          const trickBucket = subjectMap.get(SPEED_TRICK_SUBJECT);
          trickBucket.totalCount++;
          if (card.speedTrickCleared === true) {
            trickBucket.masteredCount++;
          } else {
            trickBucket.dueCount++;
          }
        }

        if (isSpeedBrushCard(card)) {
          mixedSpeed.totalCount++;
          if (card.status === 'mastered') {
            mixedSpeed.masteredCount++;
          } else {
            mixedSpeed.dueCount++;
          }
        }

        const policy = getDeckPolicy(card);
        const history = Array.isArray(card.history) ? card.history : [];
        const latestTodayItem = history.length > 0 ? history[history.length - 1] : null;
        const clearedToday = card.status !== 'mastered' && (
          (latestTodayItem?.date === today && latestTodayItem?.rating === 'I') ||
          (policy.clearTodayOnAnyRating && (card.pendingWriteback === true || latestTodayItem?.date === today))
        );

        if (matchesSubject(card, normalizedFilter)) {
          filteredTotal++;
          if (card.pendingWriteback === true) {
            pendingWritebackCount++;
          }
          const isDoneInFilter = normalizedFilter === SPEED_TRICK_SUBJECT
            ? card.speedTrickCleared === true
            : card.status === 'mastered';
          if (isDoneInFilter) {
            masteredCount++;
          } else {
            activeCount++;
            if (clearedToday) todayClearedActiveCount++;
          }
          for (const item of history) {
            if (item.date === today) {
              reviewedTodayCount++;
              todayElapsedSeconds += Number(item.elapsedSeconds) || 0;
            }
          }
        }
      }

      const subjects = Array.from(subjectMap.values()).filter(
        item => item.totalCount > 0 || item.name === '数学一' || item.name === '408' || item.name === SPEED_BRUSH_SUBJECT
      );
      const allDueCount = subjects.reduce((sum, item) => sum + item.dueCount, 0);
      const todayRemainingCount = Math.max(0, activeCount - todayClearedActiveCount);

      return {
        engineVersion: EXPECTED_CLIENT_VERSION,
        today,
        cursor,
        lastMixedSubject,
        activeSubject: normalizedFilter || 'all',
        allTotalCards: cards.length,
        allDueCount,
        totalCards: filteredTotal,
        dueCount: activeCount,
        todayRemainingCount,
        masteredCount,
        pendingWritebackCount,
        reviewedTodayCount,
        todayElapsedSeconds,
        dailyCap: DAILY_REVIEW_CAP,
        subjects,
        mixedSpeed
      };
    }

    function compareQueueCards(a, b, cursor = 0) {
      const polA = getDeckPolicy(a);
      const polB = getDeckPolicy(b);
      if (polA.holdPendingWriteback && polB.holdPendingWriteback) {
        const tierDiff = getSpeedTierIndex(a) - getSpeedTierIndex(b);
        if (tierDiff !== 0) return tierDiff;
      }

      const rawA = Number.isFinite(Number(a.readyAt)) ? Number(a.readyAt) : 0;
      const rawB = Number.isFinite(Number(b.readyAt)) ? Number(b.readyAt) : 0;
      const phaseA = polA.unbrushedFirst && rawA > 0 ? 1 : 0;
      const phaseB = polB.unbrushedFirst && rawB > 0 ? 1 : 0;
      if (phaseA !== phaseB) return phaseA - phaseB;

      if (
        polA.isTruthSpeed &&
        polB.isTruthSpeed &&
        inferCardQuestionKind(a) === 'frq' &&
        inferCardQuestionKind(b) === 'frq'
      ) {
        const roiA = ROI_TIER_ORDER[a.roiTier] ?? 1;
        const roiB = ROI_TIER_ORDER[b.roiTier] ?? 1;
        if (roiA !== roiB) return roiA - roiB;
      }

      if (polA.isTruthSpeed && polB.isTruthSpeed) {
        const lowA = isSkippableLowFreq(a) ? 1 : 0;
        const lowB = isSkippableLowFreq(b) ? 1 : 0;
        if (lowA !== lowB) return lowA - lowB;
      }

      if (polA.sinkIndependent && polB.sinkIndependent) {
        const sinkA = a.status === 'I' ? 1 : 0;
        const sinkB = b.status === 'I' ? 1 : 0;
        if (sinkA !== sinkB) return sinkA - sinkB;
      }

      const effA = rawA > cursor ? rawA : cursor;
      const effB = rawB > cursor ? rawB : cursor;
      if (effA !== effB) return effA - effB;

      if (polA.isTruthSpeed && polB.isTruthSpeed) {
        const freqA = FREQ_ORDER[a.frequency] ?? 1;
        const freqB = FREQ_ORDER[b.frequency] ?? 1;
        if (freqA !== freqB) return freqA - freqB;
      }

      const orderA = STATUS_ORDER[a.status] ?? 9;
      const orderB = STATUS_ORDER[b.status] ?? 9;
      if (orderA !== orderB) return orderA - orderB;

      const schedA = rawA > 0 ? rawA : Number.MAX_SAFE_INTEGER;
      const schedB = rawB > 0 ? rawB : Number.MAX_SAFE_INTEGER;
      if (schedA !== schedB) return schedA - schedB;

      const batchA = Number.isFinite(Number(a.batchOrder)) ? Number(a.batchOrder) : Number.MAX_SAFE_INTEGER;
      const batchB = Number.isFinite(Number(b.batchOrder)) ? Number(b.batchOrder) : Number.MAX_SAFE_INTEGER;
      if (batchA !== batchB) return batchA - batchB;

      return String(a.id).localeCompare(String(b.id), undefined, { numeric: true });
    }

    function readOverlay() {
      try {
        const raw = localStorage.getItem(STATIC_OVERLAY_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : null;
      } catch (_) {
        return null;
      }
    }

    function saveOverlay(store) {
      try {
        const cardPatches = {};
        for (const c of store.cards || []) {
          if (c.__dirty) {
            cardPatches[c.id] = {
              status: c.status,
              streak: c.streak,
              readyAt: c.readyAt,
              intervalDays: c.intervalDays,
              speedTrickCleared: c.speedTrickCleared,
              speedTrickReadyAt: c.speedTrickReadyAt,
              pendingWriteback: c.pendingWriteback,
              note: c.note,
              noteUpdatedAt: c.noteUpdatedAt,
              resolvedNotes: c.resolvedNotes,
              history: c.history
            };
          }
        }
        localStorage.setItem(STATIC_OVERLAY_STORAGE_KEY, JSON.stringify({
          cursor: store.cursor || 0,
          cardPatches
        }));
      } catch (_) {}
    }

    function applyOverlay(store) {
      const overlay = readOverlay();
      if (!overlay) return store;
      if (Number.isFinite(Number(overlay.cursor)) && Number(overlay.cursor) > (Number(store.cursor) || 0)) {
        store.cursor = Number(overlay.cursor);
      }
      const patches = overlay.cardPatches || {};
      for (const card of store.cards || []) {
        const p = patches[card.id];
        if (!p) continue;
        card.__dirty = true;
        if (p.status !== undefined) card.status = p.status;
        if (p.streak !== undefined) card.streak = p.streak;
        if (p.readyAt !== undefined) card.readyAt = p.readyAt;
        if (p.intervalDays !== undefined) card.intervalDays = p.intervalDays;
        if (p.speedTrickCleared !== undefined) card.speedTrickCleared = p.speedTrickCleared;
        if (p.speedTrickReadyAt !== undefined) card.speedTrickReadyAt = p.speedTrickReadyAt;
        if (p.pendingWriteback !== undefined) card.pendingWriteback = p.pendingWriteback;
        if (p.note !== undefined) card.note = p.note; else delete card.note;
        if (p.noteUpdatedAt !== undefined) card.noteUpdatedAt = p.noteUpdatedAt; else delete card.noteUpdatedAt;
        if (p.resolvedNotes !== undefined) card.resolvedNotes = p.resolvedNotes;
        if (Array.isArray(p.history)) card.history = p.history;
      }
      return store;
    }

    async function loadStore() {
      if (storeCache) return storeCache;
      if (!storePromise) {
        storePromise = fetch('./study_srs_cards.json?v=20261218c')
          .then(res => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.json();
          })
          .then(data => {
            const normalized = {
              version: data?.version || 1,
              cursor: Number(data?.cursor) || 0,
              cards: Array.isArray(data?.cards) ? data.cards : []
            };
            storeCache = applyOverlay(normalized);
            return storeCache;
          });
      }
      return storePromise;
    }

    async function getDue(options = {}) {
      const store = await loadStore();
      const today = getLocalDateStr(new Date());
      const normalizedFilter = normalizeSubjectFilter(options.subject || '');
      const cursor = Number(store.cursor) || 0;
      const kindFilter = options.kind && options.kind !== 'all' ? String(options.kind) : 'all';
      const freqFilter = options.freq && options.freq !== 'all' ? String(options.freq) : 'all';
      const stageFilter = options.stage && options.stage !== 'all' ? String(options.stage) : 'all';
      const modeFilter = options.mode && options.mode !== 'all' ? String(options.mode) : 'all';

      const modeScoped = store.cards
        .filter(card => {
          const isPendingInView = normalizedFilter === SPEED_TRICK_SUBJECT
            ? card.speedTrickCleared !== true
            : card.status !== 'mastered';
          return isPendingInView && matchesSubject(card, normalizedFilter) && matchesCardMode(card, modeFilter);
        })
        .map(serializeCard);

      const kindScoped = kindFilter === 'all'
        ? modeScoped
        : modeScoped.filter(card => card.questionType === kindFilter);

      const freqScoped = freqFilter === 'main'
        ? kindScoped.filter(card => !isSkippableLowFreq(card))
        : freqFilter === 'low'
          ? kindScoped.filter(card => isSkippableLowFreq(card))
          : kindScoped;

      const stageScoped = stageFilter === 'all'
        ? freqScoped
        : freqScoped.filter(card => card.speedStage === stageFilter);

      const facets = {
        modeTotal: modeScoped.length,
        obj: modeScoped.filter(card => card.questionType === 'obj').length,
        frq: modeScoped.filter(card => card.questionType === 'frq').length,
        kindTotal: kindScoped.length,
        mainCount: kindScoped.filter(card => !isSkippableLowFreq(card)).length,
        lowCount: kindScoped.filter(card => isSkippableLowFreq(card)).length,
        freqTotal: freqScoped.length,
        unbrushed: freqScoped.filter(card => card.speedStage === 'unbrushed').length,
        written_back: freqScoped.filter(card => card.speedStage === 'written_back').length,
        pending_wb: freqScoped.filter(card => card.speedStage === 'pending_wb').length
      };

      const sortedDueCards = normalizedFilter === SPEED_TRICK_SUBJECT
        ? stageScoped.sort((a, b) => {
          const rA = Number(a.speedTrickReadyAt) || 0;
          const rB = Number(b.speedTrickReadyAt) || 0;
          const eA = rA > cursor ? rA : cursor;
          const eB = rB > cursor ? rB : cursor;
          if (eA !== eB) return eA - eB;
          return (Number(a.speedTrickOrder) || 999) - (Number(b.speedTrickOrder) || 999);
        })
        : stageScoped.sort((a, b) => compareQueueCards(a, b, cursor));

      const lastMixedSubject = resolveLastMixedSubject(store.cards);
      const preferFirstSubject = lastMixedSubject === MATH_SPEED_BRUSH_SUBJECT
        ? SPEED_BRUSH_SUBJECT
        : MATH_SPEED_BRUSH_SUBJECT;

      const dueCards = normalizedFilter === MIXED_SPEED_SUBJECT
        ? interleaveBySubject(sortedDueCards, preferFirstSubject)
        : sortedDueCards;

      const stats = computeSrsStats(store.cards, today, normalizedFilter, cursor, lastMixedSubject);
      stats.facets = facets;

      return { code: 200, data: { today, dueCards, stats } };
    }

    async function getAll(options = {}) {
      const store = await loadStore();
      const today = getLocalDateStr(new Date());
      const normalizedFilter = normalizeSubjectFilter(options.subject || '');
      const cursor = Number(store.cursor) || 0;

      const cards = store.cards
        .filter(card => matchesSubject(card, normalizedFilter))
        .map(serializeCard)
        .sort((a, b) => {
          const mA = a.status === 'mastered' ? 1 : 0;
          const mB = b.status === 'mastered' ? 1 : 0;
          if (mA !== mB) return mA - mB;
          return compareQueueCards(a, b, cursor);
        });

      return {
        code: 200,
        data: {
          today,
          cards,
          stats: computeSrsStats(store.cards, today, normalizedFilter, cursor, resolveLastMixedSubject(store.cards))
        }
      };
    }

    async function review({ id, rating, elapsedSeconds = 0, subject = '', pendingWriteback }) {
      const store = await loadStore();
      const now = new Date();
      const today = getLocalDateStr(now);
      const card = store.cards.find(c => c.id === id);
      if (!card) throw new Error(`Card not found: ${id}`);
      if (!VALID_RATINGS.has(rating)) throw new Error('Invalid rating');

      const seconds = Math.max(0, Number(elapsedSeconds) || 0);
      const currentCursor = (Number(store.cursor) || 0) + 1;
      store.cursor = currentCursor;
      card.__dirty = true;

      if (normalizeSubjectFilter(subject) === SPEED_TRICK_SUBJECT) {
        if (rating === 'ACTIVATE' || rating === 'R' || rating === 'H') {
          card.speedTrickCleared = false;
          card.speedTrickReadyAt = rating === 'ACTIVATE'
            ? currentCursor
            : currentCursor + RATING_RULES[rating].baseStep;
        } else {
          card.speedTrickCleared = true;
        }
        if (rating !== 'ACTIVATE') {
          if (!Array.isArray(card.history)) card.history = [];
          card.history.push({
            date: today,
            timestamp: now.toISOString(),
            rating,
            elapsedSeconds: Math.round(seconds),
            seq: currentCursor
          });
        }
      } else if (rating === 'ACTIVATE') {
        card.status = 'H';
        card.streak = 0;
        card.readyAt = currentCursor;
      } else {
        const rule = RATING_RULES[rating];
        const nextStreak = rule.resetStreak ? 0 : (Number(card.streak) || 0) + 1;
        card.status = rule.status;
        card.streak = nextStreak;
        if (rating === 'I') {
          if (nextStreak >= 2) {
            card.status = 'mastered';
            card.readyAt = Number.MAX_SAFE_INTEGER;
          } else {
            card.readyAt = currentCursor + rule.baseStep;
            card.intervalDays = rule.baseStep;
          }
        } else if (rating === 'M') {
          card.readyAt = Number.MAX_SAFE_INTEGER;
        } else {
          card.readyAt = currentCursor + rule.baseStep;
          card.intervalDays = rule.baseStep;
        }

        if (!Array.isArray(card.history)) card.history = [];
        card.history.push({
          date: today,
          timestamp: now.toISOString(),
          rating,
          elapsedSeconds: Math.round(seconds),
          seq: currentCursor
        });
      }

      const hasActiveNote = typeof card.note === 'string' && card.note.trim().length > 0;
      if (typeof pendingWriteback === 'boolean') {
        card.pendingWriteback = pendingWriteback;
      } else if (hasActiveNote) {
        card.pendingWriteback = true;
      } else if (rating === 'M') {
        card.pendingWriteback = false;
      }

      if (rating === 'M' && card.pendingWriteback !== true) {
        archiveActiveNote(card, today);
      }

      saveOverlay(store);
      return {
        code: 200,
        data: {
          card: serializeCard(card),
          stats: computeSrsStats(store.cards, today, subject, currentCursor, resolveLastMixedSubject(store.cards))
        }
      };
    }

    async function note({ id, note = '', subject = '', pendingWriteback }) {
      const store = await loadStore();
      const now = new Date();
      const today = getLocalDateStr(now);
      const card = store.cards.find(c => c.id === id);
      if (!card) throw new Error(`Card not found: ${id}`);

      card.__dirty = true;
      const trimmed = String(note || '').trim();
      if (trimmed) {
        card.note = trimmed;
        card.noteUpdatedAt = now.toISOString();
        card.pendingWriteback = typeof pendingWriteback === 'boolean' ? pendingWriteback : true;
      } else {
        delete card.note;
        delete card.noteUpdatedAt;
        card.pendingWriteback = typeof pendingWriteback === 'boolean' ? pendingWriteback : false;
      }

      saveOverlay(store);
      return {
        code: 200,
        data: {
          card: serializeCard(card),
          stats: computeSrsStats(store.cards, today, subject, Number(store.cursor) || 0, resolveLastMixedSubject(store.cards))
        }
      };
    }

    return { getDue, getAll, review, note };
  })();

  const ARCHIVED_HIDDEN_SUBJECTS = new Set(['all', '2026新卷选填盲测', '数学一', '408']);
  const POLITICS_LEGACY_REDIRECTS = new Set(['政治-知识卡片', '政治-还原框架']);

  function loadSavedSubject() {
    try {
      const saved = localStorage.getItem(SUBJECT_STORAGE_KEY);
      if (!saved || ARCHIVED_HIDDEN_SUBJECTS.has(saved)) return '双科速刷混排';
      if (POLITICS_LEGACY_REDIRECTS.has(saved)) return '政治-肖四速刷';
      return saved;
    } catch (_) {
      return '双科速刷混排';
    }
  }

  function saveSubject(subj) {
    try {
      localStorage.setItem(SUBJECT_STORAGE_KEY, subj || '双科速刷混排');
    } catch (_) {}
  }

  const state = {
    viewMode: 'due',
    activeSubject: loadSavedSubject(),
    activeMode: 'all',
    speedStageFilter: 'all',
    speedTypeFilter: 'all',
    speedFreqFilter: 'main',
    allStatusFilter: 'all',
    dueCards: [],
    allCards: [],
    allLoaded: false,
    allIndex: 0,
    allFlipped: false,
    stats: null,
    flipped: false,
    noteSaving: false,
    inlineNoteCardId: null,
    inlineNoteDraft: '',
    sessionSkippedOrder: {},
    sessionSkipSeq: 0,
    mobileFiltersCollapsed: false,
    mobileNoteExpanded: false,
    mobileNoteDismissed: false,
    cardStartedAt: 0,
    cardElapsedSeconds: 0,
    timerId: null,
    submitting: false
  };

  const container = document.getElementById('memory-srs-container');
  const toastContainer = document.getElementById('memory-toast-container');

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDuration(totalSeconds) {
    const sec = Math.max(0, Math.floor(totalSeconds || 0));
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  let toastTimer = null;
  function showToast(message, type = 'info') {
    if (!toastContainer) return;
    clearTimeout(toastTimer);
    const toast = document.createElement('div');
    toast.className = `memory-toast toast-${type}`;
    toast.textContent = message;
    toastContainer.innerHTML = '';
    toastContainer.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));
    toastTimer = setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 250);
    }, 2400);
  }

  function renderMath(text) {
    if (!text) return '';
    const tokens = [];
    const saveToken = (html) => {
      const key = `@@SRS_MATH_${tokens.length}@@`;
      tokens.push(html);
      return key;
    };

    let processed = String(text).replace(/\r\n/g, '\n');

    processed = processed.replace(/```[\w-]*\n([\s\S]*?)```/g, (_, code) => {
      return saveToken(`<pre class="srs-code-block"><code>${escapeHtml(code.replace(/\n$/, ''))}</code></pre>`);
    });

    processed = processed.replace(/`([^`\n]+)`/g, (_, code) => {
      return saveToken(`<code class="srs-inline-code">${escapeHtml(code)}</code>`);
    });

    processed = processed.replace(/!\[([^\]\n]*)\]\(([^)\n]+)\)/g, (fullMatch, alt, rawSrc) => {
      const src = String(rawSrc || '').trim();
      if (!src.startsWith('/memory/assets/') || src.includes('..') || /[\s"'<>\\]/.test(src)) {
        return fullMatch;
      }
      return saveToken(
        `<div class="srs-img-wrap"><img class="srs-card-img" src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="lazy"></div>`
      );
    });

    processed = processed.replace(/\$\$([\s\S]*?)\$\$/g, (_, formula) => {
      if (window.katex) {
        try {
          return saveToken(
            `<div class="srs-math-block">${window.katex.renderToString(formula.trim(), { displayMode: true, throwOnError: false })}</div>`
          );
        } catch (_) {}
      }
      return saveToken(`<pre class="srs-math-fallback">${escapeHtml(formula.trim())}</pre>`);
    });

    processed = processed.replace(/(?<!\\|\$)\$(?!\$)(.+?)(?<!\\|\$)\$/g, (_, formula) => {
      if (window.katex) {
        try {
          return saveToken(
            window.katex.renderToString(formula.trim(), { displayMode: false, throwOnError: false })
          );
        } catch (_) {}
      }
      return saveToken(`<code>$${escapeHtml(formula)}$</code>`);
    });

    processed = processed.replace(
      /(^|\n)(\|.+\|)\n(\|[\s:|-]+\|)((?:\n\|.+\|)+)/g,
      (_, lead, headerLine, _sepLine, bodyLines) => {
        const parseRow = (line) =>
          line
            .trim()
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map(cell => escapeHtml(cell.trim()).replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>'));
        const headers = parseRow(headerLine).map(c => `<th>${c}</th>`).join('');
        const rows = bodyLines
          .trim()
          .split('\n')
          .map(r => `<tr>${parseRow(r).map(c => `<td>${c}</td>`).join('')}</tr>`)
          .join('');
        return `${lead}${saveToken(
          `<div class="srs-table-wrap"><table class="srs-md-table"><thead><tr>${headers}</tr></thead><tbody>${rows}</tbody></table></div>`
        )}`;
      }
    );

    let safeHtml = escapeHtml(processed)
      .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|\n)- /g, '$1• ')
      .replace(/\n/g, '<br>');
    while (/@@SRS_MATH_(\d+)@@/.test(safeHtml)) {
      safeHtml = safeHtml.replace(/@@SRS_MATH_(\d+)@@/g, (_, idx) => tokens[Number(idx)] || '');
    }
    return safeHtml;
  }

  function stopTimer() {
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function updateTimerDom() {
    const timerEl = document.getElementById('srs-card-timer');
    const todayTimeEl = document.getElementById('srs-today-time-pill');
    const currentElapsed = getActiveDueList().length > 0
      ? Math.floor((Date.now() - state.cardStartedAt) / 1000)
      : 0;
    state.cardElapsedSeconds = Math.max(0, currentElapsed);

    if (timerEl) {
      timerEl.textContent = formatDuration(state.cardElapsedSeconds);
    }
    if (todayTimeEl) {
      const baseSeconds = state.stats?.todayElapsedSeconds || 0;
      const totalToday = baseSeconds + state.cardElapsedSeconds;
      todayTimeEl.textContent = `今日累计 ${formatDuration(totalToday)}`;
    }
  }

  function startTimer() {
    stopTimer();
    if (getActiveDueList().length === 0) {
      updateTimerDom();
      return;
    }
    state.cardStartedAt = Date.now();
    state.cardElapsedSeconds = 0;
    updateTimerDom();
    state.timerId = setInterval(updateTimerDom, 1000);
  }

  function buildSubjectQuery() {
    if (!state.activeSubject || state.activeSubject === 'all') return '';
    return `?subject=${encodeURIComponent(state.activeSubject)}`;
  }

  function buildDueQuery() {
    const params = new URLSearchParams();
    if (state.activeSubject && state.activeSubject !== 'all') {
      params.set('subject', state.activeSubject);
    }
    if (isSpeedBrushSubject(state.activeSubject)) {
      if (state.speedTypeFilter && state.speedTypeFilter !== 'all') {
        params.set('kind', state.speedTypeFilter);
      }
      if (state.speedFreqFilter && state.speedFreqFilter !== 'all') {
        params.set('freq', state.speedFreqFilter);
      }
      if (state.speedStageFilter && state.speedStageFilter !== 'all') {
        params.set('stage', state.speedStageFilter);
      }
    }
    if (state.activeMode && state.activeMode !== 'all') {
      params.set('mode', state.activeMode);
    }
    const qs = params.toString();
    return qs ? `?${qs}` : '';
  }

  async function loadDue() {
    if (!container) return;
    if (!state.stats) {
      container.innerHTML = '<div class="srs-loading">正在加载今日到期卡片...</div>';
    }
    try {
      const json = await StaticSrsEngine.getDue({
        subject: state.activeSubject && state.activeSubject !== 'all' ? state.activeSubject : '',
        kind: isMath408GroupSubject(state.activeSubject) ? state.speedTypeFilter : 'all',
        freq: isMath408GroupSubject(state.activeSubject) ? state.speedFreqFilter : 'all',
        stage: isMath408GroupSubject(state.activeSubject) ? state.speedStageFilter : 'all',
        mode: state.activeMode || 'all'
      });
      if (json.code !== 200) throw new Error(json.message || '加载失败');

      state.dueCards = json.data.dueCards || [];
      state.stats = json.data.stats || null;
      state.flipped = false;
      render();
      if (state.viewMode === 'due') startTimer();
    } catch (err) {
      console.error('[Memory] 加载失败:', err);
      container.innerHTML = `<div class="srs-empty-box"><p>加载 SRS 队列失败：${escapeHtml(err.message)}</p></div>`;
    }
  }

  async function loadAll() {
    if (!container) return;
    container.innerHTML = '<div class="srs-loading">正在加载全部卡片...</div>';
    try {
      const json = await StaticSrsEngine.getAll({
        subject: state.activeSubject && state.activeSubject !== 'all' ? state.activeSubject : ''
      });
      if (json.code !== 200) throw new Error(json.message || '加载失败');

      state.allCards = json.data.cards || [];
      state.stats = json.data.stats || state.stats;
      state.allLoaded = true;
      state.allIndex = Math.max(0, Math.min(state.allCards.length - 1, state.allIndex));
      render();
    } catch (err) {
      console.error('[Memory] 加载全部卡片失败:', err);
      container.innerHTML = `<div class="srs-empty-box"><p>加载全部卡片失败：${escapeHtml(err.message)}</p></div>`;
    }
  }

  async function switchSubject(subject) {
    const nextSubject = subject || 'all';
    if (state.activeSubject === nextSubject) return;
    state.activeSubject = nextSubject;
    saveSubject(nextSubject);
    if (nextSubject !== 'all' && nextSubject !== '数学一') {
      state.activeMode = 'all';
    }
    state.speedStageFilter = 'all';
    state.speedTypeFilter = 'all';
    state.speedFreqFilter = 'main';
    state.allStatusFilter = 'all';
    state.allLoaded = false;
    state.allIndex = 0;
    state.allFlipped = false;
    state.flipped = false;
    state.inlineNoteCardId = null;
    state.inlineNoteDraft = '';
    stopTimer();
    if (state.viewMode === 'all') {
      await loadAll();
    } else {
      await loadDue();
    }
  }

  function isMath408GroupSubject(subj) {
    const s = String(subj || '');
    return s === '双科速刷混排'
      || s === '数学一-真题速刷'
      || s === '408-真题速刷'
      || s === '2026新卷选填盲测'
      || s === '秒杀排除'
      || s === '数学一'
      || s === '408';
  }

  function isPoliticsGroupSubject(subj) {
    const s = String(subj || '');
    return s === '政治' || s.startsWith('政治-');
  }

  function isSpeedBrushSubject(subj) {
    const s = String(subj || '');
    return s === '双科速刷混排' || s === '408-真题速刷' || s.endsWith('-真题速刷');
  }

  function isSpeedBrushCard(card) {
    const subj = String(card?.subject || '');
    return subj.endsWith('-真题速刷') || subj === '2026新卷选填盲测';
  }

  function getSpeedQuestionKind(card) {
    return card?.questionType === 'frq' ? 'frq' : 'obj';
  }

  function matchesSpeedType(card) {
    if (!isSpeedBrushSubject(state.activeSubject) || !state.speedTypeFilter || state.speedTypeFilter === 'all') {
      return true;
    }
    return getSpeedQuestionKind(card) === state.speedTypeFilter;
  }

  function renderSpeedKindBadge(card) {
    if (!isSpeedBrushCard(card)) return '';
    return getSpeedQuestionKind(card) === 'frq'
      ? '<span class="srs-kind-badge kind-frq">大题</span>'
      : '<span class="srs-kind-badge kind-obj">选择/填空</span>';
  }

  function getSpeedBrushStage(card) {
    if (card?.speedStage) return card.speedStage;
    return card?.pendingWriteback === true ? 'pending_wb' : 'unbrushed';
  }

  function renderSpeedStageBadge(card) {
    if (!isSpeedBrushCard(card)) return '';
    const stage = getSpeedBrushStage(card);
    if (stage === 'pending_wb') {
      return '<span class="srs-stage-badge stage-pending">待助手回写</span>';
    }
    if (stage === 'written_back') {
      const v = String(card.writebackVerdict || '');
      if (v === '错或盲区') return '<span class="srs-stage-badge stage-wb-wrong">已回写 · 曾错</span>';
      if (v === '半偏') return '<span class="srs-stage-badge stage-wb-partial">已回写 · 曾偏</span>';
      return '<span class="srs-stage-badge stage-wb-partial">已回写 · 待复刷</span>';
    }
    if (stage === 'unbrushed') {
      return '<span class="srs-stage-badge stage-new">未刷</span>';
    }
    return '<span class="srs-stage-badge stage-seen">已刷待巩固</span>';
  }

  const DIFF_CLASS_MAP = {
    基础: 'meta-diff-easy',
    中档: 'meta-diff-mid',
    难题: 'meta-diff-hard'
  };
  const FREQ_CLASS_MAP = {
    高频: 'meta-freq-high',
    中频: 'meta-freq-mid',
    低频: 'meta-freq-low'
  };

  const ROI_META_MAP = {
    A: { cls: 'meta-roi-a', label: 'A档·做到底' },
    B: { cls: 'meta-roi-b', label: 'B档·见停笔线' }
  };

  function renderFrontMetaBadges(card) {
    const parts = [];
    const roi = String(card?.roiTier || '').trim();
    if (ROI_META_MAP[roi]) {
      parts.push(`<span class="srs-meta-badge ${ROI_META_MAP[roi].cls}">${ROI_META_MAP[roi].label}</span>`);
    }
    const diff = String(card?.difficulty || '').trim();
    const freq = String(card?.frequency || '').trim();
    if (diff) {
      parts.push(`<span class="srs-meta-badge ${DIFF_CLASS_MAP[diff] || 'meta-diff-mid'}">${escapeHtml(diff)}</span>`);
    }
    if (freq) {
      parts.push(`<span class="srs-meta-badge ${FREQ_CLASS_MAP[freq] || 'meta-freq-mid'}">${escapeHtml(freq)}</span>`);
    }
    return parts.join('');
  }

  function renderStopLineStrip(card) {
    if (card?.roiTier !== 'B' || !String(card?.stopLine || '').trim()) return '';
    return `<div class="srs-stopline-strip"><span class="srs-stopline-tag">停笔线</span><span class="srs-stopline-text">${escapeHtml(card.stopLine)}</span></div>`;
  }

  function renderKnowledgePointBack(card) {
    const kp = String(card?.knowledgePoint || '').trim();
    if (!kp) return '';
    return `<div class="srs-kp-strip"><span class="srs-kp-label">考点</span><span class="srs-kp-value">${escapeHtml(kp)}</span></div>`;
  }

  function renderAnswerSections(card, answerHtml) {
    const trickText = typeof card?.speedTrickGuide === 'string' ? card.speedTrickGuide.trim() : '';
    const refText = typeof card?.referenceAnswer === 'string' ? card.referenceAnswer.trim() : '';
    const answerLabel = refText ? '正式解析（已采纳你的笔记）' : '完整答案解析';
    return `
      ${trickText ? `
        <div class="srs-back-section srs-speed-trick-box">
          <div class="srs-back-label">秒杀 / 特例排除口诀</div>
          <div class="srs-math-content">${renderMath(trickText)}</div>
        </div>
      ` : ''}
      <div class="srs-back-section">
        <div class="srs-back-label">${answerLabel}</div>
        <div class="srs-math-content">${answerHtml}</div>
      </div>
      ${refText ? `
        <details class="srs-source-details">
          <summary>原版参考解析</summary>
          <div class="srs-math-content srs-source-body">${renderMath(refText)}</div>
        </details>
      ` : ''}
    `;
  }

  function renderResolvedNotesBack(card) {
    const items = Array.isArray(card?.resolvedNotes) ? card.resolvedNotes : [];
    if (!items.length) return '';
    const rows = items.slice(-3).reverse().map(entry => {
      const meta = [entry.at, entry.verdict].filter(Boolean).join(' · ');
      return `<div class="srs-resolved-note-item">${meta ? `<span class="srs-resolved-note-meta">${escapeHtml(meta)}</span>` : ''}<div class="srs-resolved-note-text">${escapeHtml(entry.note || '')}</div></div>`;
    }).join('');
    return `
      <details class="srs-source-details">
        <summary>历史口述记录 (${items.length})</summary>
        <div class="srs-source-body">${rows}</div>
      </details>
    `;
  }

  function hasAnyNote(card) {
    return Boolean((card?.note && String(card.note).trim()) || (Array.isArray(card?.resolvedNotes) && card.resolvedNotes.length > 0));
  }

  function getActiveDueList() {
    const list = state.dueCards || [];
    if (list.length <= 1) return list;
    const skipped = state.sessionSkippedOrder || {};
    const unskipped = [];
    const deferred = [];
    for (const card of list) {
      if (skipped[card.id]) {
        deferred.push(card);
      } else {
        unskipped.push(card);
      }
    }
    if (!deferred.length) return list;
    deferred.sort((a, b) => skipped[a.id] - skipped[b.id]);
    return unskipped.concat(deferred);
  }

  function countSessionSkippedInDue() {
    const list = state.dueCards || [];
    const skipped = state.sessionSkippedOrder || {};
    let count = 0;
    for (const card of list) {
      if (skipped[card.id]) count++;
    }
    return count;
  }

  function skipCardForSession(card) {
    if (!card || state.submitting || state.noteSaving) return;
    if ((state.dueCards || []).length <= 1) {
      showToast('当前队列仅剩这 1 张卡', 'info');
      return;
    }
    state.sessionSkipSeq += 1;
    state.sessionSkippedOrder[card.id] = state.sessionSkipSeq;
    state.flipped = false;
    state.inlineNoteCardId = null;
    state.inlineNoteDraft = '';
    render();
    startTimer();
  }

  async function saveInlineNoteIfDirty(card, markPending = true) {
    const inlineInput = document.getElementById('srs-inline-note-input');
    const currentDraft = inlineInput ? inlineInput.value : state.inlineNoteDraft;
    const trimmedDraft = String(currentDraft || '').trim();
    const prevNote = String(card.note || '').trim();
    if (!trimmedDraft || trimmedDraft === prevNote) return;

    const payload = {
      id: card.id,
      note: currentDraft,
      subject: state.activeSubject,
      pendingWriteback: Boolean(markPending)
    };

    const noteJson = await StaticSrsEngine.note(payload);
    if (noteJson.code !== 200) throw new Error(noteJson.message || '自动保存想法失败');
  }

  async function saveNoteAndNext(card) {
    if (!card || state.submitting || state.noteSaving) return;
    const inlineInput = document.getElementById('srs-inline-note-input');
    const currentDraft = inlineInput ? inlineInput.value : state.inlineNoteDraft;
    const trimmedDraft = String(currentDraft || '').trim();
    const prevNote = String(card.note || '').trim();

    state.submitting = true;
    state.noteSaving = true;
    stopTimer();
    const elapsedSeconds = Math.max(0, Math.floor((Date.now() - state.cardStartedAt) / 1000));

    try {
      const shouldMarkPending = trimmedDraft.length > 0;
      if (trimmedDraft !== prevNote || shouldMarkPending) {
        const noteJson = await StaticSrsEngine.note({
          id: card.id,
          note: currentDraft,
          subject: state.activeSubject,
          pendingWriteback: shouldMarkPending
        });
        if (noteJson.code !== 200) throw new Error(noteJson.message || '保存想法失败');
      }

      const reviewJson = await StaticSrsEngine.review({
        id: card.id,
        rating: 'H',
        elapsedSeconds,
        subject: state.activeSubject,
        pendingWriteback: shouldMarkPending
      });
      if (reviewJson.code !== 200) throw new Error(reviewJson.message || '提交失败');

      showToast(shouldMarkPending ? '静态只读模式：想法已暂存本地（不回写后端），已切下一题' : '静态只读模式：已本地跳过并切下一题', 'info');
      delete state.sessionSkippedOrder[card.id];
      state.allLoaded = false;
      state.flipped = false;
      state.inlineNoteCardId = null;
      state.inlineNoteDraft = '';
      await loadDue();
    } catch (err) {
      console.error('[Memory] 保存想法并下一题失败:', err);
      showToast('保存想法并下一题失败: ' + err.message, 'error');
      startTimer();
    } finally {
      state.submitting = false;
      state.noteSaving = false;
    }
  }

  async function submitReview(rating, targetCardId = null) {
    const activeList = getActiveDueList();
    const card = targetCardId
      ? (state.dueCards.find(c => c.id === targetCardId) || state.allCards.find(c => c.id === targetCardId) || { id: targetCardId })
      : (activeList[0] || state.dueCards[0]);
    if (!card || state.submitting) return;

    state.submitting = true;
    stopTimer();
    const elapsedSeconds = targetCardId
      ? 0
      : Math.max(0, Math.floor((Date.now() - state.cardStartedAt) / 1000));

    try {
      let hasOralNote = Boolean(String(card.note || '').trim());
      if (!targetCardId && state.viewMode === 'due') {
        const inlineInput = document.getElementById('srs-inline-note-input');
        const draftText = inlineInput ? inlineInput.value : state.inlineNoteDraft;
        hasOralNote = Boolean(String(draftText || '').trim() || String(card.note || '').trim());
        await saveInlineNoteIfDirty(card, true);
      }

      const json = await StaticSrsEngine.review({
        id: card.id,
        rating,
        elapsedSeconds,
        subject: state.activeSubject,
        ...(hasOralNote ? { pendingWriteback: true } : {})
      });
      if (json.code !== 200) throw new Error(json.message || '提交失败');

      if (rating === 'M') {
        showToast('静态只读模式：已本地移出队列（不回写后端）', 'info');
      } else if (rating === 'ACTIVATE') {
        showToast('静态只读模式：已本地放回活跃队列', 'success');
      } else if (rating === 'I' && json.data?.card?.status === 'mastered') {
        showToast('静态只读模式：已连续 2 次过掉，本地归档为已掌握', 'success');
      }

      delete state.sessionSkippedOrder[card.id];
      state.allLoaded = false;
      state.flipped = false;
      state.inlineNoteCardId = null;
      state.inlineNoteDraft = '';
      if (state.viewMode === 'all') {
        await loadAll();
      } else {
        await loadDue();
      }
    } catch (err) {
      console.error('[Memory] 提交复测失败:', err);
      showToast('提交失败: ' + err.message, 'error');
      startTimer();
    } finally {
      state.submitting = false;
    }
  }

  function matchesActiveMode(card) {
    if (!state.activeMode || state.activeMode === 'all') return true;
    const m = String(card?.mode || '整题复测');
    if (state.activeMode === 'entry') return m.includes('入口') || m === 'entry';
    if (state.activeMode === 'full') return !m.includes('入口') && m !== 'entry';
    if (state.activeMode === 'm1_2026') return m === '2026数一选填';
    if (state.activeMode === '408_2026') return m === '2026-408选择';
    return true;
  }

  function bindTabEvents() {
    container.querySelectorAll('.srs-subject-btn[data-subject]').forEach(btn => {
      btn.addEventListener('click', () => {
        const subj = btn.getAttribute('data-subject') || 'all';
        switchSubject(subj);
      });
    });
    container.querySelectorAll('.srs-mode-filter-btn[data-mode]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const modeVal = btn.getAttribute('data-mode') || 'all';
        if (state.activeMode === modeVal) return;
        state.activeMode = modeVal;
        state.allIndex = 0;
        state.allFlipped = false;
        state.flipped = false;
        if (state.viewMode === 'due') {
          await loadDue();
        } else {
          render();
        }
      });
    });
    container.querySelectorAll('.srs-speed-freq-btn[data-speed-freq]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const nextFreq = btn.getAttribute('data-speed-freq') || 'main';
        if (state.speedFreqFilter === nextFreq) return;
        state.speedFreqFilter = nextFreq;
        state.flipped = false;
        state.inlineNoteCardId = null;
        state.inlineNoteDraft = '';
        await loadDue();
      });
    });
    container.querySelectorAll('.srs-speed-stage-btn[data-speed-stage]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const nextStage = btn.getAttribute('data-speed-stage') || 'all';
        if (state.speedStageFilter === nextStage) return;
        state.speedStageFilter = nextStage;
        state.flipped = false;
        state.inlineNoteCardId = null;
        state.inlineNoteDraft = '';
        await loadDue();
      });
    });
    container.querySelectorAll('.srs-speed-type-btn[data-speed-type]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const nextType = btn.getAttribute('data-speed-type') || 'all';
        if (state.speedTypeFilter === nextType) return;
        state.speedTypeFilter = nextType;
        state.allIndex = 0;
        state.allFlipped = false;
        state.flipped = false;
        state.inlineNoteCardId = null;
        state.inlineNoteDraft = '';
        if (state.viewMode === 'due') {
          await loadDue();
        } else {
          render();
        }
      });
    });
    document.getElementById('btn-srs-goto-pending-wb')?.addEventListener('click', async () => {
      state.viewMode = 'all';
      state.allStatusFilter = 'pendingWriteback';
      state.allIndex = 0;
      state.allFlipped = false;
      stopTimer();
      await loadAll();
    });
    document.getElementById('btn-srs-reload-app')?.addEventListener('click', () => {
      if (typeof window !== 'undefined' && window.location) {
        window.location.reload();
      }
    });
    document.getElementById('btn-srs-tab-due')?.addEventListener('click', async () => {
      if (state.viewMode === 'due') return;
      state.viewMode = 'due';
      await loadDue();
    });
    document.getElementById('btn-srs-tab-all')?.addEventListener('click', async () => {
      if (state.viewMode === 'all') return;
      state.viewMode = 'all';
      stopTimer();
      if (!state.allLoaded) {
        await loadAll();
      } else {
        render();
      }
    });
  }

  function resolveEntryLabel(card) {
    if (card && card.entryLabel) return card.entryLabel;
    return card?.subject === '408' ? '核心破局切入 / 关键公式' : '第一条破局关系式';
  }

  function matchesAllStatus(card) {
    if (state.allStatusFilter === 'mastered') return card.status === 'mastered';
    if (state.allStatusFilter === 'active') return card.status !== 'mastered';
    if (state.allStatusFilter === 'noted') return hasAnyNote(card);
    if (state.allStatusFilter === 'pendingWriteback') return card.pendingWriteback === true;
    if (state.allStatusFilter === 'writtenBack') {
      return card.status !== 'mastered' && getSpeedBrushStage(card) === 'written_back';
    }
    return true;
  }

  function syncSideNoteDraft(card) {
    if (!card) {
      state.inlineNoteCardId = null;
      state.inlineNoteDraft = '';
      state.mobileNoteExpanded = false;
      state.mobileNoteDismissed = false;
      return;
    }
    if (state.inlineNoteCardId !== card.id) {
      state.inlineNoteCardId = card.id;
      state.inlineNoteDraft = String(card.note || '');
      state.mobileNoteExpanded = false;
      state.mobileNoteDismissed = false;
    }
  }

  function hasUnsavedNoteDraft(card) {
    if (!card) return false;
    const draft = String(state.inlineNoteDraft || '').trim();
    const saved = String(card.note || '').trim();
    return Boolean(draft) && draft !== saved;
  }

  function isMobileNoteExpanded(card) {
    if (!isBottomDockViewport()) return true;
    if (state.mobileNoteExpanded) return true;
    return !state.mobileNoteDismissed && hasUnsavedNoteDraft(card);
  }

  function getMobileNoteToggleLabel(card) {
    if (hasUnsavedNoteDraft(card)) return '展开笔记 / 口述 · 有草稿';
    if (String(card?.note || '').trim()) return '展开笔记 / 口述 · 已有笔记';
    return '展开笔记 / 口述';
  }

  function syncMobileNoteDockDom(card) {
    const dock = document.getElementById('srs-side-dock');
    const expanded = isMobileNoteExpanded(card);
    if (dock) {
      dock.classList.toggle('srs-dock-collapsed', !expanded);
    }
    const toggleBtn = document.getElementById('btn-srs-mobile-note-expand');
    if (toggleBtn) {
      toggleBtn.textContent = getMobileNoteToggleLabel(card);
      toggleBtn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    }
  }

  function renderSideNoteDock(card, { isSpeedDue = false } = {}) {
    syncSideNoteDraft(card);
    const title = '笔记 / 口述速记';
    const placeholder = isSpeedDue
      ? '直接粘贴你的笔记，或语音/打字口述思路与卡点...'
      : '写下你的口述思路或疑问，保存后待助手回写处理...';
    const existingNote = String(card?.note || '').trim();
    const expanded = isMobileNoteExpanded(card);
    const collapsedCls = expanded ? '' : ' srs-dock-collapsed';
    const toggleLabel = getMobileNoteToggleLabel(card);
    const actionsHtml = isSpeedDue
      ? `
        <div class="srs-side-dock-actions">
          <button id="btn-srs-save-note-next" class="srs-inline-save-next-btn" type="button" ${state.submitting || state.noteSaving ? 'disabled' : ''}>保存想法并下一题</button>
        </div>
      `
      : `
        <div class="srs-side-dock-actions">
          ${existingNote ? `<button id="btn-srs-side-clear" class="srs-secondary-btn srs-side-clear-btn" type="button" ${state.noteSaving ? 'disabled' : ''}>清空</button>` : ''}
          <button id="btn-srs-side-save" class="srs-inline-save-next-btn" type="button" ${state.noteSaving ? 'disabled' : ''}>${state.noteSaving ? '保存中...' : '保存笔记'}</button>
        </div>
      `;
    const hintText = isSpeedDue
      ? '「保存想法并下一题」或 1/2/3/4 自动带存笔记'
      : (state.viewMode === 'due' ? '点左侧 1/2/3/4 评分时也会自动带存笔记' : '保存笔记后立即同步本地词库');

    return `
      <aside id="srs-side-dock" class="srs-inline-note-box srs-side-dock${collapsedCls}" aria-label="${title}">
        <button id="btn-srs-mobile-note-expand" class="srs-mobile-note-toggle-btn" type="button" aria-expanded="${expanded ? 'true' : 'false'}">${toggleLabel}</button>
        <div class="srs-side-dock-head">
          <span class="srs-side-dock-title">${title}</span>
          <span class="srs-side-dock-sub">侧边悬浮</span>
          <button id="btn-srs-mobile-note-collapse" class="srs-mobile-note-collapse-btn" type="button">收起</button>
        </div>
        <div class="srs-dock-body">
          <textarea id="srs-inline-note-input" class="srs-inline-note-input" rows="8" placeholder="${placeholder}">${escapeHtml(state.inlineNoteDraft)}</textarea>
          ${actionsHtml}
        </div>
        <div class="srs-side-dock-hint">${hintText}</div>
      </aside>
    `;
  }

  function bindSideNoteDock(card, activeSubject, { isSpeedDue = false } = {}) {
    document.getElementById('btn-srs-mobile-filter-toggle')?.addEventListener('click', () => {
      state.mobileFiltersCollapsed = !state.mobileFiltersCollapsed;
      const bar = document.getElementById('srs-status-bar');
      const btn = document.getElementById('btn-srs-mobile-filter-toggle');
      if (bar) bar.classList.toggle('srs-filters-collapsed', state.mobileFiltersCollapsed);
      if (btn) btn.textContent = state.mobileFiltersCollapsed ? `展开筛选 (${activeSubject})` : '收起筛选';
      syncMobileViewportLock(Boolean(card), card);
    });
    const inlineInput = document.getElementById('srs-inline-note-input');
    document.getElementById('btn-srs-mobile-note-expand')?.addEventListener('click', () => {
      state.mobileNoteExpanded = true;
      state.mobileNoteDismissed = false;
      syncMobileNoteDockDom(card);
      syncMobileViewportLock(Boolean(card), card);
      if (inlineInput) {
        inlineInput.focus();
        const len = inlineInput.value.length;
        inlineInput.setSelectionRange(len, len);
        inlineInput.scrollTop = inlineInput.scrollHeight;
      }
    });
    document.getElementById('btn-srs-mobile-note-collapse')?.addEventListener('click', () => {
      state.mobileNoteExpanded = false;
      state.mobileNoteDismissed = true;
      syncMobileNoteDockDom(card);
      syncMobileViewportLock(Boolean(card), card);
    });
    inlineInput?.addEventListener('focus', () => {
      if (isCompactViewport()) {
        state.mobileFiltersCollapsed = true;
        document.getElementById('srs-status-bar')?.classList.add('srs-filters-collapsed');
        const btn = document.getElementById('btn-srs-mobile-filter-toggle');
        if (btn) btn.textContent = `展开筛选 (${activeSubject})`;
      }
      // 被打断后重新点回输入框时，自动把光标放到末尾并滚到底部，防止口播续录到最前面
      setTimeout(() => {
        if (document.activeElement !== inlineInput) return;
        const len = inlineInput.value.length;
        inlineInput.setSelectionRange(len, len);
        inlineInput.scrollTop = inlineInput.scrollHeight;
      }, 0);
    });
    inlineInput?.addEventListener('input', (e) => {
      state.inlineNoteDraft = e.target.value;
      if (hasUnsavedNoteDraft(card) && !state.mobileNoteExpanded) {
        state.mobileNoteExpanded = true;
        state.mobileNoteDismissed = false;
      }
      if (e.target.selectionStart === e.target.value.length) {
        e.target.scrollTop = e.target.scrollHeight;
      }
    });
    if (isSpeedDue) {
      document.getElementById('btn-srs-save-note-next')?.addEventListener('click', () => {
        saveNoteAndNext(card);
      });
    } else {
      document.getElementById('btn-srs-side-save')?.addEventListener('click', () => {
        const val = inlineInput ? inlineInput.value : state.inlineNoteDraft;
        saveCardNote(card, val);
      });
      document.getElementById('btn-srs-side-clear')?.addEventListener('click', () => {
        saveCardNote(card, '');
      });
    }
  }

  async function saveCardNote(card, noteText) {
    if (!card || state.noteSaving) return;
    state.noteSaving = true;
    try {
      const json = await StaticSrsEngine.note({
        id: card.id,
        note: noteText,
        subject: state.activeSubject,
        pendingWriteback: Boolean(String(noteText || '').trim())
      });
      if (json.code !== 200) throw new Error(json.message || '保存失败');

      const updated = json.data?.card;
      const applyUpdate = (list) => {
        const target = Array.isArray(list) ? list.find(c => c.id === card.id) : null;
        if (target && updated) {
          if (updated.note) {
            target.note = updated.note;
            target.noteUpdatedAt = updated.noteUpdatedAt;
          } else {
            delete target.note;
            delete target.noteUpdatedAt;
          }
          if (typeof updated.pendingWriteback === 'boolean') {
            target.pendingWriteback = updated.pendingWriteback;
          }
        }
      };
      applyUpdate(state.dueCards);
      applyUpdate(state.allCards);
      if (json.data?.stats) {
        state.stats = json.data.stats;
      }
      state.inlineNoteCardId = card.id;
      state.inlineNoteDraft = String(updated?.note || '');
      render();
      if (state.viewMode === 'due') updateTimerDom();
      showToast(updated?.note ? '静态只读模式：想法已暂存本地浏览器（不会回写后端）' : '已清空本地暂存想法', 'info');
    } catch (err) {
      console.error('[Memory] 保存疑问失败:', err);
      showToast('保存疑问失败: ' + err.message, 'error');
    } finally {
      state.noteSaving = false;
    }
  }

  function renderAllCardsView(statusBarHtml) {
    const baseModeCards = (state.allCards || []).filter(matchesActiveMode);
    const isSpeedAll = isSpeedBrushSubject(state.activeSubject);
    const modeCards = isSpeedAll ? baseModeCards.filter(matchesSpeedType) : baseModeCards;
    const objAllCount = isSpeedAll ? baseModeCards.filter(c => getSpeedQuestionKind(c) === 'obj').length : 0;
    const frqAllCount = isSpeedAll ? baseModeCards.filter(c => getSpeedQuestionKind(c) === 'frq').length : 0;
    const activeTotal = modeCards.filter(c => c.status !== 'mastered').length;
    const masteredTotal = modeCards.filter(c => c.status === 'mastered').length;
    const notedTotal = modeCards.filter(hasAnyNote).length;
    const pendingWritebackTotal = modeCards.filter(c => c.pendingWriteback === true).length;
    const writtenBackTotal = modeCards.filter(c => c.status !== 'mastered' && getSpeedBrushStage(c) === 'written_back').length;
    const allTypeFilterHtml = isSpeedAll ? `
      <div class="srs-subject-bar" style="margin-bottom:8px;">
        <span class="srs-filter-label">题型：</span>
        <button class="srs-subject-btn srs-speed-type-btn ${state.speedTypeFilter === 'all' ? 'active' : ''}" data-speed-type="all" type="button">全部题型 (${baseModeCards.length})</button>
        <button class="srs-subject-btn srs-speed-type-btn ${state.speedTypeFilter === 'obj' ? 'active' : ''}" data-speed-type="obj" type="button">只看选择/填空 (${objAllCount})</button>
        <button class="srs-subject-btn srs-speed-type-btn ${state.speedTypeFilter === 'frq' ? 'active' : ''}" data-speed-type="frq" type="button">只看大题 (${frqAllCount})</button>
      </div>
    ` : '';
    const allFilterBarHtml = `
      ${allTypeFilterHtml}
      <div class="srs-subject-bar" style="margin-bottom:12px;">
        <button class="srs-subject-btn srs-all-status-btn ${state.allStatusFilter === 'all' ? 'active' : ''}" data-all-status="all" type="button">全部 (${modeCards.length})</button>
        <button class="srs-subject-btn srs-all-status-btn ${state.allStatusFilter === 'active' ? 'active' : ''}" data-all-status="active" type="button">活跃中 (${activeTotal})</button>
        <button class="srs-subject-btn srs-all-status-btn ${state.allStatusFilter === 'mastered' ? 'active' : ''}" data-all-status="mastered" type="button">已归档 (${masteredTotal})</button>
        <button class="srs-subject-btn srs-all-status-btn ${state.allStatusFilter === 'noted' ? 'active' : ''}" data-all-status="noted" type="button">有疑问 (${notedTotal})</button>
        <button class="srs-subject-btn srs-all-status-btn ${state.allStatusFilter === 'pendingWriteback' ? 'active' : ''}" data-all-status="pendingWriteback" type="button">待回写 (${pendingWritebackTotal})</button>
        ${isSpeedAll ? `<button class="srs-subject-btn srs-all-status-btn ${state.allStatusFilter === 'writtenBack' ? 'active' : ''}" data-all-status="writtenBack" type="button">已回写 (${writtenBackTotal})</button>` : ''}
      </div>
    `;
    const cards = modeCards.filter(matchesAllStatus);
    if (cards.length === 0) {
      syncMobileViewportLock(false);
      container.innerHTML = `
        <div class="srs-workspace">
          ${statusBarHtml}
          ${allFilterBarHtml}
          <div class="srs-empty-box"><div class="srs-empty-title">当前筛选下暂无卡片</div></div>
        </div>
      `;
      bindTabEvents();
      bindAllFilterEvents();
      return;
    }

    const idx = Math.max(0, Math.min(cards.length - 1, state.allIndex || 0));
    state.allIndex = idx;
    const c = cards[idx];
    const statusVal = String(c.status || 'H');
    const statusKey = statusVal.toLowerCase();
    const reviewCount = Array.isArray(c.history) ? c.history.length : 0;
    const frontHtml = renderMath(c.front);
    const entryHtml = renderMath(c.entryHint || c.backEntry || '');
    const answerHtml = renderMath(c.answer || c.backSolution || '');
    const sourceText = escapeHtml(c.source || '');
    const subjectText = escapeHtml(c.subject || '数学一');
    const entryLabelText = escapeHtml(resolveEntryLabel(c));

    const cardHtml = `
      <div class="srs-card">
        <div class="srs-card-header srs-all-card-header">
          <div class="srs-all-badges">
            <span class="srs-subject-badge">${subjectText}</span>
            <span class="srs-mode-badge">${escapeHtml(c.mode || '整题复测')}</span>
            ${renderSpeedKindBadge(c)}
            ${renderSpeedStageBadge(c)}
            ${renderFrontMetaBadges(c)}
            ${c.status === 'mastered' ? `<span class="srs-status-badge status-mastered">已归档</span>` : ''}
          </div>
          <div class="srs-all-meta" style="display:flex;align-items:center;gap:8px;">
            ${c.status === 'mastered' ? `<button id="btn-srs-reactivate-top" class="srs-secondary-btn" type="button" style="padding:3px 10px;font-size:12px;">放回活跃队列</button>` : ''}
            <span class="srs-meta-tag">第 ${idx + 1} / ${cards.length} 张</span>
          </div>
        </div>
        <div class="srs-card-front">
          <div class="srs-math-content">${frontHtml}</div>
          ${renderStopLineStrip(c)}
        </div>
        ${!state.allFlipped ? `
          <div class="srs-flip-bar srs-nav-row">
            <button id="btn-srs-all-prev" class="srs-secondary-btn" type="button" ${idx === 0 ? 'disabled' : ''}>上一张</button>
            <button id="btn-srs-all-flip" class="srs-primary-btn" type="button">翻面核对</button>
            <button id="btn-srs-all-next" class="srs-secondary-btn" type="button" ${idx === cards.length - 1 ? 'disabled' : ''}>下一张</button>
          </div>
        ` : `
          <div class="srs-card-back">
            ${renderKnowledgePointBack(c)}
            <div class="srs-back-section">
              <div class="srs-back-label">${entryLabelText}</div>
              <div class="srs-math-content">${entryHtml}</div>
            </div>
            ${renderAnswerSections(c, answerHtml)}
            <div class="srs-all-meta" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
              <span class="srs-id-badge">${escapeHtml(c.id)}</span>
              <span class="srs-status-badge status-${escapeHtml(statusKey)}">${escapeHtml(statusVal)}</span>
              <span class="srs-meta-tag">连对 ${Number(c.streak) || 0} 次</span>
              <span class="srs-meta-tag">复测 ${reviewCount} 次</span>
              ${c.status === 'mastered' ? `<button id="btn-srs-reactivate" class="srs-secondary-btn" type="button" style="padding:3px 10px;font-size:12px;">放回活跃队列</button>` : ''}
            </div>
            ${renderResolvedNotesBack(c)}
            ${sourceText ? `
              <details class="srs-source-details">
                <summary>来源信息</summary>
                <div class="srs-source-body">${sourceText}</div>
              </details>
            ` : ''}
            <div class="srs-flip-bar srs-nav-row">
              <button id="btn-srs-all-prev" class="srs-secondary-btn" type="button" ${idx === 0 ? 'disabled' : ''}>上一张</button>
              <button id="btn-srs-all-unflip" class="srs-secondary-btn" type="button">合上答案</button>
              <button id="btn-srs-all-next" class="srs-primary-btn" type="button" ${idx === cards.length - 1 ? 'disabled' : ''}>下一张</button>
            </div>
          </div>
        `}
      </div>
    `;
    const sideDockHtml = renderSideNoteDock(c, { isSpeedDue: false });

    container.innerHTML = `
      <div class="srs-workspace srs-workspace-wide">
        ${statusBarHtml}
        ${allFilterBarHtml}
        <div class="srs-speed-layout">${cardHtml}${sideDockHtml}</div>
      </div>
    `;

    syncMobileViewportLock(true, c);
    bindTabEvents();
    bindAllFilterEvents();
    bindSideNoteDock(c, state.activeSubject || '双科速刷混排', { isSpeedDue: false });
    document.getElementById('btn-srs-reactivate-top')?.addEventListener('click', () => {
      submitReview('ACTIVATE', c.id);
    });
    document.getElementById('btn-srs-all-flip')?.addEventListener('click', () => {
      state.allFlipped = true;
      render();
    });
    document.getElementById('btn-srs-all-unflip')?.addEventListener('click', () => {
      state.allFlipped = false;
      render();
    });
    document.getElementById('btn-srs-all-prev')?.addEventListener('click', () => {
      if (state.allIndex > 0) {
        state.allIndex -= 1;
        state.allFlipped = false;
        render();
      }
    });
    document.getElementById('btn-srs-all-next')?.addEventListener('click', () => {
      if (state.allIndex < cards.length - 1) {
        state.allIndex += 1;
        state.allFlipped = false;
        render();
      }
    });
    document.getElementById('btn-srs-reactivate')?.addEventListener('click', () => {
      submitReview('ACTIVATE', c.id);
    });
  }

  function bindAllFilterEvents() {
    container.querySelectorAll('.srs-all-status-btn[data-all-status]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextFilter = btn.getAttribute('data-all-status') || 'all';
        if (state.allStatusFilter === nextFilter) return;
        state.allStatusFilter = nextFilter;
        state.allIndex = 0;
        state.allFlipped = false;
        render();
      });
    });
  }

  function isCompactViewport() {
    return typeof window !== 'undefined' && window.innerWidth <= 980;
  }

  function isBottomDockViewport() {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 600 || (window.innerWidth <= 980 && window.innerHeight > window.innerWidth);
  }

  function getCurrentDockCard() {
    if (state.viewMode === 'all') {
      const baseModeCards = (state.allCards || []).filter(matchesActiveMode);
      const isSpeedAll = isSpeedBrushSubject(state.activeSubject);
      const modeCards = isSpeedAll ? baseModeCards.filter(matchesSpeedType) : baseModeCards;
      const cards = modeCards.filter(matchesAllStatus);
      if (!cards.length) return null;
      const idx = Math.max(0, Math.min(cards.length - 1, state.allIndex || 0));
      return cards[idx] || null;
    }
    return getActiveDueList()[0] || null;
  }

  function syncMobileViewportLock(active, card = null) {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const bottomDock = isBottomDockViewport();
    const shouldLock = Boolean(active) && bottomDock;
    document.body.classList.toggle('srs-mobile-speed-lock', shouldLock);
    const activeCard = card || (shouldLock ? getCurrentDockCard() : null);
    const expanded = shouldLock && isMobileNoteExpanded(activeCard);
    document.body.classList.toggle('srs-mobile-note-expanded', expanded);
  }

  function render() {
    if (!container) return;
    const stats = state.stats || { reviewedTodayCount: 0, todayElapsedSeconds: 0, dueCount: 0, totalCards: 0, allTotalCards: 0, subjects: [] };
    const filteredDueCards = getActiveDueList();
    const facets = stats.facets || null;
    const dueCount = facets ? facets.modeTotal : filteredDueCards.length;
    const totalCount = stats.totalCards ?? state.allCards.length;
    const allTotalCards = stats.allTotalCards ?? totalCount;
    const allDueCount = stats.allDueCount ?? dueCount;
    const baseElapsed = stats.todayElapsedSeconds || 0;
    const pendingWritebackCount = Number(stats.pendingWritebackCount) || 0;
    const sessionSkippedCount = countSessionSkippedInDue();
    const subjectsList = Array.isArray(stats.subjects) ? stats.subjects : [];
    const activeSubject = state.activeSubject || '双科速刷混排';
    const activeMode = state.activeMode || 'all';
    const isMath408Group = isMath408GroupSubject(activeSubject);
    const isPoliticsGroup = isPoliticsGroupSubject(activeSubject);
    const isSpeedView = isSpeedBrushSubject(activeSubject) && state.viewMode === 'due';
    const filtersCollapsed = isCompactViewport() && state.mobileFiltersCollapsed;

    const findSubjStat = (name) => subjectsList.find(s => s.name === name) || { name, totalCount: 0, dueCount: 0, masteredCount: 0 };
    const m1SpeedStat = findSubjStat('数学一-真题速刷');
    const c408SpeedStat = findSubjStat('408-真题速刷');
    const trickStat = findSubjStat('秒杀排除');
    const mixedMeta = stats.mixedSpeed || {
      name: '双科速刷混排',
      dueCount: m1SpeedStat.dueCount + c408SpeedStat.dueCount,
      totalCount: m1SpeedStat.totalCount + c408SpeedStat.totalCount
    };
    const metricVal = (stObj) => (state.viewMode === 'due' ? stObj.dueCount : stObj.totalCount);
    const math408GroupCount = metricVal(mixedMeta);

    const polX4FrqStat = findSubjStat('政治-肖四大题');
    const polX4McqStat = findSubjStat('政治-肖四速刷');
    const polLegacyStat = findSubjStat('政治');
    const polGroupCount = subjectsList
      .filter(s => isPoliticsGroupSubject(s.name))
      .reduce((sum, stObj) => sum + metricVal(stObj), 0);

    const standaloneSubjects = subjectsList.filter(s => !isMath408GroupSubject(s.name) && !isPoliticsGroupSubject(s.name));
    const subjectButtonsHtml = [
      `<button class="srs-subject-btn srs-subject-btn-mixed ${isMath408Group ? 'active' : ''}" data-subject="双科速刷混排" type="button">数一 + 408 (${math408GroupCount})</button>`,
      `<button class="srs-subject-btn ${isPoliticsGroup ? 'active' : ''}" data-subject="政治-肖四速刷" type="button">政治 (${polGroupCount})</button>`,
      ...standaloneSubjects.map(stObj => {
        const name = escapeHtml(stObj.name);
        const val = metricVal(stObj);
        const mutedCls = val === 0 ? ' srs-subject-btn-muted' : '';
        return `<button class="srs-subject-btn${mutedCls} ${activeSubject === stObj.name ? 'active' : ''}" data-subject="${name}" type="button">${name} (${val})</button>`;
      })
    ].join('');

    const politicsScopeBarHtml = isPoliticsGroup ? `
      <div class="srs-speed-stage-bar" role="tablist" aria-label="政治内部子分类">
        <span class="srs-filter-label">范围：</span>
        <button class="srs-subject-btn ${activeSubject === '政治-肖四速刷' ? 'active' : ''}${metricVal(polX4McqStat) === 0 ? ' srs-subject-btn-muted' : ''}" data-subject="政治-肖四速刷" type="button">肖四选择速刷 (${metricVal(polX4McqStat)})</button>
        <button class="srs-subject-btn ${activeSubject === '政治' ? 'active' : ''}" data-subject="政治" type="button">肖八错题 (${metricVal(polLegacyStat)})</button>
        <button class="srs-subject-btn ${activeSubject === '政治-肖四大题' ? 'active' : ''}" data-subject="政治-肖四大题" type="button">肖四大题实战 (${metricVal(polX4FrqStat)})</button>
      </div>
    ` : '';

    const math408ScopeBarHtml = isMath408Group ? `
      <div class="srs-speed-stage-bar" role="tablist" aria-label="数一与408题池">
        <span class="srs-filter-label">题池：</span>
        <button class="srs-subject-btn ${activeSubject === '双科速刷混排' ? 'active' : ''}" data-subject="双科速刷混排" type="button">双科混排 (${metricVal(mixedMeta)})</button>
        <button class="srs-subject-btn ${activeSubject === '数学一-真题速刷' ? 'active' : ''}" data-subject="数学一-真题速刷" type="button">只看数一 (${metricVal(m1SpeedStat)})</button>
        <button class="srs-subject-btn ${activeSubject === '408-真题速刷' ? 'active' : ''}" data-subject="408-真题速刷" type="button">只看 408 (${metricVal(c408SpeedStat)})</button>
        <button class="srs-subject-btn ${activeSubject === '秒杀排除' ? 'active' : ''}" data-subject="秒杀排除" type="button">秒杀排除 (${metricVal(trickStat)})</button>
      </div>
    ` : '';

    let speedStageBarHtml = '';
    if (isSpeedView) {
      const modeTotalCount = facets ? facets.modeTotal : filteredDueCards.length;
      const objDueCount = facets ? facets.obj : filteredDueCards.filter(c => getSpeedQuestionKind(c) === 'obj').length;
      const frqDueCount = facets ? facets.frq : filteredDueCards.filter(c => getSpeedQuestionKind(c) === 'frq').length;
      const typeScopedTotal = facets ? facets.kindTotal : filteredDueCards.length;
      const mainFreqCount = facets ? facets.mainCount : filteredDueCards.filter(c => c.frequency !== '低频').length;
      const lowFreqCount = facets ? facets.lowCount : filteredDueCards.filter(c => c.frequency === '低频').length;
      const freqScopedTotal = facets ? facets.freqTotal : filteredDueCards.length;
      const unbrushedCount = facets ? facets.unbrushed : filteredDueCards.filter(c => getSpeedBrushStage(c) === 'unbrushed').length;
      const writtenBackCount = facets ? facets.written_back : filteredDueCards.filter(c => getSpeedBrushStage(c) === 'written_back').length;
      const pendingWbCount = facets ? facets.pending_wb : filteredDueCards.filter(c => getSpeedBrushStage(c) === 'pending_wb').length;
      speedStageBarHtml = `
        <div class="srs-speed-filter-wrap">
          ${math408ScopeBarHtml}
          <div class="srs-speed-stage-bar srs-speed-filter-bar-compact" role="tablist" aria-label="速刷组合筛选">
            <span class="srs-filter-label">筛选：</span>
            <button class="srs-subject-btn srs-speed-type-btn ${state.speedTypeFilter === 'all' ? 'active' : ''}" data-speed-type="all" type="button">全部 (${modeTotalCount})</button>
            <button class="srs-subject-btn srs-speed-type-btn ${state.speedTypeFilter === 'obj' ? 'active' : ''}" data-speed-type="obj" type="button">选填 (${objDueCount})</button>
            <button class="srs-subject-btn srs-speed-type-btn ${state.speedTypeFilter === 'frq' ? 'active' : ''}" data-speed-type="frq" type="button">大题 (${frqDueCount})</button>
            <span class="srs-filter-sep" aria-hidden="true"></span>
            <button class="srs-subject-btn srs-speed-freq-btn ${state.speedFreqFilter === 'main' ? 'active' : ''}" data-speed-freq="main" type="button">主频 (${mainFreqCount})</button>
            <button class="srs-subject-btn srs-speed-freq-btn ${state.speedFreqFilter === 'low' ? 'active' : ''}" data-speed-freq="low" type="button">低频 (${lowFreqCount})</button>
            <button class="srs-subject-btn srs-speed-freq-btn ${state.speedFreqFilter === 'all' ? 'active' : ''}" data-speed-freq="all" type="button">全频 (${typeScopedTotal})</button>
            <span class="srs-filter-sep" aria-hidden="true"></span>
            <button class="srs-subject-btn srs-speed-stage-btn ${state.speedStageFilter === 'all' ? 'active' : ''}" data-speed-stage="all" type="button">全部 (${freqScopedTotal})</button>
            <button class="srs-subject-btn srs-speed-stage-btn ${state.speedStageFilter === 'unbrushed' ? 'active' : ''}" data-speed-stage="unbrushed" type="button">未刷 (${unbrushedCount})</button>
            <button class="srs-subject-btn srs-speed-stage-btn ${state.speedStageFilter === 'written_back' ? 'active' : ''}" data-speed-stage="written_back" type="button">已回写 (${writtenBackCount})</button>
            ${pendingWbCount > 0 ? `<button class="srs-subject-btn srs-speed-stage-btn ${state.speedStageFilter === 'pending_wb' ? 'active' : ''}" data-speed-stage="pending_wb" type="button">待回写 (${pendingWbCount})</button>` : ''}
          </div>
        </div>
      `;
    } else if (math408ScopeBarHtml || politicsScopeBarHtml) {
      speedStageBarHtml = `<div class="srs-speed-filter-wrap">${math408ScopeBarHtml || politicsScopeBarHtml}</div>`;
    }

    const versionMismatchHtml = (stats.engineVersion && stats.engineVersion !== EXPECTED_CLIENT_VERSION)
      ? `<div id="srs-version-banner" class="srs-version-banner"><span>检测到记忆台后端已更新，当前浏览器标签页仍是旧缓存（继续刷可能触发旧逻辑）。</span><button id="btn-srs-reload-app" class="srs-primary-btn" type="button">立即刷新同步</button></div>`
      : '';

    const statusBarHtml = `
      ${versionMismatchHtml}
      <div id="srs-status-bar" class="srs-status-bar ${filtersCollapsed ? 'srs-filters-collapsed' : ''}">
        <div class="srs-subject-bar" role="tablist" aria-label="学科分类">
          ${subjectButtonsHtml}
        </div>
        ${speedStageBarHtml}
        <div class="srs-status-left">
          <div class="srs-view-tabs" role="tablist">
            <button id="btn-srs-tab-due" class="srs-tab-btn ${state.viewMode === 'due' ? 'active' : ''}" type="button">刷卡队列 (${dueCount})</button>
            <button id="btn-srs-tab-all" class="srs-tab-btn ${state.viewMode === 'all' ? 'active' : ''}" type="button">全部卡片 (${totalCount})</button>
          </div>
          <span class="srs-stat-pill">今日待过 <strong>${stats.todayRemainingCount ?? dueCount}</strong> 张</span>
          <span class="srs-stat-pill">今日已刷 <strong>${stats.reviewedTodayCount}</strong> 张</span>
          <span class="srs-stat-pill">已掌握 <strong>${stats.masteredCount || 0}</strong> 张</span>
          ${pendingWritebackCount > 0 ? `<button id="btn-srs-goto-pending-wb" class="srs-stat-pill srs-pending-writeback-pill srs-pending-wb-btn" type="button" title="点击直达全部待回写列表（含已归档）">待助手回写 <strong>${pendingWritebackCount}</strong> 题</button>` : ''}
          ${state.viewMode === 'due' && sessionSkippedCount > 0 ? `<button id="btn-srs-reset-session-skip" class="srs-stat-pill srs-session-skip-pill" type="button" title="点击立即恢复本轮暂过卡片顺序（刷新网页也会自动复原）">本轮暂过 <strong>${sessionSkippedCount}</strong> · 恢复</button>` : ''}
          ${state.viewMode === 'due' ? `
            <span id="srs-card-timer" class="srs-stat-pill srs-timer-pill" title="当前卡片用时">00:00</span>
            <span id="srs-today-time-pill" class="srs-stat-pill" title="今日累计刷卡时长">今日累计 ${formatDuration(baseElapsed)}</span>
          ` : ''}
          <button id="btn-srs-mobile-filter-toggle" class="srs-mobile-filter-toggle" type="button">${filtersCollapsed ? `展开筛选 (${escapeHtml(activeSubject)})` : '收起筛选'}</button>
        </div>
      </div>
    `;

    if (state.viewMode === 'all') {
      renderAllCardsView(statusBarHtml);
      return;
    }

    const card = filteredDueCards[0] || null;
    if (!card) {
      syncMobileViewportLock(false);
      const isStageFiltered = isSpeedView && (state.speedStageFilter !== 'all' || state.speedTypeFilter !== 'all') && dueCount > 0;
      container.innerHTML = `
        <div class="srs-workspace">
          ${statusBarHtml}
          <div class="srs-empty-box">
            <div class="srs-empty-title">${isStageFiltered ? '当前题型/进度分组下暂无待刷卡片' : '当前活跃队列已全部清空'}</div>
            <div class="srs-empty-meta">${isStageFiltered
              ? '当前分组下已无卡片，可点击下方按钮恢复“全部题型 / 全部活跃”或切换其他分组继续。'
              : `今日共刷 ${stats.reviewedTodayCount} 张，累计用时 ${formatDuration(baseElapsed)}。已掌握卡片可在“全部卡片”中随时放回队列。`}</div>
            <div class="srs-empty-actions">
              ${isStageFiltered
                ? '<button id="btn-srs-reset-stage" class="srs-primary-btn" type="button">查看全部题型与活跃</button>'
                : `<button id="btn-srs-goto-all" class="srs-primary-btn" type="button">浏览全部卡片 (${totalCount})</button>`}
              <a href="../" class="srs-secondary-btn">返回博客首页</a>
            </div>
          </div>
        </div>
      `;
      bindTabEvents();
      document.getElementById('btn-srs-reset-stage')?.addEventListener('click', async () => {
        state.speedStageFilter = 'all';
        state.speedTypeFilter = 'all';
        await loadDue();
      });
      document.getElementById('btn-srs-goto-all')?.addEventListener('click', async () => {
        state.viewMode = 'all';
        stopTimer();
        if (!state.allLoaded) {
          await loadAll();
        } else {
          render();
        }
      });
      return;
    }

    const modeText = escapeHtml(card.mode || '入口复测');
    const subjectText = escapeHtml(card.subject || '数学一');
    const entryLabelText = escapeHtml(resolveEntryLabel(card));
    const frontHtml = renderMath(card.front);
    const entryHtml = renderMath(card.entryHint || card.backEntry || '');
    const answerHtml = renderMath(card.answer || card.backSolution || '');
    const sourceText = escapeHtml(card.source || '');
    const goodSubText = (Number(card.streak) || 0) >= 1 ? '再过一次归档' : '+15';
    const speedBrush = isSpeedBrushCard(card);
    const sideDockHtml = renderSideNoteDock(card, { isSpeedDue: speedBrush });

    const skipBtnDisabled = filteredDueCards.length <= 1 ? 'disabled' : '';
    const skipBtnHtml = `<button id="btn-srs-skip-session" class="srs-secondary-btn srs-skip-session-btn" type="button" ${skipBtnDisabled} title="不改任何记录，仅在本轮打开期间先看下一张，刷新网页即复原">下一张 (仅本轮)</button>`;

    const cardHtml = `
      <div class="srs-card">
        <div class="srs-card-header">
          <div class="srs-all-badges">
            <span class="srs-subject-badge">${subjectText}</span>
            <span class="srs-mode-badge">${modeText}</span>
            ${renderSpeedKindBadge(card)}
            ${renderSpeedStageBadge(card)}
            ${renderFrontMetaBadges(card)}
          </div>
        </div>
        <div class="srs-card-front">
          <div class="srs-math-content">${frontHtml}</div>
          ${renderStopLineStrip(card)}
        </div>

        ${!state.flipped ? `
          <div class="srs-flip-bar">
            <button id="btn-srs-flip" class="srs-primary-btn" type="button">翻面核对 (Space)</button>
            ${skipBtnHtml}
          </div>
        ` : `
          <div class="srs-card-back">
            ${renderKnowledgePointBack(card)}
            <div class="srs-back-section">
              <div class="srs-back-label">${entryLabelText}</div>
              <div class="srs-math-content">${entryHtml}</div>
            </div>
            ${renderAnswerSections(card, answerHtml)}
            ${renderResolvedNotesBack(card)}
            ${sourceText ? `
              <details class="srs-source-details">
                <summary>来源信息</summary>
                <div class="srs-source-body">${sourceText}</div>
              </details>
            ` : ''}
            <div class="srs-rating-bar">
              <button class="srs-rate-btn rate-r" data-rating="R" type="button">
                <span>1 · 重来</span>
                <span class="srs-rate-sub">+3</span>
              </button>
              <button class="srs-rate-btn rate-h" data-rating="H" type="button">
                <span>2 · 困难</span>
                <span class="srs-rate-sub">+8</span>
              </button>
              <button class="srs-rate-btn rate-i" data-rating="I" type="button">
                <span>3 · 良好</span>
                <span class="srs-rate-sub">${goodSubText}</span>
              </button>
              <button class="srs-rate-btn rate-m" data-rating="M" type="button">
                <span>4 · 简单</span>
                <span class="srs-rate-sub">归档</span>
              </button>
            </div>
            <div class="srs-back-skip-row">
              ${skipBtnHtml}
            </div>
          </div>
        `}
      </div>
    `;

    container.innerHTML = `
      <div class="srs-workspace srs-workspace-wide">
        ${statusBarHtml}
        <div class="srs-speed-layout">${cardHtml}${sideDockHtml}</div>
      </div>
    `;

    syncMobileViewportLock(true, card);
    bindTabEvents();
    bindSideNoteDock(card, activeSubject, { isSpeedDue: speedBrush });

    document.getElementById('btn-srs-skip-session')?.addEventListener('click', () => {
      skipCardForSession(card);
    });
    document.getElementById('btn-srs-reset-session-skip')?.addEventListener('click', () => {
      state.sessionSkippedOrder = {};
      state.sessionSkipSeq = 0;
      state.flipped = false;
      state.inlineNoteCardId = null;
      state.inlineNoteDraft = '';
      render();
      startTimer();
    });

    if (!state.flipped) {
      document.getElementById('btn-srs-flip')?.addEventListener('click', () => {
        state.flipped = true;
        render();
        updateTimerDom();
      });
    } else {
      container.querySelectorAll('.srs-rate-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const rating = btn.getAttribute('data-rating');
          submitReview(rating);
        });
      });
    }
  }

  function handleKeydown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    if (e.target && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/i.test(e.target.tagName))) return;
    if (state.viewMode !== 'due' || state.submitting) return;
    const activeList = getActiveDueList();
    if (!activeList.length) return;

    if (!state.flipped && (e.code === 'Space' || e.key === ' ')) {
      e.preventDefault();
      state.flipped = true;
      render();
      updateTimerDom();
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('resize', () => {
      const activeCard = getCurrentDockCard();
      const hasDock = Boolean(activeCard);
      if (hasDock) syncMobileNoteDockDom(activeCard);
      syncMobileViewportLock(hasDock, activeCard);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', loadDue);
  } else {
    loadDue();
  }
  document.addEventListener('keydown', handleKeydown);
})();
