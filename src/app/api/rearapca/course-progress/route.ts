import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { buildCourseProgressStatsFromSnapshots } from "@/lib/rearapca-course-progress";
import {
  deleteRearapcaCourseProgress,
  fetchRearapcaProgressSnapshots,
} from "@/lib/rearapca-progress-store";
import { courses as courseCatalog } from "@/data/courses";
import { getVocabulary } from "@/lib/content";
import {
  PERSONAL_COURSE_SLUG,
  fetchPersonalLearnWordEntries,
} from "@/lib/rearapca-personal-words";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ courses: [] });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Ders ilerlemesi için giriş yapmanız gerekiyor." },
      { status: 401 },
    );
  }

  const [
    { snapshots, error },
    personalWords,
  ] = await Promise.all([
    fetchRearapcaProgressSnapshots(supabase, user.id),
    fetchPersonalLearnWordEntries(supabase, user.id),
  ]);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const courseStats = buildCourseProgressStatsFromSnapshots(snapshots);
  if (personalWords.length > 0) {
    const progressedIds = new Set(snapshots.map((s) => s.word_id));
    const knownWords = personalWords.filter((w) =>
      progressedIds.has(w.key),
    ).length;
    courseStats.unshift({
      courseSlug: PERSONAL_COURSE_SLUG,
      totalWords: personalWords.length,
      knownWords,
      percent: Math.round((knownWords / personalWords.length) * 100),
    });
  }
  return NextResponse.json({ courses: courseStats });
}

function isValidCourseSlug(slug: string): boolean {
  if (slug === PERSONAL_COURSE_SLUG) return true;
  const course = courseCatalog.find((entry) => entry.slug === slug);
  if (!course) return false;
  return Boolean(getVocabulary(course.contentSlug));
}

export async function DELETE(request: NextRequest) {
  const courseSlug = request.nextUrl.searchParams.get("courseSlug")?.trim() ?? "";

  if (!courseSlug || !isValidCourseSlug(courseSlug)) {
    return NextResponse.json({ error: "Geçersiz ders." }, { status: 400 });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "İlerleme sıfırlamak için sunucu yapılandırması gerekli." },
      { status: 503 },
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "İlerlemeyi sıfırlamak için giriş yapmanız gerekiyor." },
      { status: 401 },
    );
  }

  const { error } = await deleteRearapcaCourseProgress(
    supabase,
    user.id,
    courseSlug,
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, courseSlug });
}
