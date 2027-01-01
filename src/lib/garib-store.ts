import { unstable_cache } from "next/cache";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { STARTER_GARIB_CARDS } from "@/data/garibulKuranHadis";
import {
  getKelimatulKuranCards,
  KELIMATUL_KURAN_CARD_COUNT,
} from "@/data/kelimatulKuran";
import {
  GARIB_SOURCES,
  inferArabicLetter,
  isValidGaribSourceId,
  type GaribCard,
  type GaribSourceId,
  type GaribSourceMeta,
} from "@/lib/garib-types";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export const GARIB_CARDS_CACHE_TAG = "garib-cards";

interface GaribCardDbRow {
  id: string;
  source_id: string;
  letter: string | null;
  word: string;
  root: string | null;
  meaning_ar: string;
  meaning_tr: string;
  example_ar: string | null;
  reference: string | null;
  note_tr: string | null;
}

function createPublicReadClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return null;
  return createSupabaseJsClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function mapDbRowToGaribCard(row: GaribCardDbRow): GaribCard {
  const sourceId: GaribSourceId = isValidGaribSourceId(row.source_id)
    ? row.source_id
    : "mufredat";
  return {
    id: row.id,
    sourceId,
    letter: row.letter?.trim() || inferArabicLetter(row.root || row.word),
    word: row.word,
    ...(row.root ? { root: row.root } : {}),
    meaningAr: row.meaning_ar,
    meaningTr: row.meaning_tr,
    ...(row.example_ar ? { exampleAr: row.example_ar } : {}),
    ...(row.reference ? { reference: row.reference } : {}),
    ...(row.note_tr ? { noteTr: row.note_tr } : {}),
    source: "supabase",
  };
}

/**
 * Yalnızca Supabase'deki dinamik kartları önbellekler (Next.js Data Cache 2 MB
 * sınırına takılmamak için yerleşik Kelimâtü'l-Kur'ân koleksiyonu dışarıda birleştirilir).
 */
const readCachedDbGaribCards = unstable_cache(
  async (): Promise<GaribCard[]> => {
    if (!isSupabaseConfigured()) return [];
    const publicClient = createPublicReadClient();
    if (!publicClient) return [];

    try {
      const { data, error } = await publicClient
        .from("garib_cards")
        .select(
          "id,source_id,letter,word,root,meaning_ar,meaning_tr,example_ar,reference,note_tr",
        )
        .order("created_at", { ascending: true })
        .limit(5000);

      if (!error && Array.isArray(data)) {
        return (data as GaribCardDbRow[]).map(mapDbRowToGaribCard);
      }
    } catch {
      // Yerleşik kartlar dönmeye devam eder
    }
    return [];
  },
  ["garib-cards-db-v2"],
  { tags: [GARIB_CARDS_CACHE_TAG], revalidate: 3600 },
);

export interface GaribSourceWithCards extends GaribSourceMeta {
  cards: GaribCard[];
}

export async function getAllGaribCards(options?: {
  includeKelimatulKuranCode?: boolean;
}): Promise<GaribCard[]> {
  const includeKelimat = options?.includeKelimatulKuranCode ?? true;
  const dbCards = await readCachedDbGaribCards();

  const merged = new Map<string, GaribCard>();
  if (includeKelimat) {
    for (const card of getKelimatulKuranCards()) {
      merged.set(card.id, card);
    }
  }
  for (const card of STARTER_GARIB_CARDS) {
    merged.set(card.id, card);
  }
  for (const card of dbCards) {
    merged.set(card.id, card);
  }

  return [...merged.values()];
}

export async function getGaribSourcesWithCards(options?: {
  includeKelimatulKuranCode?: boolean;
}): Promise<GaribSourceWithCards[]> {
  const cards = await getAllGaribCards(options);
  return GARIB_SOURCES.map((meta) => ({
    ...meta,
    cards: cards.filter((card) => card.sourceId === meta.id),
  }));
}

export async function getGaribStudioData(): Promise<{
  dbCards: GaribCard[];
  starterCards: GaribCard[];
  kelimatulKuranCount: number;
  schemaMissing: boolean;
}> {
  if (!isSupabaseConfigured()) {
    return {
      dbCards: [],
      starterCards: STARTER_GARIB_CARDS,
      kelimatulKuranCount: KELIMATUL_KURAN_CARD_COUNT,
      schemaMissing: false,
    };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("garib_cards")
      .select(
        "id,source_id,letter,word,root,meaning_ar,meaning_tr,example_ar,reference,note_tr",
      )
      .order("created_at", { ascending: false })
      .limit(5000);

    if (error) {
      const schemaMissing =
        error.code === "42P01" ||
        error.message.includes("garib_cards") ||
        error.message.includes("schema cache");
      return {
        dbCards: [],
        starterCards: STARTER_GARIB_CARDS,
        kelimatulKuranCount: KELIMATUL_KURAN_CARD_COUNT,
        schemaMissing,
      };
    }

    return {
      dbCards: ((data ?? []) as GaribCardDbRow[]).map(mapDbRowToGaribCard),
      starterCards: STARTER_GARIB_CARDS,
      kelimatulKuranCount: KELIMATUL_KURAN_CARD_COUNT,
      schemaMissing: false,
    };
  } catch {
    return {
      dbCards: [],
      starterCards: STARTER_GARIB_CARDS,
      kelimatulKuranCount: KELIMATUL_KURAN_CARD_COUNT,
      schemaMissing: false,
    };
  }
}
