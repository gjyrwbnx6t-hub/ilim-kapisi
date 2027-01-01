"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BookMarked,
  Check,
  CheckCircle2,
  Copy,
  FileJson,
  FileText,
  Scissors,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import {
  deleteGaribCardAction,
  saveGaribCardsBatchAction,
} from "@/app/panel/garip/actions";
import {
  buildGaribChunkAiPrompt,
  splitClassicalArabicTextIntoChunks,
  type GaribTextChunk,
} from "@/lib/garib-text-chunker";
import {
  GARIB_SOURCES,
  parseAndValidateGaribCardsBatch,
  type GaribCard,
  type GaribSourceId,
} from "@/lib/garib-types";

interface GaribStudioClientProps {
  dbCards: GaribCard[];
  starterCards: GaribCard[];
  kelimatulKuranCount?: number;
  schemaMissing: boolean;
}

const SOURCE_SHORT_LABELS: Record<GaribSourceId, string> = {
  "kelimatul-kuran": "Kelimâtü'l-Kur'ân",
  mufredat: "el-Müfredât",
  nihaye: "en-Nihâye",
};

type StudioTab = "chunker" | "import";

const CHUNK_PROGRESS_KEY = "ilim-kapisi-garib-chunk-progress-v1";
const CHUNKS_PER_PAGE = 15;

const SAMPLE_MUFREDAT_EXCERPT = `قوله تعالى: لِمَا خَلَقْتُ بِيَدَيَّ [ص/ ٧٥] قيل معناه: بنعمتي التي رشّحتها لهم، والباء فيه ليس كالباء في قولهم: قطعته بالسكّين، بل هو كقولهم: خرج بسيفه. أي: معه سيفه، معناه: خلقته ومعه نعمتاي الدّنيويّة والأخرويّة اللّتان إذا رعاهما بلغ بهما السّعادة الكبرى.

وقوله: يَدُ اللَّهِ فَوْقَ أَيْدِيهِمْ [الفتح/ ١٠]، أي: نصرته ونعمته وقوّته، ويقال: رجل يَدِيٌّ، وامرأةٌ يَدِيَّةٌ. أي: صناع.

وأما قوله تعالى: وَلَمَّا سُقِطَ فِي أَيْدِيهِمْ [الأعراف/ ١٤٩] أي: ندموا وتحيّروا؛ وذلك لأنّ النادم يضع يده على فمه أو يعضّ عليها تأسّفاً.`;

const SAMPLE_JSON = JSON.stringify(
  {
    sourceId: "mufredat",
    cards: [
      {
        word: "سُقِطَ فِي أَيْدِيهِمْ",
        root: "س-ق-ط",
        letter: "س",
        meaningAr: "نَدِمُوا وَتَحَيَّرُوا أَشَدَّ النَّدَمِ عَلَى مَا فَرَّطُوا فِيهِ.",
        meaningTr: "Büyük bir pişmanlığa ve şaşkınlığa düştüler",
        exampleAr: "وَلَمَّا سُقِطَ فِي أَيْدِيهِمْ وَرَأَوْا أَنَّهُمْ قَدْ ضَلُّوا",
        reference: "الأعراف / ١٤٩",
        noteTr:
          "Klasik Arapçada derin pişmanlık için kullanılan mecazî bir deyimdir.",
      },
    ],
  },
  null,
  2,
);

function simpleTextHash(input: string): string {
  let hash = 5381;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 33) ^ input.charCodeAt(i);
  }
  return (hash >>> 0).toString(36);
}

