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

  const { snapshots, error } = await fetchRearapcaProgressSnapshots(
    supabase,
    user.id,
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const courseStats = buildCourseProgressStatsFromSnapshots(snapshots);
  return NextResponse.json({ courses: courseStats });
}

function isValidCourseSlug(slug: string): boolean {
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
