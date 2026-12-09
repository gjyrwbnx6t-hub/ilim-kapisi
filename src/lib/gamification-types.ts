import type { BadgeDefinition } from "@/data/badges";

export interface GamificationBadgeView extends BadgeDefinition {
  current: number;
  unlocked: boolean;
  unlockedAt: string | null;
  progressPercent: number;
}

export interface GamificationLedgerView {
  id: string;
  source: string;
  action: string;
  amount: number;
  createdAt: string;
}

export interface GamificationSummary {
  enabled: boolean;
  totalXp: number;
  level: number;
  xpInCurrentLevel: number;
  xpForNextLevel: number;
  progressPercent: number;
  effectiveStreak: number;
  longestStreak: number;
  activeToday: boolean;
  atRiskWithFreeze: boolean;
  freezeAvailableThisWeek: boolean;
  lastActiveDate: string | null;
  lastFreezeDate: string | null;
  unlockedBadgeCount: number;
  totalBadgeCount: number;
  badges: GamificationBadgeView[];
  recentLedger: GamificationLedgerView[];
}

export interface GamificationCompactSummary {
  totalXp: number;
  level: number;
  effectiveStreak: number;
  longestStreak: number;
  unlockedBadgeCount: number;
  totalBadgeCount: number;
  freezeAvailableThisWeek: boolean;
}

export interface GamificationRewardDelta {
  xpAwarded: number;
  totalXp: number;
  level: number;
  leveledUp: boolean;
  xpInCurrentLevel: number;
  xpForNextLevel: number;
  progressPercent: number;
  streak: number;
  freezeUsed: boolean;
  dailyGoalAwarded: boolean;
  newlyUnlockedBadges: Array<{
    id: string;
    titleTr: string;
    titleAr: string;
  }>;
}

export const GAMIFICATION_EVENT_NAME = "ilim-kapisi:gamification-reward";
export const GAMIFICATION_TOAST_PREF_KEY = "ilim-kapisi-gamification-toasts";

export function dispatchGamificationReward(delta: GamificationRewardDelta | null | undefined) {
  if (typeof window === "undefined" || !delta) return;
  if (
    delta.xpAwarded <= 0 &&
    !delta.leveledUp &&
    !delta.freezeUsed &&
    delta.newlyUnlockedBadges.length === 0
  ) {
    return;
  }

  window.dispatchEvent(
    new CustomEvent<GamificationRewardDelta>(GAMIFICATION_EVENT_NAME, {
      detail: delta,
    }),
  );
}

export function getLocalDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
