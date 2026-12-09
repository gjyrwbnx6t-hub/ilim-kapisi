import type { createClient } from "@/lib/supabase/server";
import type {
  ActivityEvent,
  RearapcaWordProgressRow,
} from "@/lib/supabase/types";
import {
  fetchAllPages,
  isMissingTableError,
  type SupabaseErrorLike,
} from "@/lib/supabase/paginate.mjs";
import {
  buildProgressSnapshots,
  findProgressSnapshot,
  type RearapcaProgressSnapshot,
} from "@/lib/rearapca-progress-events";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export const REARAPCA_PROGRESS_TABLE = "rearapca_word_progress";

const PROGRESS_COLUMNS =
  "word_id,course_slug,status,review_stage,next_review_at,first_learned_at,last_reviewed_at,correct_count,incorrect_count";

type RearapcaWordProgressSelectRow = Omit<
  RearapcaWordProgressRow,
  "user_id" | "updated_at"
>;

function rowToSnapshot(
  row: RearapcaWordProgressSelectRow,
): RearapcaProgressSnapshot {
  return {
    word_id: row.word_id,
    status: row.status === "mastered" ? "mastered" : "learning",
    review_stage: Number.isFinite(row.review_stage) ? row.review_stage : 0,
    next_review_at: row.next_review_at ?? null,
    first_learned_at: row.first_learned_at ?? null,
    last_reviewed_at: row.last_reviewed_at ?? null,
    correct_count: Number.isFinite(row.correct_count) ? row.correct_count : 0,
    incorrect_count: Number.isFinite(row.incorrect_count)
      ? row.incorrect_count
      : 0,
  };
}

/**
 * Kullanıcının Rearapça geçmiş olaylarını sayfalayarak (1.000'lik dilimler)
 * çeker; PostgREST satır sınırı veya 5.000/10.000 kesilmesi yaşanmaz.
 */
export async function fetchRearapcaEvents(
  supabase: SupabaseServerClient,
  userId: string,
  options: {
    courseSlugs?: string[];
    wordId?: string;
    since?: string;
    until?: string;
  } = {},
): Promise<{ data: ActivityEvent[]; error: SupabaseErrorLike | null }> {
  const { courseSlugs, wordId, since, until } = options;

  return fetchAllPages<ActivityEvent>((from, to) => {
    let query = supabase
      .from("activity_events")
      .select("id,user_id,type,course_slug,unit_id,score,metadata,created_at")
      .eq("user_id", userId)
      .eq("type", "vocab")
      .eq("metadata->>source", "rearapca");

    if (courseSlugs?.length) {
      query = query.in("course_slug", courseSlugs);
    }
    if (wordId) {
      query = query.eq("metadata->>wordId", wordId);
    }
    if (since) {
      query = query.gte("created_at", since);
    }
    if (until) {
      query = query.lt("created_at", until);
    }

    return query
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to);
  });
}

/**
 * Profil ve öğretmen paneli için `activity_events` satırlarını PostgREST
 * 1.000 satır limitine takılmadan sayfalayarak çeker.
 */
export async function fetchAllActivityEvents(
  supabase: SupabaseServerClient,
  options: {
    userId?: string;
    userIds?: string[];
    ascending?: boolean;
  } = {},
): Promise<{ data: ActivityEvent[]; error: SupabaseErrorLike | null }> {
  const { userId, userIds, ascending = false } = options;

  if (userIds && userIds.length === 0) {
    return { data: [], error: null };
  }

  return fetchAllPages<ActivityEvent>((from, to) => {
    let query = supabase.from("activity_events").select("*");

    if (userId) {
      query = query.eq("user_id", userId);
    } else if (userIds?.length) {
      query = query.in("user_id", userIds);
    }

    return query
      .order("created_at", { ascending })
      .order("id", { ascending })
      .range(from, to);
  });
}

/**
 * Tek bir kelimenin mevcut SRS durumunu O(1) birincil anahtar sorgusuyla
 * `rearapca_word_progress` tablosundan okur. Tablo henüz oluşturulmadıysa
 * sayfalı `activity_events` yedeğine düşer.
 */
export async function fetchRearapcaWordProgress(
  supabase: SupabaseServerClient,
  userId: string,
  wordId: string,
): Promise<{
  progress: RearapcaProgressSnapshot | null;
  source: "table" | "events";
  error: SupabaseErrorLike | null;
}> {
  const { data, error } = await supabase
    .from(REARAPCA_PROGRESS_TABLE)
    .select(PROGRESS_COLUMNS)
    .eq("user_id", userId)
    .eq("word_id", wordId)
    .maybeSingle();

  if (!error) {
    return {
      progress: data
        ? rowToSnapshot(data as RearapcaWordProgressRow)
        : null,
      source: "table",
      error: null,
    };
  }

  if (!isMissingTableError(error, REARAPCA_PROGRESS_TABLE)) {
    return { progress: null, source: "table", error };
  }

  const fallback = await fetchRearapcaEvents(supabase, userId, { wordId });
  if (fallback.error) {
    return { progress: null, source: "events", error: fallback.error };
  }

  return {
    progress: findProgressSnapshot(fallback.data, wordId),
    source: "events",
    error: null,
  };
}

