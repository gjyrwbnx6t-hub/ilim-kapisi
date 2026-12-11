export const XP_REWARDS = {
  REARAPCA_FIRST_LEARNED: 10,
  REARAPCA_REVIEW_EARLY: 5,
  REARAPCA_REVIEW_ADVANCED: 8,
  REARAPCA_MASTERED: 25,
  REARAPCA_ALREADY_KNOWN: 0,
  REARAPCA_DAILY_GOAL: 30,
  COURSE_VOCAB_COMPLETE: 15,
  COURSE_VOCAB_HIGH_SCORE_BONUS: 5,
  MINDMAP_WEEK: 10,
  BOOK_CHAPTER_COMPLETE: 15,
  BOOK_COMPLETE: 40,
  BOOK_QUIZ_COMPLETE: 15,
  STREAK_DAILY: 10,
  STREAK_DAILY_BONUS: 20,
};

export const STREAK_BONUS_THRESHOLD = 7;

/**
 * Bir sonraki seviyeye geçmek için gereken XP miktarı.
 * Seviye 1 -> 2: 100 XP, 2 -> 3: 160 XP, 3 -> 4: 240 XP...
 *
 * @param {number} level
 * @returns {number}
 */
export function xpRequiredForNextLevel(level) {
  const safeLevel = Math.max(1, Math.floor(level));
  const offset = safeLevel - 1;
  return 100 + offset * 50 + offset * offset * 10;
}

/**
 * Toplam XP değerinden sade seviye bilgisini ve mevcut seviyedeki ilerlemeyi hesaplar.
 *
 * @param {number} totalXp
 */
export function getLevelProgress(totalXp) {
  const safeXp = Math.max(0, Math.floor(Number.isFinite(totalXp) ? totalXp : 0));
  let level = 1;
  let remaining = safeXp;

  while (true) {
    const needed = xpRequiredForNextLevel(level);
    if (remaining < needed) {
      return {
        level,
        totalXp: safeXp,
        xpInCurrentLevel: remaining,
        xpForNextLevel: needed,
        progressPercent: Math.min(100, Math.round((remaining / needed) * 100)),
      };
    }
    remaining -= needed;
    level += 1;
  }
}

/**
 * @param {Date} date
 * @returns {string}
 */
export function toUtcDateKey(date) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * `YYYY-MM-DD` biçiminde geçerli bir takvim günü anahtarı döndürür.
 *
 * @param {unknown} value
 * @param {Date} [fallbackDate]
 * @returns {string}
 */
export function normalizeDateKey(value, fallbackDate = new Date()) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-").map(Number);
    const probe = new Date(Date.UTC(year, month - 1, day));
    if (
      probe.getUTCFullYear() === year &&
      probe.getUTCMonth() === month - 1 &&
      probe.getUTCDate() === day
    ) {
      return value;
    }
  }
  return toUtcDateKey(fallbackDate);
}

/**
 * @param {string} dateKey
 * @returns {number}
 */
function dateKeyToUtcMs(dateKey) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

/**
 * İki `YYYY-MM-DD` tarih anahtarı arasındaki tam gün farkı (`toKey - fromKey`).
 *
 * @param {string} fromKey
 * @param {string} toKey
 * @returns {number}
 */
export function diffDateKeys(fromKey, toKey) {
  return Math.round((dateKeyToUtcMs(toKey) - dateKeyToUtcMs(fromKey)) / 86400000);
}

/**
 * @param {string} dateKey
 * @param {number} days
 * @returns {string}
 */
export function addDaysToDateKey(dateKey, days) {
  return toUtcDateKey(new Date(dateKeyToUtcMs(dateKey) + days * 86400000));
}

/**
 * ISO-8601 takvim haftası anahtarı (Pazartesi başlangıçlı, örn. `2026-W50`).
 *
 * @param {string} dateKey
 * @returns {string}
 */