function readDoneChunks(): Record<string, boolean> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(CHUNK_PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeDoneChunks(map: Record<string, boolean>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CHUNK_PROGRESS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function stripJsonFence(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "");
}

export default function GaribStudioClient({
  dbCards,
  starterCards,
  kelimatulKuranCount = 0,
  schemaMissing,
}: GaribStudioClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<StudioTab>("chunker");
  const [isPending, startTransition] = useTransition();

  // ---- TAB 1: METİN PARÇALAYICI STATE ----
  const [chunkSourceId, setChunkSourceId] = useState<GaribSourceId>("mufredat");
  const [chunkTargetChars, setChunkTargetChars] = useState<number>(3200);
  const [rawBookText, setRawBookText] = useState<string>("");
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [chunks, setChunks] = useState<GaribTextChunk[]>([]);
  const [chunkPage, setChunkPage] = useState<number>(1);
  const [doneChunks, setDoneChunks] = useState<Record<string, boolean>>({});
  const [copiedChunkIndex, setCopiedChunkIndex] = useState<number | null>(null);
  const textFileInputRef = useRef<HTMLInputElement | null>(null);

  // ---- TAB 2: JSON YÜKLEYİCİ STATE ----
  const [importSourceId, setImportSourceId] =
    useState<GaribSourceId>("mufredat");
  const [rawJson, setRawJson] = useState<string>("");
  const [saveMessage, setSaveMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const jsonFileInputRef = useRef<HTMLInputElement | null>(null);

  // ---- MEVCUT KART LİSTESİ FİLTRELERİ ----
  const [listSourceFilter, setListSourceFilter] = useState<
    "all" | GaribSourceId
  >("all");
  const [listQuery, setListQuery] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    setDoneChunks(readDoneChunks());
  }, []);

  // Birleşik kart listesi (Supabase kartları aynı ID'li başlangıç kartını ezer)
  const mergedCards = useMemo(() => {
    const byId = new Map<string, GaribCard>();
    for (const c of starterCards) byId.set(c.id, c);
    for (const c of dbCards) byId.set(c.id, c);
    return [...byId.values()];
  }, [dbCards, starterCards]);

  const mufredatCount = useMemo(
    () => mergedCards.filter((c) => c.sourceId === "mufredat").length,
    [mergedCards],
  );
  const nihayeCount = useMemo(
    () => mergedCards.filter((c) => c.sourceId === "nihaye").length,
    [mergedCards],
  );
  const kelimatDbCount = useMemo(
    () => mergedCards.filter((c) => c.sourceId === "kelimatul-kuran").length,
    [mergedCards],
  );
  const totalWithKelimat = mergedCards.length + kelimatulKuranCount;

  // Canlı JSON doğrulama
  const liveJsonValidation = useMemo(() => {
    const cleaned = stripJsonFence(rawJson);
    if (!cleaned) {
      return { status: "empty" as const, cards: [] as GaribCard[], error: null };
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      return {
        status: "error" as const,
        cards: [] as GaribCard[],
        error: "JSON sözdizimi geçersiz. Tırnak ve virgülleri kontrol edin.",
      };
    }
    const { cards, error } = parseAndValidateGaribCardsBatch(
      parsed,
      importSourceId,
    );
    if (error) {
      return { status: "error" as const, cards: [] as GaribCard[], error };
    }
    return { status: "valid" as const, cards, error: null };
  }, [importSourceId, rawJson]);

  const handleTextFileUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setUploadedFileName(file.name);
    setRawBookText(text);
    const nextChunks = splitClassicalArabicTextIntoChunks(
      text,
      chunkTargetChars,
    );
    setChunks(nextChunks);
    setChunkPage(1);
    event.target.value = "";
  };

  const handleSplitText = () => {
    if (!rawBookText.trim()) return;
    const nextChunks = splitClassicalArabicTextIntoChunks(
      rawBookText,
      chunkTargetChars,
    );
    setChunks(nextChunks);
    setChunkPage(1);
  };

  const getChunkKey = (chunk: GaribTextChunk) =>
    `${chunkSourceId}:${simpleTextHash(chunk.text)}`;

  const toggleChunkDone = (chunk: GaribTextChunk) => {
    const key = getChunkKey(chunk);
    setDoneChunks((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      writeDoneChunks(next);
      return next;
    });
  };

  const handleCopyChunkPrompt = async (chunk: GaribTextChunk) => {
    const prompt = buildGaribChunkAiPrompt(chunkSourceId, chunk.text);
    try {
      await navigator.clipboard.writeText(prompt);
    } catch {
      // Fallback textarea copy
      const ta = document.createElement("textarea");
      ta.value = prompt;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopiedChunkIndex(chunk.index);
    const key = getChunkKey(chunk);
    setDoneChunks((prev) => {
      if (prev[key]) return prev;
      const next = { ...prev, [key]: true };
      writeDoneChunks(next);
      return next;
    });
    window.setTimeout(() => {
      setCopiedChunkIndex((curr) => (curr === chunk.index ? null : curr));
    }, 2200);
  };

  const handleJsonFileUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawJson(text);
    setSaveMessage(null);
    event.target.value = "";
  };

  const handleSaveBatch = () => {
    if (liveJsonValidation.status !== "valid") return;
    setSaveMessage(null);
    startTransition(async () => {
      const res = await saveGaribCardsBatchAction(rawJson, importSourceId);
      if (!res.ok) {
        setSaveMessage({
          type: "error",
          text: res.error ?? "Kartlar kaydedilemedi.",
        });
        return;
      }
      setSaveMessage({
        type: "success",
        text: `${res.savedCount ?? liveJsonValidation.cards.length} garîb kelime kartı başarıyla Supabase'e kaydedildi ve yayınlandı!`,
      });
      setRawJson("");
      router.refresh();
    });
  };

  const handleDeleteCard = (id: string) => {
    setDeletingId(id);
    startTransition(async () => {
      const res = await deleteGaribCardAction(id);
      setDeletingId(null);
      if (!res.ok) {
        setSaveMessage({
          type: "error",
          text: res.error ?? "Kart silinemedi.",
        });
        return;
      }
      router.refresh();
    });
  };

  const totalChunkPages = Math.max(
    1,
    Math.ceil(chunks.length / CHUNKS_PER_PAGE),
  );
  const visibleChunks = useMemo(() => {
    const start = (chunkPage - 1) * CHUNKS_PER_PAGE;
    return chunks.slice(start, start + CHUNKS_PER_PAGE);
  }, [chunkPage, chunks]);

  const completedChunkCount = useMemo(
    () => chunks.filter((c) => Boolean(doneChunks[getChunkKey(c)])).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chunks, doneChunks, chunkSourceId],
  );

  const filteredListCards = useMemo(() => {
    const q = listQuery.trim();
    const qLower = q.toLocaleLowerCase("tr-TR");
    return mergedCards.filter((card) => {
      if (listSourceFilter !== "all" && card.sourceId !== listSourceFilter) {
        return false;
      }
      if (!q) return true;
      return (
        card.word.includes(q) ||
        (card.root?.includes(q) ?? false) ||
        card.meaningAr.includes(q) ||
        card.meaningTr.toLocaleLowerCase("tr-TR").includes(qLower)
      );
    });
  }, [listQuery, listSourceFilter, mergedCards]);

  return (
    <div className="space-y-8">
      {/* Şema Eksikliği Uyarısı */}
      {schemaMissing && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
            aria-hidden="true"
          />
          <div>
            <p className="font-bold">
              Supabase&apos;te <code>garib_cards</code> tablosu henüz
              oluşturulmamış.
            </p>
            <p className="mt-1 text-xs leading-relaxed text-amber-900">
              Yeni kartları veritabanına kaydedebilmek için projedeki{" "}
              <code>
                supabase/migrations/20261211_garib_cards_and_progress.sql
              </code>{" "}
              dosyasını Supabase SQL Editor&apos;da bir kez çalıştırın. Bu işlem
              yapılana kadar metin parçalayıcıyı ve başlangıç kartlarını
              kullanabilirsiniz.
            </p>
          </div>
        </div>
      )}

      {/* Özet İstatistik Kartları */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-2xl border border-cream-border bg-white p-4 shadow-sm">
          <p className="text-xs font-bold text-surface-muted">Toplam Kart</p>
          <p className="mt-1 text-2xl font-black text-primary">
            {totalWithKelimat.toLocaleString("tr-TR")}
          </p>
        </div>
        <div className="rounded-2xl border border-cream-border bg-white p-4 shadow-sm">
          <p className="text-xs font-bold text-surface-muted">
            Kelimâtü&apos;l-Kur&apos;ân
          </p>
          <p className="mt-1 text-2xl font-black text-sky-700">
            {(kelimatulKuranCount + kelimatDbCount).toLocaleString("tr-TR")}
          </p>
        </div>
        <div className="rounded-2xl border border-cream-border bg-white p-4 shadow-sm">
          <p className="text-xs font-bold text-surface-muted">el-Müfredât</p>
          <p className="mt-1 text-2xl font-black text-emerald-700">
            {mufredatCount}
          </p>
        </div>
        <div className="rounded-2xl border border-cream-border bg-white p-4 shadow-sm">
          <p className="text-xs font-bold text-surface-muted">en-Nihâye</p>
          <p className="mt-1 text-2xl font-black text-amber-700">
            {nihayeCount}
          </p>
        </div>
        <div className="rounded-2xl border border-cream-border bg-white p-4 shadow-sm">
          <p className="text-xs font-bold text-surface-muted">
            Supabase Kayıtlı
          </p>
          <p className="mt-1 text-2xl font-black text-ink">{dbCards.length}</p>
        </div>
      </div>

      {/* Ana Sekme Çubuğu */}
      <div className="rounded-2xl border border-cream-border bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-6 flex flex-wrap gap-2 border-b border-cream-border pb-4">
          <button
            type="button"
            onClick={() => setActiveTab("chunker")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-colors ${
              activeTab === "chunker"
                ? "bg-primary text-white shadow-sm"
                : "bg-surface text-ink hover:bg-cream"
            }`}
          >
            <Scissors className="h-4 w-4" aria-hidden="true" />
            1. Metni Parçala &amp; AI Şablonu
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("import")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-colors ${
              activeTab === "import"
                ? "bg-primary text-white shadow-sm"
                : "bg-surface text-ink hover:bg-cream"
            }`}
          >
            <FileJson className="h-4 w-4" aria-hidden="true" />
            2. JSON Yükle &amp; Yayınla
          </button>
        </div>

        {/* ================================================================
            SEKME 1: METNİ PARÇALA & AI ŞABLONU
           ================================================================ */}
        {activeTab === "chunker" && (
          <div className="space-y-5">
            <div className="rounded-xl border border-primary/15 bg-primary-light/35 p-4 text-xs leading-relaxed text-ink">
              <p className="font-bold text-primary">
                Nasıl Çalışır? (Kullanım / düşünme limitine takılmadan)
              </p>
              <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-surface-muted">
                <li>
                  <em>el-Müfredât</em> veya <em>en-Nihâye</em> metin dosyanızı (
                  <code>.txt</code>) yükleyin ya da aşağıya yapıştırın.
                </li>
                <li>
                  <strong>Metni Güvenli Parçalara Böl</strong> tuşuna basın —
                  sistem paragrafları bölmeden 2.500–4.500 karakterlik güvenli
                  paketler üretir.
                </li>
                <li>
                  Her parça için <strong>Prompt + Metni Kopyala</strong> deyin,
                  kullandığınız yapay zekâya yapıştırın; gelen JSON çıktısını{" "}
                  <strong>2. JSON Yükle &amp; Yayınla</strong> sekmesine atın.
                </li>
              </ol>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-surface-muted">
                  Kaynak Eser
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {GARIB_SOURCES.map((src) => (
                    <button
                      key={src.id}
                      type="button"
                      onClick={() => {
                        setChunkSourceId(src.id);
                        setImportSourceId(src.id);
                      }}
                      className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                        chunkSourceId === src.id
                          ? "border-primary bg-primary-light/50 text-primary"
                          : "border-cream-border bg-surface text-ink hover:border-primary/40"
                      }`}
                    >
                      <span className="block text-xs font-black">
                        {src.shortTitle}
                      </span>
                      <span
                        dir="rtl"
                        className="font-arabic mt-0.5 block text-right text-xs text-surface-muted"
                      >
                        {src.titleAr}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-surface-muted">
                  Parça Uzunluğu (Karakter)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { value: 2500, label: "2.500", desc: "Kısa / Hızlı" },
                    { value: 3200, label: "3.200", desc: "Önerilen" },
                    { value: 4500, label: "4.500", desc: "Uzun" },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setChunkTargetChars(opt.value)}
                      className={`rounded-xl border px-3 py-2 text-center transition-colors ${
                        chunkTargetChars === opt.value
                          ? "border-primary bg-primary text-white"
                          : "border-cream-border bg-surface text-ink hover:border-primary/40"
                      }`}
                    >
                      <span className="block text-sm font-black">
                        {opt.label}
                      </span>
                      <span
                        className={`block text-[10px] font-semibold ${
                          chunkTargetChars === opt.value
                            ? "text-white/80"
                            : "text-surface-muted"
                        }`}
                      >
                        {opt.desc}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={textFileInputRef}
                type="file"
                accept=".txt,.md,text/plain"
                onChange={handleTextFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => textFileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl border border-primary/30 bg-primary-light px-3.5 py-2 text-xs font-bold text-primary hover:bg-primary hover:text-white"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                .txt / .md Dosyası Yükle
              </button>
              <button
                type="button"
                onClick={() => {
                  setUploadedFileName(null);
                  setRawBookText(SAMPLE_MUFREDAT_EXCERPT);
                  setChunkSourceId("mufredat");
                  setChunks(
                    splitClassicalArabicTextIntoChunks(
                      SAMPLE_MUFREDAT_EXCERPT,
                      chunkTargetChars,
                    ),
                  );
                  setChunkPage(1);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-cream-border bg-surface px-3.5 py-2 text-xs font-bold text-ink hover:border-primary"
              >
                <Sparkles className="h-3.5 w-3.5 text-gold" aria-hidden="true" />
                Örnek el-Müfredât Metni Doldur
              </button>
              {uploadedFileName && (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  {uploadedFileName} ({rawBookText.length.toLocaleString("tr-TR")}{" "}
                  karakter)
                </span>
              )}
            </div>

            <textarea
              dir="rtl"
              rows={7}
              value={rawBookText}
              onChange={(e) => setRawBookText(e.target.value)}
              placeholder="Arapça kitap metnini (el-Müfredât veya en-Nihâye) buraya yapıştırın veya yukarıdan .txt dosyası seçin..."
              className="font-arabic w-full rounded-xl border border-cream-border bg-surface p-4 text-right text-base leading-relaxed text-ink outline-none focus:border-primary"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-surface-muted">
                {rawBookText.trim()
                  ? `${rawBookText.length.toLocaleString("tr-TR")} karakter girildi`
                  : "Henüz metin girilmedi"}
              </p>
              <button
                type="button"
                disabled={!rawBookText.trim()}
                onClick={handleSplitText}
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-primary-dark disabled:opacity-40"
              >
                <Scissors className="h-4 w-4" aria-hidden="true" />
                Metni Güvenli Parçalara Böl
              </button>
            </div>

            {/* Oluşturulan Parçalar */}
            {chunks.length > 0 && (
              <div className="space-y-4 border-t border-cream-border pt-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-black text-ink">
                      Hazır Parçalar ({chunks.length} paket)
                    </h2>
                    <p className="text-xs text-surface-muted">
                      İşlenen: {completedChunkCount} / {chunks.length} parça
                      (tarayıcıda otomatik saklanır)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("import")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-gold/40 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100"
                  >
                    <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
                    JSON Yapıştırmaya Geç →
                  </button>
                </div>

                <div className="space-y-3">
                  {visibleChunks.map((chunk) => {
                    const key = getChunkKey(chunk);
                    const isDone = Boolean(doneChunks[key]);
                    const isCopied = copiedChunkIndex === chunk.index;

                    return (
                      <div
                        key={chunk.index}
                        className={`rounded-xl border p-4 transition-colors ${
                          isDone
                            ? "border-emerald-200 bg-emerald-50/40"
                            : "border-cream-border bg-surface"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => toggleChunkDone(chunk)}
                              aria-label={`Parça ${chunk.index} tamamlandı işaretle`}
                              className={`flex h-6 w-6 items-center justify-center rounded-md border transition-colors ${
                                isDone
                                  ? "border-emerald-600 bg-emerald-600 text-white"
                                  : "border-slate-300 bg-white text-transparent hover:border-primary"
                              }`}
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <div>
                              <span className="text-sm font-black text-ink">
                                Parça {chunk.index} / {chunks.length}
                              </span>
                              <span className="ml-2 text-xs font-medium text-surface-muted">
                                {chunk.charCount.toLocaleString("tr-TR")}{" "}
                                karakter · {chunk.paragraphCount} paragraf
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleCopyChunkPrompt(chunk)}
                            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                              isCopied
                                ? "bg-emerald-600 text-white"
                                : "bg-primary text-white hover:bg-primary-dark"
                            }`}
                          >
                            {isCopied ? (
                              <>
                                <Check className="h-3.5 w-3.5" />
                                Kopyalandı!
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                Prompt + Metni Kopyala
                              </>
                            )}
                          </button>
                        </div>

                        <p
                          dir="rtl"
                          className="font-arabic mt-2.5 line-clamp-2 rounded-lg bg-white/80 px-3 py-2 text-right text-sm text-ink"
                        >
                          {chunk.title}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {totalChunkPages > 1 && (
                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      disabled={chunkPage <= 1}
                      onClick={() => setChunkPage((p) => Math.max(1, p - 1))}
                      className="rounded-lg border border-cream-border bg-white px-3 py-1.5 text-xs font-bold text-ink disabled:opacity-40"
                    >
                      ← Önceki Sayfa
                    </button>
                    <span className="text-xs font-bold text-surface-muted">
                      Sayfa {chunkPage} / {totalChunkPages}
                    </span>
                    <button
                      type="button"
                      disabled={chunkPage >= totalChunkPages}
                      onClick={() =>
                        setChunkPage((p) => Math.min(totalChunkPages, p + 1))
                      }
                      className="rounded-lg border border-cream-border bg-white px-3 py-1.5 text-xs font-bold text-ink disabled:opacity-40"
                    >
                      Sonraki Sayfa →
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ================================================================
            SEKME 2: JSON YÜKLE & YAYINLA
           ================================================================ */}
        {activeTab === "import" && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={jsonFileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleJsonFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => jsonFileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl border border-primary/30 bg-primary-light px-3.5 py-2 text-xs font-bold text-primary hover:bg-primary hover:text-white"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  .json Dosyası Yükle
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRawJson(SAMPLE_JSON);
                    setImportSourceId("mufredat");
                    setSaveMessage(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-cream-border bg-surface px-3.5 py-2 text-xs font-bold text-ink hover:border-primary"
                >
                  <Sparkles
                    className="h-3.5 w-3.5 text-gold"
                    aria-hidden="true"
                  />
                  Örnek JSON Yükle
                </button>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <span className="font-bold text-surface-muted">
                  Varsayılan kaynak:
                </span>
                <select
                  value={importSourceId}
                  onChange={(e) =>
                    setImportSourceId(e.target.value as GaribSourceId)
                  }
                  className="rounded-lg border border-cream-border bg-surface px-2.5 py-1.5 text-xs font-bold text-ink outline-none focus:border-primary"
                >
                  <option value="kelimatul-kuran">
                    Kelimâtü&apos;l-Kur&apos;ân (Kur&apos;an · عربي←عربي)
                  </option>
                  <option value="mufredat">el-Müfredât (Kur&apos;an)</option>
                  <option value="nihaye">en-Nihâye (Hadis)</option>
                </select>
              </div>
            </div>

            <textarea
              rows={11}
              value={rawJson}
              onChange={(e) => {
                setRawJson(e.target.value);
                setSaveMessage(null);
              }}
              placeholder='Yapay zekâdan aldığınız `{ "sourceId": "mufredat", "cards": [ ... ] }` JSON çıktısını buraya yapıştırın...'
              className="w-full rounded-xl border border-cream-border bg-surface p-4 font-mono text-xs leading-relaxed text-ink outline-none focus:border-primary"
            />

            {/* Canlı Doğrulama ve Mini Önizleme */}
            {liveJsonValidation.status === "error" && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
                {liveJsonValidation.error}
              </div>
            )}

            {liveJsonValidation.status === "valid" && (
              <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                <div className="flex items-center gap-2 text-xs font-black text-emerald-800">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Geçerli JSON · {liveJsonValidation.cards.length} kart kayda
                  hazır
                </div>

                <div className="grid gap-2.5 sm:grid-cols-3">
                  {liveJsonValidation.cards.slice(0, 3).map((card) => (
                    <div
                      key={card.id}
                      className="rounded-xl border border-cream-border bg-white p-3 text-xs shadow-sm"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="rounded bg-primary-light px-1.5 py-0.5 text-[10px] font-bold text-primary">
                          {SOURCE_SHORT_LABELS[card.sourceId]}
                        </span>
                        <span className="font-arabic text-xs font-bold text-surface-muted">
                          {card.letter} {card.root ? `· ${card.root}` : ""}
                        </span>
                      </div>
                      <p
                        dir="rtl"
                        className="font-arabic mt-1.5 text-right text-lg font-bold text-ink"
                      >
                        {card.word}
                      </p>
                      <p
                        dir="rtl"
                        className="font-arabic mt-1 line-clamp-2 text-right text-xs text-surface-muted"
                      >
                        {card.meaningAr}
                      </p>
                      <p className="mt-1.5 line-clamp-2 font-bold text-slate-800">
                        {card.meaningTr}
                      </p>
                    </div>
                  ))}
                </div>
                {liveJsonValidation.cards.length > 3 && (
                  <p className="text-[11px] font-semibold text-emerald-800">
                    + {liveJsonValidation.cards.length - 3} kart daha
                    yüklenecek...
                  </p>
                )}
              </div>
            )}

            {saveMessage && (
              <div
                className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
                  saveMessage.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-red-200 bg-red-50 text-red-700"
                }`}
              >
                {saveMessage.text}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                disabled={liveJsonValidation.status !== "valid" || isPending}
                onClick={handleSaveBatch}
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-primary-dark disabled:opacity-40"
              >
                <BookMarked className="h-4 w-4" aria-hidden="true" />
                {isPending
                  ? "Kaydediliyor..."
                  : `Supabase'e Kaydet ve Yayınla${
                      liveJsonValidation.status === "valid"
                        ? ` (${liveJsonValidation.cards.length} kart)`
                        : ""
                    }`}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ================================================================
          MEVCUT GARİP KARTLARI LİSTESİ
         ================================================================ */}
      <section className="rounded-2xl border border-cream-border bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-black text-primary">
              Kütüphanedeki Garip Kartları ({filteredListCards.length})
            </h2>
            <p className="text-xs text-surface-muted">
              Supabase üzerinden eklediğiniz kartları buradan izleyip
              silebilirsiniz.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: "all", label: "Tümü" },
                { id: "kelimatul-kuran", label: "Kelimâtü'l-Kur'ân" },
                { id: "mufredat", label: "el-Müfredât" },
                { id: "nihaye", label: "en-Nihâye" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setListSourceFilter(opt.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  listSourceFilter === opt.id
                    ? "bg-primary text-white"
                    : "bg-surface text-ink hover:bg-cream"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative mb-4">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={listQuery}
            onChange={(e) => setListQuery(e.target.value)}
            placeholder="Kelime, kök veya anlam içinde ara..."
            className="w-full rounded-xl border border-cream-border bg-surface py-2 pl-9 pr-3 text-sm text-ink outline-none focus:border-primary"
          />
        </div>

        <div className="divide-y divide-slate-100">
          {filteredListCards.slice(0, 60).map((card) => (
            <div
              key={card.id}
              className="flex flex-wrap items-start justify-between gap-3 py-3.5"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                      card.sourceId === "kelimatul-kuran"
                        ? "bg-sky-50 text-sky-800"
                        : card.sourceId === "mufredat"
                          ? "bg-emerald-50 text-emerald-800"
                          : "bg-amber-50 text-amber-800"
                    }`}
                  >
                    {SOURCE_SHORT_LABELS[card.sourceId]}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                    {card.source === "supabase" ? "Supabase" : "Başlangıç"}
                  </span>
                  {card.root && (
                    <span
                      dir="rtl"
                      className="font-arabic rounded-full bg-cream px-2 py-0.5 text-[11px] font-bold text-ink"
                    >
                      {card.root}
                    </span>
                  )}
                </div>
                <p
                  dir="rtl"
                  className="font-arabic text-right text-lg font-bold text-ink"
                >
                  {card.word}
                </p>
                <p
                  dir="rtl"
                  className="font-arabic text-right text-xs text-surface-muted"
                >
                  {card.meaningAr}
                </p>
                <p className="text-xs font-bold text-slate-800">
                  {card.meaningTr}
                </p>
              </div>

              {card.source === "supabase" && (
                <button
                  type="button"
                  disabled={deletingId === card.id || isPending}
                  onClick={() => handleDeleteCard(card.id)}
                  aria-label="Kartı sil"
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Sil
                </button>
              )}
            </div>
          ))}
          {filteredListCards.length === 0 && (
            <p className="py-8 text-center text-sm text-surface-muted">
              Aramanızla eşleşen kart bulunamadı.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
