import { getMadrasaBySlug } from "@/data/madrasas";
import { stripArabicTashkeel } from "./book-arabic";
import type { BookChapter } from "./book-types";

export interface StudentReadingPaceProfile {
  learnedWordsCount: number;
  completedBooksCount: number;
  completedChaptersCount: number;
  gamificationLevel: number;
}

/**
 * Medrese seviyesine göre temel Arapça okuma hızı (kelime / dakika).
 * 1-2. seviyede hareke ve sözlük kontrolü payı dahil daha sakin hız;
 * 7. seviyede yoğun klasik şerh/hâşiye metinleri nedeniyle temkinli hız kullanılır.
 */
const LEVEL_BASE_WPM: Record<number, number> = {
  1: 38,
  2: 48,
  3: 60,
  4: 72,
  5: 84,
  6: 96,
  7: 86,
};

export function countArabicWordsInText(text: string): number {
  if (!text) return 0;
  const cleaned = stripArabicTashkeel(text)
    .replace(/[^\u0621-\u064A\u0671-\u06D3\s]/g, " ")
    .trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export const MIN_CHAPTER_WORDS_FOR_XP = 20;

export function countChapterArabicWords(chapter: BookChapter): number {
  let total = 0;
  for (const para of chapter.paragraphs) {
    total += countArabicWordsInText(para.arabic);
  }
  return total;
}

export function countBookArabicWords(chapters: BookChapter[]): number {
  let total = 0;
  for (const ch of chapters) {
    total += countChapterArabicWords(ch);
  }
  return total;
}

/**
 * Bir bölümün gerçekten okunmuş sayılıp XP kazandırabilmesi için gereken
 * asgari aktif okuma süresi (saniye).
 * - < 20 Arapça kelime içeren kapak/künye/başlık sayfaları XP dışı bırakılır (0 döner).
 * - Diğer bölümlerde kelime sayısına orantılı en az 12 sn, en fazla 45 sn istenir.
 */
export function getMinChapterReadSeconds(wordCount: number): number {
  if (wordCount < MIN_CHAPTER_WORDS_FOR_XP) return 0;
  return Math.max(12, Math.min(45, Math.round(wordCount / 4)));
}

export function isChapterEligibleForCompletionXp(opts: {
  wordCount: number;
  chapterReadSeconds: number;
  reachedBottom?: boolean;
}): boolean {
  if (opts.wordCount < MIN_CHAPTER_WORDS_FOR_XP) return false;
  if (opts.reachedBottom === false) return false;
  return opts.chapterReadSeconds >= getMinChapterReadSeconds(opts.wordCount);
}

export function resolveMadrasaLevelNumber(madrasaSlug: string): number {
  return getMadrasaBySlug(madrasaSlug)?.level ?? 1;
}

/**
 * Öğrencinin kelime hazinesi, tamamladığı kitap/bölümler ve genel seviyesine göre
 * okuma hızı çarpanını hesaplar (yüksek skor = daha akıcı okuma = daha kısa süre).
 */
export function computeStudentPaceFactor(
  profile?: StudentReadingPaceProfile | null,
): {
  factor: number;
  personalized: boolean;
  labelTr: string;
  labelAr: string;
} {
  if (!profile) {
    return {
      factor: 1,
      personalized: false,
      labelTr: "Seviye ortalaması",
      labelAr: "متوسط المستوى",
    };
  }

  const vocabScore = Math.min(50, (Math.max(0, profile.learnedWordsCount) / 1500) * 50);
  const readingScore = Math.min(
    35,
    Math.max(0, profile.completedBooksCount) * 7 +
      Math.max(0, profile.completedChaptersCount) * 1.5,
  );
  const levelScore = Math.min(
    15,
    Math.max(0, (Math.max(1, profile.gamificationLevel) - 1) * 1.5),
  );

  const proficiency = vocabScore + readingScore + levelScore;

  if (proficiency < 10) {
    return {
      factor: 1.22,
      personalized: true,
      labelTr: "Başlangıç tempona göre",
      labelAr: "حسب وتيرتك للمبتدئ",
    };
  }
  if (proficiency < 30) {
    return {
      factor: 1.08,
      personalized: true,
      labelTr: "Temel okuma hızına göre",
      labelAr: "حسب سرعتك الأساسية",
    };
  }
  if (proficiency < 55) {
    return {
      factor: 0.94,
      personalized: true,
      labelTr: "Orta okuma hızına göre",
      labelAr: "حسب سرعتك المتوسطة",
    };
  }
  if (proficiency < 80) {
    return {
      factor: 0.82,
      personalized: true,
      labelTr: "İleri okuma hızına göre",
      labelAr: "حسب سرعتك المتقدمة",
    };
  }
  return {
    factor: 0.72,
    personalized: true,
    labelTr: "Akıcı okuma hızına göre",
    labelAr: "حسب قراءتك الطليقة",
  };
}

/**
 * Kitabın kelime sayısı, medrese seviyesi, test sorusu sayısı ve (varsa)
 * öğrencinin durumuna göre tahmini okuma süresini (dakika) hesaplar.
 */
export function estimateBookReadingMinutes(opts: {
  wordCount: number;
  madrasaLevel: number;
  quizCount?: number;
  studentProfile?: StudentReadingPaceProfile | null;
}): {
  minutes: number;
  baseMinutes: number;
  personalized: boolean;
  labelTr: string;
  labelAr: string;
} {
  const safeLevel = Math.max(1, Math.min(7, Math.round(opts.madrasaLevel || 1)));
  const wpm = LEVEL_BASE_WPM[safeLevel] ?? 55;
  const words = Math.max(0, opts.wordCount);
  const quizMinutes = Math.max(0, opts.quizCount ?? 0) * 0.4;

  const rawBase = words > 0 ? words / wpm + quizMinutes : 1;
  const baseMinutes = Math.max(1, Math.min(600, Math.round(rawBase)));

  const pace = computeStudentPaceFactor(opts.studentProfile);
  const adjusted = Math.max(1, Math.min(600, Math.round(rawBase * pace.factor)));

  return {
    minutes: adjusted,
    baseMinutes,
    personalized: pace.personalized,
    labelTr: pace.labelTr,
    labelAr: pace.labelAr,
  };
}

/**
 * Kitap içeriğinden (varsa Türkçe tercümenin açılış cümlelerinden, yoksa
 * seviye + bölüm + kelime istatistiklerinden) otomatik kısa özet üretir.
 */
export function generateAutoBookSummary(opts: {
  titleTr?: string;
  madrasaSlug: string;
  chapters: BookChapter[];
  quizCount?: number;
  flashcardCount?: number;
}): string {
  const madrasa = getMadrasaBySlug(opts.madrasaSlug);
  const wordCount = countBookArabicWords(opts.chapters);
  const chapterCount = opts.chapters.length;

  // 1. Paragraflarda Türkçe çeviri varsa ilk 1-2 cümleden doğal özet çıkar
  const turkishParts: string[] = [];
  for (const ch of opts.chapters) {
    for (const para of ch.paragraphs) {
      const tr = para.turkish?.trim();
      if (tr) turkishParts.push(tr);
      if (turkishParts.join(" ").length >= 165) break;
    }
    if (turkishParts.join(" ").length >= 165) break;
  }

  if (turkishParts.length > 0) {
    const joined = turkishParts.join(" ").replace(/\s+/g, " ").trim();
    const sentences = joined
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    let excerpt = "";
    for (const sentence of sentences) {
      const candidate = excerpt ? `${excerpt} ${sentence}` : sentence;
      if (candidate.length <= 185 || !excerpt) {
        excerpt = candidate;
      } else {
        break;
      }
    }

    if (excerpt.length > 195) {
      excerpt = `${excerpt.slice(0, 190).replace(/\s+\S*$/, "")}…`;
    }

    const levelTag = madrasa
      ? `${madrasa.level}. seviye (${madrasa.shortNameTr})`
      : "Dereceli";
    return `${excerpt} ${levelTag} için ${chapterCount} bölümden oluşan Arapça okuma kitabı.`;
  }

  // 2. Yalnızca Arapça metin varsa (örn. OCR aktarımı) yapısal otomatik özet üret
  const extras: string[] = [];
  if (opts.madrasaSlug && madrasa && madrasa.level <= 2) {
    extras.push("hareke destekli");
  }
  if ((opts.quizCount ?? 0) > 0) extras.push("kavrama testli");
  if ((opts.flashcardCount ?? 0) > 0) extras.push("hızlı tekrar kartlı");

  const levelPrefix = madrasa
    ? `${madrasa.nameTr} (Seviye ${madrasa.level}/7)`
    : "Dereceli Arapça kütüphanesi";
  const detail =
    wordCount > 0
      ? `${chapterCount} bölüm ve yaklaşık ${wordCount} kelimeden oluşan`
      : `${chapterCount} bölümden oluşan`;
  const extraPhrase = extras.length > 0 ? `${extras.join(", ")} ` : "";
  const titleLead = opts.titleTr?.trim() ? `«${opts.titleTr.trim()}» — ` : "";

  return `${titleLead}${levelPrefix} için hazırlanmış, ${detail} ${extraPhrase}Arapça okuma metni.`;
}
