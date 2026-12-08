export type RearapcaRecallTarget = "turkish" | "arabic";
export type RearapcaFirstSide = "arabic" | "turkish";
export type RearapcaReviewScope = "selected" | "all";

export interface RearapcaSettings {
  enableTypingExercise: boolean;
  enableMultipleChoiceExercise: boolean;
  newWordsFirst: RearapcaFirstSide;
  newWordRecallTarget: RearapcaRecallTarget;
  reviewRecallTarget: RearapcaRecallTarget;
  showDiacritics: boolean;
  reviewScope: RearapcaReviewScope;
  invertSwipe: boolean;
  autoPronounce: boolean;
  speechRate: number;
  notificationsEnabled: boolean;
  quietHoursStart: number;
  quietHoursEnd: number;
  notificationFrequencyHours: number;
}

export const REARAPCA_SETTINGS_STORAGE_KEY = "rearapca-settings-v1";
export const REARAPCA_LAST_NOTIFICATION_STORAGE_KEY =
  "rearapca-last-notification-at";

export const DEFAULT_REARAPCA_SETTINGS: RearapcaSettings = {
  enableTypingExercise: true,
  enableMultipleChoiceExercise: true,
  newWordsFirst: "arabic",
  newWordRecallTarget: "turkish",
  reviewRecallTarget: "turkish",
  showDiacritics: true,
  reviewScope: "selected",
  invertSwipe: false,
  autoPronounce: true,
  speechRate: 1,
  notificationsEnabled: false,
  quietHoursStart: 22,
  quietHoursEnd: 8,
  notificationFrequencyHours: 2,
};

function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

function isHour(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 23;
}

function clampSpeechRate(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 1;
  return Math.round(Math.min(1.5, Math.max(0.6, value)) * 10) / 10;
}

function clampFrequency(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 2;
  return [1, 2, 4, 8].includes(value) ? value : 2;
}

export function normalizeRearapcaSettings(value: unknown): RearapcaSettings {
  const source =
    value && typeof value === "object" ? (value as Record<string, unknown>) : {};

  return {
    enableTypingExercise: isBoolean(source.enableTypingExercise)
      ? source.enableTypingExercise
      : DEFAULT_REARAPCA_SETTINGS.enableTypingExercise,
    enableMultipleChoiceExercise: isBoolean(source.enableMultipleChoiceExercise)
      ? source.enableMultipleChoiceExercise
      : DEFAULT_REARAPCA_SETTINGS.enableMultipleChoiceExercise,
    newWordsFirst:
      source.newWordsFirst === "turkish" ? "turkish" : "arabic",
    newWordRecallTarget:
      source.newWordRecallTarget === "arabic" ? "arabic" : "turkish",
    reviewRecallTarget:
      source.reviewRecallTarget === "arabic" ? "arabic" : "turkish",
    showDiacritics: isBoolean(source.showDiacritics)
      ? source.showDiacritics
      : DEFAULT_REARAPCA_SETTINGS.showDiacritics,
    reviewScope: source.reviewScope === "all" ? "all" : "selected",
    invertSwipe: isBoolean(source.invertSwipe)
      ? source.invertSwipe
      : DEFAULT_REARAPCA_SETTINGS.invertSwipe,
    autoPronounce: isBoolean(source.autoPronounce)
      ? source.autoPronounce
      : DEFAULT_REARAPCA_SETTINGS.autoPronounce,
    speechRate: clampSpeechRate(source.speechRate),
    notificationsEnabled: isBoolean(source.notificationsEnabled)
      ? source.notificationsEnabled
      : DEFAULT_REARAPCA_SETTINGS.notificationsEnabled,
    quietHoursStart: isHour(source.quietHoursStart)
      ? source.quietHoursStart
      : DEFAULT_REARAPCA_SETTINGS.quietHoursStart,
    quietHoursEnd: isHour(source.quietHoursEnd)
      ? source.quietHoursEnd
      : DEFAULT_REARAPCA_SETTINGS.quietHoursEnd,
    notificationFrequencyHours: clampFrequency(
      source.notificationFrequencyHours,
    ),
  };
}

export function readRearapcaSettings(): RearapcaSettings {
  if (typeof window === "undefined") return DEFAULT_REARAPCA_SETTINGS;
  try {
    const raw = window.localStorage.getItem(REARAPCA_SETTINGS_STORAGE_KEY);
    return raw
      ? normalizeRearapcaSettings(JSON.parse(raw))
      : DEFAULT_REARAPCA_SETTINGS;
  } catch {
    return DEFAULT_REARAPCA_SETTINGS;
  }
}

export function writeRearapcaSettings(
  value: RearapcaSettings,
): RearapcaSettings {
  const normalized = normalizeRearapcaSettings(value);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        REARAPCA_SETTINGS_STORAGE_KEY,
        JSON.stringify(normalized),
      );
    } catch {
      // localStorage kullanılamıyorsa ayarlar yalnızca mevcut oturumda kalır.
    }
  }
  return normalized;
}

export function stripArabicDiacritics(value: string): string {
  return value
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, "")
    .replace(/\u0640/g, "");
}

export function normalizeArabicAnswer(value: string): string {
  return stripArabicDiacritics(value)
    .normalize("NFKC")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\u0621-\u063A\u0641-\u064A\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function isWithinQuietHours(
  hour: number,
  start: number,
  end: number,
): boolean {
  if (start === end) return false;
  if (start < end) return hour >= start && hour < end;
  return hour >= start || hour < end;
}
