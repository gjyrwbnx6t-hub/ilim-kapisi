import { stripArabicTashkeel } from "./book-arabic";
import type { BookChapter } from "./book-types";

export interface OcrParseOptions {
  stripPageNumbers: boolean;
  detectShortHeadings: boolean;
  joinWrappedLines: boolean;
}

export const DEFAULT_OCR_PARSE_OPTIONS: OcrParseOptions = {
  stripPageNumbers: true,
  detectShortHeadings: true,
  joinWrappedLines: true,
};

export interface ParsedOcrBlock {
  id: string;
  kind: "heading" | "paragraph";
  text: string;
}

// Sayfa numarası veya ayırıcı çizgi satırları (OCR gürültüsü)
const PAGE_NOISE_REGEX =
  /^\s*(?:[-—–_=*•·\s]*[\d٠-٩]+[-—–_=*•·\s]*|\[[\d٠-٩]+\]|\([\d٠-٩]+\)|(?:ص|صفحة|صفحه|page|p\.?)\s*[:\-]?\s*[\d٠-٩]+|[-—–_=*]{3,})\s*$/i;

// Markdown başlıkları (#, ##, ###)
const MARKDOWN_HEADING_REGEX = /^\s*#{1,4}\s+(.+?)\s*#*$/;

// Harekeleri temizlenmiş Arapça bölüm/bab/ders/hikâye başlık önekleri
// Not: JS RegExp'te \b yalnızca ASCII harflerle çalıştığından Arapça sınır açıkça yazılır.
const ARABIC_HEADING_PREFIX_REGEX =
  /^(?:(?:ال)?(?:فصل|باب|درس|قصة|قصه|حكاية|حكايه|وحدة|وحده|قسم|مبحث|مطلب|مسألة|مساله|مقالة|مقاله|مقال|حديث|مقدمة|مقدمه|تمهيد|توطئة|توطئه|خاتمة|خاتمه|جزء|كتاب|مجلس|رسالة|رساله|سورة|سوره))(?:\s|[:\-–—]|$)/;

const NUMBERED_HEADING_REGEX =
  /^(?:[\d٠-٩]{1,3}\s*[-.)–:]\s+|(?:أولاً|أولا|ثانياً|ثانيا|ثالثاً|ثالثا|رابعاً|رابعا|خامساً|خامسا|سادساً|سادسا|سابعاً|سابعا|ثامناً|ثامنا|تاسعاً|تاسعا|عاشراً|عاشرا)\s*[-.:]?\s+)/;

const SENTENCE_END_PUNCTUATION_REGEX = /[.،؛!؟?]$/;

function normalizeArabicHeadingProbe(line: string): string {
  return stripArabicTashkeel(line)
    .replace(/[أإآٱ]/g, "ا")
    .replace(/^[\s«»"'(（\[【*•\-–—]+/, "")
    .trim();
}

export function isExplicitHeadingLine(line: string): {
  isHeading: boolean;
  cleanedText: string;
} {
  const mdMatch = line.match(MARKDOWN_HEADING_REGEX);
  if (mdMatch) {
    return { isHeading: true, cleanedText: mdMatch[1].trim() };
  }

  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 95) {
    return { isHeading: false, cleanedText: trimmed };
  }

  const probe = normalizeArabicHeadingProbe(trimmed);
  if (
    ARABIC_HEADING_PREFIX_REGEX.test(probe) &&
    !SENTENCE_END_PUNCTUATION_REGEX.test(trimmed)
  ) {
    return { isHeading: true, cleanedText: trimmed };
  }

  if (
    NUMBERED_HEADING_REGEX.test(trimmed) &&
    trimmed.length <= 75 &&
    !SENTENCE_END_PUNCTUATION_REGEX.test(trimmed)
  ) {
    return { isHeading: true, cleanedText: trimmed };
  }

  return { isHeading: false, cleanedText: trimmed };
}

function isIsolatedShortHeading(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed.length < 3 || trimmed.length > 58) return false;
  if (SENTENCE_END_PUNCTUATION_REGEX.test(trimmed)) return false;
  const wordCount = trimmed.split(/\s+/).filter(Boolean).length;
  return wordCount >= 1 && wordCount <= 8;
}

