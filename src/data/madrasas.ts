export interface LibraryBook {
  id: string;
  titleAr: string;
  titleTr: string;
  author?: string;
  coverColor?: string;
  pages?: number;
}

export interface MadrasaLevel {
  level: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  slug: string;
  nameTr: string;
  nameAr: string;
  shortNameTr: string;
  shortNameAr: string;
  cityTr: string;
  cityAr: string;
  readingLevelTr: string;
  readingLevelAr: string;
  descriptionTr: string;
  descriptionAr: string;
  accentHex: string;
  image: string | null;
  books: LibraryBook[];
}

/**
 * 7 ayrı okuma seviyesini temsil eden 7 tarihi minyatür medrese.
 * Raflar şimdilik boştur (`books: []`); kitaplar eklendikçe kütüphane
 * raflarına otomatik olarak yerleşir.
 */
export const MADRASA_LEVELS: MadrasaLevel[] = [
  {
    level: 1,
    slug: "sahn-i-seman",
    nameTr: "Sahn-ı Semân Medreseleri",
    nameAr: "مدارس صحن ثمان",
    shortNameTr: "Sahn-ı Semân",
    shortNameAr: "صحن ثمان",
    cityTr: "İstanbul, Türkiye",
    cityAr: "إسطنبول، تركيا",
    readingLevelTr: "1. Okuma Seviyesi · Başlangıç",
    readingLevelAr: "المستوى الأول · المبتدئ",
    descriptionTr: "Hareke destekli kısa metinler ve temel okuma başlangıcı.",
    descriptionAr: "نصوص قصيرة مشكولة وبداية القراءة الأساسية.",
    accentHex: "#1D4E89",
    image: "/madrasas/07-sahn-i-seman.webp?v=2",
    books: [],
  },
  {
    level: 2,
    slug: "karaviyyin",
    nameTr: "Karaviyyîn",
    nameAr: "جامعة القرويين",
    shortNameTr: "Karaviyyîn",
    shortNameAr: "القرويين",
    cityTr: "Fes, Fas",
    cityAr: "فاس، المغرب",
    readingLevelTr: "2. Okuma Seviyesi · Temel",
    readingLevelAr: "المستوى الثاني · الأساسي",
    descriptionTr: "Sadeleştirilmiş kısa hikâyeler ve günlük anlatımlar.",
    descriptionAr: "قصص مبسّطة ونصوص يومية أساسية.",
    accentHex: "#1A7A4C",
    image: "/madrasas/06-karaviyyin.webp?v=2",
    books: [],
  },
  {
    level: 3,
    slug: "mustansiriye",
    nameTr: "Müstansıriyye Medresesi",
    nameAr: "المدرسة المستنصرية",
    shortNameTr: "Müstansıriyye",
    shortNameAr: "المستنصرية",
    cityTr: "Bağdat, Irak",
    cityAr: "بغداد، العراق",
    readingLevelTr: "3. Okuma Seviyesi · Orta-Alt",
    readingLevelAr: "المستوى الثالث · فوق الأساسي",
    descriptionTr: "Akıcı modern Arapça metinler ve giriş seviyesi risaleler.",
    descriptionAr: "نصوص عربية معاصرة سلسة ورسائل تمهيدية.",
    accentHex: "#B86B35",
    image: "/madrasas/05-mustansiriye.webp?v=2",
    books: [],
  },
  {
    level: 4,
    slug: "suleymaniye",
    nameTr: "Süleymaniye Medreseleri",
    nameAr: "مدارس السليمانية",
    shortNameTr: "Süleymaniye",
    shortNameAr: "السليمانية",
    cityTr: "İstanbul, Türkiye",
    cityAr: "إسطنبول، تركيا",
    readingLevelTr: "4. Okuma Seviyesi · Orta",
    readingLevelAr: "المستوى الرابع · المتوسط",
    descriptionTr: "Orta düzey İslami ilimler metinleri ve temel ders kitapları.",
    descriptionAr: "نصوص العلوم الإسلامية المتوسطة والمتون التأسيسية.",
    accentHex: "#5F7487",
    image: "/madrasas/04-suleymaniye.webp?v=2",
    books: [],
  },
  {
    level: 5,
    slug: "ezher",
    nameTr: "Ezher",
    nameAr: "الأزهر الشريف",
    shortNameTr: "Ezher",
    shortNameAr: "الأزهر",
    cityTr: "Kahire, Mısır",
    cityAr: "القاهرة، مصر",
    readingLevelTr: "5. Okuma Seviyesi · Orta-Üst",
    readingLevelAr: "المستوى الخامس · فوق المتوسط",
    descriptionTr: "Klasik ilim diliyle yazılmış şerh ve tahlil metinleri.",
    descriptionAr: "نصوص الشروح والتحليلات باللغة العلمية الكلاسيكية.",
    accentHex: "#C89B4B",
    image: "/madrasas/03-ezher.webp?v=2",
    books: [],
  },
  {
    level: 6,
    slug: "nisabur-nizamiye",
    nameTr: "Nîşâbur Nizâmiye Medresesi",
    nameAr: "المدرسة النظامية بنيسابور",
    shortNameTr: "Nîşâbur Nizâmiye",
    shortNameAr: "نظامية نيسابور",
    cityTr: "İran",
    cityAr: "إيران",
    readingLevelTr: "6. Okuma Seviyesi · İleri",
    readingLevelAr: "المستوى السادس · المتقدم",
    descriptionTr: "İleri seviye fıkıh, usûl, hadis ve kelâm okumaları.",
    descriptionAr: "قراءات متقدمة في الفقه والأصول والحديث والكلام.",
    accentHex: "#0E9AA7",
    image: "/madrasas/02-nisabur-nizamiye.webp?v=2",
    books: [],
  },
  {
    level: 7,
    slug: "bagdat-nizamiye",
    nameTr: "Bağdat Nizâmiye Medresesi",
    nameAr: "المدرسة النظامية ببغداد",
    shortNameTr: "Bağdat Nizâmiye",
    shortNameAr: "نظامية بغداد",
    cityTr: "Irak",
    cityAr: "العراق",
    readingLevelTr: "7. Okuma Seviyesi · İhtisas",
    readingLevelAr: "المستوى السابع · التخصص",
    descriptionTr: "Ana kaynaklar, ileri düzey hâşiyeler ve derinlikli araştırmalar.",
    descriptionAr: "المصادر الأصيلة والحواشي المتقدمة والبحوث المعمّقة.",
    accentHex: "#178A9C",
    image: "/madrasas/01-bagdat-nizamiye.webp?v=2",
    books: [],
  },
];

export function getMadrasaBySlug(slug: string): MadrasaLevel | undefined {
  return MADRASA_LEVELS.find((item) => item.slug === slug);
}

export function getMadrasaByLevel(level: number): MadrasaLevel | undefined {
  return MADRASA_LEVELS.find((item) => item.level === level);
}
