import { createClient } from "@/lib/supabase/server";
import { fetchUserPersonalWords } from "@/lib/book-reading-store";
import type { LearnWordEntry } from "@/lib/rearapca-learn";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export const PERSONAL_COURSE_SLUG = "bana-ozel";

export async function fetchPersonalLearnWordEntries(
  supabase: SupabaseServerClient,
  userId: string,
): Promise<LearnWordEntry[]> {
  const words = await fetchUserPersonalWords(supabase, userId);
  return words.map((row) => ({
    key: row.wordKey,
    courseSlug: PERSONAL_COURSE_SLUG,
    courseTitleAr: "كلماتي الخاصة",
    lessonTitleTr: "Bana Özel",
    front: row.arabic,
    back: row.turkish,
    frontDir: "rtl",
  }));
}

export async function getPersonalWordEntryById(
  supabase: SupabaseServerClient,
  userId: string,
  wordId: string,
): Promise<LearnWordEntry | null> {
  if (!wordId.startsWith(`${PERSONAL_COURSE_SLUG}:`)) return null;

  const { data, error } = await supabase
    .from("user_personal_words")
    .select("word_key,arabic,turkish")
    .eq("user_id", userId)
    .eq("word_key", wordId)
    .maybeSingle();

  if (error || !data) return null;

  const row = data as { word_key: string; arabic: string; turkish: string };
  return {
    key: row.word_key,
    courseSlug: PERSONAL_COURSE_SLUG,
    courseTitleAr: "كلماتي الخاصة",
    lessonTitleTr: "Bana Özel",
    front: row.arabic,
    back: row.turkish,
    frontDir: "rtl",
  };
}
