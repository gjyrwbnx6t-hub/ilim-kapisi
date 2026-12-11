export type BadgeCategory =
  | "starter"
  | "words"
  | "mastery"
  | "streak"
  | "discipline"
  | "reading";

export type BadgeTier = "starter" | "bronze" | "silver" | "gold" | "emerald" | "diamond";

export type BadgeIconName =
  | "sparkles"
  | "refresh"
  | "map"
  | "clipboard"
  | "book"
  | "award"
  | "flame"
  | "target"
  | "layers"
  | "compass";

export interface BadgeDefinition {
  id: string;
  category: BadgeCategory;
  tier: BadgeTier;
  icon: BadgeIconName;
  target: number;
  titleTr: string;
  titleAr: string;
  descriptionTr: string;
  descriptionAr: string;
}

export const BADGE_CATEGORY_LABELS: Record<
  BadgeCategory,
  { tr: string; ar: string }
> = {
  starter: { tr: "Başlangıç", ar: "البداية" },
  words: { tr: "Öğrenilen Kelimeler", ar: "الكلمات المتعلَّمة" },
  mastery: { tr: "Kalıcı Ezber", ar: "الإتقان والحفظ" },
  streak: { tr: "İstikrar ve Seri", ar: "الاستمرار والسلسلة" },
  discipline: { tr: "Disiplin ve Çok Yönlülük", ar: "الانضباط والتنوّع" },
  reading: { tr: "Kitap Okuma", ar: "قراءة الكتب" },
};

