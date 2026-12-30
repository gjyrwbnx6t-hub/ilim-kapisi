import test from "node:test";
import assert from "node:assert/strict";
import {
  computeFillIrabAutoScore,
  isAutoGradableAssignment,
  parseQuickQuizInput,
  parseSmartBonusAssignment,
} from "../src/lib/bonus-assignments-types.ts";

test("ekran görüntüsündeki 5 soruluk Arapça zamir testini 5 ayrı soru ve 4'er şık olarak böler", () => {
  const raw = `
1. "مَرْيَمُ وَخَدِيجَةُ فِي الصَّفِّ" cümlesinde altı çizili isimlerin yerine hangi ayrık zamir gelir?
A) هُمْ
B) هُمَا
C) هُنَّ
D) هِيَ
2. "أَنْتُنَّ فِي الْبَيْتِ" cümlesinin doğru Türkçe anlamı nedir?
A) Siz (erkekler) evdesiniz.
B) Onlar (kadınlar) evdedirler.
C) Siz (kadınlar) evdesiniz.
D) İkiniz evdesiniz.
3. "طَاهِرٌ وَصَادِقٌ وَمَحْمُودٌ" isimlerinin yerine getirilecek uygun ayrık zamir hangisidir?
A) هُمْ
B) هُمَا
C) أَنْتُمْ
D) نَحْنُ
4. Aşağıdaki zamirlerden hangisi "İkiniz" anlamında (muhatap) kullanılır?
A) هُمَا
B) أَنْتُمْ
C) أَنْتُمَا
D) نَحْنُ
5. "أَنَا وَأَخِي" (Ben ve kardeşim) ifadesinin yerine hangi ayrık zamir getirilir?
A) أَنَا
B) هُمَا
C) أَنْتُمَا
D) نَحْنُ
Açıklama: Konuşan kişi kendiyle birlikte başka birinden de bahsettiğinde mütekellim (1. şahıs) çoğul/ikil zamiri olan نَحْنُ (biz/ikimiz) kullanılır.
`;

  const res = parseSmartBonusAssignment(raw);
  assert.equal(res.error, null);
  assert.ok(res.parsed);
  assert.equal(res.parsed.assignmentType, "quiz");
  assert.equal(res.parsed.maxXp, 75);
  assert.equal(res.parsed.missingAnswerCount, 5);

  const qs = res.parsed.content.questions;
  assert.equal(qs.length, 5);
  for (const q of qs) {
    assert.equal(q.options.length, 4);
  }
  assert.match(qs[0].question, /مَرْيَمُ وَخَدِيجَةُ/);
  assert.match(qs[1].question, /أَنْتُنَّ فِي الْبَيْتِ/);
  assert.match(qs[4].question, /أَنَا وَأَخِي/);
  assert.match(qs[4].explanation ?? "", /نَحْنُ/);
});

test("ChatGPT Markdown biçimi, boş satır sonrası Cevap, alt Cevap Anahtarı ve tek kalın şık biçimlerini doğru yakalar", () => {
  const raw = `
### Arapça Ayrık Zamirler Testi
Aşağıdaki soruları dikkatlice yanıtlayınız.

---

**1.** "مَرْيَمُ وَخَدِيجَةُ" yerine hangi zamir gelir?
- A) هُمْ
- B) هُمَا
- C) هُنَّ
- D) هِيَ

**Cevap:** B
**Açıklama:** İki kişi için tesniye zamiri هُمَا kullanılır.

**2.** "أَنْتُنَّ فِي الْبَيْتِ" anlamı nedir?
A) Siz (erkekler)  B) Onlar (kadınlar)  C) **Siz (kadınlar)**  D) İkiniz

**3.** "طَاهِرٌ وَصَادِقٌ وَمَحْمُودٌ" yerine ne gelir?
A) هُمْ
B) هُمَا
C) أَنْتُمْ
D) نَحْنُ

---
**Cevap Anahtarı:**
3-A
`;

  const res = parseSmartBonusAssignment(raw);
  assert.equal(res.error, null);
  assert.ok(res.parsed);
  assert.equal(res.parsed.assignmentType, "quiz");
  assert.equal(res.parsed.title, "Arapça Ayrık Zamirler Testi");
  assert.equal(res.parsed.missingAnswerCount, 0);

  const qs = res.parsed.content.questions;
  assert.equal(qs.length, 3);
  assert.equal(qs[0].correctIndex, 1); // B
  assert.match(qs[0].explanation ?? "", /هُمَا/);
  assert.equal(qs[1].correctIndex, 2); // C (tek kalın şık)
  assert.equal(qs[2].correctIndex, 0); // A (alt Cevap Anahtarı)
});