/**
 * Kullanıcının Rearapça kelime durumlarını (isteğe bağlı ders filtresiyle)
 * `rearapca_word_progress` tablosundan sayfalayarak okur. Tablo henüz
 * oluşturulmadıysa sayfalı `activity_events` yedeğinden anlık durum üretir.
 */
export async function fetchRearapcaProgressSnapshots(
  supabase: SupabaseServerClient,
  userId: string,
  options: { courseSlugs?: string[] } = {},
): Promise<{
  snapshots: RearapcaProgressSnapshot[];
  events: ActivityEvent[] | null;
  source: "table" | "events";
  error: SupabaseErrorLike | null;
}> {
  const { courseSlugs } = options;

  const primary = await fetchAllPages<RearapcaWordProgressSelectRow>(
    (from, to) => {
    let query = supabase
      .from(REARAPCA_PROGRESS_TABLE)
      .select(PROGRESS_COLUMNS)
      .eq("user_id", userId);

    if (courseSlugs?.length) {
      query = query.in("course_slug", courseSlugs);
    }

    return query.order("word_id", { ascending: true }).range(from, to);
  });

  if (!primary.error) {
    return {
      snapshots: primary.data.map(rowToSnapshot),
      events: null,
      source: "table",
      error: null,
    };
  }

  if (!isMissingTableError(primary.error, REARAPCA_PROGRESS_TABLE)) {
    return {
      snapshots: [],
      events: null,
      source: "table",
      error: primary.error,
    };
  }

  const fallback = await fetchRearapcaEvents(supabase, userId, { courseSlugs });
  if (fallback.error) {
    return {
      snapshots: [],
      events: null,
      source: "events",
      error: fallback.error,
    };
  }

  return {
    snapshots: buildProgressSnapshots(fallback.data),
    events: fallback.data,
    source: "events",
    error: null,
  };
}

/**
 * Tek bir kelimenin güncel SRS durumunu `rearapca_word_progress` tablosuna
 * upsert eder. Tablo henüz oluşturulmadıysa sessizce atlanır (event log
 * yedek kaynak olarak çalışmaya devam eder).
 */
export async function upsertRearapcaWordProgress(
  supabase: SupabaseServerClient,
  entry: {
    userId: string;
    wordId: string;
    courseSlug: string;
    status: "learning" | "mastered";
    reviewStage: number;
    nextReviewAt: string | null;
    firstLearnedAt: string | null;
    lastReviewedAt: string | null;
    correctCount: number;
    incorrectCount: number;
  },
): Promise<{ persisted: boolean; error: SupabaseErrorLike | null }> {
  const { error } = await supabase.from(REARAPCA_PROGRESS_TABLE).upsert(
    {
      user_id: entry.userId,
      word_id: entry.wordId,
      course_slug: entry.courseSlug,
      status: entry.status,
      review_stage: entry.reviewStage,
      next_review_at: entry.nextReviewAt,
      first_learned_at: entry.firstLearnedAt,
      last_reviewed_at: entry.lastReviewedAt,
      correct_count: entry.correctCount,
      incorrect_count: entry.incorrectCount,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,word_id" },
  );

  if (!error) {
    return { persisted: true, error: null };
  }

  if (isMissingTableError(error, REARAPCA_PROGRESS_TABLE)) {
    return { persisted: false, error: null };
  }

  return { persisted: false, error };
}

/**
 * Bir dersin Rearapça ilerlemesini hem `rearapca_word_progress` hem de
 * `activity_events` tablosundan temizler.
 */
export async function deleteRearapcaCourseProgress(
  supabase: SupabaseServerClient,
  userId: string,
  courseSlug: string,
): Promise<{ error: SupabaseErrorLike | null }> {
  const { error: progressError } = await supabase
    .from(REARAPCA_PROGRESS_TABLE)
    .delete()
    .eq("user_id", userId)
    .eq("course_slug", courseSlug);

  if (
    progressError &&
    !isMissingTableError(progressError, REARAPCA_PROGRESS_TABLE)
  ) {
    return { error: progressError };
  }

  const { error: eventsError } = await supabase
    .from("activity_events")
    .delete()
    .eq("user_id", userId)
    .eq("type", "vocab")
    .eq("course_slug", courseSlug)
    .eq("metadata->>source", "rearapca");

  return { error: eventsError };
}