export function getIsoWeekKey(dateKey) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(
    ((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7,
  );
  return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

/**
 * @typedef {{
 *   currentStreak: number;
 *   longestStreak: number;
 *   lastActiveDate: string | null;
 *   freezeUsedWeek: string | null;
 *   lastFreezeDate: string | null;
 * }} StreakState
 */

/**
 * Yeni bir aktif çalışma gününü seri durumuna uygular.
 * Haftada 1 kez, tam 1 gün boşluk (`diff === 2`) oluştuğunda seri otomatik
 * olarak korunur (freeze).
 *
 * @param {StreakState} state
 * @param {string} activeDateKey
 */
export function applyActivityDateToStreak(state, activeDateKey) {
  const currentStreak = Math.max(0, state.currentStreak || 0);
  const longestStreak = Math.max(currentStreak, state.longestStreak || 0);
  const lastActiveDate = state.lastActiveDate || null;
  const freezeUsedWeek = state.freezeUsedWeek || null;
  const lastFreezeDate = state.lastFreezeDate || null;

  if (!lastActiveDate) {
    return {
      currentStreak: 1,
      longestStreak: Math.max(longestStreak, 1),
      lastActiveDate: activeDateKey,
      freezeUsedWeek,
      lastFreezeDate,
      incremented: true,
      freezeUsed: false,
      missedDate: null,
    };
  }

  const diff = diffDateKeys(lastActiveDate, activeDateKey);

  if (diff <= 0) {
    return {
      currentStreak,
      longestStreak,
      lastActiveDate,
      freezeUsedWeek,
      lastFreezeDate,
      incremented: false,
      freezeUsed: false,
      missedDate: null,
    };
  }

  if (diff === 1) {
    const nextStreak = currentStreak + 1;
    return {
      currentStreak: nextStreak,
      longestStreak: Math.max(longestStreak, nextStreak),
      lastActiveDate: activeDateKey,
      freezeUsedWeek,
      lastFreezeDate,
      incremented: true,
      freezeUsed: false,
      missedDate: null,
    };
  }

  if (diff === 2) {
    const currentWeek = getIsoWeekKey(activeDateKey);
    if (freezeUsedWeek !== currentWeek) {
      const nextStreak = currentStreak + 1;
      const missedDate = addDaysToDateKey(lastActiveDate, 1);
      return {
        currentStreak: nextStreak,
        longestStreak: Math.max(longestStreak, nextStreak),
        lastActiveDate: activeDateKey,
        freezeUsedWeek: currentWeek,
        lastFreezeDate: missedDate,
        incremented: true,
        freezeUsed: true,
        missedDate,
      };
    }
  }

  return {
    currentStreak: 1,
    longestStreak: Math.max(longestStreak, 1),
    lastActiveDate: activeDateKey,
    freezeUsedWeek,
    lastFreezeDate,
    incremented: true,
    freezeUsed: false,
    missedDate: null,
  };
}

/**
 * Veritabanını değiştirmeden arayüzde gösterilecek güncel seri durumunu hesaplar.
 *
 * @param {StreakState} state
 * @param {string} todayKey
 */
export function getEffectiveStreakView(state, todayKey) {
  const currentWeek = getIsoWeekKey(todayKey);
  const freezeAvailableThisWeek = state.freezeUsedWeek !== currentWeek;
  const longestStreak = Math.max(0, state.longestStreak || 0);

  if (!state.lastActiveDate || !state.currentStreak || state.currentStreak <= 0) {
    return {
      effectiveStreak: 0,
      longestStreak,
      activeToday: false,
      atRiskWithFreeze: false,
      freezeAvailableThisWeek,
      lastActiveDate: state.lastActiveDate ?? null,
      lastFreezeDate: state.lastFreezeDate ?? null,
    };
  }

  const diff = diffDateKeys(state.lastActiveDate, todayKey);

  if (diff <= 0) {
    return {
      effectiveStreak: state.currentStreak,
      longestStreak,
      activeToday: true,
      atRiskWithFreeze: false,
      freezeAvailableThisWeek,
      lastActiveDate: state.lastActiveDate,
      lastFreezeDate: state.lastFreezeDate ?? null,
    };
  }

  if (diff === 1) {
    return {
      effectiveStreak: state.currentStreak,
      longestStreak,
      activeToday: false,
      atRiskWithFreeze: false,
      freezeAvailableThisWeek,
      lastActiveDate: state.lastActiveDate,
      lastFreezeDate: state.lastFreezeDate ?? null,
    };
  }

  if (diff === 2 && freezeAvailableThisWeek) {
    return {
      effectiveStreak: state.currentStreak,
      longestStreak,
      activeToday: false,
      atRiskWithFreeze: true,
      freezeAvailableThisWeek: true,
      lastActiveDate: state.lastActiveDate,
      lastFreezeDate: state.lastFreezeDate ?? null,
    };
  }

  return {
    effectiveStreak: 0,
    longestStreak,
    activeToday: false,
    atRiskWithFreeze: false,
    freezeAvailableThisWeek,
    lastActiveDate: state.lastActiveDate,
    lastFreezeDate: state.lastFreezeDate ?? null,
  };
}

/**
 * Rearapça eylemi için kazanılacak XP ve tekil anahtarı (`dedupeKey`) döner.
 *
 * @param {{ action: string; wordId: string; reviewStage?: number | null }} params
 */
export function getRearapcaXpAward({ action, wordId, reviewStage = 0 }) {
  if (!wordId) return null;

  if (action === "first_learned") {
    return {
      source: "rearapca",
      action: "first_learned",
      amount: XP_REWARDS.REARAPCA_FIRST_LEARNED,
      dedupeKey: `rearapca:first_learned:${wordId}`,
    };
  }

  if (action === "review_success") {
    const stage = Math.max(1, Math.floor(Number(reviewStage) || 1));
    const amount =
      stage >= 4
        ? XP_REWARDS.REARAPCA_REVIEW_ADVANCED
        : XP_REWARDS.REARAPCA_REVIEW_EARLY;
    return {
      source: "rearapca",
      action: "review_success",
      amount,
      dedupeKey: `rearapca:review:${wordId}:s${stage}`,
    };
  }

  if (action === "mastered") {
    return {
      source: "rearapca",
      action: "mastered",
      amount: XP_REWARDS.REARAPCA_MASTERED,
      dedupeKey: `rearapca:mastered:${wordId}`,
    };
  }

  // already_known, learning_started, incorrect -> 0 XP
  return null;
}

/**
 * Ders kelime antrenörü ünite testi tamamlama XP hesabı.
 *
 * @param {{
 *   courseSlug?: string | null;
 *   unitId?: string | null;
 *   score?: number | null;
 *   wordCount?: number | null;
 *   dateKey: string;
 * }} params
 */
export function getCourseVocabXpAward({
  courseSlug,
  unitId,
  score,
  wordCount,
  dateKey,
}) {
  if (!courseSlug || typeof score !== "number" || !Number.isFinite(score)) {
    return null;
  }

  const maxScore =
    typeof wordCount === "number" && wordCount > 0 ? wordCount * 10 : null;
  const percent = maxScore
    ? Math.round((score / maxScore) * 100)
    : score >= 80
      ? 80
      : 0;
  const highScore = percent >= 80;
  const amount =
    XP_REWARDS.COURSE_VOCAB_COMPLETE +
    (highScore ? XP_REWARDS.COURSE_VOCAB_HIGH_SCORE_BONUS : 0);
  const safeUnit = unitId || "genel";

  return {
    source: "course_vocab",
    action: highScore ? "unit_test_high_score" : "unit_test",
    amount,
    dedupeKey: `course_vocab:${courseSlug}:${safeUnit}:${dateKey}`,
  };
}

/**
 * Zihin şeması hafta keşfi XP hesabı.
 *
 * @param {{ courseSlug?: string | null; unitId?: string | null; weekNumber?: number | null }} params
 */
export function getMindmapXpAward({ courseSlug, unitId, weekNumber }) {
  if (!courseSlug) return null;
  const weekKey =
    unitId || (typeof weekNumber === "number" && weekNumber > 0 ? `w${weekNumber}` : null);
  if (!weekKey) return null;

  return {
    source: "mindmap",
    action: "week_explored",
    amount: XP_REWARDS.MINDMAP_WEEK,
    dedupeKey: `mindmap:${courseSlug}:${weekKey}`,
  };
}

/**
 * Günlük seri bonusu XP hesabı.
 *
 * @param {{ currentStreak: number; dateKey: string }} params
 */
export function getStreakXpAward({ currentStreak, dateKey }) {
  const amount =
    currentStreak >= STREAK_BONUS_THRESHOLD
      ? XP_REWARDS.STREAK_DAILY_BONUS
      : XP_REWARDS.STREAK_DAILY;
  return {
    source: "streak",
    action: currentStreak >= STREAK_BONUS_THRESHOLD ? "daily_streak_bonus" : "daily_streak",
    amount,
    dedupeKey: `streak:${dateKey}`,
  };
}

/**
 * Günlük Rearapça hedef tamamlama XP hesabı.
 *
 * @param {string} dateKey
 */
export function getDailyGoalXpAward(dateKey) {
  return {
    source: "rearapca",
    action: "daily_goal",
    amount: XP_REWARDS.REARAPCA_DAILY_GOAL,
    dedupeKey: `rearapca:daily_goal:${dateKey}`,
  };
}

/**
 * Kitap bölümü tamamlama XP ödülü.
 */
export function getReadingChapterXpAward({ madrasaSlug, bookSlug, chapterId }) {
  if (!madrasaSlug || !bookSlug || !chapterId) return null;
  return {
    source: "reading",
    action: "chapter_complete",
    amount: XP_REWARDS.BOOK_CHAPTER_COMPLETE,
    dedupeKey: `reading:chapter:${madrasaSlug}:${bookSlug}:${chapterId}`,
  };
}

/**
 * Kitap tamamlama XP ödülü.
 */
export function getReadingBookXpAward({ madrasaSlug, bookSlug }) {
  if (!madrasaSlug || !bookSlug) return null;
  return {
    source: "reading",
    action: "book_complete",
    amount: XP_REWARDS.BOOK_COMPLETE,
    dedupeKey: `reading:book:${madrasaSlug}:${bookSlug}`,
  };
}

/**
 * Kitap kavrama testi tamamlama XP ödülü.
 */
export function getReadingQuizXpAward({ madrasaSlug, bookSlug }) {
  if (!madrasaSlug || !bookSlug) return null;
  return {
    source: "reading",
    action: "quiz_complete",
    amount: XP_REWARDS.BOOK_QUIZ_COMPLETE,
    dedupeKey: `reading:quiz:${madrasaSlug}:${bookSlug}`,
  };
}

/**
 * @typedef {{
 *   learnedWords: number;
 *   masteredWords: number;
 *   totalReviews: number;
 *   longestStreak: number;
 *   dailyGoalsCompleted: number;
 *   completedPacks: number;
 *   mindmapWeeks: number;
 *   courseVocabTests: number;
 *   activeModulesCount: number;
 *   completedChapters?: number;
 *   completedBooks?: number;
 *   personalWords?: number;
 * }} GamificationMetrics
 */

/**
 * @type {Array<{
 *   id: string;
 *   metric: keyof GamificationMetrics;
 *   target: number;
 * }>}
 */
export const BADGE_RULES = [
  // Başlangıç (4)
  { id: "first_word", metric: "learnedWords", target: 1 },
  { id: "first_review", metric: "totalReviews", target: 1 },
  { id: "first_mindmap", metric: "mindmapWeeks", target: 1 },
  { id: "first_course_vocab", metric: "courseVocabTests", target: 1 },

  // Öğrenilen Kelime (5)
  { id: "words_25", metric: "learnedWords", target: 25 },
  { id: "words_100", metric: "learnedWords", target: 100 },
  { id: "words_500", metric: "learnedWords", target: 500 },
  { id: "words_1000", metric: "learnedWords", target: 1000 },
  { id: "words_5000", metric: "learnedWords", target: 5000 },

  // Ezberlenen Kelime (4)
  { id: "mastered_10", metric: "masteredWords", target: 10 },
  { id: "mastered_50", metric: "masteredWords", target: 50 },
  { id: "mastered_250", metric: "masteredWords", target: 250 },
  { id: "mastered_1000", metric: "masteredWords", target: 1000 },

  // İstikrar / Seri (5)
  { id: "streak_3", metric: "longestStreak", target: 3 },
  { id: "streak_7", metric: "longestStreak", target: 7 },
  { id: "streak_14", metric: "longestStreak", target: 14 },
  { id: "streak_30", metric: "longestStreak", target: 30 },
  { id: "streak_100", metric: "longestStreak", target: 100 },

  // Disiplin & Çok Yönlülük (5)
  { id: "daily_goal_1", metric: "dailyGoalsCompleted", target: 1 },
  { id: "daily_goal_7", metric: "dailyGoalsCompleted", target: 7 },
  { id: "daily_goal_30", metric: "dailyGoalsCompleted", target: 30 },
  { id: "pack_completed", metric: "completedPacks", target: 1 },
  { id: "versatile_scholar", metric: "activeModulesCount", target: 3 },

  // Kitap Okuma (4)
  { id: "first_chapter", metric: "completedChapters", target: 1 },
  { id: "first_book", metric: "completedBooks", target: 1 },
  { id: "books_5", metric: "completedBooks", target: 5 },
  { id: "personal_words_10", metric: "personalWords", target: 10 },
];

/**
 * Metriklere göre her rozetin kilit durumunu ve ilerleme yüzdesini değerlendirir.
 *
 * @param {GamificationMetrics} metrics
 * @param {Map<string, string>} [unlockedAtById]
 */
export function evaluateBadges(metrics, unlockedAtById = new Map()) {
  return BADGE_RULES.map((rule) => {
    const current = Math.max(0, Number(metrics[rule.metric]) || 0);
    const unlockedAt = unlockedAtById.get(rule.id) ?? null;
    const unlocked = unlockedAt !== null || current >= rule.target;
    const progressPercent = Math.min(
      100,
      Math.round((Math.min(current, rule.target) / rule.target) * 100),
    );

    return {
      id: rule.id,
      current,
      target: rule.target,
      unlocked,
      unlockedAt,
      progressPercent,
    };
  });
}

/**
 * Mevcut `activity_events` ve `rearapca_word_progress` geçmişinden başlangıç
 * XP defterini, seri durumunu ve hak edilen rozetleri deterministik olarak hesaplar.
 *
 * @param {{
 *   events: Array<{
 *     type: string;
 *     course_slug?: string | null;
 *     unit_id?: string | null;
 *     score?: number | null;
 *     metadata?: Record<string, unknown> | null;
 *     created_at: string;
 *   }>;
 *   snapshots: Array<{
 *     word_id: string;
 *     status: string;
 *     review_stage: number;
 *     first_learned_at: string | null;
 *     last_reviewed_at: string | null;
 *     correct_count: number;
 *   }>;
 *   dailyGoal?: number;
 *   completedPacks?: number;
 *   resolveUnitWordCount?: (courseSlug: string, unitId: string) => number | null;
 * }} params
 */
export function computeBackfillFromHistory({
  events,
  snapshots,
  dailyGoal = 15,
  completedPacks = 0,
  resolveUnitWordCount,
}) {
  const sortedEvents = [...events].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );

  /** @type {Map<string, { source: string; action: string; amount: number; dedupeKey: string; createdAt: string; metadata?: Record<string, unknown> }>} */
  const ledgerByKey = new Map();
  /** @type {Set<string>} */
  const activeDateKeys = new Set();
  /** @type {Map<string, Set<string>>} */
  const learnedWordsByDate = new Map();
  /** @type {Set<string>} */
  const mindmapWeekKeys = new Set();

  let eventReviews = 0;
  let courseVocabTests = 0;
  let hasRearapca = false;

  const addLedger = (entry, createdAt, metadata) => {
    if (!entry || entry.amount <= 0) return;
    if (ledgerByKey.has(entry.dedupeKey)) return;
    ledgerByKey.set(entry.dedupeKey, {
      ...entry,
      createdAt,
      metadata,
    });
  };

  for (const event of sortedEvents) {
    const eventDate = new Date(event.created_at);
    if (!Number.isFinite(eventDate.getTime())) continue;
    const dateKey = toUtcDateKey(eventDate);
    const meta = event.metadata ?? {};

    if (event.type === "vocab" && meta.source === "rearapca") {
      const action = typeof meta.action === "string" ? meta.action : "";
      const wordId = typeof meta.wordId === "string" ? meta.wordId : "";
      const reviewStage =
        typeof meta.reviewStage === "number" ? meta.reviewStage : 0;

      if (action === "first_learned" || action === "review_success" || action === "mastered") {
        hasRearapca = true;
        activeDateKeys.add(dateKey);

        if (action === "first_learned" && wordId) {
          const set = learnedWordsByDate.get(dateKey) ?? new Set();
          set.add(wordId);
          learnedWordsByDate.set(dateKey, set);
        }
        if (action === "review_success" || action === "mastered") {
          eventReviews += 1;
        }

        const award = getRearapcaXpAward({ action, wordId, reviewStage });
        addLedger(award, event.created_at, {
          courseSlug: event.course_slug ?? null,
          wordId,
        });
      }
      continue;
    }

    if (
      event.type === "vocab" &&
      meta.source !== "rearapca" &&
      typeof event.score === "number"
    ) {
      courseVocabTests += 1;
      activeDateKeys.add(dateKey);

      const metaWordCount =
        typeof meta.wordCount === "number" ? meta.wordCount : null;
      const resolvedWordCount =
        metaWordCount ??
        (event.course_slug && event.unit_id && resolveUnitWordCount
          ? resolveUnitWordCount(event.course_slug, event.unit_id)
          : null);

      const award = getCourseVocabXpAward({
        courseSlug: event.course_slug,
        unitId: event.unit_id,
        score: event.score,
        wordCount: resolvedWordCount,
        dateKey,
      });
      addLedger(award, event.created_at, {
        courseSlug: event.course_slug ?? null,
        unitId: event.unit_id ?? null,
        score: event.score,
      });
      continue;
    }

    if (event.type === "mindmap") {
      const weekIndex =
        typeof meta.weekIndex === "number" ? meta.weekIndex + 1 : null;
      const award = getMindmapXpAward({
        courseSlug: event.course_slug,
        unitId: event.unit_id,
        weekNumber: weekIndex,
      });
      if (award) {
        mindmapWeekKeys.add(award.dedupeKey);
        activeDateKeys.add(dateKey);
        addLedger(award, event.created_at, {
          courseSlug: event.course_slug ?? null,
          unitId: event.unit_id ?? null,
        });
      }
    }
  }

  // Olay geçmişi silinmiş olsa bile snapshot'taki öğrenilmiş/ezberlenmiş kelimeleri koru
  for (const snapshot of snapshots) {
    if (!snapshot.first_learned_at) continue;
    hasRearapca = true;
    const learnedDate = new Date(snapshot.first_learned_at);
    const learnedIso = Number.isFinite(learnedDate.getTime())
      ? snapshot.first_learned_at
      : new Date().toISOString();
    const learnedDateKey = Number.isFinite(learnedDate.getTime())
      ? toUtcDateKey(learnedDate)
      : null;

    if (learnedDateKey) {
      activeDateKeys.add(learnedDateKey);
      const set = learnedWordsByDate.get(learnedDateKey) ?? new Set();
      set.add(snapshot.word_id);
      learnedWordsByDate.set(learnedDateKey, set);
    }

    addLedger(
      getRearapcaXpAward({ action: "first_learned", wordId: snapshot.word_id }),
      learnedIso,
      { wordId: snapshot.word_id },
    );

    if (snapshot.status === "mastered") {
      addLedger(
        getRearapcaXpAward({ action: "mastered", wordId: snapshot.word_id }),
        snapshot.last_reviewed_at ?? learnedIso,
        { wordId: snapshot.word_id },
      );
    }
  }

  // Günlük hedef ödülleri
  const safeDailyGoal = Math.max(1, Math.floor(dailyGoal || 15));
  let dailyGoalsCompleted = 0;
  for (const [dateKey, wordSet] of [...learnedWordsByDate.entries()].sort()) {
    if (wordSet.size >= safeDailyGoal) {
      dailyGoalsCompleted += 1;
      addLedger(getDailyGoalXpAward(dateKey), `${dateKey}T23:59:00.000Z`, {
        dateKey,
        learnedCount: wordSet.size,
      });
    }
  }

  // Günlük seri + haftalık 1 freeze hesabı
  /** @type {StreakState} */
  let streakState = {
    currentStreak: 0,
    longestStreak: 0,
    lastActiveDate: null,
    freezeUsedWeek: null,
    lastFreezeDate: null,
  };

  for (const dateKey of [...activeDateKeys].sort()) {
    const next = applyActivityDateToStreak(streakState, dateKey);
    streakState = {
      currentStreak: next.currentStreak,
      longestStreak: next.longestStreak,
      lastActiveDate: next.lastActiveDate,
      freezeUsedWeek: next.freezeUsedWeek,
      lastFreezeDate: next.lastFreezeDate,
    };
    if (next.incremented) {
      addLedger(
        getStreakXpAward({ currentStreak: next.currentStreak, dateKey }),
        `${dateKey}T12:00:00.000Z`,
        { dateKey, streak: next.currentStreak, freezeUsed: next.freezeUsed },
      );
    }
  }

  const ledgerEntries = [...ledgerByKey.values()].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );
  const totalXp = ledgerEntries.reduce((sum, entry) => sum + entry.amount, 0);
  const levelInfo = getLevelProgress(totalXp);

  const learnedWords = snapshots.filter((s) => s.first_learned_at !== null).length;
  const masteredWords = snapshots.filter(
    (s) => s.status === "mastered" && s.first_learned_at !== null,
  ).length;
  const snapshotReviews = snapshots.reduce(
    (sum, s) =>
      sum + (s.first_learned_at !== null ? Math.max(0, (s.correct_count || 0) - 1) : 0),
    0,
  );
  const activeModulesCount =
    (hasRearapca || learnedWords > 0 ? 1 : 0) +
    (courseVocabTests > 0 ? 1 : 0) +
    (mindmapWeekKeys.size > 0 ? 1 : 0);

  /** @type {GamificationMetrics} */
  const metrics = {
    learnedWords,
    masteredWords,
    totalReviews: Math.max(eventReviews, snapshotReviews),
    longestStreak: streakState.longestStreak,
    dailyGoalsCompleted,
    completedPacks,
    mindmapWeeks: mindmapWeekKeys.size,
    courseVocabTests,
    activeModulesCount,
  };

  const unlockedBadgeIds = evaluateBadges(metrics)
    .filter((badge) => badge.unlocked)
    .map((badge) => badge.id);

  return {
    totalXp,
    level: levelInfo.level,
    streakState,
    ledgerEntries,
    metrics,
    unlockedBadgeIds,
  };
}
