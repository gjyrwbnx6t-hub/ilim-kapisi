import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const datasetPath = path.resolve(
  __dirname,
  "../src/data/kelimatulKuran.json",
);

test("Kelimâtü'l-Kur'ân veri seti 114 sureyi eksiksiz ve temiz içerir", () => {
  const raw = JSON.parse(fs.readFileSync(datasetPath, "utf8"));

  assert.equal(raw.book.id, "kelimatul-kuran");
  assert.equal(raw.book.titleAr, "كلمات القرآن تفسير وبيان");
  assert.equal(raw.surahs.length, 114);

  let counted = 0;
  for (let i = 0; i < 114; i++) {
    const surah = raw.surahs[i];
    assert.equal(surah.n, i + 1, `Sure sırası hatalı: ${surah.n}`);
    assert.ok(surah.ar.startsWith("سورة "), `Arapça sure adı eksik: ${surah.n}`);
    assert.ok(surah.tr.length > 0, `Türkçe sure adı eksik: ${surah.n}`);
    assert.ok(surah.e.length >= 1, `Sure boş olamaz: ${surah.n}`);

    for (const [word, meaningAr] of surah.e) {
      assert.equal(typeof word, "string");
      assert.equal(typeof meaningAr, "string");
      assert.ok(word.trim().length > 0, `Boş kelime (Sure ${surah.n})`);
      assert.ok(meaningAr.trim().length > 0, `Boş açıklama (Sure ${surah.n})`);
      assert.ok(!word.includes("...") && !meaningAr.includes("..."), `Ayırıcı sızıntısı: ${word}`);
      assert.ok(!word.includes("Shamela") && !meaningAr.includes("Shamela"), `Shamela artığı: ${word}`);
      counted += 1;
    }
  }

  assert.equal(counted, raw.totalEntries);
  assert.ok(counted >= 5900, `Beklenen kart sayısı >= 5900, bulunan: ${counted}`);

  // Kritik sure başlangıç ve OCR düzeltme kontrolleri
  assert.equal(raw.surahs[0].e[0][0], "رب العالمين");
  assert.equal(raw.surahs[0].e[1][0], "يوم الدين");
  assert.equal(raw.surahs[21].ar, "سورة الحج");
  assert.ok(raw.surahs[21].e[0][0].includes("زلزلة"));
  assert.equal(raw.surahs[22].ar, "سورة المؤمنون");
  assert.ok(raw.surahs[22].e[0][0].includes("أفلح"));
  assert.equal(raw.surahs[105].ar, "سورة قريش");
  assert.ok(raw.surahs[105].e[0][1].includes("اعجبوا"));
  assert.equal(raw.surahs[113].ar, "سورة الناس");
  assert.equal(raw.surahs[113].e.at(-1)[0], "الجنة");
});
