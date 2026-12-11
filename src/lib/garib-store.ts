import { unstable_cache } from "next/cache";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { STARTER_GARIB_CARDS } from "@/data/garibulKuranHadis";
import {
  GARIB_SOURCES,
  inferArabicLetter,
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
  const sourceId: GaribSourceId =
    row.source_id === "nihaye" ? "nihaye" : "mufredat";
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

const readCachedAllGaribCards = unstable_cache(
  async (): Promise<GaribCard[]> => {
    const merged = new Map<string, GaribCard>();
    for (const card of STARTER_GARIB_CARDS) {
      merged.set(card.id, card);
    }

    if (isSupabaseConfigured()) {
      const publicClient = createPublicReadClient();
      if (publicClient) {
        try {
          const { data, error } = await publicClient
            .from("garib_cards")
            .select(
              "id,source_id,letter,word,root,meaning_ar,meaning_tr,example_ar,reference,note_tr",
            )
            .order("created_at", { ascending: true })
            .limit(5000);

          if (!error && Array.isArray(data)) {
            for (const row of data as GaribCardDbRow[]) {
              const card = mapDbRowToGaribCard(row);
              merged.set(card.id, card);
            }
          }
        } catch {
          // Yerleşik başlangıç kartları dönmeye devam eder
        }
      }
    }

    return [...merged.values()];
  },
  ["garib-cards-all-v1"],
  { tags: [GARIB_CARDS_CACHE_TAG], revalidate: 3600 },
);

export interface GaribSourceWithCards extends GaribSourceMeta {
  cards: GaribCard[];
}

export async function getAllGaribCards(): Promise<GaribCard[]> {
  return readCachedAllGaribCards();
}

export async function getGaribSourcesWithCards(): Promise<
  GaribSourceWithCards[]
> {
  const cards = await readCachedAllGaribCards();
  return GARIB_SOURCES.map((meta) => ({
    ...meta,
    cards: cards.filter((card) => card.sourceId === meta.id),
  }));
}

export async function getGaribStudioData(): Promise<{
  dbCards: GaribCard[];
  starterCards: GaribCard[];
  schemaMissing: boolean;
}> {
  if (!isSupabaseConfigured()) {
    return {
      dbCards: [],
      starterCards: STARTER_GARIB_CARDS,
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
        schemaMissing,
      };
    }

    return {
      dbCards: ((data ?? []) as GaribCardDbRow[]).map(mapDbRowToGaribCard),
      starterCards: STARTER_GARIB_CARDS,
      schemaMissing: false,
    };
  } catch {
    return {
      dbCards: [],
      starterCards: STARTER_GARIB_CARDS,
      schemaMissing: false,
    };
  }
}
