import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { GaribCardProgressRecord } from "@/lib/garib-types";

interface ProgressRow {
  card_id: string;
  status: "learning" | "reviewing" | "mastered" | "already_known";
  review_stage: number;
  next_review_at: string | null;
  first_learned_at: string | null;
  last_reviewed_at: string | null;
  correct_count: number;
  incorrect_count: number;
}

function mapRow(row: ProgressRow): GaribCardProgressRecord {
  return {
    cardId: row.card_id,
    status: row.status,
    reviewStage: row.review_stage ?? 0,
    nextReviewAt: row.next_review_at ?? null,
    firstLearnedAt: row.first_learned_at ?? null,
    lastReviewedAt: row.last_reviewed_at ?? null,
    correctCount: row.correct_count ?? 0,
    incorrectCount: row.incorrect_count ?? 0,
  };
}

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ progress: [], localOnly: true });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ progress: [], localOnly: true });
  }

  const { data, error } = await supabase
    .from("garib_word_progress")
    .select("*")
    .eq("user_id", user.id)
    .limit(5000);

  if (error) {
    return NextResponse.json({ progress: [], localOnly: true });
  }

  return NextResponse.json({
    progress: ((data ?? []) as ProgressRow[]).map(mapRow),
  });
}

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: true, localOnly: true });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ ok: true, localOnly: true });
  }

  let body: Partial<GaribCardProgressRecord>;
  try {
    body = (await request.json()) as Partial<GaribCardProgressRecord>;
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON." }, { status: 400 });
  }

  const cardId = String(body.cardId ?? "").trim();
  const status = body.status;
  if (
    !cardId ||
    (status !== "learning" &&
      status !== "reviewing" &&
      status !== "mastered" &&
      status !== "already_known")
  ) {
    return NextResponse.json({ error: "Geçersiz ilerleme verisi." }, { status: 400 });
  }

  const { error } = await supabase.from("garib_word_progress").upsert(
    {
      user_id: user.id,
      card_id: cardId,
      status,
      review_stage: Math.max(0, Math.round(body.reviewStage ?? 0)),
      next_review_at: body.nextReviewAt ?? null,
      first_learned_at: body.firstLearnedAt ?? null,
      last_reviewed_at: body.lastReviewedAt ?? new Date().toISOString(),
      correct_count: Math.max(0, Math.round(body.correctCount ?? 0)),
      incorrect_count: Math.max(0, Math.round(body.incorrectCount ?? 0)),
    },
    { onConflict: "user_id,card_id" },
  );

  if (error) {
    // Tablo henüz oluşturulmadıysa yerel kayıt çalışmaya devam eder
    return NextResponse.json({ ok: true, localOnly: true });
  }

  return NextResponse.json({ ok: true });
}
