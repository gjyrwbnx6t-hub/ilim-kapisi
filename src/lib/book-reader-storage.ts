import type {
  BookAnnotationRecord,
  BookReadingProgressRecord,
} from "@/lib/book-types";

export type ReaderThemeId = "parchment" | "white" | "sepia" | "navy";
export type ReaderFontId = "amiri" | "naskh" | "scheherazade" | "traditional";
export type ReaderModeId = "paged" | "scroll";

export interface ReaderPreferences {
  theme: ReaderThemeId;
  font: ReaderFontId;
  fontSize: number; // 18 - 34 px
  lineHeight: number; // 1.7 - 2.6
  mode: ReaderModeId;
  showAllTranslations: boolean;
  ttsSpeed: 0.75 | 1 | 1.25 | 1.5;
}

export const DEFAULT_READER_PREFERENCES: ReaderPreferences = {
  theme: "parchment",
  font: "amiri",
  fontSize: 24,
  lineHeight: 2.1,
  mode: "paged",
  showAllTranslations: false,
  ttsSpeed: 1,
};

const PREFS_KEY = "ilim-kapisi-reader-prefs-v1";
const PROGRESS_KEY = "ilim-kapisi-reader-progress-v1";
const ANNOTATIONS_KEY = "ilim-kapisi-reader-annotations-v1";

export function readReaderPreferences(): ReaderPreferences {
  if (typeof window === "undefined") return DEFAULT_READER_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_READER_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<ReaderPreferences>;
    return {
      theme:
        parsed.theme === "white" ||
        parsed.theme === "sepia" ||
        parsed.theme === "navy" ||
        parsed.theme === "parchment"
          ? parsed.theme
          : DEFAULT_READER_PREFERENCES.theme,
      font:
        parsed.font === "naskh" ||
        parsed.font === "scheherazade" ||
        parsed.font === "traditional" ||
        parsed.font === "amiri"
          ? parsed.font
          : DEFAULT_READER_PREFERENCES.font,
      fontSize:
        typeof parsed.fontSize === "number"
          ? Math.max(18, Math.min(34, parsed.fontSize))
          : DEFAULT_READER_PREFERENCES.fontSize,
      lineHeight:
        typeof parsed.lineHeight === "number"
          ? Math.max(1.7, Math.min(2.6, parsed.lineHeight))
          : DEFAULT_READER_PREFERENCES.lineHeight,
      mode: parsed.mode === "scroll" ? "scroll" : "paged",
      showAllTranslations: Boolean(parsed.showAllTranslations),
      ttsSpeed:
        parsed.ttsSpeed === 0.75 ||
        parsed.ttsSpeed === 1.25 ||
        parsed.ttsSpeed === 1.5
          ? parsed.ttsSpeed
          : 1,
    };
  } catch {
    return DEFAULT_READER_PREFERENCES;
  }
}

export function writeReaderPreferences(prefs: ReaderPreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // yoksay
  }
}

function bookKey(madrasaSlug: string, bookSlug: string): string {
  return `${madrasaSlug}:${bookSlug}`;
}

export function readLocalBookProgress(
  madrasaSlug: string,
  bookSlug: string,
): BookReadingProgressRecord | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PROGRESS_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, BookReadingProgressRecord>;
    return map[bookKey(madrasaSlug, bookSlug)] ?? null;
  } catch {
    return null;
  }
}

export function readAllLocalBookProgress(): Record<
  string,
  BookReadingProgressRecord
> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(PROGRESS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, BookReadingProgressRecord>;
  } catch {
    return {};
  }
}

export function writeLocalBookProgress(
  record: BookReadingProgressRecord,
): void {
  if (typeof window === "undefined") return;
  try {
    const map = readAllLocalBookProgress();
    map[bookKey(record.madrasaSlug, record.bookSlug)] = {
      ...record,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(map));
  } catch {
    // yoksay
  }
}

export function readLocalBookAnnotations(
  madrasaSlug: string,
  bookSlug: string,
): BookAnnotationRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(ANNOTATIONS_KEY);
    if (!raw) return [];
    const map = JSON.parse(raw) as Record<string, BookAnnotationRecord[]>;
    return map[bookKey(madrasaSlug, bookSlug)] ?? [];
  } catch {
    return [];
  }
}

export function writeLocalBookAnnotations(
  madrasaSlug: string,
  bookSlug: string,
  annotations: BookAnnotationRecord[],
): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(ANNOTATIONS_KEY);
    const map = raw
      ? (JSON.parse(raw) as Record<string, BookAnnotationRecord[]>)
      : {};
    map[bookKey(madrasaSlug, bookSlug)] = annotations;
    window.localStorage.setItem(ANNOTATIONS_KEY, JSON.stringify(map));
  } catch {
    // yoksay
  }
}
