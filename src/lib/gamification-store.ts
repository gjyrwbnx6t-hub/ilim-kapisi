import type { createClient } from "@/lib/supabase/server";
import type {
  ActivityEvent,
  UserBadgeRow,
  UserGamificationRow,
  XpLedgerRow,
} from "@/lib/supabase/types";
import { BADGES, getBadgeById } from "@/data/badges";
import { getVocabulary } from "@/lib/content";
import { buildCourseProgressStatsFromSnapshots } from "@/lib/rearapca-course-progress";
import {
  REARAPCA_DAILY_GOAL_COURSE,
  REARAPCA_DAILY_GOAL_MODULE,
  clampDailyGoal,
} from "@/lib/rearapca-daily-goal";
import {
  fetchAllActivityEvents,
  fetchRearapcaProgressSnapshots,
} from "@/lib/rearapca-progress-store";
import { DEFAULT_REARAPCA_DAILY_GOAL } from "@/lib/rearapca-srs.mjs";
import { fetchUserReadingStatsSummary } from "@/lib/book-reading-store";
import {
  fetchAllPages,
  isMissingTableError,
  type SupabaseErrorLike,
} from "@/lib/supabase/paginate.mjs";
import {
  applyActivityDateToStreak,
  computeBackfillFromHistory,
  evaluateBadges,
  getCourseVocabXpAward,
  getDailyGoalXpAward,
  getEffectiveStreakView,
  getLevelProgress,
  getMindmapXpAward,
  getReadingBookXpAward,
  getReadingChapterXpAward,
  getReadingQuizXpAward,
  getRearapcaXpAward,
  getStreakXpAward,
  normalizeDateKey,
  type GamificationMetrics,
  type StreakState,
} from "@/lib/gamification.mjs";
import type {
  GamificationCompactSummary,
  GamificationRewardDelta,
  GamificationSummary,
} from "@/lib/gamification-types";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export const GAMIFICATION_TABLE = "user_gamification";
export const XP_LEDGER_TABLE = "xp_ledger";
export const USER_BADGES_TABLE = "user_badges";

function isMissingGamificationError(error: SupabaseErrorLike | null | undefined) {
  return (
    isMissingTableError(error, GAMIFICATION_TABLE) ||
    isMissingTableError(error, XP_LEDGER_TABLE) ||
    isMissingTableError(error, USER_BADGES_TABLE)
  );
}

function emptyGamificationSummary(enabled: boolean): GamificationSummary {
  return {
    enabled,
    totalXp: 0,
    level: 1,
    xpInCurrentLevel: 0,
    xpForNextLevel: 100,
    progressPercent: 0,
    effectiveStreak: 0,
    longestStreak: 0,
    activeToday: false,
    atRiskWithFreeze: false,
    freezeAvailableThisWeek: true,
    lastActiveDate: null,
    lastFreezeDate: null,
    unlockedBadgeCount: 0,
    totalBadgeCount: BADGES.length,
    badges: BADGES.map((badge) => ({
      ...badge,
      current: 0,
      unlocked: false,
      unlockedAt: null,
      progressPercent: 0,
    })),
    recentLedger: [],
  };
}

function resolveUnitWordCount(courseSlug: string, unitId: string): number | null {
  const vocab = getVocabulary(courseSlug);
  if (!vocab) return null;
  const unit = vocab.units.find((entry) => entry.id === unitId);
  return unit ? unit.words.length : null;
}

async function readUserDailyGoal(
  supabase: SupabaseServerClient,
  userId: string,
): Promise<number> {
  const { data } = await supabase
    .from("study_progress")
    .select("percent")
    .eq("user_id", userId)
    .eq("course_slug", REARAPCA_DAILY_GOAL_COURSE)
    .eq("module", REARAPCA_DAILY_GOAL_MODULE)
    .maybeSingle();

  return typeof data?.percent === "number"
    ? clampDailyGoal(data.percent)
    : DEFAULT_REARAPCA_DAILY_GOAL;
}

async function readAuthoritativeTotalXp(
  supabase: SupabaseServerClient,
  fallbackTotal: number,
): Promise<number> {
  const { data, error } = await supabase.rpc("get_my_total_xp");
  if (!error && typeof data === "number" && Number.isFinite(data)) {
    return Math.max(0, Math.floor(data));
  }
  return Math.max(0, Math.floor(fallbackTotal));
}