/**
 * Ham OCR / .txt / .md Arapça kitap metnini bölüm başlıkları ve paragraflara ayırır.
 */
export function parseRawArabicBookText(
  rawText: string,
  options: OcrParseOptions = DEFAULT_OCR_PARSE_OPTIONS,
): ParsedOcrBlock[] {
  const normalized = rawText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\f/g, "\n\n")
    .replace(/\u200f|\u200e|\ufeff/g, "");

  const rawLines = normalized.split("\n");
  const blocks: ParsedOcrBlock[] = [];
  let pendingLines: string[] = [];
  let seq = 1;

  const flushPending = (surroundedByBlank: boolean) => {
    if (pendingLines.length === 0) return;

    if (!options.joinWrappedLines) {
      for (const item of pendingLines) {
        blocks.push({
          id: `blk-${seq++}`,
          kind: "paragraph",
          text: item,
        });
      }
      pendingLines = [];
      return;
    }

    if (
      pendingLines.length === 1 &&
      surroundedByBlank &&
      options.detectShortHeadings &&
      isIsolatedShortHeading(pendingLines[0])
    ) {
      blocks.push({
        id: `blk-${seq++}`,
        kind: "heading",
        text: pendingLines[0],
      });
      pendingLines = [];
      return;
    }

    blocks.push({
      id: `blk-${seq++}`,
      kind: "paragraph",
      text: pendingLines.join(" ").replace(/\s+/g, " ").trim(),
    });
    pendingLines = [];
  };

  let prevWasBlank = true;

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i].trim();

    if (!line) {
      flushPending(prevWasBlank);
      prevWasBlank = true;
      continue;
    }

    if (options.stripPageNumbers && PAGE_NOISE_REGEX.test(line)) {
      continue;
    }

    const explicit = isExplicitHeadingLine(line);
    if (explicit.isHeading) {
      flushPending(false);
      blocks.push({
        id: `blk-${seq++}`,
        kind: "heading",
        text: explicit.cleanedText,
      });
      prevWasBlank = true;
      continue;
    }

    if (!options.joinWrappedLines) {
      blocks.push({
        id: `blk-${seq++}`,
        kind: "paragraph",
        text: line,
      });
      prevWasBlank = false;
      continue;
    }

    pendingLines.push(line);
  }

  flushPending(prevWasBlank);

  return blocks;
}

/**
 * Düzenlenmiş OCR bloklarını sitenin `BookChapter[]` formatına dönüştürür.
 */
export function ocrBlocksToChapters(blocks: ParsedOcrBlock[]): BookChapter[] {
  const chapters: BookChapter[] = [];
  let current: BookChapter | null = null;

  const ensureChapter = () => {
    if (!current) {
      const num = chapters.length + 1;
      current = {
        id: `ch-${num}`,
        titleAr: `الْفَصْلُ ${num}`,
        titleTr: `${num}. Bölüm`,
        paragraphs: [],
      };
      chapters.push(current);
    }
    return current;
  };

  for (const block of blocks) {
    const text = block.text.trim();
    if (!text) continue;

    if (block.kind === "heading") {
      // Eğer bir önceki bölümün hiç paragrafı yoksa başlığını güncelle, boş bölüm bırakma
      if (current && current.paragraphs.length === 0) {
        current.titleAr = text;
        continue;
      }
      const num = chapters.length + 1;
      current = {
        id: `ch-${num}`,
        titleAr: text,
        titleTr: `${num}. Bölüm`,
        paragraphs: [],
      };
      chapters.push(current);
    } else {
      const target = ensureChapter();
      const chIdx = chapters.indexOf(target) + 1;
      target.paragraphs.push({
        id: `ch${chIdx}-p${target.paragraphs.length + 1}`,
        arabic: text,
      });
    }
  }

  return chapters.filter((ch) => ch.paragraphs.length > 0);
}

/**
 * Sohbet yapay zekalarından (Gemini / Claude / ChatGPT) sitenin tam standart
 * JSON çıktısını almak için kopyalanabilir profesyonel şablon prompt üretir.
 */
