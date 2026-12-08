import fs from "node:fs";
import path from "node:path";

const SOURCE_PATH = process.argv[2];

if (!SOURCE_PATH) {
  console.error("Kullanım: node scripts/import-rearapca-800.mjs <kaynak-json>");
  process.exit(1);
}

const GROUPS = {
  grup_01: ["basic-arabic-people-family", "الإنسان والأسرة"],
  grup_02: ["basic-arabic-home-belongings", "المنزل والأثاث"],
  grup_03: ["basic-arabic-kitchen-nutrition", "المطبخ والتغذية"],
  grup_04: ["basic-arabic-clothing-care", "الملابس والعناية الشخصية"],
  grup_05: ["basic-arabic-body-health", "الجسم والصحة"],
  grup_06: ["basic-arabic-education-communication", "التعليم والدراسة ووسائل الاتصال"],
  grup_07: ["basic-arabic-work-life", "المهن والحياة العملية"],
  grup_08: ["basic-arabic-city-travel", "المدينة والمواصلات والسفر"],
  grup_09: ["basic-arabic-shopping-money", "التسوق والنقود والمقاييس"],
  grup_10: ["basic-arabic-time-numbers-colors", "الزمن والأعداد والألوان"],
  grup_11: ["basic-arabic-nature-environment", "الطبيعة والبيئة"],
  grup_12: ["basic-arabic-traits-emotions-concepts", "الصفات والمشاعر والمفاهيم الأساسية"],
  grup_13: ["basic-arabic-general-verbs", "الأفعال الأساسية والعامة"],
  grup_14: ["basic-arabic-movement-verbs", "أفعال الحركة والتنقل"],
  grup_15: ["basic-arabic-daily-life-verbs", "أفعال الحياة اليومية"],
  grup_16: ["basic-arabic-social-verbs", "أفعال التواصل والعلاقات الاجتماعية"],
  grup_17: ["basic-arabic-thinking-verbs", "أفعال التفكير والتعلم والإدراك"],
  grup_18: ["basic-arabic-attitude-verbs", "أفعال المشاعر والرغبات والمواقف"],
  grup_19: ["basic-arabic-linking-words", "كلمات الربط والعلاقات"],
  grup_20: ["basic-arabic-function-words", "أدوات الاستفهام والضمائر والكلمات الوظيفية"],
};

function fail(message) {
  console.error(`İçe aktarma durduruldu: ${message}`);
  process.exit(1);
}

const source = JSON.parse(fs.readFileSync(SOURCE_PATH, "utf8"));

if (!Array.isArray(source.gruplar) || source.gruplar.length !== 20) {
  fail("Kaynakta tam 20 grup bulunmalı.");
}

if (!Array.isArray(source.kelimeler) || source.kelimeler.length !== 800) {
  fail("Kaynakta tam 800 ana kelime bulunmalı.");
}

const sourceIds = new Set(source.kelimeler.map((word) => word.id));
if (sourceIds.size !== source.kelimeler.length) {
  fail("Kelime kimlikleri benzersiz değil.");
}

const outputDirectory = path.join(process.cwd(), "content", "vocabulary");
const report = [];

for (const group of [...source.gruplar].sort((a, b) => a.sira - b.sira)) {
  const mapping = GROUPS[group.id];
  if (!mapping) fail(`Eşlenmemiş grup: ${group.id}`);

  const [contentSlug, titleAr] = mapping;
  const words = source.kelimeler.filter((word) => word.grup_id === group.id);

  if (words.length !== group.madde_sayisi) {
    fail(`${group.id} için beklenen ${group.madde_sayisi}, bulunan ${words.length}.`);
  }

  const cards = new Map();
  for (const word of words) {
    const entries = cards.get(word.kart_kodu) ?? [];
    entries.push(word);
    cards.set(word.kart_kodu, entries);
  }

  const units = [...cards.entries()].map(([cardCode, cardWords], index) => ({
    id: `card-${cardCode}`,
    titleTr: `${group.ad} · Kart ${index + 1}`,
    titleAr,
    words: cardWords.map((word) => ({
      front: word.arapca,
      back: word.turkce,
      metadata: {
        sourceId: word.id,
        mainGroup: word.ana_grup,
        partOfSpeech: word.kelime_turu,
        plural: word.cogul,
        feminine: word.disil,
        singular: word.tekil,
        collective: word.topluluk,
        presentTense: word.muzari,
        pluralStatus: word.cogul_durumu,
        pluralAgreement: word.cogul_uyumu,
        additionalForms: word.ek_bicimler.map((form) => ({
          type: form.tur,
          arabic: form.arapca,
        })),
        stage: word.asama,
        cardCode: word.kart_kodu,
        note: word.not,
      },
    })),
  }));

  const vocabularySet = {
    contentSlug,
    titleTr: group.ad,
    titleAr,
    frontDir: "rtl",
    units,
  };

  const outputPath = path.join(outputDirectory, `${contentSlug}.json`);
  fs.writeFileSync(outputPath, `${JSON.stringify(vocabularySet, null, 2)}\n`, "utf8");
  report.push({ group: group.sira, title: group.ad, words: words.length, units: units.length });
}

const totalWords = report.reduce((sum, item) => sum + item.words, 0);
const totalUnits = report.reduce((sum, item) => sum + item.units, 0);

console.table(report);
console.log(`Tamamlandı: ${report.length} grup, ${totalUnits} kart, ${totalWords} kelime.`);
