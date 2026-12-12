import { cache } from "react";
import { BADGES, type BadgeIconName, type BadgeTier } from "@/data/badges";
import {
  LOCKED_GUEST_DEPARTMENT_ACCESS,
  resolveDepartmentAccess,
  type DepartmentAccessState,
} from "@/lib/department-access";
import {
  getAllPublishedBookShortcuts,
  type PublishedBookShortcut,
} from "@/lib/books-store";
import { fetchGamificationLobbySnapshot } from "@/lib/gamification-store";
import {
  REARAPCA_DAILY_GOAL_COURSE,
  REARAPCA_DAILY_GOAL_MODULE,
  clampDailyGoal,
} from "@/lib/rearapca-daily-goal";
import { fetchRearapcaProgressSnapshots } from "@/lib/rearapca-progress-store";
import { DEFAULT_REARAPCA_DAILY_GOAL, isProgressDue } from "@/lib/rearapca-srs.mjs";
import { createClient, getRequestAuth } from "@/lib/supabase/server";
import { isBootstrapTeacherEmail } from "@/lib/teacher-accounts";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export interface LobbyBadgePreview {
  id: string;
  icon: BadgeIconName;
  tier: BadgeTier;
  titleTr: string;
  titleAr: string;
}

export interface HomeLobbyData {
  isAuthed: boolean;
  isTeacher: boolean;
  fullName: string | null;
  level: number;
  totalXp: number;
  xpInCurrentLevel: number;
  xpForNextLevel: number;
  progressPercent: number;
  effectiveStreak: number;
  longestStreak: number;
  freezeAvailableThisWeek: boolean;
  atRiskWithFreeze: boolean;
  unlockedBadgeCount: number;
  totalBadgeCount: number;
  featuredBadges: LobbyBadgePreview[];
  learnedToday: number;
  dailyGoal: number;
  dueCount: number;
  totalLearnedWords: number;
  departmentAccess: DepartmentAccessState;
  availableBooks: PublishedBookShortcut[];
}

const DEFAULT_LOBBY_DATA: HomeLobbyData = {
  isAuthed: false,
  isTeacher: false,
  fullName: null,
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
  featuredBadges: [],
  learnedToday: 0,
  dailyGoal: DEFAULT_REARAPCA_DAILY_GOAL,
  dueCount: 0,
  totalLearnedWords: 0,
  departmentAccess: LOCKED_GUEST_DEPARTMENT_ACCESS,
  availableBooks: [],
};

/**
 * Alt menüdeki Rearapça rozeti için zamanı gelen tekrar sayısını hafif sorguyla döner.
 */
export async function fetchRearapcaDueCount(
  supabase: SupabaseServerClient,
  userId: string,
): Promise<number> {
  const nowIso = new Date().toISOString();
  const { count, error } = await supabase
    .from("rearapca_word_progress")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("status", "learning")
    .not("next_review_at", "is", null)
    .lte("next_review_at", nowIso);

  if (!error && typeof count === "number") {
    return count;
  }

  // Tablo henüz oluşturulmadıysa sayfalı snapshot yedeğinden hesapla
  const fallback = await fetchRearapcaProgressSnapshots(supabase, userId);
  if (fallback.error) return 0;
  const now = new Date();
  return fallback.snapshots.filter((snapshot) => isProgressDue(snapshot, now))
    .length;
}

/**
 * Aynı sunucu render isteği içinde (AppBottomNav + HomePage) tekrar sayısını
 * tek sorguda paylaşır.
 */
export const getRequestRearapcaDueCount = cache(async (): Promise<number> => {
  const { supabase, user } = await getRequestAuth();
  if (!supabase || !user) return 0;
  return fetchRearapcaDueCount(supabase, user.id);
});

/**
 * Ana sayfa oyun lobisi için sunucu tarafında yalnızca gerekli hafif özetleri
 * paralel ve paylaşımlı oturumla toplar.
 */
export async function fetchHomeLobbyData(): Promise<HomeLobbyData> {
  const [{ supabase, user }, availableBooks] = await Promise.all([
    getRequestAuth(),
    getAllPublishedBookShortcuts(),
  ]);
  if (!supabase || !user) {
    return { ...DEFAULT_LOBBY_DATA, availableBooks };
  }

  const now = new Date();
  const utcDayStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  ).toISOString();

  const [
    profileRes,
    gamification,
    dailyGoalRes,
    dueCount,
    learnedTodayRes,
    totalLearnedRes,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("full_name,role")
      .eq("id", user.id)
      .single(),
    fetchGamificationLobbySnapshot(supabase, user.id, { canWrite: true }),
    supabase
      .from("study_progress")
      .select("percent")
      .eq("user_id", user.id)
      .eq("course_slug", REARAPCA_DAILY_GOAL_COURSE)
      .eq("module", REARAPCA_DAILY_GOAL_MODULE)
      .maybeSingle(),
    getRequestRearapcaDueCount(),
    supabase
      .from("rearapca_word_progress")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .gte("first_learned_at", utcDayStart),
    supabase
      .from("rearapca_word_progress")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .not("first_learned_at", "is", null),
  ]);

  const profile = profileRes.data as {
    full_name?: string | null;
    role?: string | null;
  } | null;

  let isTeacher = profile?.role === "teacher";
  if (!isTeacher && isBootstrapTeacherEmail(user.email)) {
    isTeacher = true;
  }

  const departmentAccess = await resolveDepartmentAccess(
    supabase,
    user,
    isTeacher,
  );

  const dailyGoal =
    typeof dailyGoalRes.data?.percent === "number"
      ? clampDailyGoal(dailyGoalRes.data.percent)
      : DEFAULT_REARAPCA_DAILY_GOAL;

  let learnedToday = learnedTodayRes.count ?? 0;
  let totalLearnedWords = totalLearnedRes.count ?? 0;

  if (learnedTodayRes.error || totalLearnedRes.error) {
    const fallback = await fetchRearapcaProgressSnapshots(supabase, user.id);
    const startMs = new Date(utcDayStart).getTime();
    totalLearnedWords = fallback.snapshots.filter(
      (s) => s.first_learned_at !== null,
    ).length;
    learnedToday = fallback.snapshots.filter(
      (s) =>
        s.first_learned_at !== null &&
        new Date(s.first_learned_at).getTime() >= startMs,
    ).length;
  }

  const featuredBadges: LobbyBadgePreview[] = gamification.unlockedBadges
    .slice(0, 5)
    .map((badge) => ({
      id: badge.id,
      icon: badge.icon,
      tier: badge.tier,
      titleTr: badge.titleTr,
      titleAr: badge.titleAr,
    }));

  const fallbackName =
    typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : user.email?.split("@")[0] ?? null;

  return {
    isAuthed: true,
    isTeacher,
    fullName: profile?.full_name || fallbackName,
    level: gamification.level,
    totalXp: gamification.totalXp,
    xpInCurrentLevel: gamification.xpInCurrentLevel,
    xpForNextLevel: gamification.xpForNextLevel,
    progressPercent: gamification.progressPercent,
    effectiveStreak: gamification.effectiveStreak,
    longestStreak: gamification.longestStreak,
    freezeAvailableThisWeek: gamification.freezeAvailableThisWeek,
    atRiskWithFreeze: gamification.atRiskWithFreeze,
    unlockedBadgeCount: gamification.unlockedBadgeCount,
    totalBadgeCount: gamification.totalBadgeCount,
    featuredBadges,
    learnedToday,
    dailyGoal,
    dueCount,
    totalLearnedWords,
    departmentAccess,
    availableBooks,
  };
}
