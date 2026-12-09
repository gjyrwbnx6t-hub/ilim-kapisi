import fs from "node:fs";
import path from "node:path";

const SOURCE_PATH = path.resolve(
  process.cwd(),
  process.argv[2] ?? "content/vocabulary/rearapca-5000-kelime.csv",
);

const TARGET_WORD_COUNT = 5_000;
const GROUP_SIZE = 1_000;
const UNIT_SIZE = 100;

const GROUPS = [
  {
    contentSlug: "arabic-5000-0001-1000",
    titleTr: "1–1000. kelimeler",
    titleAr: "الكلمات من ١ إلى ١٠٠٠",
  },
  {
    contentSlug: "arabic-5000-1001-2000",
    titleTr: "1001–2000. kelimeler",
    titleAr: "الكلمات من ١٠٠١ إلى ٢٠٠٠",
  },
  {
    contentSlug: "arabic-5000-2001-3000",
    titleTr: "2001–3000. kelimeler",
    titleAr: "الكلمات من ٢٠٠١ إلى ٣٠٠٠",
  },
  {
    contentSlug: "arabic-5000-3001-4000",
    titleTr: "3001–4000. kelimeler",
    titleAr: "الكلمات من ٣٠٠١ إلى ٤٠٠٠",
  },
  {
    contentSlug: "arabic-5000-4001-5000",
    titleTr: "4001–5000. kelimeler",
    titleAr: "الكلمات من ٤٠٠١ إلى ٥٠٠٠",
  },
];

function fail(message) {
  console.error(`İçe aktarma durduruldu: ${message}`);
  process.exit(1);
}

function parseCsv(source) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];

    if (character === '"') {
      if (quoted && source[index + 1] === '"') {
        field += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
      continue;
    }

    if (character === "," && !quoted) {
      row.push(field);
      field = "";
      continue;
    }

    if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && source[index + 1] === "\n") index += 1;
      row.push(field);
      if (row.some((value) => value.trim().length > 0)) rows.push(row);
      row = [];
      field = "";
      continue;
    }

    field += character;
  }

  if (quoted) fail("CSV içinde kapanmamış tırnak bulundu.");

  row.push(field);
  if (row.some((value) => value.trim().length > 0)) rows.push(row);
  return rows;
}

if (!fs.existsSync(SOURCE_PATH)) {
  fail(`Kaynak CSV bulunamadı: ${SOURCE_PATH}`);
}

const sourceText = fs.readFileSync(SOURCE_PATH, "utf8").replace(/^\uFEFF/, "");
const [headerRow, ...dataRows] = parseCsv(sourceText);

if (!headerRow) fail("CSV boş.");

const headers = headerRow.map((header) => header.trim().toLowerCase());
const arabicIndex = headers.indexOf("arabic");
const turkishIndex = headers.indexOf("turkish");

if (arabicIndex === -1 || turkishIndex === -1) {
  fail('CSV başlıkları "arabic" ve "turkish" olmalı.');
}

const uniquePairs = [];
const seenPairs = new Set();
let duplicateCount = 0;

for (const [rowIndex, row] of dataRows.entries()) {
  const arabic = (row[arabicIndex] ?? "").trim();
  const turkish = (row[turkishIndex] ?? "").trim();

  if (!arabic || !turkish) {
    fail(`CSV satır ${rowIndex + 2}: Arapça veya Türkçe alanı boş.`);
  }

  const pairKey = `${arabic}\u0000${turkish}`;
  if (seenPairs.has(pairKey)) {
    duplicateCount += 1;
    continue;
  }

  seenPairs.add(pairKey);
  uniquePairs.push({ arabic, turkish, sourceRow: rowIndex + 2 });
}

if (uniquePairs.length < TARGET_WORD_COUNT) {
  fail(
    `Birebir tekrarlar kaldırılınca ${uniquePairs.length} kayıt kaldı; ${TARGET_WORD_COUNT} gerekli.`,
  );
}

const selectedPairs = uniquePairs.slice(0, TARGET_WORD_COUNT);
const outputDirectory = path.join(process.cwd(), "content", "vocabulary");
const report = [];

for (const [groupIndex, group] of GROUPS.entries()) {
  const groupStart = groupIndex * GROUP_SIZE;
  const groupRows = selectedPairs.slice(groupStart, groupStart + GROUP_SIZE);
  const units = [];

  for (let unitStart = 0; unitStart < groupRows.length; unitStart += UNIT_SIZE) {
    const unitRows = groupRows.slice(unitStart, unitStart + UNIT_SIZE);
    const globalStart = groupStart + unitStart + 1;
    const globalEnd = globalStart + unitRows.length - 1;

    units.push({
      id: `words-${String(globalStart).padStart(4, "0")}-${String(globalEnd).padStart(4, "0")}`,
      titleTr: `${globalStart}–${globalEnd}. kelimeler`,
      words: unitRows.map((word, wordIndex) => {
        const globalIndex = globalStart + wordIndex;
        return {
          id: `arabic-5000-${String(globalIndex).padStart(4, "0")}`,
          front: word.arabic,
          back: word.turkish,
        };
      }),
    });
  }

  const vocabularySet = {
    contentSlug: group.contentSlug,
    titleTr: group.titleTr,
    titleAr: group.titleAr,
    frontDir: "rtl",
    units,
  };

  const outputPath = path.join(outputDirectory, `${group.contentSlug}.json`);
  fs.writeFileSync(outputPath, `${JSON.stringify(vocabularySet, null, 2)}\n`, "utf8");
  report.push({
    grup: group.titleTr,
    kelime: groupRows.length,
    unite: units.length,
  });
}

console.table(report);
console.log(`Kaynak kayıt: ${dataRows.length}`);
console.log(`Kaldırılan birebir tekrar: ${duplicateCount}`);
console.log(`İçe aktarılan benzersiz çift: ${selectedPairs.length}`);
console.log(`Kaynak CSV'de korunan fazla kayıt: ${uniquePairs.length - selectedPairs.length}`);
