import {
  countBookArabicWords,
  estimateBookReadingMinutes,
  generateAutoBookSummary,
  resolveMadrasaLevelNumber,
} from "./book-estimation";

export interface BookParagraph {
  id: string;
  arabic: string;
  turkish?: string;
}

export interface BookChapter {
  id: string;
  titleAr: string;
  titleTr: string;
  paragraphs: BookParagraph[];
}

export interface BookGlossaryEntry {
  tr: string;
  root?: string;
  pos?: string;
  note?: string;
  arabic?: string;
}

export interface BookFlashcard {
  id: string;
  arabic: string;
  turkish: string;
  root?: string;
  pos?: string;
  exampleAr?: string;
}

export interface BookQuizQuestion {
  id: string;
  questionTr: string;
  questionAr?: string;
  options: string[];
  correctIndex: number;
  explanationTr?: string;
}

export interface BookDocument {
  id: string;
  slug: string;
  madrasaSlug: string;
  titleAr: string;
  titleTr: string;
  author?: string;
  summaryTr: string;
  summaryAr?: string;
  coverColor: string;
  estimatedMinutes: number;
  published: boolean;
  source: "code" | "supabase";
  chapters: BookChapter[];
  glossary: Record<string, BookGlossaryEntry>;
  flashcards: BookFlashcard[];
  quiz: BookQuizQuestion[];
}

export interface BookShelfSummary {
  id: string;
  slug: string;
  madrasaSlug: string;
  titleAr: string;
  titleTr: string;
  author?: string;
  summaryTr: string;
  summaryAr?: string;
  coverColor: string;
  estimatedMinutes: number;
  wordCount: number;
  chapterCount: number;
  chapters: Array<{ id: string; titleAr: string; titleTr: string }>;
  quizCount: number;
  flashcardCount: number;
  source: "code" | "supabase";
}

export interface BookReadingProgressRecord {
  madrasaSlug: string;
  bookSlug: string;
  lastChapterIndex: number;
  lastPageIndex: number;
  completedChapterIds: string[];
  progressPercent: number;
  totalReadingSeconds: number;
  completedAt: string | null;
  bestQuizScore: number | null;
  updatedAt?: string;
}

export type BookAnnotationKind = "bookmark" | "highlight" | "note";
export type HighlightColor = "gold" | "sky" | "mint" | "rose" | (string & {});

export interface BookAnnotationRecord {
  id: string;
  madrasaSlug: string;
  bookSlug: string;
  chapterId: string;
  paragraphId: string;
  kind: BookAnnotationKind;
  color?: HighlightColor | null;
  selectedText?: string | null;
  noteText?: string | null;
  createdAt: string;
}

export interface PersonalWordRecord {
  wordKey: string;
  arabic: string;
  turkish: string;
  root?: string | null;
  pos?: string | null;
  sourceBookSlug?: string | null;
  sourceMadrasaSlug?: string | null;
  createdAt: string;
}

export interface BookWordLookupResult {
  arabic: string;
  normalized: string;
  tr: string;
  root?: string;
  pos?: string;
  note?: string;
  source: "glossary" | "rearapca";
}

