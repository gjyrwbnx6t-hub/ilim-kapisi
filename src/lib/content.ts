import fs from "node:fs";
import path from "node:path";
import categoriesData from "../../content/categories.json";
import type { Category, MindMap, VocabularySet } from "./types";

export function getCategories(): Category[] {
  return categoriesData as Category[];
}

export function getCategoryBySlug(slug: string): Category | undefined {
  return getCategories().find((category) => category.slug === slug);
}

const MINDMAPS_DIR = path.join(process.cwd(), "content", "mindmaps");
const VOCABULARY_DIR = path.join(process.cwd(), "content", "vocabulary");
const IS_PROD = process.env.NODE_ENV === "production";

interface CachedFile<T> {
  mtimeMs: number;
  value: T | undefined;
}

const mindMapCache = new Map<string, CachedFile<MindMap>>();
const vocabularyCache = new Map<string, CachedFile<VocabularySet>>();
const vocabularySummaryCache = new Map<string, CachedFile<VocabularySummary>>();

function readJsonCached<T>(
  dir: string,
  contentSlug: string,
  cacheMap: Map<string, CachedFile<T>>,
): T | undefined {
  const existing = cacheMap.get(contentSlug);
  if (IS_PROD && existing) {
    return existing.value;
  }

  const filePath = path.join(dir, `${contentSlug}.json`);
  let mtimeMs: number;

  try {
    mtimeMs = fs.statSync(filePath).mtimeMs;
  } catch {
    if (IS_PROD) {
      cacheMap.set(contentSlug, { mtimeMs: -1, value: undefined });
    } else {
      cacheMap.delete(contentSlug);
    }
    return undefined;
  }

  if (existing && existing.mtimeMs === mtimeMs) {
    return existing.value;
  }

  const raw = fs.readFileSync(filePath, "utf-8");
  const parsed = JSON.parse(raw) as T;
  cacheMap.set(contentSlug, { mtimeMs, value: parsed });
  return parsed;
}

/**
 * Bir dersin zihin şeması verisini bellek önbellekli olarak okur. Şema dosyası
 * yoksa `undefined` döner ("Yakında" davranışı korunur).
 */
export function getMindMap(contentSlug: string): MindMap | undefined {
  return readJsonCached<MindMap>(MINDMAPS_DIR, contentSlug, mindMapCache);
}

export interface VocabularySummary {
  hasVocabulary: boolean;
  unitCount: number;
  wordCount: number;
  frontDir: "rtl" | "ltr";
  titleTr?: string;
  titleAr?: string;
}

const EMPTY_VOCAB_SUMMARY: VocabularySummary = {
  hasVocabulary: false,
  unitCount: 0,
  wordCount: 0,
  frontDir: "rtl",
};

/**
 * Bir dersin kelime kartı setini bellek önbellekli olarak okur. Dosya yoksa
 * `undefined` döner ("Yakında" davranışı korunur).
 */
export function getVocabulary(contentSlug: string): VocabularySet | undefined {
  return readJsonCached<VocabularySet>(
    VOCABULARY_DIR,
    contentSlug,
    vocabularyCache,
  );
}

/**
 * Kelime arşivini kopyalamadan ders listeleri için hafif özet üretir.
 * Özet de dosya değişim zamanına göre bellekte önbelleklenir.
 */
export function getVocabularySummary(contentSlug: string): VocabularySummary {
  const cachedSummary = vocabularySummaryCache.get(contentSlug);
  if (IS_PROD && cachedSummary?.value) {
    return cachedSummary.value;
  }

  const set = getVocabulary(contentSlug);
  if (!set) {
    if (IS_PROD) {
      vocabularySummaryCache.set(contentSlug, {
        mtimeMs: -1,
        value: EMPTY_VOCAB_SUMMARY,
      });
    }
    return EMPTY_VOCAB_SUMMARY;
  }

  const vocabEntry = vocabularyCache.get(contentSlug);
  const mtimeMs = vocabEntry?.mtimeMs ?? 0;
  if (cachedSummary?.value && cachedSummary.mtimeMs === mtimeMs) {
    return cachedSummary.value;
  }

  const summary: VocabularySummary = {
    hasVocabulary: true,
    unitCount: set.units.length,
    wordCount: set.units.reduce((sum, unit) => sum + unit.words.length, 0),
    frontDir: set.frontDir ?? "rtl",
    titleTr: set.titleTr,
    titleAr: set.titleAr,
  };

  vocabularySummaryCache.set(contentSlug, { mtimeMs, value: summary });
  return summary;
}
