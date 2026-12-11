import {
  GARIB_SOURCES,
  type GaribCard,
  type GaribSourceId,
  type GaribSourceKind,
  type GaribSourceMeta,
} from "@/lib/garib-types";

export type { GaribSourceId, GaribSourceKind, GaribSourceMeta };
export type GaribulSourceKind = GaribSourceKind;
export type GaribulFlashcard = GaribCard;

export interface GaribulSource extends GaribSourceMeta {
  cards: GaribCard[];
}

/**
 * Sistemin 1. günden test edilebilmesi için el-Müfredât ve en-Nihâye'den
 * seçilmiş başlangıç örnek kartları. Öğretmen panelinden (/panel/garip)
 * Supabase'e eklenen kartlar bu koleksiyonla otomatik birleşir.
 */
export const STARTER_GARIB_CARDS: GaribCard[] = [
  // el-Müfredât fî Garîbi'l-Kur'ân (Râgıb el-İsfahânî)
  {
    id: "mufredat:yad-allah",
    sourceId: "mufredat",
    letter: "ي",
    word: "يَدُ اللَّهِ",
    root: "ي-د-ي",
    meaningAr: "نُصْرَتُهُ وَنِعْمَتُهُ وَقُوَّتُهُ.",
    meaningTr: "Allah'ın yardımı, nimeti ve kudreti",
    exampleAr: "يَدُ اللَّهِ فَوْقَ أَيْدِيهِمْ",
    reference: "الفتح / ١٠",
    noteTr:
      "Râgıb el-İsfahânî'ye göre burada teşbih değil, ilahi yardım, nimet ve kuvvet kastedilir.",
    source: "code",
  },
  {
    id: "mufredat:yadiyy",
    sourceId: "mufredat",
    letter: "ي",
    word: "رَجُلٌ يَدِيٌّ",
    root: "ي-د-ي",
    meaningAr: "أَيْ: صَنَاعٌ، مَاهِرٌ بِعَمَلِ يَدِهِ.",
    meaningTr: "Eli yatkın, maharetli, sanatkâr kimse",
    exampleAr: "وَيُقَالُ: رَجُلٌ يَدِيٌّ، وَامْرَأَةٌ يَدِيَّةٌ",
    reference: "المفردات — مادة (يدي)",
    noteTr: "El becerisi ve ustalık anlamında kullanılan klasik lafız.",
    source: "code",
  },
  {
    id: "mufredat:al-falaq",
    sourceId: "mufredat",
    letter: "ف",
    word: "الْفَلَقُ",
    root: "ف-ل-ق",
    meaningAr: "الشَّقُّ، وَيُعَبَّرُ بِهِ عَنِ الصُّبْحِ لِانْفِلَاقِ الظُّلْمَةِ عَنْهُ.",
    meaningTr: "Yarma, karanlığı yarıp çıkan sabah aydınlığı",
    exampleAr: "قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ",
    reference: "الفلق / ١",
    noteTr: "Kökü şakk (yarmak) olup gece karanlığını yaran fecir için kullanılır.",
    source: "code",
  },
  {
    id: "mufredat:al-ghasiq",
    sourceId: "mufredat",
    letter: "غ",
    word: "غَاسِقٌ",
    root: "غ-س-ق",
    meaningAr: "اللَّيْلُ إِذَا أَظْلَمَ وَاشْتَدَّ سَوَادُهُ.",
    meaningTr: "Karanlığı iyice çökmüş gece",
    exampleAr: "وَمِنْ شَرِّ غَاسِقٍ إِذَا وَقَبَ",
    reference: "الفلق / ٣",
    noteTr: "«وَقَبَ» fiiliyle birlikte karanlığın her yere iyice girmesini ifade eder.",
    source: "code",
  },
  {
    id: "mufredat:as-samad",
    sourceId: "mufredat",
    letter: "ص",
    word: "الصَّمَدُ",
    root: "ص-م-د",
    meaningAr: "السَّيِّدُ الْمَقْصُودُ فِي الْحَوَائِجِ، الَّذِي لَا جَوْفَ لَهُ وَلَا يَحْتَاجُ إِلَى أَحَدٍ.",
    meaningTr: "Her şeyin kendisine muhtaç olduğu, kendisi hiçbir şeye muhtaç olmayan ulu zat",
    exampleAr: "اللَّهُ الصَّمَدُ",
    reference: "الإخلاص / ٢",
    noteTr: "İhtiyaçlarda kendisine yönelinen, eksiksiz ve müstağni anlamlarını taşır.",
    source: "code",
  },
  {
    id: "mufredat:al-abtar",
    sourceId: "mufredat",
    letter: "ب",
    word: "الْأَبْتَرُ",
    root: "ب-ت-ر",
    meaningAr: "الْمَقْطُوعُ النَّسْلِ وَالذِّكْرِ، وَالْمُنْقَطِعُ عَنْ كُلِّ خَيْرٍ.",
    meaningTr: "Soyu, hayrı ve güzel anılması kesilmiş kimse",
    exampleAr: "إِنَّ شَانِئَكَ هُوَ الْأَبْتَرُ",
    reference: "الكوثر / ٣",
    noteTr: "«الْبَتْر» kökü bir şeyi kökünden kesmek demektir.",
    source: "code",
  },

  // en-Nihâye fî Garîbi'l-Hadîs ve'l-Eser (İbnü'l-Esîr)
  {
    id: "nihaye:al-ghutha",
    sourceId: "nihaye",
    letter: "غ",
    word: "غُثَاءٌ",
    root: "غ-ث-و",
    meaningAr: "مَا يَحْمِلُهُ السَّيْلُ مِنْ زَبَدٍ وَوَسَخٍ وَنَبَاتٍ يَابِسٍ.",
    meaningTr: "Selin sürüklediği çerçöp ve köpük",
    exampleAr: "وَلَكِنَّكُمْ غُثَاءٌ كَغُثَاءِ السَّيْلِ",
    reference: "النهاية — مادة (غثا)",
    noteTr: "Sayıca çok olunduğu hâlde tesirsiz ve dağınık hâli tasvir eder.",
    source: "code",
  },
  {
    id: "nihaye:al-wahn",
    sourceId: "nihaye",
    letter: "و",
    word: "الْوَهْنُ",
    root: "و-ه-ن",
    meaningAr: "الضَّعْفُ فِي الْعَمَلِ وَالْأَمْرِ، وَفُسِّرَ فِي الْحَدِيثِ بِحُبِّ الدُّنْيَا وَكَرَاهِيَةِ الْمَوْتِ.",
    meaningTr: "Zayıflık, gevşeklik; hadiste dünya sevgisi ve ölüm korkusu",
    exampleAr: "وَلَيَقْذِفَنَّ اللَّهُ فِي قُلُوبِكُمُ الْوَهْنَ",
    reference: "النهاية — مادة (وهن)",
    noteTr: "İbnü'l-Esîr asıl lügat anlamının zayıflık olduğunu belirtir.",
    source: "code",
  },
  {
    id: "nihaye:ar-ruwaybidah",
    sourceId: "nihaye",
    letter: "ر",
    word: "الرُّوَيْبِضَةُ",
    root: "ر-ب-ض",
    meaningAr: "الرَّجُلُ التَّافِهُ يَنْطِقُ فِي أَمْرِ الْعَامَّةِ.",
    meaningTr: "Ehliyetsiz ve değersiz olduğu hâlde toplumun genel işleri hakkında konuşan kimse",
    exampleAr: "وَيَنْطِقُ فِيهَا الرُّوَيْبِضَةُ",
    reference: "النهاية — مادة (ربض)",
    noteTr: "«رابضة» kelimesinin küçültme (tasgîr) sigasıdır.",
    source: "code",
  },
  {
    id: "nihaye:al-ihsan-itqan",
    sourceId: "nihaye",
    letter: "ح",
    word: "الْإِحْسَانُ",
    root: "ح-س-ن",
    meaningAr: "إِتْقَانُ الْعَمَلِ وَإِجَادَتُهُ وَمُرَاقَبَةُ اللَّهِ فِيهِ.",
    meaningTr: "İşi en güzel ve sağlam şekilde yapmak, Allah'ı görür gibi davranmak",
    exampleAr: "إِنَّ اللَّهَ كَتَبَ الْإِحْسَانَ عَلَى كُلِّ شَيْءٍ",
    reference: "النهاية — مادة (حسن)",
    noteTr: "Hem ibadette murakabe hem de her işte özen ve mükemmellik anlamı taşır.",
    source: "code",
  },
];

export const garibulSources: GaribulSource[] = GARIB_SOURCES.map((meta) => ({
  ...meta,
  cards: STARTER_GARIB_CARDS.filter((card) => card.sourceId === meta.id),
}));
