export type GaribulSourceKind = "quran" | "hadith";

export interface GaribulFlashcard {
  id: string;
  sourceId: string;
  word: string;
  meaning: string;
  example?: string;
  note?: string;
  tags?: string[];
}

export interface GaribulSource {
  id: string;
  title: string;
  titleAr?: string;
  subtitle: string;
  kind: GaribulSourceKind;
  cards: GaribulFlashcard[];
}

export const garibulSources: GaribulSource[] = [
  {
    id: "mufradatul-quran",
    title: "Müfredatü'l Kur'an",
    titleAr: "مفردات القرآن",
    subtitle: "Kur'an kelimeleri",
    kind: "quran",
    cards: [],
  },
  {
    id: "riyazus-salihin",
    title: "Riyazü's-Sâlihîn",
    titleAr: "رياض الصالحين",
    subtitle: "Hadis kelimeleri",
    kind: "hadith",
    cards: [],
  },
];
