import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  countChapterArabicWords,
  isChapterEligibleForCompletionXp,
} from "@/lib/book-estimation";
import { getBookBySlugs } from "@/lib/books-store";
import { awardGamificationForReading } from "@/lib/gamification-store";

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: true, localOnly: true });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Giriş gerekli." }, { status: 401 });
  }

  let body: {
    madrasaSlug?: string;
    bookSlug?: string;
    lastChapterIndex?: number;
    lastPageIndex?: number;
    completedChapterIds?: string[];
    progressPercent?: number;
    deltaSeconds?: number;
    chapterReadSeconds?: number;
    chapterWordCount?: number;
    completedBook?: boolean;
    justCompletedChapterId?: string;
    quizScore?: number;
    localDate?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON." }, { status: 400 });
  }

  const madrasaSlug = body.madrasaSlug?.trim();
  const bookSlug = body.bookSlug?.trim();
  if (!madrasaSlug || !bookSlug) {
    return NextResponse.json(
      { error: "madrasaSlug ve bookSlug gerekli." },
      { status: 400 },
    );
  }

  const { data: existing } = await supabase
    .from("book_reading_progress")
    .select("*")
    .eq("user_id", user.id)
    .eq("madrasa_slug", madrasaSlug)
    .eq("book_slug", bookSlug)
    .maybeSingle();

  const prev = existing as {
    completed_chapter_ids?: string[] | null;
    total_reading_seconds?: number | null;
    completed_at?: string | null;
    best_quiz_score?: number | null;
    progress_percent?: number | null;
  } | null;

  const chapterReadSeconds =
    typeof body.chapterReadSeconds === "number" &&
    Number.isFinite(body.chapterReadSeconds)
      ? Math.max(0, Math.min(7200, Math.round(body.chapterReadSeconds)))
      : 0;

  // Haksız XP (hızlı sayfa atlama) koruması: bölümün gerçek kelime sayısını ve
  // o bölümde geçirilen aktif okuma süresini sunucu tarafında da doğrula.
  let verifiedCompletedChapterId: string | undefined;
  if (body.justCompletedChapterId) {
    const targetChapterId = String(body.justCompletedChapterId).trim();
    const bookDoc = await getBookBySlugs(madrasaSlug, bookSlug);
    const targetChapter = bookDoc?.chapters.find((c) => c.id === targetChapterId);
    const wordCount = targetChapter
      ? countChapterArabicWords(targetChapter)
      : Math.max(0, Math.round(body.chapterWordCount ?? 0));

    if (
      isChapterEligibleForCompletionXp({
        wordCount,
        chapterReadSeconds,
        reachedBottom: true,
      })
    ) {
      verifiedCompletedChapterId = targetChapterId;
    }
  }

  const prevCompleted = Array.isArray(prev?.completed_chapter_ids)
    ? prev.completed_chapter_ids
    : [];
  const requestedCompleted = Array.isArray(body.completedChapterIds)
    ? body.completedChapterIds.map((id) => String(id))
    : [];
  const filteredCompleted = body.justCompletedChapterId && !verifiedCompletedChapterId
    ? requestedCompleted.filter((id) => id !== String(body.justCompletedChapterId).trim())
    : requestedCompleted;

  const mergedCompleted = [
    ...new Set([
      ...prevCompleted,
      ...filteredCompleted,
      ...(verifiedCompletedChapterId ? [verifiedCompletedChapterId] : []),
    ]),
  ];

  const deltaSeconds =
    typeof body.deltaSeconds === "number" && Number.isFinite(body.deltaSeconds)
      ? Math.max(0, Math.min(3600, Math.round(body.deltaSeconds)))
      : 0;
  const totalReadingSeconds =
    (prev?.total_reading_seconds ?? 0) + deltaSeconds;

  const verifiedCompletedBook =
    Boolean(body.completedBook) && totalReadingSeconds >= 30;

  const progressPercent = Math.max(
    prev?.progress_percent ?? 0,
    Math.min(100, Math.max(0, Math.round(body.progressPercent ?? 0))),
  );
  const completedAt =
    prev?.completed_at ??
    (verifiedCompletedBook || progressPercent >= 100
      ? new Date().toISOString()
      : null);

  const bestQuizScore =
    typeof body.quizScore === "number" && Number.isFinite(body.quizScore)
      ? Math.max(
          prev?.best_quiz_score ?? 0,
          Math.min(100, Math.max(0, Math.round(body.quizScore))),
        )
      : prev?.best_quiz_score ?? null;

  const { error: upsertError } = await supabase
    .from("book_reading_progress")
    .upsert(
      {
        user_id: user.id,
        madrasa_slug: madrasaSlug,
        book_slug: bookSlug,
        last_chapter_index: Math.max(0, Math.round(body.lastChapterIndex ?? 0)),
        last_page_index: Math.max(0, Math.round(body.lastPageIndex ?? 0)),
        completed_chapter_ids: mergedCompleted,
        progress_percent: progressPercent,
        total_reading_seconds: totalReadingSeconds,
        completed_at: completedAt,
        best_quiz_score: bestQuizScore,
      },
      { onConflict: "user_id,madrasa_slug,book_slug" },
    );

  if (upsertError) {
    return NextResponse.json({ error: upsertError.message }, { status: 500 });
  }

  // Aktif okuma süresini modül çalışma sürelerine (Profil & Öğretmen Paneli) işle
  if (deltaSeconds >= 10) {
    await supabase.from("activity_events").insert({
      user_id: user.id,
      type: "visit",
      course_slug: `kutuphane:${madrasaSlug}:${bookSlug}`,
      metadata: {
        action: "time_spent",
        moduleLabel: "Kitap Okuma",
        durationSeconds: deltaSeconds,
        source: "book_reader",
      },
    });
  }

  let gamification = null;
  if (
    verifiedCompletedChapterId ||
    verifiedCompletedBook ||
    typeof body.quizScore === "number"
  ) {
    gamification = await awardGamificationForReading(supabase, {
      userId: user.id,
      madrasaSlug,
      bookSlug,
      justCompletedChapterId: verifiedCompletedChapterId,
      completedBook: verifiedCompletedBook,
      quizCompleted: typeof body.quizScore === "number",
      localDate: body.localDate,
    });
  }

  return NextResponse.json({
    ok: true,
    progressPercent,
    totalReadingSeconds,
    ...(gamification ? { gamification } : {}),
  });
}
