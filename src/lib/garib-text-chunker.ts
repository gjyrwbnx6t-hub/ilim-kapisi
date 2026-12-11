import { GARIB_SOURCES, type GaribSourceId } from "./garib-types";

export interface GaribTextChunk {
  index: number;
  title: string;
  charCount: number;
  paragraphCount: number;
  text: string;
}

const PAGE_NOISE_REGEX =
  /^\s*(?:[-—–_=*•·\s]*[\d٠-٩]+[-—–_=*•·\s]*|\[[\d٠-٩]+\]|\([\d٠-٩]+\)|(?:ص|صفحة|صفحه|الجزء|ج\s*[\d٠-٩]+)\s*[:\-]?\s*[\d٠-٩]+|[-—–_=*]{3,})\s*$/i;

/**
 * Yüzlerce sayfalık klasik Arapça lügat/garîb metnini (el-Müfredât / en-Nihâye)
 * yapay zeka düşünme/çıktı limitine takılmayacak güvenli parçalara böler.
 * Paragrafları ortadan kesmez, sayfa numarası gürültüsünü temizler.
 */
export function splitClassicalArabicTextIntoChunks(
  rawText: string,
  targetChars = 3200,
): GaribTextChunk[] {
  const safeTarget = Math.max(1200, Math.min(8000, Math.round(targetChars)));
  const cleaned = rawText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\f/g, "\n\n")
    .replace(/\u200f|\u200e|\ufeff/g, "");

  const lines = cleaned.split("\n");
  const paragraphs: string[] = [];
  let buffer: string[] = [];

  const flush = () => {
    if (buffer.length === 0) return;
    const joined = buffer.join(" ").replace(/\s+/g, " ").trim();
    if (joined) paragraphs.push(joined);
    buffer = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flush();
      continue;
    }
    if (PAGE_NOISE_REGEX.test(line)) {
      continue;
    }
    buffer.push(line);
  }
  flush();

  if (paragraphs.length === 0) return [];

  const chunks: GaribTextChunk[] = [];
  let currentParas: string[] = [];
  let currentLen = 0;

  const commitChunk = () => {
    if (currentParas.length === 0) return;
    const text = currentParas.join("\n\n");
    const firstLine = currentParas[0].slice(0, 56).trim();
    chunks.push({
      index: chunks.length + 1,
      title: firstLine.length >= 56 ? `${firstLine}…` : firstLine,
      charCount: text.length,
      paragraphCount: currentParas.length,
      text,
    });
    currentParas = [];
    currentLen = 0;
  };

  for (const para of paragraphs) {
    if (currentLen > 0 && currentLen + para.length + 2 > safeTarget) {
      commitChunk();
    }
    currentParas.push(para);
    currentLen += para.length + 2;
  }
  commitChunk();

  return chunks;
}

/**
 * Tek bir metin parçası için el-Müfredât veya en-Nihâye standartlarına uygun,
 * hem Arapça→Arapça hem Arapça→Türkçe kart JSON'ı üreten hazır prompt oluşturur.
 */
export function buildGaribChunkAiPrompt(
  sourceId: GaribSourceId,
  chunkText: string,
): string {
  const source =
    GARIB_SOURCES.find((item) => item.id === sourceId) ?? GARIB_SOURCES[0];
  const isQuran = source.kind === "quran";

  return `Aşağıda "${source.title}" (${source.titleAr} — ${source.authorTr}) eserinden bir bölüm veriyorum.
Bu parçadaki önemli ve öğretici garîb kelimeleri "İlim Kapısı — Garibü'l Kur'an ve'l Hadis" için kelime kartlarına dönüştür ve SADECE geçerli TEK BİR JSON nesnesi döndür.

Kurallar:
1. SADECE geçerli JSON döndür (başında/sonunda açıklama veya markdown kod bloğu yazma).
2. "sourceId" alanı "${source.id}" olsun.
3. Uzun lügat/şerh metnini öğrenciye uygun, özlü ve ilmi açıdan doğru kartlara damıt (aynı kökten birden fazla önemli garîb kelime/kalıp varsa ayrı kart yapabilirsin; önemsiz dil tartışmalarını veya tekrarları ele).
4. Her kartta şu alanları doldur:
   - "word": Harekeli Arapça garîb kelime veya kısa terkip (örn. "يَدُ اللَّهِ", "يَدِيٌّ")
   - "root": Arapça kök harfleri tireli (örn. "ي-د-ي")
   - "letter": Kelimenin kökünün ilk Arapça harfi (örn. "ي")
   - "meaningAr": (Arapça → Arapça modu için) Müellifin kendi üslubuna sadık, özlü 1-2 cümlelik harekeli Arapça tanım
   - "meaningTr": (Arapça → Türkçe modu için) Kısa, net, akıcı Türkçe karşılık
   - "exampleAr": Metinde geçen ilgili ${isQuran ? "ayet" : "hadis"} şahidi (kısa ve harekeli)
   - "reference": ${isQuran ? "Sure adı ve ayet numarası (örn. الفتح / ١٠)" : "Hadis kaynağı veya bab bilgisi (varsa)"}
   - "noteTr": (İsteğe bağlı) İnce anlam farkını açıklayan 1 cümlelik kısa Türkçe şerh notu

Beklenen JSON şeması:
{
  "sourceId": "${source.id}",
  "cards": [
    {
      "word": "يَدُ اللَّهِ",
      "root": "ي-د-ي",
      "letter": "ي",
      "meaningAr": "نُصْرَتُهُ وَنِعْمَتُهُ وَقُوَّتُهُ.",
      "meaningTr": "Allah'ın yardımı, nimeti ve kudreti",
      "exampleAr": "يَدُ اللَّهِ فَوْقَ أَيْدِيهِمْ",
      "reference": "الفتح / ١٠",
      "noteTr": "Burada mecaz yoluyla ilahi yardım, nimet ve güç kastedilir."
    }
  ]
}

--- KAYNAK METİN PARÇASI ---
${chunkText.trim()}
`;
}
