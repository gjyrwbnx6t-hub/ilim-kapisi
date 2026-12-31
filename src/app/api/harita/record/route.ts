import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { normalizeFortressStore } from "@/lib/fortress-types";

function isMissingFortressTableError(
  error: { code?: string; message?: string } | null,
): boolean {
  if (!error) return false;
  if (error.code === "42P01" || error.code === "PGRST205") return true;
  const msg = (error.message || "").toLowerCase();
  return (
    msg.includes("fortress_records") &&
    (msg.includes("does not exist") || msg.includes("schema cache"))
  );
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
    .from("fortress_records")
    .select("data, updated_at")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    if (isMissingFortressTableError(error)) {
      return new NextResponse(null, { status: 204 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!data) {
    return NextResponse.json({ data: null, updatedAt: null });
  }

  return NextResponse.json({
    data: normalizeFortressStore(data.data),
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

  if (!body.data || typeof body.data !== "object") {
    return NextResponse.json(
      { error: "Geçersiz İman Kalesi verisi" },
      { status: 400 },
    );
  }

  const normalized = normalizeFortressStore(body.data);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return new NextResponse(null, { status: 204 });
  }

  const updatedAt = new Date().toISOString();
  const { error } = await supabase.from("fortress_records").upsert(
    {
      user_id: user.id,
      data: { ...normalized, updatedAt },
      updated_at: updatedAt,
    },
    { onConflict: "user_id" },
  );

  if (error) {
    if (isMissingFortressTableError(error)) {
      return new NextResponse(null, { status: 204 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, updatedAt });
}
