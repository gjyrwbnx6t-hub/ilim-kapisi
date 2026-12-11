import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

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
    chapterId?: string;
    paragraphId?: string;
    kind?: string;
    color?: string;
    selectedText?: string;
    noteText?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON." }, { status: 400 });
  }

  const kind = body.kind;
  if (
    !body.madrasaSlug ||
    !body.bookSlug ||
    !body.chapterId ||
    !body.paragraphId ||
    (kind !== "bookmark" && kind !== "highlight" && kind !== "note")
  ) {
    return NextResponse.json({ error: "Eksik alan." }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("book_annotations")
    .insert({
      user_id: user.id,
      madrasa_slug: body.madrasaSlug.trim(),
      book_slug: body.bookSlug.trim(),
      chapter_id: body.chapterId.trim(),
      paragraph_id: body.paragraphId.trim(),
      kind,
      color: body.color?.trim() || null,
      selected_text: body.selectedText?.trim().slice(0, 200) || null,
      note_text: body.noteText?.trim().slice(0, 1000) || null,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const row = data as {
    id: string;
    madrasa_slug: string;
    book_slug: string;
    chapter_id: string;
    paragraph_id: string;
    kind: "bookmark" | "highlight" | "note";
    color: string | null;
    selected_text: string | null;
    note_text: string | null;
    created_at: string;
  };

  return NextResponse.json({
    annotation: {
      id: row.id,
      madrasaSlug: row.madrasa_slug,
      bookSlug: row.book_slug,
      chapterId: row.chapter_id,
      paragraphId: row.paragraph_id,
      kind: row.kind,
      color: row.color,
      selectedText: row.selected_text,
      noteText: row.note_text,
      createdAt: row.created_at,
    },
  });
}

export async function DELETE(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: true });
  }

  const id = request.nextUrl.searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "id gerekli." }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Giriş gerekli." }, { status: 401 });
  }

  const { error } = await supabase
    .from("book_annotations")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