async function computeMetricsForUser(
  supabase: SupabaseServerClient,
  userId: string,
  longestStreak: number,
  options: { skipPackCheck?: boolean } = {},
): Promise<{
  metrics: GamificationMetrics;
  error: SupabaseErrorLike | null;
}> {
  const [
    learnedCountRes,
    masteredCountRes,
    reviewCountRes,
    mindmapCountRes,
    courseVocabCountRes,
    dailyGoalCountRes,
    snapshotsRes,
    readingStats,
  ] = await Promise.all([
    supabase
      .from("rearapca_word_progress")
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId)
      .not("first_learned_at", "is", null),
    supabase
      .from("rearapca_word_progress")
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("status", "mastered")
      .not("first_learned_at", "is", null),
    supabase
      .from(XP_LEDGER_TABLE)
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("source", "rearapca")
      .in("action", ["review_success", "mastered"]),
    supabase
      .from(XP_LEDGER_TABLE)
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("source", "mindmap"),
    supabase
      .from("activity_events")
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("type", "vocab")
      .not("score", "is", null),
    supabase
      .from(XP_LEDGER_TABLE)
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("action", "daily_goal"),
    options.skipPackCheck
      ? Promise.resolve(null)
      : fetchRearapcaProgressSnapshots(supabase, userId),
    fetchUserReadingStatsSummary(supabase, userId),
  ]);

  // rearapca_word_progress henüz oluşturulmamışsa snapshots üzerinden fallback hesapla
  let learnedWords = learnedCountRes.count ?? 0;
  let masteredWords = masteredCountRes.count ?? 0;
  let completedPacks = options.skipPackCheck ? 1 : 0;

  if (learnedCountRes.error || masteredCountRes.error) {
    const fallbackSnapshots =
      snapshotsRes ?? (await fetchRearapcaProgressSnapshots(supabase, userId));
    learnedWords = fallbackSnapshots.snapshots.filter(
      (s) => s.first_learned_at !== null,
    ).length;
    masteredWords = fallbackSnapshots.snapshots.filter(
      (s) => s.status === "mastered" && s.first_learned_at !== null,
    ).length;
    if (!options.skipPackCheck) {
      completedPacks = buildCourseProgressStatsFromSnapshots(
        fallbackSnapshots.snapshots,
      ).filter((c) => c.percent >= 100).length;
    }
  } else if (!options.skipPackCheck && snapshotsRes) {
    completedPacks = buildCourseProgressStatsFromSnapshots(
      snapshotsRes.snapshots,
    ).filter((c) => c.percent >= 100).length;
  }

  const totalReviews = reviewCountRes.count ?? 0;
  const mindmapWeeks = mindmapCountRes.count ?? 0;
  const courseVocabTests = courseVocabCountRes.count ?? 0;
  const dailyGoalsCompleted = dailyGoalCountRes.count ?? 0;
  const activeModulesCount =
    (learnedWords > 0 || totalReviews > 0 ? 1 : 0) +
    (courseVocabTests > 0 ? 1 : 0) +
    (mindmapWeeks > 0 ? 1 : 0);

  return {
    metrics: {
      learnedWords,
      masteredWords,
      totalReviews,
      longestStreak,
      dailyGoalsCompleted,
      completedPacks,
      mindmapWeeks,
      courseVocabTests,
      activeModulesCount,
      completedChapters: readingStats.completedChaptersCount,
      completedBooks: readingStats.completedBooksCount,
      personalWords: readingStats.personalWordsCount,
    },
    error: null,
  };
}

/**
 * Kullanıcının mevcut `user_gamification` kaydını getirir; henüz backfill
 * yapılmadıysa (ve kendi hesabıysa) geçmiş çalışmalardan başlangıç XP,
 * seri ve rozetlerini tek seferde hesaplayıp veritabanına yazar.
 */
