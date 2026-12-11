import { createClient } from "@/lib/supabase/server";
import type { StudentReadingPaceProfile } from "@/lib/book-estimation";
import type {
  BookAnnotationRecord,
  BookReadingProgressRecord,
  HighlightColor,
  PersonalWordRecord,
} from "@/lib/book-types";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export interface UserReadingStatsSummary {
  startedBooksCount: number;
  completedBooksCount: number;
  completedChaptersCount: number;
  totalReadingSeconds: number;
  personalWordsCount: number;
}

interface ProgressDbRow {
  madrasa_slug: string;
  book_slug: string;
  last_chapter_index: number;
  last_page_index: number;
  completed_chapter_ids: string[] | null;
  progress_percent: number;
  total_reading_seconds: number;
  completed_at: string | null;
  best_quiz_score: number | null;
  updated_at: string;
}

function mapProgressRow(row: ProgressDbRow): BookReadingProgressRecord {
  return {
    madrasaSlug: row.madrasa_slug,
    bookSlug: row.book_slug,
    lastChapterIndex: row.last_chapter_index ?? 0,
    lastPageIndex: row.last_page_index ?? 0,
    completedChapterIds: Array.isArray(row.completed_chapter_ids)
      ? row.completed_chapter_ids
      : [],
    progressPercent: row.progress_percent ?? 0,
    totalReadingSeconds: row.total_reading_seconds ?? 0,
    completedAt: row.completed_at ?? null,
    bestQuizScore: row.best_quiz_score ?? null,
    updatedAt: row.updated_at,
  };
}

export async function fetchUserMadrasaProgressMap(
  supabase: SupabaseServerClient,
  userId: string,
  madrasaSlug: string,
): Promise<Record<string, BookReadingProgressRecord>> {
  const { data, error } = await supabase
    .from("book_reading_progress")
    .select("*")
    .eq("user_id", userId)
    .eq("madrasa_slug", madrasaSlug);

  if (error || !Array.isArray(data)) return {};

  const out: Record<string, BookReadingProgressRecord> = {};
  for (const row of data as ProgressDbRow[]) {
    out[row.book_slug] = mapProgressRow(row);
  }
  return out;
}

export async function fetchUserSingleBookProgress(
  supabase: SupabaseServerClient,
  userId: string,
  madrasaSlug: string,
  bookSlug: string,
): Promise<BookReadingProgressRecord | null> {
  const { data, error } = await supabase
    .from("book_reading_progress")
    .select("*")
    .eq("user_id", userId)
    .eq("madrasa_slug", madrasaSlug)
    .eq("book_slug", bookSlug)
    .maybeSingle();

  if (error || !data) return null;
  return mapProgressRow(data as ProgressDbRow);
}

export async function fetchUserBookAnnotations(
  supabase: SupabaseServerClient,
  userId: string,
  madrasaSlug: string,
  bookSlug: string,
): Promise<BookAnnotationRecord[]> {
  const { data, error } = await supabase
    .from("book_annotations")
    .select("*")
    .eq("user_id", userId)
    .eq("madrasa_slug", madrasaSlug)
    .eq("book_slug", bookSlug)
    .order("created_at", { ascending: false });

  if (error || !Array.isArray(data)) return [];

  return (
    data as Array<{
      id: string;
      madrasa_slug: string;
      book_slug: string;
      chapter_id: string;
      paragraph_id: string;
      kind: "bookmark" | "highlight" | "note";
      color: string | null;
      selected_text: string | null;
      note_text: string | null;
      created_at: string;
    }>
  ).map((row) => ({
    id: row.id,
    madrasaSlug: row.madrasa_slug,
    bookSlug: row.book_slug,
    chapterId: row.chapter_id,
    paragraphId: row.paragraph_id,
    kind: row.kind,
    color: (row.color as HighlightColor | null) ?? null,
    selectedText: row.selected_text,
    noteText: row.note_text,
    createdAt: row.created_at,
  }));
}

export async function fetchUserPersonalWords(
  supabase: SupabaseServerClient,
  userId: string,
): Promise<PersonalWordRecord[]> {
  const { data, error } = await supabase
    .from("user_personal_words")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error || !Array.isArray(data)) return [];

  return (
    data as Array<{
      word_key: string;
      arabic: string;
      turkish: string;
      root: string | null;
      pos: string | null;
      source_book_slug: string | null;
      source_madrasa_slug: string | null;
      created_at: string;
    }>
  ).map((row) => ({
    wordKey: row.word_key,
    arabic: row.arabic,
    turkish: row.turkish,
    root: row.root,
    pos: row.pos,
    sourceBookSlug: row.source_book_slug,
    sourceMadrasaSlug: row.source_madrasa_slug,
    createdAt: row.created_at,
  }));
}