export function slugifyBookSlug(input: string): string {
  const map: Record<string, string> = {
    ç: "c",
    ğ: "g",
    ı: "i",
    İ: "i",
    ö: "o",
    ş: "s",
    ü: "u",
    â: "a",
    î: "i",
    û: "u",
  };
  return input
    .trim()
    .replace(/[çğıİöşüâîû]/g, (ch) => map[ch] ?? ch)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/**
 * Kitap JSON verisini doğrular ve temiz bir `BookDocument` nesnesine dönüştürür.
 */
export function parseAndValidateBookPayload(
  raw: unknown,
  fallback?: { madrasaSlug?: string; source?: "code" | "supabase"; id?: string },
): { book: BookDocument | null; error: string | null } {
  if (!raw || typeof raw !== "object") {
    return { book: null, error: "Geçerli bir JSON nesnesi bekleniyor." };
  }

  const obj = raw as Record<string, unknown>;
  const madrasaSlug = String(
    obj.madrasaSlug ?? obj.madrasa_slug ?? fallback?.madrasaSlug ?? "",
  ).trim();
  const titleTr = String(obj.titleTr ?? obj.title_tr ?? "").trim();
  const titleAr = String(obj.titleAr ?? obj.title_ar ?? "").trim();
  const rawSlug = String(obj.slug ?? "").trim() || slugifyBookSlug(titleTr);

  if (!madrasaSlug) {
    return { book: null, error: "Medrese seviyesi (madrasaSlug) gerekli." };
  }
  if (!titleTr || !titleAr) {
    return {
      book: null,
      error: "Hem Türkçe (titleTr) hem Arapça (titleAr) kitap adı gerekli.",
    };
  }
  if (!rawSlug) {
    return { book: null, error: "Geçerli bir kitap slug değeri üretilemedi." };
  }

  const rawChapters = Array.isArray(obj.chapters) ? obj.chapters : [];
  if (rawChapters.length === 0) {
    return { book: null, error: "Kitapta en az 1 bölüm (chapters) bulunmalı." };
  }

  const chapters: BookChapter[] = [];
  for (let cIdx = 0; cIdx < rawChapters.length; cIdx++) {
    const ch = rawChapters[cIdx] as Record<string, unknown> | null;
    if (!ch || typeof ch !== "object") continue;
    const rawParas = Array.isArray(ch.paragraphs) ? ch.paragraphs : [];
    const paragraphs: BookParagraph[] = rawParas
      .map((p, pIdx) => {
        const po = p as Record<string, unknown> | null;
        const arabic = String(po?.arabic ?? "").trim();
        if (!arabic) return null;
        const turkish = String(po?.turkish ?? "").trim();
        return {
          id: String(po?.id ?? `ch${cIdx + 1}-p${pIdx + 1}`).trim(),
          arabic,
          ...(turkish ? { turkish } : {}),
        };
      })
      .filter((item): item is BookParagraph => Boolean(item));

    if (paragraphs.length === 0) continue;

    chapters.push({
      id: String(ch.id ?? `ch-${cIdx + 1}`).trim(),
      titleAr: String(ch.titleAr ?? `الفصل ${cIdx + 1}`).trim(),
      titleTr: String(ch.titleTr ?? `Bölüm ${cIdx + 1}`).trim(),
      paragraphs,
    });
  }

  if (chapters.length === 0) {
    return {
      book: null,
      error: "Bölümlerde en az 1 Arapça paragraf (arabic) yer almalı.",
    };
  }

  const glossary: Record<string, BookGlossaryEntry> = {};
  if (obj.glossary && typeof obj.glossary === "object" && !Array.isArray(obj.glossary)) {
    for (const [key, val] of Object.entries(
      obj.glossary as Record<string, unknown>,
    )) {
      if (!val || typeof val !== "object") continue;
      const entry = val as Record<string, unknown>;
      const tr = String(entry.tr ?? "").trim();
      if (!tr) continue;
      glossary[key.trim()] = {
        tr,
        ...(entry.root ? { root: String(entry.root).trim() } : {}),
        ...(entry.pos ? { pos: String(entry.pos).trim() } : {}),
        ...(entry.note ? { note: String(entry.note).trim() } : {}),
        ...(entry.arabic ? { arabic: String(entry.arabic).trim() } : {}),
      };
    }
  }

  const flashcards: BookFlashcard[] = Array.isArray(obj.flashcards)
    ? obj.flashcards
        .map((card, idx) => {
          const co = card as Record<string, unknown> | null;
          const arabic = String(co?.arabic ?? "").trim();
          const turkish = String(co?.turkish ?? "").trim();
          if (!arabic || !turkish) return null;
          return {
            id: String(co?.id ?? `fc-${idx + 1}`).trim(),
            arabic,
            turkish,
            ...(co?.root ? { root: String(co.root).trim() } : {}),
            ...(co?.pos ? { pos: String(co.pos).trim() } : {}),
            ...(co?.exampleAr
              ? { exampleAr: String(co.exampleAr).trim() }
              : {}),
          };
        })
        .filter((item): item is BookFlashcard => Boolean(item))
    : [];

  const quiz: BookQuizQuestion[] = Array.isArray(obj.quiz)
    ? obj.quiz
        .map((q, idx) => {
          const qo = q as Record<string, unknown> | null;
          const questionTr = String(qo?.questionTr ?? "").trim();
          const options = Array.isArray(qo?.options)
            ? qo.options.map((opt) => String(opt ?? "").trim()).filter(Boolean)
            : [];
          if (!questionTr || options.length < 2) return null;
          const rawCorrect = Number(qo?.correctIndex ?? 0);
          const correctIndex =
            Number.isFinite(rawCorrect) &&
            rawCorrect >= 0 &&
            rawCorrect < options.length
              ? Math.floor(rawCorrect)
              : 0;
          return {
            id: String(qo?.id ?? `q-${idx + 1}`).trim(),
            questionTr,
            ...(qo?.questionAr
              ? { questionAr: String(qo.questionAr).trim() }
              : {}),
            options,
            correctIndex,
            ...(qo?.explanationTr
              ? { explanationTr: String(qo.explanationTr).trim() }
              : {}),
          };
        })
        .filter((item): item is BookQuizQuestion => Boolean(item))
    : [];

  const autoMinutes = estimateBookReadingMinutes({
    wordCount: countBookArabicWords(chapters),
    madrasaLevel: resolveMadrasaLevelNumber(madrasaSlug),
    quizCount: quiz.length,
  }).baseMinutes;
  const rawEstValue = obj.estimatedMinutes ?? obj.estimated_minutes;
  const estimatedRaw =
    rawEstValue !== undefined && rawEstValue !== null && rawEstValue !== ""
      ? Number(rawEstValue)
      : Number.NaN;
  const estimatedMinutes =
    Number.isFinite(estimatedRaw) && estimatedRaw > 0
      ? Math.max(1, Math.min(600, Math.round(estimatedRaw)))
      : autoMinutes;

  const rawSummaryTr = String(obj.summaryTr ?? obj.summary_tr ?? "").trim();
  const resolvedSummaryTr =
    rawSummaryTr ||
    generateAutoBookSummary({
      titleTr,
      madrasaSlug,
      chapters,
      quizCount: quiz.length,
      flashcardCount: flashcards.length,
    });

  return {
    error: null,
    book: {
      id: String(obj.id ?? fallback?.id ?? `${madrasaSlug}:${rawSlug}`),
      slug: rawSlug,
      madrasaSlug,
      titleAr,
      titleTr,
      ...(obj.author ? { author: String(obj.author).trim() } : {}),
      summaryTr: resolvedSummaryTr,
      ...(obj.summaryAr || obj.summary_ar
        ? { summaryAr: String(obj.summaryAr ?? obj.summary_ar).trim() }
        : {}),
      coverColor: String(
        obj.coverColor ?? obj.cover_color ?? "#1D4E89",
      ).trim(),
      estimatedMinutes,
      published: obj.published !== false,
      source: fallback?.source ?? "code",
      chapters,
      glossary,
      flashcards,
      quiz,
    },
  };
}
