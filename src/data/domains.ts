export type DomainId =
  | "personal"
  | "basic-arabic"
  | "arabic-5000"
  | "fiqh"
  | "usul"
  | "hadith"
  | "quran-tafsir"
  | "aqida"
  | "dawah-sira"
  | "law-politics"
  | "language-skills"
  | "university-culture"
  | "digital"
  | "training";

export interface DomainMeta {
  labelTr: string;
  labelAr: string;
  /** Kart border tonu + sol kenar vurgu border rengi. */
  borderClass: string;
  /** Yarı şeffaf alan rozeti (arka plan + metin). */
  badgeClass: string;
  /** Yumuşak ikon arka planı (dairesel ikon alanı). */
  iconBgClass: string;
  /** İkonun renk sınıfı. */
  iconClass: string;
  /** Kart arka planına uygulanan çok hafif renk tonu. */
  cardTintClass: string;
  /** Aramada eşleşecek ek terimler (Latin + Arapça eş anlamlılar). */
  searchTerms: string[];
}

/**
 * Tek merkezi domain tablosu — İznik Çini Mavisi, Derin Lacivert,
 * Gökyüzü Mavisi ve Sıcak Bal/Krem ailesiyle uyumlu alt tonlar.
 */
export const DOMAIN_META: Record<DomainId, DomainMeta> = {
  personal: {
    labelTr: "Bana Özel",
    labelAr: "كلماتي الخاصة",
    borderClass: "border-amber-200 border-l-gold",
    badgeClass: "bg-amber-100 text-amber-900",
    iconBgClass: "bg-amber-100",
    iconClass: "text-amber-800",
    cardTintClass: "bg-cream-light",
    searchTerms: [
      "bana özel",
      "bana ozel",
      "özel",
      "kitap",
      "okuma",
      "كلماتي الخاصة",
      "خاص",
    ],
  },
  "basic-arabic": {
    labelTr: "Temel Arapça",
    labelAr: "العربية الأساسية",
    borderClass: "border-amber-200 border-l-gold-dark",
    badgeClass: "bg-amber-100 text-amber-900",
    iconBgClass: "bg-amber-100",
    iconClass: "text-amber-800",
    cardTintClass: "bg-cream-light",
    searchTerms: [
      "temel arapça",
      "arapça",
      "arabic",
      "arabiyya",
      "العربية",
      "أساسيات",
      "الأساسية",
    ],
  },
  "arabic-5000": {
    labelTr: "5.000 Arapça Kelime",
    labelAr: "خمسة آلاف كلمة عربية",
    borderClass: "border-amber-200 border-l-gold",
    badgeClass: "bg-amber-100 text-amber-900",
    iconBgClass: "bg-amber-100",
    iconClass: "text-amber-800",
    cardTintClass: "bg-cream-light",
    searchTerms: [
      "5000 arapça kelime",
      "beş bin arapça kelime",
      "arapça sözlük",
      "kelime listesi",
      "خمسة آلاف كلمة",
      "كلمات عربية",
    ],
  },
  fiqh: {
    labelTr: "Fıkıh",
    labelAr: "الفقه",
    borderClass: "border-cream-border border-l-primary",
    badgeClass: "bg-primary-light text-primary",
    iconBgClass: "bg-primary-light",
    iconClass: "text-primary",
    cardTintClass: "bg-cream-light",
    searchTerms: ["fiqh", "fikih", "fıkıh", "fıkh", "فقه", "الفقه"],
  },
  usul: {
    labelTr: "Usûl / Makâsıd",
    labelAr: "الأصول والمقاصد",
    borderClass: "border-cream-border border-l-ink",
    badgeClass: "bg-primary-light text-ink",
    iconBgClass: "bg-primary-light",
    iconClass: "text-ink",
    cardTintClass: "bg-cream-light",
    searchTerms: [
      "usul",
      "usûl",
      "makasid",
      "maqasid",
      "mekasıd",
      "اصول",
      "الأصول",
      "مقاصد",
      "المقاصد",
    ],
  },
  hadith: {
    labelTr: "Hadis",
    labelAr: "الحديث",
    borderClass: "border-cream-border border-l-skyline",
    badgeClass: "bg-skyline-light text-primary",
    iconBgClass: "bg-skyline-light",
    iconClass: "text-primary",
    cardTintClass: "bg-cream-light",
    searchTerms: ["hadith", "hadis", "حديث", "الحديث", "isnad", "sened"],
  },
  "quran-tafsir": {
    labelTr: "Kur'ân / Tefsir",
    labelAr: "القرآن والتفسير",
    borderClass: "border-amber-200 border-l-gold",
    badgeClass: "bg-amber-100 text-amber-900",
    iconBgClass: "bg-amber-100",
    iconClass: "text-amber-800",
    cardTintClass: "bg-cream-light",
    searchTerms: [
      "quran",
      "qur'an",
      "kuran",
      "kur'an",
      "tafsir",
      "tefsir",
      "قران",
      "قرآن",
      "القرآن",
      "تفسير",
      "التلاوة",
      "tilawet",
      "tecvid",
      "tajweed",
    ],
  },
  aqida: {
    labelTr: "Akide",
    labelAr: "العقيدة",
    borderClass: "border-cream-border border-l-ink-light",
    badgeClass: "bg-primary-light text-ink",
    iconBgClass: "bg-primary-light",
    iconClass: "text-ink-light",
    cardTintClass: "bg-cream-light",
    searchTerms: ["aqida", "akaid", "akide", "aqeedah", "عقيدة", "العقيدة", "kelam"],
  },
  "dawah-sira": {
    labelTr: "Siyer / Davet",
    labelAr: "السيرة والدعوة",
    borderClass: "border-amber-200 border-l-gold-dark",
    badgeClass: "bg-amber-50 text-amber-900",
    iconBgClass: "bg-amber-100",
    iconClass: "text-amber-800",
    cardTintClass: "bg-cream-light",
    searchTerms: [
      "dawah",
      "davet",
      "sira",
      "siyer",
      "سيرة",
      "السيرة",
      "الدعوة",
      "hitabet",
    ],
  },
  "law-politics": {
    labelTr: "Hukuk / Siyaset",
    labelAr: "القانون والسياسة",
    borderClass: "border-cream-border border-l-primary-dark",
    badgeClass: "bg-primary-light text-primary-dark",
    iconBgClass: "bg-primary-light",
    iconClass: "text-primary-dark",
    cardTintClass: "bg-cream-light",
    searchTerms: [
      "hukuk",
      "law",
      "siyaset",
      "politics",
      "قانون",
      "القانون",
      "سياسة",
      "السياسة",
    ],
  },
  "language-skills": {
    labelTr: "Dil / Beceriler",
    labelAr: "اللغة والمهارات",
    borderClass: "border-amber-200 border-l-gold",
    badgeClass: "bg-amber-100 text-amber-900",
    iconBgClass: "bg-amber-100",
    iconClass: "text-amber-800",
    cardTintClass: "bg-cream-light",
    searchTerms: [
      "dil",
      "language",
      "arapça",
      "arabic",
      "ingilizce",
      "english",
      "beceri",
      "skills",
      "nahiv",
      "gramer",
      "لغة",
      "اللغة",
      "مهارات",
      "النحو",
    ],
  },
  "university-culture": {
    labelTr: "Kültür",
    labelAr: "الثقافة",
    borderClass: "border-cream-border border-l-slate-600",
    badgeClass: "bg-cream text-ink",
    iconBgClass: "bg-cream",
    iconClass: "text-ink",
    cardTintClass: "bg-cream-light",
    searchTerms: [
      "kültür",
      "culture",
      "sekafe",
      "ثقافة",
      "الثقافة",
      "حضارة",
      "medeniyet",
    ],
  },
  digital: {
    labelTr: "Dijital",
    labelAr: "الرقمي",
    borderClass: "border-cream-border border-l-skyline",
    badgeClass: "bg-skyline-light text-primary",
    iconBgClass: "bg-skyline-light",
    iconClass: "text-primary",
    cardTintClass: "bg-cream-light",
    searchTerms: [
      "dijital",
      "digital",
      "bilgisayar",
      "computer",
      "رقمي",
      "الرقمي",
      "حاسوب",
      "الحاسوب",
    ],
  },
  training: {
    labelTr: "Uygulama / Staj",
    labelAr: "التدريب",
    borderClass: "border-cream-border border-l-slate-500",
    badgeClass: "bg-cream text-slate-700",
    iconBgClass: "bg-cream",
    iconClass: "text-slate-700",
    cardTintClass: "bg-cream-light",
    searchTerms: ["staj", "training", "uygulama", "tatbik", "تدريب", "التدريب", "تأهيل"],
  },
};

/** Filtre menülerinde sabit sıralama için. */
export const DOMAIN_ORDER: DomainId[] = [
  "personal",
  "basic-arabic",
  "arabic-5000",
  "fiqh",
  "usul",
  "hadith",
  "quran-tafsir",
  "aqida",
  "dawah-sira",
  "law-politics",
  "language-skills",
  "university-culture",
  "digital",
  "training",
];