export async function fetchUserReadingStatsSummary(
  supabase: SupabaseServerClient,
  userId: string,
): Promise<UserReadingStatsSummary> {
  const [progressRes, wordsRes] = await Promise.all([
    supabase
      .from("book_reading_progress")
      .select("completed_chapter_ids,total_reading_seconds,completed_at")
      .eq("user_id", userId),
    supabase
      .from("user_personal_words")
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId),
  ]);

  const rows = (
    progressRes.error || !Array.isArray(progressRes.data)
      ? []
      : progressRes.data
  ) as Array<{
    completed_chapter_ids: string[] | null;
    total_reading_seconds: number | null;
    completed_at: string | null;
  }>;

  let completedBooksCount = 0;
  let completedChaptersCount = 0;
  let totalReadingSeconds = 0;

  for (const row of rows) {
    if (row.completed_at) completedBooksCount += 1;
    completedChaptersCount += Array.isArray(row.completed_chapter_ids)
      ? row.completed_chapter_ids.length
      : 0;
    totalReadingSeconds += row.total_reading_seconds ?? 0;
  }

  return {
    startedBooksCount: rows.length,
    completedBooksCount,
    completedChaptersCount,
    totalReadingSeconds,
    personalWordsCount: wordsRes.error ? 0 : (wordsRes.count ?? 0),
  };
}

export async function fetchReadingStatsMapForStudents(
  supabase: SupabaseServerClient,
  studentIds: string[],
): Promise<Map<string, UserReadingStatsSummary>> {
  const map = new Map<string, UserReadingStatsSummary>();
  if (studentIds.length === 0) return map;

  const [progressRes, wordsRes] = await Promise.all([
    supabase
      .from("book_reading_progress")
      .select("user_id,completed_chapter_ids,total_reading_seconds,completed_at")
      .in("user_id", studentIds),
    supabase
      .from("user_personal_words")
      .select("user_id")
      .in("user_id", studentIds),
  ]);

  const ensure = (id: string) => {
    let entry = map.get(id);
    if (!entry) {
      entry = {
        startedBooksCount: 0,
        completedBooksCount: 0,
        completedChaptersCount: 0,
        totalReadingSeconds: 0,
        personalWordsCount: 0,
      };
      map.set(id, entry);
    }
    return entry;
  };

  if (!progressRes.error && Array.isArray(progressRes.data)) {
    for (const row of progressRes.data as Array<{
      user_id: string;
      completed_chapter_ids: string[] | null;
      total_reading_seconds: number | null;
      completed_at: string | null;
    }>) {
      const entry = ensure(row.user_id);
      entry.startedBooksCount += 1;
      if (row.completed_at) entry.completedBooksCount += 1;
      entry.completedChaptersCount += Array.isArray(row.completed_chapter_ids)
        ? row.completed_chapter_ids.length
        : 0;
      entry.totalReadingSeconds += row.total_reading_seconds ?? 0;
    }
  }

  if (!wordsRes.error && Array.isArray(wordsRes.data)) {
    for (const row of wordsRes.data as Array<{ user_id: string }>) {
      ensure(row.user_id).personalWordsCount += 1;
    }
  }

  return map;
}

/**
 * Öğrencinin kelime hazinesi, tamamladığı kitap/bölüm sayısı ve seviyesini
 * toplayarak kişiselleştirilmiş tahmini okuma süresi profili oluşturur.
 */
export async function fetchStudentReadingPaceProfile(
  supabase: SupabaseServerClient,
  userId: string,
): Promise<StudentReadingPaceProfile> {
  const [wordsRes, readingStats, gamificationRes] = await Promise.all([
    supabase
      .from("rearapca_word_progress")
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId)
      .in("status", ["learning", "reviewing", "mastered"]),
    fetchUserReadingStatsSummary(supabase, userId),
    supabase
      .from("user_gamification")
      .select("level")
      .eq("user_id", userId)
      .maybeSingle(),
  ]);

  const gamificationLevel =
    !gamificationRes.error &&
    typeof (gamificationRes.data as { level?: unknown } | null)?.level === "number"
      ? ((gamificationRes.data as { level: number }).level ?? 1)
      : 1;

  return {
    learnedWordsCount: wordsRes.error ? 0 : (wordsRes.count ?? 0),
    completedBooksCount: readingStats.completedBooksCount,
    completedChaptersCount: readingStats.completedChaptersCount,
    gamificationLevel,
  };
}