export function buildBookAiPrompt(opts: {
  madrasaSlug: string;
  madrasaNameTr: string;
  level: number;
}): string {
  const tashkeelRule =
    opts.level <= 2
      ? "Seviye 1-2 olduğu için TÜM Arapça metinler, bölüm başlıkları, sorular ve şıklar TAM HAREKELİ (müşekkel) olmalıdır."
      : "Arapça metinlerde anlamı netleştiren gerekli harekeleri (özellikle zor kelimelerde ve fiil çatılarında) kullan.";

  return `Aşağıda vereceğim Arapça kitap/metin parçasını "İlim Kapısı" kütüphanesi için geçerli, eksiksiz TEK BİR JSON nesnesine dönüştür.

Kurallar:
1. SADECE geçerli JSON döndür (başında veya sonunda açıklama yazma, markdown kod bloğu kullanma).
2. "madrasaSlug" değerini tam olarak "${opts.madrasaSlug}" yap (Seviye ${opts.level}/7 — ${opts.madrasaNameTr}).
3. ${tashkeelRule}
4. Bölüm başlıkları ("titleAr") doğal ve temiz Arapça olsun; "titleTr" alanına kısa Türkçe karşılığını yaz.
5. Her paragraf için "arabic" (Arapça metin) ve "turkish" (akıcı, sadık Türkçe tercüme) alanlarını doldur. Uzun paragrafları okunaklı 2-4 cümlelik paragraflara böl.
6. "glossary" bölümüne metindeki önemli ve nadir kelimeleri ekle (anahtar olarak metindeki Arapça kelimeyi kullan; "arabic", "tr", "root", "pos" alanlarını doldur).
7. "flashcards" bölümüne kitaptan 6-12 adet önemli kelime kartı ekle ("id", "arabic", "turkish", "root", "pos", "exampleAr").
8. "quiz" bölümüne metni anlamaya yönelik 4-6 soru ekle:
   - "questionAr": Arapça soru
   - "questionTr": Sorunun Türkçe tercümesi (soruya dokununca baloncukta görünecek)
   - "options": Tamamı ARAPÇA 4 şık (kesinlikle Türkçe şık yazma)
   - "correctIndex": Doğru şıkkın 0 tabanlı indeksi (0-3)
   - "explanationTr": Kısa Türkçe açıklama

Beklenen JSON şeması:
{
  "slug": "kucuk-harf-tireli-kitap-adi",
  "madrasaSlug": "${opts.madrasaSlug}",
  "titleAr": "عنوان الكتاب",
  "titleTr": "Kitabın Türkçe Adı",
  "author": "Yazar / Kaynak",
  "summaryTr": "Kitabın 1-2 cümlelik Türkçe özeti.",
  "summaryAr": "ملخص قصير للكتاب بالعربية.",
  "coverColor": "#1D4E89",
  "estimatedMinutes": 8,
  "published": true,
  "chapters": [
    {
      "id": "ch-1",
      "titleAr": "الْفَصْلُ الْأَوَّلُ: ...",
      "titleTr": "1. Bölüm",
      "paragraphs": [
        { "id": "ch1-p1", "arabic": "...", "turkish": "..." }
      ]
    }
  ],
  "glossary": {
    "كَلِمَة": { "arabic": "كَلِمَة", "tr": "kelime", "root": "ك-ل-م", "pos": "İsim" }
  },
  "flashcards": [
    { "id": "fc-1", "arabic": "كَلِمَة", "turkish": "kelime", "root": "ك-ل-م", "pos": "İsim", "exampleAr": "..." }
  ],
  "quiz": [
    {
      "id": "q-1",
      "questionAr": "سؤال بالعربية؟",
      "questionTr": "Sorunun Türkçe tercümesi?",
      "options": ["خيار ١", "خيار ٢", "خيار ٣", "خيار ٤"],
      "correctIndex": 0,
      "explanationTr": "Kısa açıklama."
    }
  ]
}

--- KİTAP METNİ / OCR BURAYA ---
`;
}
