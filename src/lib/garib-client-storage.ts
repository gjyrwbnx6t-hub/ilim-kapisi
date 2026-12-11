import type {
  GaribCardProgressRecord,
  GaribSourceId,
  GaribStudyMode,
} from "./garib-types";

const PROGRESS_KEY = "ilim-kapisi-garib-progress-v1";
const PREFS_KEY = "ilim-kapisi-garib-prefs-v1";
const ACTIVITY_DAYS_KEY = "ilim-kapisi-garib-activity-days-v1";

export interface GaribUserPrefs {
  studyMode: GaribStudyMode;
  selectedSources: GaribSourceId[];
  dailyGoal: number;
}

export const DEFAULT_GARIB_PREFS: GaribUserPrefs = {
  studyMode: "ar-ar",
  selectedSources: ["mufredat", "nihaye"],
  dailyGoal: 15,
};

export function readLocalGaribProgress(): Record<
  string,
  GaribCardProgressRecord
> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    return parsed as Record<string, GaribCardProgressRecord>;
  } catch {
    return {};
  }
}

export function writeLocalGaribProgress(
  map: Record<string, GaribCardProgressRecord>,
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(map));
  } catch {
    // yoksay
  }
}

export function readLocalGaribPrefs(): GaribUserPrefs {
  if (typeof window === "undefined") return DEFAULT_GARIB_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_GARIB_PREFS;
    const parsed = JSON.parse(raw) as Partial<GaribUserPrefs>;
    const studyMode: GaribStudyMode =
      parsed.studyMode === "ar-tr" ? "ar-tr" : "ar-ar";
    const selectedSources = Array.isArray(parsed.selectedSources)
      ? (parsed.selectedSources.filter(
          (id): id is GaribSourceId => id === "mufredat" || id === "nihaye",
        ) as GaribSourceId[])
      : DEFAULT_GARIB_PREFS.selectedSources;
    const dailyGoal =
      typeof parsed.dailyGoal === "number" && Number.isFinite(parsed.dailyGoal)
        ? Math.max(5, Math.min(100, Math.round(parsed.dailyGoal)))
        : DEFAULT_GARIB_PREFS.dailyGoal;

    return {
      studyMode,
      selectedSources:
        selectedSources.length > 0 ? selectedSources : ["mufredat", "nihaye"],
      dailyGoal,
    };
  } catch {
    return DEFAULT_GARIB_PREFS;
  }
}

export function writeLocalGaribPrefs(prefs: GaribUserPrefs): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // yoksay
  }
}

export function readGaribActivityDays(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(ACTIVITY_DAYS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((d): d is string => typeof d === "string")
      : [];
  } catch {
    return [];
  }
}

export function recordGaribActivityToday(): string[] {
  const today = new Date().toLocaleDateString("en-CA");
  const prev = readGaribActivityDays();
  if (prev.includes(today)) return prev;
  const next = [...prev.slice(-90), today];
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(ACTIVITY_DAYS_KEY, JSON.stringify(next));
    } catch {
      // yoksay
    }
  }
  return next;
}

export function computeGaribStreak(days: string[]): number {
  if (days.length === 0) return 0;
  const set = new Set(days);
  const cursor = new Date();
  let streak = 0;

  const todayKey = cursor.toLocaleDateString("en-CA");
  if (!set.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
  }

  while (set.has(cursor.toLocaleDateString("en-CA"))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}
