import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { buildPersonalWordKey } from "@/lib/book-arabic";
import { fetchUserPersonalWords } from "@/lib/book-reading-store";
import { awardGamificationForReading } from "@/lib/gamification-store";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ words: [] });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ words: [] });
  }

  const words = await fetchUserPersonalWords(supabase, user.id);
  return NextResponse.json({ words });
}

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase yapılandırması gerekli." },
      { status: 503 },
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "“Bana Özel” listesi için giriş yapmalısınız." },
      { status: 401 },
    );
  }

  let body: {
    arabic?: string;
    turkish?: string;
    root?: string;
    pos?: string;
    sourceBookSlug?: string;
    sourceMadrasaSlug?: string;
    localDate?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON." }, { status: 400 });
  }

  const arabic = body.arabic?.trim();
  const turkish = body.turkish?.trim();
  if (!arabic || !turkish) {
    return NextResponse.json(
      { error: "Arapça kelime ve Türkçe anlam gerekli." },
      { status: 400 },
    );
  }

  const wordKey = buildPersonalWordKey(arabic);

  const { error } = await supabase.from("user_personal_words").upsert(
    {
      user_id: user.id,
      word_key: wordKey,
      arabic: arabic.slice(0, 120),
      turkish: turkish.slice(0, 240),
      root: body.root?.trim().slice(0, 60) || null,
      pos: body.pos?.trim().slice(0, 60) || null,
      source_book_slug: body.sourceBookSlug?.trim().slice(0, 120) || null,
      source_madrasa_slug: body.sourceMadrasaSlug?.trim().slice(0, 120) || null,
    },
    { onConflict: "user_id,word_key" },
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const gamification = await awardGamificationForReading(supabase, {
    userId: user.id,
    checkBadgesOnly: true,
    localDate: body.localDate,
  });

  return NextResponse.json({
    ok: true,
    wordKey,
    ...(gamification ? { gamification } : {}),
  });
}

export async function DELETE(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: true });
  }

  const wordKey = request.nextUrl.searchParams.get("wordKey")?.trim();
  if (!wordKey) {
    return NextResponse.json({ error: "wordKey gerekli." }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Giriş gerekli." }, { status: 401 });
  }

  const { error } = await supabase
    .from("user_personal_words")
    .delete()
    .eq("user_id", user.id)
    .eq("word_key", wordKey);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // İlgili Rearapça ilerleme kaydını da temizle (varsa)
  await supabase
    .from("rearapca_word_progress")
    .delete()
    .eq("user_id", user.id)
    .eq("word_id", wordKey);

  return NextResponse.json({ ok: true });
}