export const BADGES: BadgeDefinition[] = [
  // Başlangıç (4)
  {
    id: "first_word",
    category: "starter",
    tier: "starter",
    icon: "sparkles",
    target: 1,
    titleTr: "İlk Kelime",
    titleAr: "أول كلمة",
    descriptionTr: "Rearapça'da ilk kelimeni öğrendin.",
    descriptionAr: "تعلّمت أول كلمة في Rearapça.",
  },
  {
    id: "first_review",
    category: "starter",
    tier: "starter",
    icon: "refresh",
    target: 1,
    titleTr: "İlk Tekrar",
    titleAr: "أول مراجعة",
    descriptionTr: "Zamanı gelen ilk kelime tekrarını başarıyla tamamladın.",
    descriptionAr: "أكملت أول مراجعة مجدولة بنجاح.",
  },
  {
    id: "first_mindmap",
    category: "starter",
    tier: "starter",
    icon: "map",
    target: 1,
    titleTr: "İlk Zihin Şeması",
    titleAr: "أول خريطة ذهنية",
    descriptionTr: "Bir dersin ilk zihin şeması haftasını inceledin.",
    descriptionAr: "تصفّحت أول أسبوع في الخرائط الذهنية.",
  },
  {
    id: "first_course_vocab",
    category: "starter",
    tier: "starter",
    icon: "clipboard",
    target: 1,
    titleTr: "İlk Kelime Testi",
    titleAr: "أول اختبار مفردات",
    descriptionTr: "Ders anahtar kelimelerinde ilk ünite testini tamamladın.",
    descriptionAr: "أنهيت أول اختبار وحدة في مفردات الدروس.",
  },

  // Öğrenilen Kelime (5)
  {
    id: "words_25",
    category: "words",
    tier: "bronze",
    icon: "book",
    target: 25,
    titleTr: "25 Kelime",
    titleAr: "25 كلمة",
    descriptionTr: "Toplam 25 Arapça kelime öğrendin.",
    descriptionAr: "تعلّمت 25 كلمة عربية.",
  },
  {
    id: "words_100",
    category: "words",
    tier: "silver",
    icon: "book",
    target: 100,
    titleTr: "100 Kelime",
    titleAr: "100 كلمة",
    descriptionTr: "Toplam 100 Arapça kelime öğrendin.",
    descriptionAr: "تعلّمت 100 كلمة عربية.",
  },
  {
    id: "words_500",
    category: "words",
    tier: "gold",
    icon: "book",
    target: 500,
    titleTr: "500 Kelime",
    titleAr: "500 كلمة",
    descriptionTr: "Toplam 500 Arapça kelime öğrendin.",
    descriptionAr: "تعلّمت 500 كلمة عربية.",
  },
  {
    id: "words_1000",
    category: "words",
    tier: "emerald",
    icon: "book",
    target: 1000,
    titleTr: "1.000 Kelime",
    titleAr: "1000 كلمة",
    descriptionTr: "Toplam 1.000 Arapça kelime öğrendin.",
    descriptionAr: "تعلّمت 1000 كلمة عربية.",
  },
  {
    id: "words_5000",
    category: "words",
    tier: "diamond",
    icon: "book",
    target: 5000,
    titleTr: "5.000 Kelime",
    titleAr: "5000 كلمة",
    descriptionTr: "Toplam 5.000 Arapça kelime öğrendin.",
    descriptionAr: "تعلّمت 5000 كلمة عربية.",
  },

  // Ezberlenen Kelime (4)
  {
    id: "mastered_10",
    category: "mastery",
    tier: "bronze",
    icon: "award",
    target: 10,
    titleTr: "10 Kalıcı Ezber",
    titleAr: "إتقان 10 كلمات",
    descriptionTr: "10 kelimeyi 6 tekrar aşamasını bitirip kalıcı ezberledin.",
    descriptionAr: "أتقنت 10 كلمات عبر جميع مراحل التكرار.",
  },
  {
    id: "mastered_50",
    category: "mastery",
    tier: "silver",
    icon: "award",
    target: 50,
    titleTr: "50 Kalıcı Ezber",
    titleAr: "إتقان 50 كلمة",
    descriptionTr: "50 kelimeyi kalıcı hafızana yerleştirdin.",
    descriptionAr: "أتقنت 50 كلمة بشكل دائم.",
  },
  {
    id: "mastered_250",
    category: "mastery",
    tier: "gold",
    icon: "award",
    target: 250,
    titleTr: "250 Kalıcı Ezber",
    titleAr: "إتقان 250 كلمة",
    descriptionTr: "250 kelimeyi kalıcı hafızana yerleştirdin.",
    descriptionAr: "أتقنت 250 كلمة بشكل دائم.",
  },
  {
    id: "mastered_1000",
    category: "mastery",
    tier: "emerald",
    icon: "award",
    target: 1000,
    titleTr: "1.000 Kalıcı Ezber",
    titleAr: "إتقان 1000 كلمة",
    descriptionTr: "1.000 kelimeyi kalıcı hafızana yerleştirdin.",
    descriptionAr: "أتقنت 1000 كلمة بشكل دائم.",
  },

  // İstikrar / Seri (5)
  {
    id: "streak_3",
    category: "streak",
    tier: "bronze",
    icon: "flame",
    target: 3,
    titleTr: "3 Günlük Seri",
    titleAr: "سلسلة 3 أيام",
    descriptionTr: "3 gün kesintisiz ilmi çalışma yaptın.",
    descriptionAr: "واصلت الدراسة العلمية 3 أيام متتالية.",
  },
  {
    id: "streak_7",
    category: "streak",
    tier: "silver",
    icon: "flame",
    target: 7,
    titleTr: "7 Günlük Seri",
    titleAr: "سلسلة 7 أيام",
    descriptionTr: "Tam bir hafta boyunca çalışma serini korudun.",
    descriptionAr: "حافظت على سلسلة الدراسة لمدة أسبوع كامل.",
  },
  {
    id: "streak_14",
    category: "streak",
    tier: "gold",
    icon: "flame",
    target: 14,
    titleTr: "14 Günlük Seri",
    titleAr: "سلسلة 14 يوماً",
    descriptionTr: "İki hafta boyunca istikrarını sürdürdün.",
    descriptionAr: "حافظت على استمراريتك لأسبوعين متتاليين.",
  },
  {
    id: "streak_30",
    category: "streak",
    tier: "emerald",
    icon: "flame",
    target: 30,
    titleTr: "30 Günlük Seri",
    titleAr: "سلسلة 30 يوماً",
    descriptionTr: "Bir ay boyunca çalışma serini korudun.",
    descriptionAr: "حافظت على سلسلة الدراسة لمدة شهر كامل.",
  },
  {
    id: "streak_100",
    category: "streak",
    tier: "diamond",
    icon: "flame",
    target: 100,
    titleTr: "100 Günlük Seri",
    titleAr: "سلسلة 100 يوم",
    descriptionTr: "100 günlük olağanüstü bir çalışma istikrarına ulaştın.",
    descriptionAr: "حقّقت استمرارية استثنائية لمدة 100 يوم.",
  },

  // Disiplin & Çok Yönlülük (5)
  {
    id: "daily_goal_1",
    category: "discipline",
    tier: "bronze",
    icon: "target",
    target: 1,
    titleTr: "İlk Günlük Hedef",
    titleAr: "أول هدف يومي",
    descriptionTr: "Rearapça günlük hedefini ilk kez tamamladın.",
    descriptionAr: "أكملت هدفك اليومي في Rearapça لأول مرة.",
  },
  {
    id: "daily_goal_7",
    category: "discipline",
    tier: "silver",
    icon: "target",
    target: 7,
    titleTr: "7 Günlük Hedef",
    titleAr: "7 أهداف يومية",
    descriptionTr: "Günlük Rearapça hedefini 7 farklı günde tamamladın.",
    descriptionAr: "أكملت الهدف اليومي في 7 أيام مختلفة.",
  },
  {
    id: "daily_goal_30",
    category: "discipline",
    tier: "gold",
    icon: "target",
    target: 30,
    titleTr: "30 Günlük Hedef",
    titleAr: "30 هدفاً يومياً",
    descriptionTr: "Günlük Rearapça hedefini 30 farklı günde tamamladın.",
    descriptionAr: "أكملت الهدف اليومي في 30 يوماً مختلفاً.",
  },
  {
    id: "pack_completed",
    category: "discipline",
    tier: "emerald",
    icon: "layers",
    target: 1,
    titleTr: "Paket Tamamlayıcı",
    titleAr: "إتمام حزمة كاملة",
    descriptionTr: "Bir Rearapça kelime paketini %100 tamamladın.",
    descriptionAr: "أنهيت حزمة مفردات في Rearapça بنسبة 100%.",
  },
  {
    id: "versatile_scholar",
    category: "discipline",
    tier: "gold",
    icon: "compass",
    target: 3,
    titleTr: "Çok Yönlü Çalışkan",
    titleAr: "متعدد المجالات",
    descriptionTr: "Rearapça, Ders Kelimeleri ve Zihin Şemaları modüllerinin tümünde çalıştın.",
    descriptionAr: "درست في جميع الوحدات: Rearapça ومفردات الدروس والخرائط الذهنية.",
  },

  // Kitap Okuma (4)
  {
    id: "first_chapter",
    category: "reading",
    tier: "starter",
    icon: "book",
    target: 1,
    titleTr: "İlk Bölüm",
    titleAr: "أول فصل",
    descriptionTr: "Medrese kütüphanelerinde ilk okuma bölümünü tamamladın.",
    descriptionAr: "أنهيت أول فصل قراءة في مكتبات المدارس.",
  },
  {
    id: "first_book",
    category: "reading",
    tier: "bronze",
    icon: "award",
    target: 1,
    titleTr: "İlk Kitap",
    titleAr: "أول كتاب",
    descriptionTr: "İlk dereceli Arapça okuma kitabını baştan sona bitirdin.",
    descriptionAr: "أكملت أول كتاب قراءة عربية من البداية إلى النهاية.",
  },
  {
    id: "books_5",
    category: "reading",
    tier: "gold",
    icon: "award",
    target: 5,
    titleTr: "5 Kitap",
    titleAr: "5 كتب",
    descriptionTr: "Kütüphanelerde toplam 5 kitabı tamamladın.",
    descriptionAr: "أنهيت قراءة 5 كتب كاملة في المكتبات.",
  },
  {
    id: "personal_words_10",
    category: "reading",
    tier: "silver",
    icon: "sparkles",
    target: 10,
    titleTr: "Bana Özel 10 Kelime",
    titleAr: "10 كلمات خاصة",
    descriptionTr: "Kitap okurken 10 kelimeyi Rearapça “Bana Özel” listene ekledin.",
    descriptionAr: "أضفت 10 كلمات من القراءة إلى قائمة كلماتك الخاصة في Rearapça.",
  },
];

export const BADGE_MAP = new Map(BADGES.map((badge) => [badge.id, badge]));

export function getBadgeById(id: string): BadgeDefinition | undefined {
  return BADGE_MAP.get(id);
}