async function ensureUserGamificationRow(
  supabase: SupabaseServerClient,
  targetUserId: string,
  canWrite: boolean,
): Promise<{
  row: UserGamificationRow | null;
  available: boolean;
  error: SupabaseErrorLike | null;
}> {
  const { data, error } = await supabase
    .from(GAMIFICATION_TABLE)
    .select("*")
    .eq("user_id", targetUserId)
    .maybeSingle();

  if (error) {
    if (isMissingGamificationError(error)) {
      return { row: null, available: false, error: null };
    }
    return { row: null, available: true, error };
  }

  const existing = (data as UserGamificationRow | null) ?? null;
  if (existing?.backfilled_at) {
    return { row: existing, available: true, error: null };
  }

  if (!canWrite) {
    return { row: existing, available: true, error: null };
  }

  // Geçmiş Rearapça ve ders çalışmalarından tek seferlik backfill
  const [snapshotsResult, eventsResult, dailyGoal] = await Promise.all([
    fetchRearapcaProgressSnapshots(supabase, targetUserId),
    fetchAllActivityEvents(supabase, { userId: targetUserId, ascending: true }),
    readUserDailyGoal(supabase, targetUserId),
  ]);

  if (snapshotsResult.error || eventsResult.error) {
    return {
      row: existing,
      available: true,
      error: snapshotsResult.error ?? eventsResult.error,
    };
  }

  const courseStats = buildCourseProgressStatsFromSnapshots(
    snapshotsResult.snapshots,
  );
  const completedPacks = courseStats.filter((c) => c.percent >= 100).length;

  const backfill = computeBackfillFromHistory({
    events: eventsResult.data,
    snapshots: snapshotsResult.snapshots,
    dailyGoal,
    completedPacks,
    resolveUnitWordCount,
  });

  // Ledger kayıtlarını 500'lük parçalar halinde ekle (idempotent)
  for (let i = 0; i < backfill.ledgerEntries.length; i += 500) {
    const chunk = backfill.ledgerEntries.slice(i, i + 500).map((entry) => ({
      user_id: targetUserId,
      source: entry.source,
      action: entry.action,
      amount: entry.amount,
      dedupe_key: entry.dedupeKey,
      metadata: entry.metadata ?? null,
      created_at: entry.createdAt,
    }));

    const { error: ledgerError } = await supabase
      .from(XP_LEDGER_TABLE)
      .upsert(chunk, {
        onConflict: "user_id,dedupe_key",
        ignoreDuplicates: true,
      });

    if (ledgerError) {
      if (isMissingGamificationError(ledgerError)) {
        return { row: null, available: false, error: null };
      }
      return { row: existing, available: true, error: ledgerError };
    }
  }

  if (backfill.unlockedBadgeIds.length > 0) {
    const badgeRows = backfill.unlockedBadgeIds.map((badgeId) => ({
      user_id: targetUserId,
      badge_id: badgeId,
    }));
    const { error: badgeError } = await supabase
      .from(USER_BADGES_TABLE)
      .upsert(badgeRows, {
        onConflict: "user_id,badge_id",
        ignoreDuplicates: true,
      });

    if (badgeError && !isMissingGamificationError(badgeError)) {
      return { row: existing, available: true, error: badgeError };
    }
  }

  // Gerçek toplam XP'yi defterden yeniden toplayarak eşzamanlı isteklerde tutarlılık sağla
  const allLedger = await fetchAllPages<{ amount: number }>((from, to) =>
    supabase
      .from(XP_LEDGER_TABLE)
      .select("amount")
      .eq("user_id", targetUserId)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to),
  );

  const authoritativeTotalXp = allLedger.error
    ? backfill.totalXp
    : allLedger.data.reduce((sum, entry) => sum + (entry.amount || 0), 0);
  const levelInfo = getLevelProgress(authoritativeTotalXp);

  const nowIso = new Date().toISOString();
  const nextRow: UserGamificationRow = {
    user_id: targetUserId,
    total_xp: authoritativeTotalXp,
    level: levelInfo.level,
    current_streak: Math.max(
      existing?.current_streak ?? 0,
      backfill.streakState.currentStreak,
    ),
    longest_streak: Math.max(
      existing?.longest_streak ?? 0,
      backfill.streakState.longestStreak,
    ),
    last_active_date:
      backfill.streakState.lastActiveDate ?? existing?.last_active_date ?? null,
    freeze_used_week:
      backfill.streakState.freezeUsedWeek ?? existing?.freeze_used_week ?? null,
    last_freeze_date:
      backfill.streakState.lastFreezeDate ?? existing?.last_freeze_date ?? null,
    backfilled_at: nowIso,
    updated_at: nowIso,
  };

  const { error: upsertError } = await supabase
    .from(GAMIFICATION_TABLE)
    .upsert(nextRow, { onConflict: "user_id" });

  if (upsertError) {
    if (isMissingGamificationError(upsertError)) {
      return { row: null, available: false, error: null };
    }
    return { row: existing, available: true, error: upsertError };
  }

  return { row: nextRow, available: true, error: null };
}

/**
 * Header ve öğretmen paneli için hafif (O(1)) özet okur.
 */
export async function fetchGamificationCompactSummary(
  supabase: SupabaseServerClient,
  targetUserId: string,
  options: { canWrite?: boolean; todayKey?: string } = {},
): Promise<GamificationCompactSummary | null> {
  const { canWrite = false, todayKey = normalizeDateKey(undefined) } = options;

  const ensured = await ensureUserGamificationRow(
    supabase,
    targetUserId,
    canWrite,
  );
  if (!ensured.available || ensured.error) return null;

  const { count: badgeCount, error: badgeCountError } = await supabase
    .from(USER_BADGES_TABLE)
    .select("*", { count: "exact", head: true })
    .eq("user_id", targetUserId);

  if (badgeCountError && isMissingGamificationError(badgeCountError)) {
    return null;
  }

  const row = ensured.row;
  const totalXp = row?.total_xp ?? 0;
  const levelInfo = getLevelProgress(totalXp);
  const streakView = getEffectiveStreakView(
    {
      currentStreak: row?.current_streak ?? 0,
      longestStreak: row?.longest_streak ?? 0,
      lastActiveDate: row?.last_active_date ?? null,
      freezeUsedWeek: row?.freeze_used_week ?? null,
      lastFreezeDate: row?.last_freeze_date ?? null,
    },
    todayKey,
  );

  return {
    totalXp,
    level: levelInfo.level,
    effectiveStreak: streakView.effectiveStreak,
    longestStreak: streakView.longestStreak,
    unlockedBadgeCount: badgeCount ?? 0,
    totalBadgeCount: BADGES.length,
    freezeAvailableThisWeek: streakView.freezeAvailableThisWeek,
  };
}

