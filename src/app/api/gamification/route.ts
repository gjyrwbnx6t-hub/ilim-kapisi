import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { fetchGamificationSummary } from "@/lib/gamification-store";
import { normalizeDateKey } from "@/lib/gamification.mjs";

export async function GET(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ enabled: false }, { status: 200 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Oyunlaştırma verileri için giriş yapmanız gerekiyor." },
      { status: 401 },
    );
  }

  const studentId = request.nextUrl.searchParams.get("studentId")?.trim();
  const todayParam = request.nextUrl.searchParams.get("today");
  const todayKey = normalizeDateKey(todayParam);

  let targetUserId = user.id;
  let canWrite = true;

  if (studentId && studentId !== user.id) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if ((profile as { role?: string } | null)?.role !== "teacher") {
      return NextResponse.json(
        { error: "Bu öğrencinin bilgilerine erişim yetkiniz yok." },
        { status: 403 },
      );
    }

    targetUserId = studentId;
    canWrite = false;
  }

  const { summary, error } = await fetchGamificationSummary(
    supabase,
    targetUserId,
    { canWrite, todayKey },
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(summary);
}
