"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { GARIB_CARDS_CACHE_TAG } from "@/lib/garib-store";
import {
  parseAndValidateGaribCardsBatch,
  type GaribSourceId,
} from "@/lib/garib-types";
import { createClient } from "@/lib/supabase/server";
import { isBootstrapTeacherEmail } from "@/lib/teacher-accounts";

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
      error: "Garip Kart Stüdyosu yalnızca öğretmen hesapları içindir.",
      supabase,
      user: null,
    };
  }

  return { error: null, supabase, user };
}

export async function saveGaribCardsBatchAction(
  rawJson: string,
  defaultSourceId: GaribSourceId = "mufredat",
): Promise<{
  ok: boolean;
  savedCount?: number;
  error?: string;
}> {
  const { error: authError, supabase, user } = await requireTeacher();
  if (authError || !user) return { ok: false, error: authError ?? "Yetkisiz." };

  let parsed: unknown;
  try {
    const trimmed = rawJson
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "");
    parsed = JSON.parse(trimmed);
  } catch {
    return {
      ok: false,
      error:
        "JSON biçimi geçersiz; yalnızca geçerli bir JSON nesnesi veya dizisi yapıştırın.",
    };
  }

  const { cards, error: validationError } = parseAndValidateGaribCardsBatch(
    parsed,
    defaultSourceId,
  );
  if (validationError || cards.length === 0) {
    return {
      ok: false,
      error: validationError ?? "Geçerli kart bulunamadı.",
    };
  }

  const rows = cards.map((card) => ({
    id: card.id,
    source_id: card.sourceId,
    letter: card.letter,
    word: card.word,
    root: card.root ?? null,
    meaning_ar: card.meaningAr,
    meaning_tr: card.meaningTr,
    example_ar: card.exampleAr ?? null,
    reference: card.reference ?? null,
    note_tr: card.noteTr ?? null,
    created_by: user.id,
  }));

  const { error } = await supabase
    .from("garib_cards")
    .upsert(rows, { onConflict: "id" });

  if (error) {
    const missing =
      error.code === "42P01" ||
      error.message.includes("garib_cards") ||
      error.message.includes("schema cache");
    return {
      ok: false,
      error: missing
        ? "Supabase'te garib_cards tablosu henüz oluşturulmamış. supabase/migrations/20261211_garib_cards_and_progress.sql dosyasını Supabase SQL Editor'da çalıştırın."
        : `Kartlar kaydedilemedi: ${error.message}`,
    };
  }

  revalidateTag(GARIB_CARDS_CACHE_TAG);
  revalidatePath("/garibul-kuran-vel-hadis");
  revalidatePath("/panel/garip");

  return {
    ok: true,
    savedCount: rows.length,
  };
}

export async function deleteGaribCardAction(id: string): Promise<{
  ok: boolean;
  error?: string;
}> {
  const { error: authError, supabase, user } = await requireTeacher();
  if (authError || !user) return { ok: false, error: authError ?? "Yetkisiz." };

  const cleanId = id.trim();
  if (!cleanId) return { ok: false, error: "Geçersiz kart kimliği." };

  const { error } = await supabase
    .from("garib_cards")
    .delete()
    .eq("id", cleanId);

  if (error) {
    return { ok: false, error: `Kart silinemedi: ${error.message}` };
  }

  revalidateTag(GARIB_CARDS_CACHE_TAG);
  revalidatePath("/garibul-kuran-vel-hadis");
  revalidatePath("/panel/garip");

  return { ok: true };
}
