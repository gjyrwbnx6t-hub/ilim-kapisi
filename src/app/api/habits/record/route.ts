import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

function isHabitStore(value: unknown): value is { habits: unknown[]; entries: unknown[] } {
  if (!value || typeof value !== "object") return false;
  const store = value as { habits?: unknown; entries?: unknown };
  return Array.isArray(store.habits) && Array.isArray(store.entries);
}

export async function GET() {
  if (!isSupabaseConfigured()) {
    return new NextResponse(null, { status: 204 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return new NextResponse(null, { status: 204 });
  }

  const { data, error } = await supabase
    .from("habit_records")
    .select("data, updated_at")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!data) {
    return NextResponse.json({ data: null, updatedAt: null });
  }

  return NextResponse.json({
    data: data.data,
    updatedAt: data.updated_at,
  });
}

export async function PUT(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return new NextResponse(null, { status: 204 });
  }

  let body: { data?: unknown };
  try {
    body = (await request.json()) as { data?: unknown };
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON" }, { status: 400 });
  }

  if (!isHabitStore(body.data)) {
    return NextResponse.json({ error: "Geçersiz rutin verisi" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return new NextResponse(null, { status: 204 });
  }

  const updatedAt = new Date().toISOString();
  const { error } = await supabase.from("habit_records").upsert(
    {
      user_id: user.id,
      data: body.data,
      updated_at: updatedAt,
    },
    { onConflict: "user_id" },
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, updatedAt });
}