/**
 * Ana sayfa lobisi için çok hafif özet: yalnızca `user_gamification` (1 satır)
 * ve açılmış `user_badges` (en fazla 23 ID) okur; ağır `xp_ledger` veya
 * 27 JSON'luk paket taraması yapmaz.
 */
export async function fetchGamificationLobbySnapshot(
  supabase: SupabaseServerClient,
  targetUserId: string,
  options: { canWrite?: boolean; todayKey?: string } = {},
) {
  const { canWrite = true, todayKey = normalizeDateKey(undefined) } = options;

  const ensured = await ensureUserGamificationRow(
    supabase,
    targetUserId,
    canWrite,
  );

  if (!ensured.available || ensured.error) {
    return {
      level: 1,
      totalXp: 0,
      xpInCurrentLevel: 0,
      xpForNextLevel: 100,
      progressPercent: 0,
      effectiveStreak: 0,
      longestStreak: 0,
      freezeAvailableThisWeek: true,
      atRiskWithFreeze: false,
      unlockedBadgeCount: 0,
      totalBadgeCount: BADGES.length,
      unlockedBadges: [] as Array<NonNullable<ReturnType<typeof getBadgeById>>>,
    };
  }

  const { data: badgeRows } = await supabase
    .from(USER_BADGES_TABLE)
    .select("badge_id")
    .eq("user_id", targetUserId)
    .order("unlocked_at", { ascending: false })
    .limit(BADGES.length);

  const unlockedBadges = ((badgeRows ?? []) as Array<{ badge_id: string }>)
    .map((entry) => getBadgeById(entry.badge_id))
    .filter((badge): badge is NonNullable<typeof badge> => Boolean(badge));

  const row = ensured.row;
  const totalXp = row?.total_xp ?? 0;
  const levelInfo = getLevelProgress(totalXp);
  const streakView = getEffectiveStreakView(
    {
      currentStreak: row?.current_streak ?? 0,
      longestStreak: row?.longest_streak ?? 0,
      lastActiveDate: row?.last_active_date ?? null,
      freezeUsedWeek: row?.freeze_used_week ?? null,
      lastFreezeDate: row?.last_freeze_date ?? null,
    },
    todayKey,
  );

  return {
    level: levelInfo.level,
    totalXp,
    xpInCurrentLevel: levelInfo.xpInCurrentLevel,
    xpForNextLevel: levelInfo.xpForNextLevel,
    progressPercent: levelInfo.progressPercent,
    effectiveStreak: streakView.effectiveStreak,
    longestStreak: streakView.longestStreak,
    freezeAvailableThisWeek: streakView.freezeAvailableThisWeek,
    atRiskWithFreeze: streakView.atRiskWithFreeze,
    unlockedBadgeCount: unlockedBadges.length,
    totalBadgeCount: BADGES.length,
    unlockedBadges,
  };
}

/**
 * Birden fazla izinli öğrencinin oyunlaştırma özetlerini öğretmen paneli için toplu okur.
 */
export async function fetchGamificationCompactMap(
  supabase: SupabaseServerClient,
  studentIds: string[],
  todayKey = normalizeDateKey(undefined),
): Promise<Map<string, GamificationCompactSummary>> {
  const result = new Map<string, GamificationCompactSummary>();
  if (studentIds.length === 0) return result;

  const [rowsResult, badgesResult] = await Promise.all([
    fetchAllPages<UserGamificationRow>((from, to) =>
      supabase
        .from(GAMIFICATION_TABLE)
        .select("*")
        .in("user_id", studentIds)
        .order("user_id", { ascending: true })
        .range(from, to),
    ),
    fetchAllPages<Pick<UserBadgeRow, "user_id" | "badge_id">>((from, to) =>
      supabase
        .from(USER_BADGES_TABLE)
        .select("user_id,badge_id")
        .in("user_id", studentIds)
        .order("user_id", { ascending: true })
        .order("badge_id", { ascending: true })
        .range(from, to),
    ),
  ]);

  if (
    isMissingGamificationError(rowsResult.error) ||
    isMissingGamificationError(badgesResult.error) ||
    rowsResult.error ||
    badgesResult.error
  ) {
    return result;
  }

  const badgeCountByUser = new Map<string, number>();
  for (const badge of badgesResult.data) {
    badgeCountByUser.set(
      badge.user_id,
      (badgeCountByUser.get(badge.user_id) ?? 0) + 1,
    );
  }

  for (const row of rowsResult.data) {
    const levelInfo = getLevelProgress(row.total_xp);
    const streakView = getEffectiveStreakView(
      {
        currentStreak: row.current_streak,
        longestStreak: row.longest_streak,
        lastActiveDate: row.last_active_date,
        freezeUsedWeek: row.freeze_used_week,
        lastFreezeDate: row.last_freeze_date,
      },
      todayKey,
    );

    result.set(row.user_id, {
      totalXp: row.total_xp,
      level: levelInfo.level,
      effectiveStreak: streakView.effectiveStreak,
      longestStreak: streakView.longestStreak,
      unlockedBadgeCount: badgeCountByUser.get(row.user_id) ?? 0,
      totalBadgeCount: BADGES.length,
      freezeAvailableThisWeek: streakView.freezeAvailableThisWeek,
    });
  }

  return result;
}

