import rawDataset from "./kelimatulKuran.json";
import { inferArabicLetter, type GaribCard } from "@/lib/garib-types";

interface RawKelimatulKuranSurah {
  n: number;
  ar: string;
  tr: string;
  e: [string, string][];
}

interface RawKelimatulKuranDataset {
  book: {
    id: string;
    titleTr: string;
    titleAr: string;
    authorTr: string;
    authorAr: string;
  };
  totalEntries: number;
  surahs: RawKelimatulKuranSurah[];
}

const dataset = rawDataset as unknown as RawKelimatulKuranDataset;

export interface KelimatulKuranSurahMeta {
  number: number;
  nameAr: string;
  nameTr: string;
  count: number;
}

export const KELIMATUL_KURAN_SURAHS: readonly KelimatulKuranSurahMeta[] =
  dataset.surahs.map((s) => ({
    number: s.n,
    nameAr: s.ar,
    nameTr: s.tr,
    count: s.e.length,
  }));

export const KELIMATUL_KURAN_CARD_COUNT = dataset.totalEntries;

let cachedCards: GaribCard[] | null = null;

/**
 * «كلمات القرآن تفسير وبيان» (الشيخ حسنين محمد مخلوف) eserinin
 * 114 surelik Arapça→Arapça kart koleksiyonunu üretir (bellekte önbelleklenir).
 */
export function getKelimatulKuranCards(): GaribCard[] {
  if (cachedCards) return cachedCards;

  const cards: GaribCard[] = [];
  for (const surah of dataset.surahs) {
    for (let idx = 0; idx < surah.e.length; idx++) {
      const [word, meaningAr] = surah.e[idx];
      cards.push({
        id: `kelimatul-kuran:${surah.n}:${idx + 1}`,
        sourceId: "kelimatul-kuran",
        letter: inferArabicLetter(word),
        word,
        meaningAr,
        meaningTr: "",
        reference: surah.ar,
        surahNumber: surah.n,
        surahNameAr: surah.ar,
        surahNameTr: surah.tr,
        source: "code",
      });
    }
  }

  cachedCards = cards;
  return cards;
}