test("çoklu alt cevap anahtarını (1-B, 2-C, 3-A) tek satırdan uygular", () => {
  const raw = `
1. Birinci soru?
A) X
B) Y
C) Z
2. İkinci soru?
A) X
B) Y
C) Z
3. Üçüncü soru?
A) X
B) Y
C) Z

Cevap Anahtarı: 1-B, 2-C, 3-A
`;
  const res = parseQuickQuizInput(raw);
  assert.equal(res.questions.length, 3);
  assert.equal(res.missingAnswerCount, 0);
  assert.deepEqual(
    res.questions.map((q) => q.correctIndex),
    [1, 2, 0],
  );
});

test("numaralı boşluk doldurma alıştırmasını cevap sızdırmadan ve otomatik puanlamalı ayrıştırır", () => {
  const raw = `
### Boşluk Doldurma Alıştırması
1. ذَهَبَ _____ إِلَى الْمَدْرَسَةِ. (Cevap: الطَّالِبُ)
2. قَرَأَ أَحْمَدُ [كِتَابًا] مُفِيدًا.
3. جَلَسَتْ _____ فِي الصَّفِّ.

Cevaplar:
1. الطَّالِبُ
2. كِتَابًا
3. الطَّالِبَةُ
`;
  const res = parseSmartBonusAssignment(raw);
  assert.ok(res.parsed);
  assert.equal(res.parsed.assignmentType, "fill_irab");
  assert.equal(res.parsed.content.passageAr, "");
  assert.equal(res.parsed.content.items.length, 3);
  assert.equal(res.parsed.content.items[0].expectedAnswer, "الطَّالِبُ");
  assert.equal(res.parsed.content.items[1].expectedAnswer, "كِتَابًا");
  assert.doesNotMatch(res.parsed.content.items[1].prompt, /كِتَابًا/);
  assert.equal(res.parsed.content.items[2].expectedAnswer, "الطَّالِبَةُ");
  assert.equal(isAutoGradableAssignment("fill_irab", res.parsed.content), true);

  // Harekesiz öğrenci cevabını kabul ettiğini doğrula
  const scoreRes = computeFillIrabAutoScore(res.parsed.content, {
    [res.parsed.content.items[0].id]: "الطالب",
    [res.parsed.content.items[1].id]: "كتابا",
    [res.parsed.content.items[2].id]: "المعلمة",
  });
  assert.equal(scoreRes.correct, 2);
  assert.equal(scoreRes.total, 3);
});

test("Markdown yatay çizgileri (___ veya ---) tercümeyi boşluk doldurma sanmaz", () => {
  const raw = `
**Başlık:** Hikmetli Söz Tercümesi
---
الْعِلْمُ نُورٌ يُضِيءُ الطَّرِيقَ، وَالصَّبْرُ مِفْتَاحُ الْفَهْمِ.
___
**İpucu:** يُضِيءُ = aydınlatır
**Örnek Tercüme:** İlim yolu aydınlatan bir nurdur, sabır anlayışın anahtarıdır.
`;
  const res = parseSmartBonusAssignment(raw);
  assert.ok(res.parsed);
  assert.equal(res.parsed.assignmentType, "translation");
  assert.equal(res.parsed.title, "Hikmetli Söz Tercümesi");
  assert.equal(res.parsed.content.direction, "ar-to-tr");
  assert.equal(res.parsed.content.hint, "يُضِيءُ = aydınlatır");
  assert.match(res.parsed.content.modelTranslation ?? "", /İlim yolu/);
});

test("okuma & soru-cevap ve pratik görev listesi ile elle tür değiştirme (forcedType) doğru çalışır", () => {
  const readingRaw = `
**Metin:**
جَلَسَ سَالِمٌ فِي حَلْقَةِ أُسْتَاذٍ حَكِيمٍ.
**Soru:**
1. Sâlim kimin halkasına oturdu?
2. Bu metinden ne anlıyorsun?
`;
  const r = parseSmartBonusAssignment(readingRaw);
  assert.ok(r.parsed);
  assert.equal(r.parsed.assignmentType, "reading_qa");
  assert.match(r.parsed.content.passage, /جَلَسَ سَالِمٌ/);
  assert.match(r.parsed.content.question, /Sâlim kimin halkasına/);

  const practiceRaw = `
**Bugünkü Görevler**
- [ ] Kasasü'n-Nebiyyîn'den 1 bölüm oku
- [ ] Rearapça tekrarlarını bitir
`;
  const p = parseSmartBonusAssignment(practiceRaw);
  assert.ok(p.parsed);
  assert.equal(p.parsed.assignmentType, "practice");
  assert.equal(p.parsed.content.checklist.length, 2);

  // Aynı metni elle tercümeye zorla
  const forced = parseSmartBonusAssignment(readingRaw, "translation");
  assert.ok(forced.parsed);
  assert.equal(forced.parsed.assignmentType, "translation");
});
