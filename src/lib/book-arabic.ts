/**
 * Arapça metin işleme yardımcıları:
 * - Tek tuşla hareke (teşkil) temizleme
 * - Sözlük eşleştirmesi için normalizasyon
 * - Noktalama işaretlerini koruyarak tıklanabilir kelime tokenizasyonu
 * - TTS için cümle bazlı <= 180 karakterlik akıllı parçalama
 */

const ARABIC_DIACRITICS_REGEX = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
const ARABIC_LETTER_REGEX = /[\u0621-\u064A\u0671-\u06D3]/;
const ARABIC_WORD_SPLIT_REGEX = /([\u0621-\u064A\u0671-\u06D3\u064B-\u065F\u0670\u0640]+)/g;

export function stripArabicTashkeel(text: string): string {
  return text.replace(ARABIC_DIACRITICS_REGEX, "");
}

export function normalizeArabicLookupKey(word: string): string {
  return stripArabicTashkeel(word)
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[^\u0621-\u064A\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export interface ArabicTextToken {
  text: string;
  isArabicWord: boolean;
  normalized: string;
}

export function tokenizeArabicParagraph(text: string): ArabicTextToken[] {
  if (!text) return [];
  return text.split(ARABIC_WORD_SPLIT_REGEX).map((part) => {
    const isArabicWord = ARABIC_LETTER_REGEX.test(part);
    return {
      text: part,
      isArabicWord,
      normalized: isArabicWord ? normalizeArabicLookupKey(part) : "",
    };
  });
}

/**
 * Uzun bir Arapça paragrafı Google TTS'in 200 karakter sınırını aşmadan
 * doğal cümle/virgül duraklarından böler.
 */
export function splitArabicForTts(text: string, maxChars = 175): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxChars) return [cleaned];

  const sentences = cleaned
    .split(/(?<=[.؟!؛])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];

  for (const sentence of sentences) {
    if (sentence.length <= maxChars) {
      chunks.push(sentence);
      continue;
    }

    // Uzun cümleyi virgül veya kelime sınırından böl
    const subParts = sentence.split(/(?<=،)\s+/);
    let current = "";

    for (const part of subParts) {
      if ((current ? `${current} ${part}` : part).length <= maxChars) {
        current = current ? `${current} ${part}` : part;
        continue;
      }

      if (current) {
        chunks.push(current);
        current = "";
      }

      if (part.length <= maxChars) {
        current = part;
        continue;
      }

      // Hâlâ uzunsa kelime kelime böl
      const words = part.split(/\s+/);
      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (candidate.length <= maxChars) {
          current = candidate;
        } else {
          if (current) chunks.push(current);
          current = word.slice(0, maxChars);
        }
      }
    }

    if (current) chunks.push(current);
  }

  return chunks;
}

/**
 * Kişisel "Bana Özel" kelimesi için kararlı ve benzersiz anahtar üretir.
 */
export function buildPersonalWordKey(arabic: string): string {
  const normalized = normalizeArabicLookupKey(arabic);
  const safe = normalized || arabic.trim().slice(0, 48);
  return `bana-ozel:personal:${safe}`;
}
