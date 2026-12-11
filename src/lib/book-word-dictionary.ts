import { getRearapcaWordPool } from "@/lib/rearapca-data";
import { formatTurkishMeanings } from "@/lib/rearapca-learn";
import {
  normalizeArabicLookupKey,
  tokenizeArabicParagraph,
} from "@/lib/book-arabic";
import type {
  BookDocument,
  BookWordLookupResult,
} from "@/lib/book-types";

interface PoolDictItem {
  arabic: string;
  tr: string;
}

let cachedPoolDictionary: Map<string, PoolDictItem> | null = null;

/**
 * Sunucu belleğinde tek seferlik O(1) Arapça -> Türkçe sözlük haritası kurar.
 * Tarayıcıya asla 5.000 kelimelik havuz gönderilmez; sadece açılan kitaptaki
 * kelimeler milisaniyenin altında ön-çözümlenir.
 */
function ensurePoolDictionary(): Map<string, PoolDictItem> {
  if (cachedPoolDictionary) return cachedPoolDictionary;

  const map = new Map<string, PoolDictItem>();
  const pool = getRearapcaWordPool();

  for (const entry of pool) {
    if (entry.frontDir !== "rtl") continue;
    const normalized = normalizeArabicLookupKey(entry.front);
    if (!normalized || normalized.includes(" ")) {
      // Tek kelimeleri doğrudan, çok kelimeli ifadelerin de ilk/tam eşleşmesini sakla
      if (!normalized) continue;
    }

    const tr = formatTurkishMeanings(entry.back);
    if (!tr) continue;

    if (!map.has(normalized)) {
      map.set(normalized, { arabic: entry.front, tr });
    }

    // Başında "ال" varsa, "ال"siz hâlini de yedek olarak ekle
    if (normalized.startsWith("ال") && normalized.length > 3) {
      const bare = normalized.slice(2);
      if (!map.has(bare)) {
        map.set(bare, { arabic: entry.front, tr });
      }
    }
  }

  cachedPoolDictionary = map;
  return map;
}

/**
 * Tek bir Arapça kelimenin olası önek/ek varyantlarını (ال، و، ب، ل، ف، ك)
 * sırayla dener.
 */
function buildCandidateKeys(normalized: string): string[] {
  const candidates: string[] = [normalized];
  if (!normalized || normalized.length <= 2) return candidates;

  if (normalized.startsWith("ال") && normalized.length > 3) {
    candidates.push(normalized.slice(2));
  } else {
    candidates.push(`ال${normalized}`);
  }

  // Tek harfli bitişik bağlaç/harf-i cer önekleri (و، ب، ف، ل، ك)
  const first = normalized[0];
  if (
    (first === "و" ||
      first === "ب" ||
      first === "ف" ||
      first === "ل" ||
      first === "ك") &&
    normalized.length > 3
  ) {
    const withoutPrefix = normalized.slice(1);
    candidates.push(withoutPrefix);
    if (withoutPrefix.startsWith("ال") && withoutPrefix.length > 3) {
      candidates.push(withoutPrefix.slice(2));
    }
    // "لل..." -> "ال..." (ör. للعلم -> العلم / علم)
    if (first === "ل" && withoutPrefix.startsWith("ل") && withoutPrefix.length > 2) {
      const stem = withoutPrefix.slice(1);
      candidates.push(stem);
      candidates.push(`ال${stem}`);
    }
  }

  // "بال..." / "وال..." / "فال..." / "كال..."
  if (
    (normalized.startsWith("بال") ||
      normalized.startsWith("وال") ||
      normalized.startsWith("فال") ||
      normalized.startsWith("كال")) &&
    normalized.length > 4
  ) {
    candidates.push(normalized.slice(3));
    candidates.push(`ال${normalized.slice(3)}`);
  }

  return [...new Set(candidates)];
}

/**
 * Verilen kitapta geçen tüm benzersiz Arapça kelimeleri sunucuda ön-çözümler.
 * Öncelik sırası: 1) Kitabın kendi sözlüğü, 2) Rearapça 5.000+ havuzu.
 */
export function buildPreResolvedBookDictionary(
  book: BookDocument,
): Record<string, BookWordLookupResult> {
  const resolved: Record<string, BookWordLookupResult> = {};
  const poolMap = ensurePoolDictionary();

  // Kitabın kendi sözlüğünü normalize edilmiş anahtarlarla indeksle
  const glossaryByNorm = new Map<
    string,
    { rawKey: string; entry: BookDocument["glossary"][string] }
  >();
  for (const [rawKey, entry] of Object.entries(book.glossary)) {
    const norm = normalizeArabicLookupKey(rawKey);
    if (!norm) continue;
    glossaryByNorm.set(norm, { rawKey, entry });
    if (norm.startsWith("ال") && norm.length > 3 && !glossaryByNorm.has(norm.slice(2))) {
      glossaryByNorm.set(norm.slice(2), { rawKey, entry });
    }
  }

  // Kitaptaki tüm Arapça kelimeleri tara
  const seenNormalized = new Set<string>();
  for (const chapter of book.chapters) {
    for (const para of chapter.paragraphs) {
      for (const token of tokenizeArabicParagraph(para.arabic)) {
        if (!token.isArabicWord || !token.normalized) continue;
        if (seenNormalized.has(token.normalized)) continue;
        seenNormalized.add(token.normalized);

        const candidates = buildCandidateKeys(token.normalized);

        // 1. Kitap sözlüğü
        let matched = false;
        for (const candidate of candidates) {
          const hit = glossaryByNorm.get(candidate);
          if (hit) {
            resolved[token.normalized] = {
              arabic: hit.entry.arabic || token.text,
              normalized: token.normalized,
              tr: hit.entry.tr,
              ...(hit.entry.root ? { root: hit.entry.root } : {}),
              ...(hit.entry.pos ? { pos: hit.entry.pos } : {}),
              ...(hit.entry.note ? { note: hit.entry.note } : {}),
              source: "glossary",
            };
            matched = true;
            break;
          }
        }
        if (matched) continue;

        // 2. Rearapça 5.000+ kelime havuzu (O(1) bellek haritası)
        for (const candidate of candidates) {
          const poolHit = poolMap.get(candidate);
          if (poolHit) {
            resolved[token.normalized] = {
              arabic: poolHit.arabic,
              normalized: token.normalized,
              tr: poolHit.tr,
              source: "rearapca",
            };
            break;
          }
        }
      }
    }
  }

  return resolved;
}