/**
 * Profil sayfası ve `/api/gamification` için tam oyunlaştırma özeti (XP,
 * seviye, seri + freeze durumu, tüm 23 rozet ilerlemesi, son XP hareketleri).
 */
export async function fetchGamificationSummary(
  supabase: SupabaseServerClient,
  targetUserId: string,
  options: { canWrite?: boolean; todayKey?: string } = {},
): Promise<{
  summary: GamificationSummary;
  error: SupabaseErrorLike | null;
}> {
  const { canWrite = false, todayKey = normalizeDateKey(undefined) } = options;

  const ensured = await ensureUserGamificationRow(
    supabase,
    targetUserId,
    canWrite,
  );
  if (!ensured.available) {
    return { summary: emptyGamificationSummary(false), error: null };
  }
  if (ensured.error) {
    return { summary: emptyGamificationSummary(false), error: ensured.error };
  }

  const row = ensured.row;
  const [badgesResult, recentLedgerResult] = await Promise.all([
    fetchAllPages<UserBadgeRow>((from, to) =>
      supabase
        .from(USER_BADGES_TABLE)
        .select("*")
        .eq("user_id", targetUserId)
        .order("unlocked_at", { ascending: false })
        .order("badge_id", { ascending: true })
        .range(from, to),
    ),
    supabase
      .from(XP_LEDGER_TABLE)
      .select("*")
      .eq("user_id", targetUserId)
      .order("created_at", { ascending: false })
      .limit(15),
  ]);

  if (
    isMissingGamificationError(badgesResult.error) ||
    isMissingGamificationError(recentLedgerResult.error)
  ) {
    return { summary: emptyGamificationSummary(false), error: null };
  }

  const unlockedAtById = new Map<string, string>(
    badgesResult.data.map((entry) => [entry.badge_id, entry.unlocked_at]),
  );

  const longestStreak = row?.longest_streak ?? 0;
  const { metrics } = await computeMetricsForUser(
    supabase,
    targetUserId,
    longestStreak,
  );

  const evaluated = evaluateBadges(metrics, unlockedAtById);

  // Henüz kaydedilmemiş ama şartı dolmuş rozet varsa (kendi hesabında) senkronize et
  if (canWrite) {
    const missingBadges = evaluated.filter(
      (item) => item.unlocked && !unlockedAtById.has(item.id),
    );
    if (missingBadges.length > 0) {
      const nowIso = new Date().toISOString();
      await supabase.from(USER_BADGES_TABLE).upsert(
        missingBadges.map((item) => ({
          user_id: targetUserId,
          badge_id: item.id,
          unlocked_at: nowIso,
        })),
        { onConflict: "user_id,badge_id", ignoreDuplicates: true },
      );
      for (const item of missingBadges) {
        unlockedAtById.set(item.id, nowIso);
      }
    }
  }

  const totalXp = row?.total_xp ?? 0;
  const levelInfo = getLevelProgress(totalXp);
  const streakView = getEffectiveStreakView(
    {
      currentStreak: row?.current_streak ?? 0,
      longestStreak,
      lastActiveDate: row?.last_active_date ?? null,
      freezeUsedWeek: row?.freeze_used_week ?? null,
      lastFreezeDate: row?.last_freeze_date ?? null,
    },
    todayKey,
  );

  const badges = evaluated.map((item) => {
    const def = getBadgeById(item.id)!;
    return {
      ...def,
      current: item.current,
      unlocked: item.unlocked,
      unlockedAt: unlockedAtById.get(item.id) ?? item.unlockedAt,
      progressPercent: item.progressPercent,
    };
  });

  const recentLedger = ((recentLedgerResult.data ?? []) as XpLedgerRow[]).map(
    (entry) => ({
      id: entry.id,
      source: entry.source,
      action: entry.action,
      amount: entry.amount,
      createdAt: entry.created_at,
    }),
  );

  return {
    summary: {
      enabled: true,
      totalXp,
      level: levelInfo.level,
      xpInCurrentLevel: levelInfo.xpInCurrentLevel,
      xpForNextLevel: levelInfo.xpForNextLevel,
      progressPercent: levelInfo.progressPercent,
      effectiveStreak: streakView.effectiveStreak,
      longestStreak: streakView.longestStreak,
      activeToday: streakView.activeToday,
      atRiskWithFreeze: streakView.atRiskWithFreeze,
      freezeAvailableThisWeek: streakView.freezeAvailableThisWeek,
      lastActiveDate: streakView.lastActiveDate,
      lastFreezeDate: streakView.lastFreezeDate,
      unlockedBadgeCount: badges.filter((badge) => badge.unlocked).length,
      totalBadgeCount: badges.length,
      badges,
      recentLedger,
    },
    error: null,
  };
}

