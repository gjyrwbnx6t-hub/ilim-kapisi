import { stripArabicTashkeel } from "./book-arabic";

/**
 * Garibü'l Kur'an ve'l Hadis sekmesi öğrenciler için hazırlık aşamasında kilitlidir.
 * İçerikler hazır olduğunda `true` yapılarak tüm öğrencilere açılır.
 */
export const GARIB_PUBLIC_OPEN = false;

export type GaribSourceId = "mufredat" | "nihaye";
export type GaribSourceKind = "quran" | "hadith";
export type GaribStudyMode = "ar-ar" | "ar-tr";

export interface GaribSourceMeta {
  id: GaribSourceId;
  title: string;
  titleAr: string;
  authorTr: string;
  authorAr: string;
  subtitle: string;
  kind: GaribSourceKind;
}

export const GARIB_SOURCES: readonly GaribSourceMeta[] = [
  {
    id: "mufredat",
    title: "el-Müfredât fî Garîbi'l-Kur'ân",
    titleAr: "المفردات في غريب القرآن",
    authorTr: "Râgıb el-İsfahânî (ö. V./XI. yy)",
    authorAr: "الراغب الأصفهاني",
    subtitle: "Kur'an kelimelerinin kökleri, türevleri ve anlam ayrımları",
    kind: "quran",
  },
  {
    id: "nihaye",
    title: "en-Nihâye fî Garîbi'l-Hadîs ve'l-Eser",
    titleAr: "النهاية في غريب الحديث والأثر",
    authorTr: "İbnü'l-Esîr (ö. 606/1210)",
    authorAr: "ابن الأثير الجزري",
    subtitle: "Hadis ve eserlerde geçen garîb lafızların klasik şerhi",
    kind: "hadith",
  },
] as const;

export interface GaribCard {
  id: string;
  sourceId: GaribSourceId;
  letter: string;
  word: string;
  root?: string;
  meaningAr: string;
  meaningTr: string;
  exampleAr?: string;
  reference?: string;
  noteTr?: string;
  source?: "code" | "supabase";
}

export interface GaribCardProgressRecord {
  cardId: string;
  status: "learning" | "reviewing" | "mastered" | "already_known";
  reviewStage: number;
  nextReviewAt: string | null;
  firstLearnedAt: string | null;
  lastReviewedAt: string | null;
  correctCount: number;
  incorrectCount: number;
}

export const ARABIC_LETTERS_ORDER = [
  "أ",
  "ب",
  "ت",
  "ث",
  "ج",
  "ح",
  "خ",
  "د",
  "ذ",
  "ر",
  "ز",
  "س",
  "ش",
  "ص",
  "ض",
  "ط",
  "ظ",
  "ع",
  "غ",
  "ف",
  "ق",
  "ك",
  "ل",
  "م",
  "ن",
  "ه",
  "و",
  "ي",
] as const;

export function inferArabicLetter(rootOrWord: string): string {
  const cleaned = stripArabicTashkeel(rootOrWord)
    .replace(/^ال/, "")
    .replace(/[إآٱا]/g, "أ")
    .replace(/[^\u0621-\u064A]/g, "");
  const first = cleaned[0];
  if (!first) return "أ";
  if (first === "ة") return "ه";
  if (first === "ى" || first === "ئ") return "ي";
  if (first === "ؤ") return "و";
  return first;
}

export function slugifyGaribCardId(
  sourceId: GaribSourceId,
  word: string,
  indexFallback: number,
): string {
  const bare = stripArabicTashkeel(word)
    .replace(/[^\u0621-\u064Aa-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `${sourceId}:${bare || `card-${indexFallback + 1}`}`;
}

export function parseAndValidateGaribCardsBatch(
  raw: unknown,
  defaultSourceId: GaribSourceId = "mufredat",
): { cards: GaribCard[]; error: string | null } {
  let list: unknown[] = [];
  let sourceOverride: GaribSourceId = defaultSourceId;

  if (Array.isArray(raw)) {
    list = raw;
  } else if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    if (obj.sourceId === "mufredat" || obj.sourceId === "nihaye") {
      sourceOverride = obj.sourceId;
    }
    if (Array.isArray(obj.cards)) {
      list = obj.cards;
    } else {
      return {
        cards: [],
        error: 'JSON bir kart dizisi `[...]` veya `{ "cards": [...] }` nesnesi olmalıdır.',
      };
    }
  } else {
    return { cards: [], error: "Geçerli bir JSON nesnesi veya dizisi bekleniyor." };
  }

  if (list.length === 0) {
    return { cards: [], error: "JSON içinde en az 1 kart yer almalıdır." };
  }

  const cards: GaribCard[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < list.length; i++) {
    const item = list[i] as Record<string, unknown> | null;
    if (!item || typeof item !== "object") continue;

    const word = String(item.word ?? item.arabic ?? "").trim();
    const meaningAr = String(item.meaningAr ?? item.meaning_ar ?? "").trim();
    const meaningTr = String(
      item.meaningTr ?? item.meaning_tr ?? item.meaning ?? "",
    ).trim();

    if (!word || (!meaningAr && !meaningTr)) continue;

    const rawSource = String(item.sourceId ?? item.source_id ?? sourceOverride);
    const sourceId: GaribSourceId =
      rawSource === "nihaye" ? "nihaye" : "mufredat";
    const root = String(item.root ?? "").trim() || undefined;
    const rawLetter = String(item.letter ?? "").trim();
    const letter = rawLetter
      ? inferArabicLetter(rawLetter)
      : inferArabicLetter(root || word);

    const rawId = String(item.id ?? "").trim();
    let id = rawId || slugifyGaribCardId(sourceId, word, i);
    if (seenIds.has(id)) {
      id = `${id}-${i + 1}`;
    }
    seenIds.add(id);

    const exampleAr = String(
      item.exampleAr ?? item.example_ar ?? item.example ?? "",
    ).trim();
    const reference = String(item.reference ?? "").trim();
    const noteTr = String(item.noteTr ?? item.note_tr ?? item.note ?? "").trim();

    cards.push({
      id,
      sourceId,
      letter,
      word,
      ...(root ? { root } : {}),
      meaningAr: meaningAr || meaningTr,
      meaningTr: meaningTr || meaningAr,
      ...(exampleAr ? { exampleAr } : {}),
      ...(reference ? { reference } : {}),
      ...(noteTr ? { noteTr } : {}),
      source: "supabase",
    });
  }

  if (cards.length === 0) {
    return {
      cards: [],
      error:
        'Geçerli kart bulunamadı. Her kartta en az "word" ve ("meaningAr" veya "meaningTr") olmalıdır.',
    };
  }

  return { cards, error: null };
}
