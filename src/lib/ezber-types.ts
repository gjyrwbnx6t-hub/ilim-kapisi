export const QURAN_TOTAL_PAGES = 604;
export const QURAN_PAGES_PER_ROW = 20;

export type EzberTextCategory =
  | "akaid"
  | "hadis"
  | "fikih"
  | "mantik"
  | "diger";

export type EzberTextFormat = "prose" | "poetry";

export interface EzberVerse {
  number?: number;
  sadr: string; // Sağ mısra (1. şatr)
  ajuz: string; // Sol mısra (2. şatr)
}

export interface EzberTextSection {
  id: string;
  titleAr: string;
  titleTr?: string;
  paragraphs?: string[];
  verses?: EzberVerse[];
}

export interface EzberTextDocument {
  id: string;
  titleAr: string;
  titleTr: string;
  authorAr: string;
  authorTr: string;
  category: EzberTextCategory;
  categoryLabelTr: string;
  format: EzberTextFormat;
  unitCountLabel: string;
  descriptionTr: string;
  accentHex: string;
  sections: EzberTextSection[];
  isCustom?: boolean;
}

export type SectionMemStatus = "none" | "learning" | "memorized";

export interface TextProgressEntry {
  totalReviews: number;
  lastReviewedAt: string | null;
  sectionStatus: Record<string, SectionMemStatus>;
  sectionReviews: Record<string, number>;
  reviewHistory: string[]; // YYYY-MM-DD local dates
}

export type QuranPageStatus = "empty" | "learning" | "memorized" | "review" | "solid";

export type EzberReadingMode = "scroll" | "paged";

export interface EzberStore {
  version: 1;
  texts: Record<string, TextProgressEntry>;
  customTexts: EzberTextDocument[];
  /** Listede göz ikonuyla silikleştirilen / uç uca akıştan çıkarılan metin kimlikleri */
  hiddenTextIds: string[];
  /** Kullanıcının sürükle-bırak ile belirlediği metin sıralaması (metin ID'leri) */
  textOrder: string[];
  /** Metin okuma modu: kaydırmalı (scroll) veya sayfa geçişli (paged) */
  readingMode: EzberReadingMode;
  /** Sayfa numarası ("1" .. "604", Medine Mushafı) -> durum */
  quranPages: Record<string, Exclude<QuranPageStatus, "empty">>;
  /** Sayfa numarası ("1" .. "604", Medine Mushafı) -> tekrar sayısı */
  quranPageReviews: Record<string, number>;
  updatedAt: string;
}

export const EMPTY_TEXT_PROGRESS: TextProgressEntry = {
  totalReviews: 0,
  lastReviewedAt: null,
  sectionStatus: {},
  sectionReviews: {},
  reviewHistory: [],
};

export function createEmptyEzberStore(): EzberStore {
  return {
    version: 1,
    texts: {},
    customTexts: [],
    hiddenTextIds: [],
    textOrder: [],
    readingMode: "scroll",
    quranPages: {},
    quranPageReviews: {},
    updatedAt: new Date().toISOString(),
  };
}

export function normalizeEzberStore(raw: unknown): EzberStore {
  const base = createEmptyEzberStore();
  if (!raw || typeof raw !== "object") return base;
  const obj = raw as Partial<EzberStore>;

  if (obj.texts && typeof obj.texts === "object") {
    const cleanTexts: Record<string, TextProgressEntry> = {};
    for (const [id, entry] of Object.entries(obj.texts)) {
      if (!entry || typeof entry !== "object") continue;
      cleanTexts[id] = {
        totalReviews:
          typeof entry.totalReviews === "number" && entry.totalReviews >= 0
            ? Math.floor(entry.totalReviews)
            : 0,
        lastReviewedAt:
          typeof entry.lastReviewedAt === "string" ? entry.lastReviewedAt : null,
        sectionStatus:
          entry.sectionStatus && typeof entry.sectionStatus === "object"
            ? { ...entry.sectionStatus }
            : {},
        sectionReviews:
          entry.sectionReviews && typeof entry.sectionReviews === "object"
            ? { ...entry.sectionReviews }
            : {},
        reviewHistory: Array.isArray(entry.reviewHistory)
          ? entry.reviewHistory.filter((d): d is string => typeof d === "string").slice(-60)
          : [],
      };
    }
    base.texts = cleanTexts;
  }

  if (Array.isArray(obj.customTexts)) {
    base.customTexts = obj.customTexts.filter(
      (item): item is EzberTextDocument =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof item.id === "string" &&
        typeof item.titleTr === "string" &&
        Array.isArray(item.sections),
    );
  }

  if (Array.isArray(obj.hiddenTextIds)) {
    base.hiddenTextIds = Array.from(
      new Set(
        obj.hiddenTextIds.filter(
          (id): id is string => typeof id === "string" && id.trim().length > 0,
        ),
      ),
    );
  }

  if (Array.isArray(obj.textOrder)) {
    base.textOrder = Array.from(
      new Set(
        obj.textOrder.filter(
          (id): id is string => typeof id === "string" && id.trim().length > 0,
        ),
      ),
    );
  }

  if (obj.readingMode === "paged" || obj.readingMode === "scroll") {
    base.readingMode = obj.readingMode;
  }

  if (obj.quranPages && typeof obj.quranPages === "object") {
    const validStatuses = new Set(["learning", "memorized", "review", "solid"]);
    for (const [pageKey, status] of Object.entries(obj.quranPages)) {
      const num = Number(pageKey);
      if (
        Number.isInteger(num) &&
        num >= 1 &&
        num <= QURAN_TOTAL_PAGES &&
        typeof status === "string" &&
        validStatuses.has(status)
      ) {
        base.quranPages[String(num)] = status as Exclude<QuranPageStatus, "empty">;
      }
    }
  }

  if (obj.quranPageReviews && typeof obj.quranPageReviews === "object") {
    for (const [pageKey, count] of Object.entries(obj.quranPageReviews)) {
      const num = Number(pageKey);
      if (
        Number.isInteger(num) &&
        num >= 1 &&
        num <= QURAN_TOTAL_PAGES &&
        typeof count === "number" &&
        count > 0
      ) {
        base.quranPageReviews[String(num)] = Math.floor(count);
      }
    }
  }

  // Eski renkli boyama verisini koru: tekrar sayısı yoksa durumdan başlangıç çentiğine çevir
  for (const [pageKey, status] of Object.entries(base.quranPages)) {
    if (!base.quranPageReviews[pageKey]) {
      base.quranPageReviews[pageKey] = status === "solid" ? 5 : 1;
    }
  }

  if (typeof obj.updatedAt === "string") {
    base.updatedAt = obj.updatedAt;
  }

  return base;
}

export const EZBER_STORAGE_KEY = "ilim-kapisi-ezber-takip-v1";
