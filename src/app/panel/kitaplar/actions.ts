"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { MADRASA_LEVELS } from "@/data/madrasas";
import { LIBRARY_BOOKS_CACHE_TAG } from "@/lib/books-store";
import { parseAndValidateBookPayload } from "@/lib/book-types";
import { createClient } from "@/lib/supabase/server";
import { isBootstrapTeacherEmail } from "@/lib/teacher-accounts";

const VALID_MADRASA_SLUGS = new Set(MADRASA_LEVELS.map((m) => m.slug));

async function requireTeacher() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Oturum bulunamadı.", supabase, user: null };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  const isTeacher =
    (profile as { role?: string } | null)?.role === "teacher" ||
    isBootstrapTeacherEmail(user.email);

  if (!isTeacher) {
    return {
      error: "Kitap Stüdyosu yalnızca öğretmen hesapları içindir.",
      supabase,
      user: null,
    };
  }

  return { error: null, supabase, user };
}

export async function saveStudioBookAction(rawJson: string): Promise<{
  ok: boolean;
  error?: string;
  slug?: string;
  madrasaSlug?: string;
}> {
  const { error: authError, supabase, user } = await requireTeacher();
  if (authError || !user) return { ok: false, error: authError ?? "Yetkisiz." };

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: "JSON biçimi geçersiz; sözdizimini kontrol edin." };
  }

  const { book, error: validationError } = parseAndValidateBookPayload(parsed, {
    source: "supabase",
  });
  if (validationError || !book) {
    return { ok: false, error: validationError ?? "Geçersiz kitap verisi." };
  }

  if (!VALID_MADRASA_SLUGS.has(book.madrasaSlug)) {
    return {
      ok: false,
      error: `Geçersiz medrese slug değeri: "${book.madrasaSlug}".`,
    };
  }

  const contentJson = {
    chapters: book.chapters,
    glossary: book.glossary,
    flashcards: book.flashcards,
    quiz: book.quiz,
  };

  const { error } = await supabase.from("library_books").upsert(
    {
      madrasa_slug: book.madrasaSlug,
      slug: book.slug,
      title_ar: book.titleAr,
      title_tr: book.titleTr,
      author: book.author ?? null,
      summary_tr: book.summaryTr,
      summary_ar: book.summaryAr ?? null,
      cover_color: book.coverColor,
      estimated_minutes: book.estimatedMinutes,
      published: book.published,
      content: contentJson,
      created_by: user.id,
    },
    { onConflict: "madrasa_slug,slug" },
  );

  if (error) {
    const missing =
      error.code === "42P01" ||
      error.message.includes("library_books") ||
      error.message.includes("schema cache");
    return {
      ok: false,
      error: missing
        ? "Supabase'te library_books tablosu henüz oluşturulmamış. SQL bloğunu çalıştırın."
        : `Kitap kaydedilemedi: ${error.message}`,
    };
  }

  revalidateTag(LIBRARY_BOOKS_CACHE_TAG);
  revalidatePath("/panel/kitaplar");
  revalidatePath(`/kutuphane/${book.madrasaSlug}`);
  revalidatePath(`/kutuphane/${book.madrasaSlug}/${book.slug}`);

  return {
    ok: true,
    slug: book.slug,
    madrasaSlug: book.madrasaSlug,
  };
}

export async function deleteStudioBookAction(
  id: string,
  madrasaSlug: string,
): Promise<{ ok: boolean; error?: string }> {
  const { error: authError, supabase, user } = await requireTeacher();
  if (authError || !user) return { ok: false, error: authError ?? "Yetkisiz." };

  const { error } = await supabase.from("library_books").delete().eq("id", id);
  if (error) {
    return { ok: false, error: `Kitap silinemedi: ${error.message}` };
  }

  revalidateTag(LIBRARY_BOOKS_CACHE_TAG);
  revalidatePath("/panel/kitaplar");
  revalidatePath(`/kutuphane/${madrasaSlug}`);
  return { ok: true };
}