interface XpAwardCandidate {
  source: string;
  action: string;
  amount: number;
  dedupeKey: string;
  metadata?: Record<string, unknown>;
}

/**
 * Geçerli bir ilmi aktivite sonrası XP defterini, günlük seriyi (haftalık
 * freeze dahil) ve yeni açılan rozetleri atomik/idempotent biçimde işler.
 * Tablo henüz oluşturulmamışsa `null` dönerek mevcut akışı asla bozmaz.
 */
async function processGamificationAwards(
  supabase: SupabaseServerClient,
  {
    userId,
    dateKey,
    awards,
  }: {
    userId: string;
    dateKey: string;
    awards: XpAwardCandidate[];
  },
): Promise<GamificationRewardDelta | null> {
  if (awards.length === 0) return null;

  const ensured = await ensureUserGamificationRow(supabase, userId, true);
  if (!ensured.available || ensured.error) return null;

  const existingRow = ensured.row;
  const previousTotalXp = existingRow?.total_xp ?? 0;
  const previousLevel = getLevelProgress(previousTotalXp).level;

  const streakBefore: StreakState = {
    currentStreak: existingRow?.current_streak ?? 0,
    longestStreak: existingRow?.longest_streak ?? 0,
    lastActiveDate: existingRow?.last_active_date ?? null,
    freezeUsedWeek: existingRow?.freeze_used_week ?? null,
    lastFreezeDate: existingRow?.last_freeze_date ?? null,
  };

  const streakResult = applyActivityDateToStreak(streakBefore, dateKey);

  const pendingAwards: XpAwardCandidate[] = [...awards];
  if (streakResult.incremented) {
    const streakAward = getStreakXpAward({
      currentStreak: streakResult.currentStreak,
      dateKey,
    });
    pendingAwards.push({
      ...streakAward,
      metadata: {
        dateKey,
        streak: streakResult.currentStreak,
        freezeUsed: streakResult.freezeUsed,
      },
    });
  }

  let xpAwarded = 0;
  let dailyGoalAwarded = false;

  for (const award of pendingAwards) {
    if (award.amount <= 0) continue;
    const { data: inserted, error: insertError } = await supabase
      .from(XP_LEDGER_TABLE)
      .upsert(
        {
          user_id: userId,
          source: award.source,
          action: award.action,
          amount: award.amount,
          dedupe_key: award.dedupeKey,
          metadata: award.metadata ?? null,
        },
        {
          onConflict: "user_id,dedupe_key",
          ignoreDuplicates: true,
        },
      )
      .select("amount,action");

    if (insertError) {
      if (isMissingGamificationError(insertError)) return null;
      continue;
    }

    const insertedRows = (inserted ?? []) as Array<{
      amount: number;
      action: string;
    }>;
    for (const row of insertedRows) {
      xpAwarded += row.amount;
      if (row.action === "daily_goal") dailyGoalAwarded = true;
    }
  }

  const nextTotalXp =
    xpAwarded > 0
      ? await readAuthoritativeTotalXp(supabase, previousTotalXp + xpAwarded)
      : previousTotalXp;
  const nextLevelInfo = getLevelProgress(nextTotalXp);

  const { error: updateError } = await supabase
    .from(GAMIFICATION_TABLE)
    .upsert(
      {
        user_id: userId,
        total_xp: nextTotalXp,
        level: nextLevelInfo.level,
        current_streak: streakResult.currentStreak,
        longest_streak: streakResult.longestStreak,
        last_active_date: streakResult.lastActiveDate,
        freeze_used_week: streakResult.freezeUsedWeek,
        last_freeze_date: streakResult.lastFreezeDate,
        backfilled_at: existingRow?.backfilled_at ?? new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );

  if (updateError) {
    return null;
  }

  // Yeni açılan rozetleri değerlendir
  const existingBadgesResult = await fetchAllPages<UserBadgeRow>((from, to) =>
    supabase
      .from(USER_BADGES_TABLE)
      .select("*")
      .eq("user_id", userId)
      .order("badge_id", { ascending: true })
      .range(from, to),
  );

  const unlockedAtById = new Map<string, string>(
    existingBadgesResult.data.map((entry) => [entry.badge_id, entry.unlocked_at]),
  );

  const { metrics } = await computeMetricsForUser(
    supabase,
    userId,
    streakResult.longestStreak,
    { skipPackCheck: unlockedAtById.has("pack_completed") },
  );

  const evaluated = evaluateBadges(metrics, unlockedAtById);
  const newlyUnlocked = evaluated.filter(
    (badge) => badge.unlocked && !unlockedAtById.has(badge.id),
  );

  const newlyUnlockedBadges: GamificationRewardDelta["newlyUnlockedBadges"] = [];

  if (newlyUnlocked.length > 0) {
    const nowIso = new Date().toISOString();
    const { error: badgeInsertError } = await supabase
      .from(USER_BADGES_TABLE)
      .upsert(
        newlyUnlocked.map((badge) => ({
          user_id: userId,
          badge_id: badge.id,
          unlocked_at: nowIso,
        })),
        { onConflict: "user_id,badge_id", ignoreDuplicates: true },
      );

    if (!badgeInsertError) {
      for (const badge of newlyUnlocked) {
        const def = getBadgeById(badge.id);
        if (def) {
          newlyUnlockedBadges.push({
            id: def.id,
            titleTr: def.titleTr,
            titleAr: def.titleAr,
          });
        }
      }
    }
  }

  return {
    xpAwarded,
    totalXp: nextTotalXp,
    level: nextLevelInfo.level,
    leveledUp: nextLevelInfo.level > previousLevel,
    xpInCurrentLevel: nextLevelInfo.xpInCurrentLevel,
    xpForNextLevel: nextLevelInfo.xpForNextLevel,
    progressPercent: nextLevelInfo.progressPercent,
    streak: streakResult.currentStreak,
    freezeUsed: streakResult.freezeUsed,
    dailyGoalAwarded,
    newlyUnlockedBadges,
  };
}

/**
 * Rearapça kelime incelemesi (first_learned / review_success / mastered) sonrası
 * XP, günlük hedef kontrolü, seri ve rozet ödüllerini işler.
 */
export async function awardGamificationForRearapcaReview(
  supabase: SupabaseServerClient,
  {
    userId,
    action,
    wordId,
    courseSlug,
    reviewStage,
    localDate,
    dayStartUtc,
    dayEndUtc,
    dailyGoal,
  }: {
    userId: string;
    action: "first_learned" | "review_success" | "mastered";
    wordId: string;
    courseSlug: string;
    reviewStage?: number | null;
    localDate?: string;
    dayStartUtc?: string;
    dayEndUtc?: string;
    dailyGoal?: number;
  },
): Promise<GamificationRewardDelta | null> {
  const dateKey = normalizeDateKey(localDate);
  const primaryAward = getRearapcaXpAward({ action, wordId, reviewStage });
  if (!primaryAward) return null;

  const awards: XpAwardCandidate[] = [
    {
      ...primaryAward,
      metadata: { courseSlug, wordId, reviewStage: reviewStage ?? null },
    },
  ];

  // Yeni öğrenilen kelimede günlük hedef eşiğine ulaşıldıysa günlük hedef bonusu ekle
  if (action === "first_learned") {
    const targetDailyGoal =
      typeof dailyGoal === "number" && Number.isFinite(dailyGoal)
        ? clampDailyGoal(dailyGoal)
        : await readUserDailyGoal(supabase, userId);

    const startDate = dayStartUtc ? new Date(dayStartUtc) : null;
    const endDate = dayEndUtc ? new Date(dayEndUtc) : null;
    const hasValidBounds =
      startDate &&
      endDate &&
      Number.isFinite(startDate.getTime()) &&
      Number.isFinite(endDate.getTime());

    const dayStartIso = hasValidBounds
      ? startDate.toISOString()
      : `${dateKey}T00:00:00.000Z`;
    const dayEndIso = hasValidBounds
      ? endDate.toISOString()
      : `${dateKey}T23:59:59.999Z`;

    const { count: todayCount, error: todayCountError } = await supabase
      .from("rearapca_word_progress")
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("first_learned_at", dayStartIso)
      .lte("first_learned_at", dayEndIso);

    let learnedTodayCount = todayCount ?? 0;
    if (todayCountError) {
      const { snapshots } = await fetchRearapcaProgressSnapshots(supabase, userId);
      const startMs = new Date(dayStartIso).getTime();
      const endMs = new Date(dayEndIso).getTime();
      learnedTodayCount = snapshots.filter((item) => {
        if (!item.first_learned_at) return false;
        const ms = new Date(item.first_learned_at).getTime();
        return ms >= startMs && ms <= endMs;
      }).length;
    }

    if (learnedTodayCount >= targetDailyGoal) {
      awards.push({
        ...getDailyGoalXpAward(dateKey),
        metadata: { dateKey, learnedTodayCount, targetDailyGoal },
      });
    }
  }

  return processGamificationAwards(supabase, { userId, dateKey, awards });
}

/**
 * `/api/activity` üzerinden gelen Ders Kelime Antrenörü veya Zihin Şeması
 * olayları için XP, seri ve rozet ödüllerini işler.
 */
export async function awardGamificationForActivity(
  supabase: SupabaseServerClient,
  {
    userId,
    type,
    courseSlug,
    unitId,
    score,
    metadata,
    progress,
    localDate,
  }: {
    userId: string;
    type: ActivityEvent["type"];
    courseSlug?: string | null;
    unitId?: string | null;
    score?: number | null;
    metadata?: Record<string, unknown> | null;
    progress?: { module: string; lastWeek?: number; percent?: number };
    localDate?: string;
  },
): Promise<GamificationRewardDelta | null> {
  const dateKey = normalizeDateKey(localDate);
  const meta = metadata ?? {};

  if (
    type === "vocab" &&
    meta.source !== "rearapca" &&
    typeof score === "number"
  ) {
    const wordCount =
      typeof meta.wordCount === "number"
        ? meta.wordCount
        : courseSlug && unitId
          ? resolveUnitWordCount(courseSlug, unitId)
          : null;
    const award = getCourseVocabXpAward({
      courseSlug,
      unitId,
      score,
      wordCount,
      dateKey,
    });
    if (!award) return null;

    return processGamificationAwards(supabase, {
      userId,
      dateKey,
      awards: [
        {
          ...award,
          metadata: { courseSlug, unitId, score, wordCount },
        },
      ],
    });
  }

  if (type === "mindmap") {
    const weekNumber =
      typeof progress?.lastWeek === "number"
        ? progress.lastWeek
        : typeof meta.weekIndex === "number"
          ? meta.weekIndex + 1
          : null;
    const award = getMindmapXpAward({
      courseSlug,
      unitId,
      weekNumber,
    });
    if (!award) return null;

    return processGamificationAwards(supabase, {
      userId,
      dateKey,
      awards: [
        {
          ...award,
          metadata: { courseSlug, unitId, weekNumber },
        },
      ],
    });
  }

  return null;
}

/**
 * Kitap okuma bölüm/kitap/test tamamlama ve "Bana Özel" kelime ekleme
 * olayları için XP, seri ve okuma rozetlerini işler.
 */
export async function awardGamificationForReading(
  supabase: SupabaseServerClient,
  {
    userId,
    madrasaSlug,
    bookSlug,
    justCompletedChapterId,
    completedBook,
    quizCompleted,
    checkBadgesOnly,
    localDate,
  }: {
    userId: string;
    madrasaSlug?: string;
    bookSlug?: string;
    justCompletedChapterId?: string;
    completedBook?: boolean;
    quizCompleted?: boolean;
    checkBadgesOnly?: boolean;
    localDate?: string;
  },
): Promise<GamificationRewardDelta | null> {
  const dateKey = normalizeDateKey(localDate);
  const awards: XpAwardCandidate[] = [];

  if (madrasaSlug && bookSlug && justCompletedChapterId) {
    const chAward = getReadingChapterXpAward({
      madrasaSlug,
      bookSlug,
      chapterId: justCompletedChapterId,
    });
    if (chAward) {
      awards.push({
        ...chAward,
        metadata: { madrasaSlug, bookSlug, chapterId: justCompletedChapterId },
      });
    }
  }

  if (madrasaSlug && bookSlug && completedBook) {
    const bookAward = getReadingBookXpAward({ madrasaSlug, bookSlug });
    if (bookAward) {
      awards.push({
        ...bookAward,
        metadata: { madrasaSlug, bookSlug },
      });
    }
  }

  if (madrasaSlug && bookSlug && quizCompleted) {
    const quizAward = getReadingQuizXpAward({ madrasaSlug, bookSlug });
    if (quizAward) {
      awards.push({
        ...quizAward,
        metadata: { madrasaSlug, bookSlug },
      });
    }
  }

  if (awards.length === 0 && !checkBadgesOnly) {
    return null;
  }

  return processGamificationAwards(supabase, { userId, dateKey, awards });
}

/**
 * Otomatik değerlendirilen bonus ödevler (test ve cevap anahtarlı boşluk doldurma)
 * için öğrencinin kazandığı XP'yi anında ve tekil (idempotent) olarak işler.
 */
export async function awardGamificationForBonusAssignment(
  supabase: SupabaseServerClient,
  {
    userId,
    assignmentId,
    title,
    assignmentType,
    xpAmount,
    localDate,
  }: {
    userId: string;
    assignmentId: string;
    title: string;
    assignmentType: string;
    xpAmount: number;
    localDate?: string;
  },
): Promise<GamificationRewardDelta | null> {
  const safeXp = Math.max(0, Math.min(500, Math.floor(xpAmount)));
  if (safeXp <= 0) return null;

  const dateKey = normalizeDateKey(localDate);
  const dedupeKey = `bonus_assignment:${assignmentId}:${userId}`;

  return processGamificationAwards(supabase, {
    userId,
    dateKey,
    awards: [
      {
        source: "bonus_assignment",
        action: "bonus_assignment_auto_approved",
        amount: safeXp,
        dedupeKey,
        metadata: {
          assignment_id: assignmentId,
          title,
          assignment_type: assignmentType,
        },
      },
    ],
  });
}
