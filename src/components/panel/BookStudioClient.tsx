"use client";

import { useMemo, useRef, useState, useTransition, type ChangeEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  ExternalLink,
  FilePlus2,
  FileText,
  Heading,
  Pencil,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { MADRASA_LEVELS } from "@/data/madrasas";
import {
  countBookArabicWords,
  estimateBookReadingMinutes,
  generateAutoBookSummary,
  resolveMadrasaLevelNumber,
} from "@/lib/book-estimation";
import {
  buildBookAiPrompt,
  DEFAULT_OCR_PARSE_OPTIONS,
  ocrBlocksToChapters,
  parseRawArabicBookText,
  type OcrParseOptions,
  type ParsedOcrBlock,
} from "@/lib/book-ocr-parser";
import {
  parseAndValidateBookPayload,
  slugifyBookSlug,
  type BookChapter,
  type BookDocument,
  type BookFlashcard,
  type BookGlossaryEntry,
  type BookQuizQuestion,
} from "@/lib/book-types";
import {
  deleteStudioBookAction,
  saveStudioBookAction,
} from "@/app/panel/kitaplar/actions";

interface BookStudioClientProps {
  dbBooks: BookDocument[];
  codeBooks: BookDocument[];
  schemaMissing: boolean;
}

const COVER_SWATCHES = [
  "#178A9C",
  "#1D4E89",
  "#8C3B2B",
  "#1A7A4C",
  "#6B4226",
  "#9A6B1A",
  "#4B5D73",
] as const;

const SAMPLE_JSON_TEMPLATE = JSON.stringify(
  {
    slug: "ornek-risale",
    madrasaSlug: "sahn-i-seman",
    titleAr: "رِسَالَةُ الْأَدَبِ",
    titleTr: "Edep Risalesi",
    author: "Örnek Yazar",
    summaryTr: "Başlangıç seviyesi için kısa Arapça okuma metni.",
    coverColor: "#1D4E89",
    estimatedMinutes: 5,
    published: true,
    chapters: [
      {
        id: "ch-1",
        titleAr: "الْفَصْلُ الْأَوَّلُ",
        titleTr: "1. Bölüm",
        paragraphs: [
          {
            id: "ch1-p1",
            arabic: "الْعِلْمُ نُورٌ وَالْأَدَبُ تَاجُ طَالِبِ الْعِلْمِ.",
            turkish: "İlim bir nur, edep ise ilim talebesinin tacıdır.",
          },
        ],
      },
    ],
    glossary: {
      "تَاجُ": { arabic: "تَاج", tr: "taç", root: "ت-و-ج", pos: "İsim" },
    },
    flashcards: [
      { id: "fc-1", arabic: "الْأَدَب", turkish: "edep, güzel ahlak", root: "أ-د-ب" },
    ],
    quiz: [
      {
        id: "q-1",
        questionAr: "مَا هُوَ تَاجُ طَالِبِ الْعِلْمِ حَسَبَ النَّصِّ؟",
        questionTr: "Metne göre ilim talebesinin tacı nedir?",
        options: ["الْأَدَبُ", "السُّرْعَةُ", "الثَّرْوَةُ", "الشُّهْرَةُ"],
        correctIndex: 0,
        explanationTr: "Metinde «الْأَدَبُ تَاجُ طَالِبِ الْعِلْمِ» geçmektedir.",
      },
    ],
  },
  null,
  2,
);

function bookToCleanJson(book: BookDocument): string {
  return JSON.stringify(
    {
      slug: book.slug,
      madrasaSlug: book.madrasaSlug,
      titleAr: book.titleAr,
      titleTr: book.titleTr,
      author: book.author ?? "",
      summaryTr: book.summaryTr,
      summaryAr: book.summaryAr ?? "",
      coverColor: book.coverColor,
      estimatedMinutes: book.estimatedMinutes,
      published: book.published,
      chapters: book.chapters,
      glossary: book.glossary,
      flashcards: book.flashcards,
      quiz: book.quiz,
    },
    null,
    2,
  );
}

export default function BookStudioClient({
  dbBooks,
  codeBooks,
  schemaMissing,
}: BookStudioClientProps) {
  const [tab, setTab] = useState<"form" | "ocr" | "json">("form");
  const [statusMessage, setStatusMessage] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  // Form alanları
  const [madrasaSlug, setMadrasaSlug] = useState<string>(MADRASA_LEVELS[0].slug);
  const [titleTr, setTitleTr] = useState("");
  const [titleAr, setTitleAr] = useState("");
  const [slug, setSlug] = useState("");
  const [author, setAuthor] = useState("");
  const [summaryTr, setSummaryTr] = useState("");
  const [coverColor, setCoverColor] = useState<string>(COVER_SWATCHES[0]);
  const [published, setPublished] = useState(true);
  const [chapters, setChapters] = useState<BookChapter[]>([
    {
      id: "ch-1",
      titleAr: "الْفَصْلُ الْأَوَّلُ",
      titleTr: "1. Bölüm",
      paragraphs: [{ id: "ch1-p1", arabic: "", turkish: "" }],
    },
  ]);
  const [glossary, setGlossary] = useState<Record<string, BookGlossaryEntry>>({});
  const [flashcards, setFlashcards] = useState<BookFlashcard[]>([]);
  const [quiz, setQuiz] = useState<BookQuizQuestion[]>([]);

  // OCR / Ham Metin Ayrıştırıcı Sekmesi
  const [ocrText, setOcrText] = useState("");
  const [ocrOptions, setOcrOptions] = useState<OcrParseOptions>(
    DEFAULT_OCR_PARSE_OPTIONS,
  );
  const [ocrBlocks, setOcrBlocks] = useState<ParsedOcrBlock[]>([]);
  const ocrFileInputRef = useRef<HTMLInputElement | null>(null);

  // JSON & AI Şablonu Sekmesi
  const [jsonInput, setJsonInput] = useState(SAMPLE_JSON_TEMPLATE);
  const [promptMadrasaSlug, setPromptMadrasaSlug] = useState<string>(
    MADRASA_LEVELS[0].slug,
  );
  const [promptCopied, setPromptCopied] = useState(false);
  const jsonFileInputRef = useRef<HTMLInputElement | null>(null);

  const liveJsonPreview = useMemo(() => {
    const trimmed = jsonInput.trim();
    if (!trimmed) {
      return { book: null, error: "JSON alanı boş." };
    }
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      return parseAndValidateBookPayload(parsed);
    } catch {
      return {
        book: null,
        error: "Geçerli JSON sözdizimi değil (tırnak veya virgül eksik olabilir).",
      };
    }
  }, [jsonInput]);

  const activePromptMadrasa =
    MADRASA_LEVELS.find((m) => m.slug === promptMadrasaSlug) ?? MADRASA_LEVELS[0];

  const formWordCount = useMemo(() => countBookArabicWords(chapters), [chapters]);
  const autoDuration = useMemo(
    () =>
      estimateBookReadingMinutes({
        wordCount: formWordCount,
        madrasaLevel: resolveMadrasaLevelNumber(madrasaSlug),
        quizCount: quiz.length,
      }),
    [formWordCount, madrasaSlug, quiz.length],
  );

  const loadBookIntoForm = (book: BookDocument) => {
    setMadrasaSlug(book.madrasaSlug);
    setTitleTr(book.titleTr);
    setTitleAr(book.titleAr);
    setSlug(book.slug);
    setAuthor(book.author ?? "");
    setSummaryTr(book.summaryTr);
    setCoverColor(book.coverColor);
    setPublished(book.published);
    setChapters(book.chapters);
    setGlossary(book.glossary ?? {});
    setFlashcards(book.flashcards);
    setQuiz(book.quiz);
    setJsonInput(bookToCleanJson(book));
    setTab("form");
    setStatusMessage({
      type: "ok",
      text: `“${book.titleTr}” düzenleme formuna yüklendi.`,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const buildJsonFromForm = () => {
    const cleanSlug = slug.trim() || slugifyBookSlug(titleTr);
    const resolvedSummary =
      summaryTr.trim() ||
      generateAutoBookSummary({
        titleTr,
        madrasaSlug,
        chapters,
        quizCount: quiz.length,
        flashcardCount: flashcards.length,
      });
    return JSON.stringify(
      {
        slug: cleanSlug,
        madrasaSlug,
        titleAr: titleAr.trim(),
        titleTr: titleTr.trim(),
        author: author.trim() || undefined,
        summaryTr: resolvedSummary,
        coverColor,
        estimatedMinutes: autoDuration.baseMinutes,
        published,
        chapters,
        glossary,
        flashcards,
        quiz,
      },
      null,
      2,
    );
  };

  const runOcrParse = (sourceText = ocrText, opts = ocrOptions) => {
    const parsed = parseRawArabicBookText(sourceText, opts);
    setOcrBlocks(parsed);
    if (parsed.length === 0) {
      setStatusMessage({
        type: "error",
        text: "Ayrıştırılacak metin bulunamadı.",
      });
    } else {
      const headingCount = parsed.filter((b) => b.kind === "heading").length;
      const paraCount = parsed.filter((b) => b.kind === "paragraph").length;
      setStatusMessage({
        type: "ok",
        text: `${headingCount} bölüm başlığı ve ${paraCount} paragraf algılandı. Önizlemede kontrol edip forma aktarabilirsiniz.`,
      });
    }
  };

  const handleOcrFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      setOcrText(text);
      runOcrParse(text, ocrOptions);
    } catch {
      setStatusMessage({
        type: "error",
        text: "Metin dosyası okunamadı.",
      });
    }
  };

  const applyOcrBlocksToForm = () => {
    const parsedChapters = ocrBlocksToChapters(ocrBlocks);
    if (parsedChapters.length === 0) {
      setStatusMessage({
        type: "error",
        text: "En az 1 paragraf içeren bölüm bulunamadı.",
      });
      return;
    }
    setChapters(parsedChapters);
    if (!summaryTr.trim()) {
      setSummaryTr(
        generateAutoBookSummary({
          titleTr,
          madrasaSlug,
          chapters: parsedChapters,
          quizCount: quiz.length,
          flashcardCount: flashcards.length,
        }),
      );
    }
    setTab("form");
    setStatusMessage({
      type: "ok",
      text: `${parsedChapters.length} bölüm forma aktarıldı; tahmini süre ve özet otomatik hesaplandı.`,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleJsonFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      setJsonInput(text);
      setStatusMessage({
        type: "ok",
        text: `“${file.name}” yüklendi. Doğrulama sonucunu kontrol edip kaydedebilirsiniz.`,
      });
    } catch {
      setStatusMessage({
        type: "error",
        text: "JSON dosyası okunamadı.",
      });
    }
  };

  const copyAiPrompt = async () => {
    const prompt = buildBookAiPrompt({
      madrasaSlug: activePromptMadrasa.slug,
      madrasaNameTr: activePromptMadrasa.nameTr,
      level: activePromptMadrasa.level,
    });
    try {
      await navigator.clipboard.writeText(prompt);
      setPromptCopied(true);
      setStatusMessage({
        type: "ok",
        text: `Seviye ${activePromptMadrasa.level} (${activePromptMadrasa.shortNameTr}) için hazır AI şablonu kopyalandı. Gemini veya Claude sohbetine yapıştırıp sonuna kitap metnini ekleyin.`,
      });
      window.setTimeout(() => setPromptCopied(false), 2500);
    } catch {
      setStatusMessage({
        type: "error",
        text: "Pano erişimi reddedildi.",
      });
    }
  };

  const handleSaveJsonWithPublishOverride = (publishFlag?: boolean) => {
    if (typeof publishFlag !== "boolean") {
      handleSaveJson(jsonInput);
      return;
    }
    try {
      const obj = JSON.parse(jsonInput) as Record<string, unknown>;
      obj.published = publishFlag;
      const nextJson = JSON.stringify(obj, null, 2);
      setJsonInput(nextJson);
      handleSaveJson(nextJson);
    } catch {
      handleSaveJson(jsonInput);
    }
  };

  const handleSaveJson = (rawJson: string) => {
    setStatusMessage(null);
    startTransition(async () => {
      const res = await saveStudioBookAction(rawJson);
      if (!res.ok) {
        setStatusMessage({
          type: "error",
          text: res.error ?? "Kitap kaydedilemedi.",
        });
        return;
      }
      setStatusMessage({
        type: "ok",
        text: `Kitap başarıyla yayınlandı (/kutuphane/${res.madrasaSlug}/${res.slug}).`,
      });
    });
  };

  const handleDelete = (book: BookDocument) => {
    setStatusMessage(null);
    startTransition(async () => {
      const res = await deleteStudioBookAction(book.id, book.madrasaSlug);
      if (!res.ok) {
        setStatusMessage({
          type: "error",
          text: res.error ?? "Kitap silinemedi.",
        });
        return;
      }
      setStatusMessage({
        type: "ok",
        text: `“${book.titleTr}” silindi.`,
      });
    });
  };

  const copyJson = async (book: BookDocument) => {
    try {
      await navigator.clipboard.writeText(bookToCleanJson(book));
      setStatusMessage({
        type: "ok",
        text: `“${book.titleTr}” JSON olarak panoya kopyalandı.`,
      });
    } catch {
      setJsonInput(bookToCleanJson(book));
      setTab("json");
    }
  };

  return (
    <div className="space-y-8">
      {schemaMissing && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
          Kitap Stüdyosu’ndan yeni kitap kaydedebilmek için Supabase SQL
          Editor’da <code>library_books</code> tablosunu oluşturmanız gerekir.
        </div>
      )}

      {/* Sekme Seçici: Form ↔ OCR/Metin Ayrıştır ↔ JSON / AI Şablonu */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-2xl bg-cream p-1 sm:rounded-full">
          <button
            type="button"
            onClick={() => setTab("form")}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold transition-colors ${
              tab === "form"
                ? "bg-white text-ink shadow-sm"
                : "text-surface-muted hover:text-ink"
            }`}
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            Form ile Ekle
          </button>
          <button
            type="button"
            onClick={() => setTab("ocr")}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold transition-colors ${
              tab === "ocr"
                ? "bg-white text-ink shadow-sm"
                : "text-surface-muted hover:text-ink"
            }`}
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            OCR / Metin Ayrıştır
          </button>
          <button
            type="button"
            onClick={() => setTab("json")}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold transition-colors ${
              tab === "json"
                ? "bg-white text-ink shadow-sm"
                : "text-surface-muted hover:text-ink"
            }`}
          >
            <Code2 className="h-4 w-4" aria-hidden="true" />
            JSON Yükle / AI Şablonu
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
            statusMessage.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      {/* ============================================================
          SEKME 1: FORM İLE KİTAP OLUŞTURMA / DÜZENLEME
         ============================================================ */}
      {tab === "form" ? (
        <div className="space-y-6 rounded-2xl border border-cream-border bg-white p-6 shadow-sm">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-surface-muted">
                Medrese (Okuma Seviyesi 1–7)
              </label>
              <select
                value={madrasaSlug}
                onChange={(e) => setMadrasaSlug(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-cream-border bg-surface px-3 py-2.5 text-sm font-bold text-ink"
              >
                {MADRASA_LEVELS.map((m) => (
                  <option key={m.slug} value={m.slug}>
                    Seviye {m.level} — {m.nameTr}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-surface-muted">
                Kitap Slug (URL adresi)
              </label>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="ornek-kitap-adi"
                className="mt-1.5 w-full rounded-xl border border-cream-border bg-surface px-3 py-2.5 text-sm text-ink"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-surface-muted">
                Türkçe Başlık *
              </label>
              <input
                type="text"
                value={titleTr}
                onChange={(e) => {
                  setTitleTr(e.target.value);
                  if (!slug) setSlug(slugifyBookSlug(e.target.value));
                }}
                placeholder="Örn: Edep Risalesi"
                className="mt-1.5 w-full rounded-xl border border-cream-border bg-surface px-3 py-2.5 text-sm font-semibold text-ink"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-surface-muted">
                Arapça Başlık *
              </label>
              <input
                type="text"
                dir="rtl"
                value={titleAr}
                onChange={(e) => setTitleAr(e.target.value)}
                placeholder="رِسَالَةُ الْأَدَبِ"
                className="font-arabic mt-1.5 w-full rounded-xl border border-cream-border bg-surface px-3 py-2.5 text-base font-bold text-ink"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-surface-muted">
                Yazar / Kaynak
              </label>
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="İsteğe bağlı"
                className="mt-1.5 w-full rounded-xl border border-cream-border bg-surface px-3 py-2.5 text-sm text-ink"
              />
            </div>

            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="min-w-[180px] flex-1">
                <span className="block text-xs font-bold text-surface-muted">
                  Tahmini Okuma Süresi (Otomatik)
                </span>
                <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-cream-border bg-surface px-3 py-2 text-xs text-ink">
                  <Clock className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <span className="font-black">
                    ~{autoDuration.baseMinutes} dk
                  </span>
                  <span className="text-[11px] text-surface-muted">
                    ({formWordCount} kelime · öğrenci hızına göre uyarlanır)
                  </span>
                </div>
              </div>

              <div>
                <span className="block text-xs font-bold text-surface-muted">
                  Cilt Rengi
                </span>
                <div className="mt-2 flex items-center gap-1.5">
                  {COVER_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setCoverColor(hex)}
                      className={`h-7 w-7 rounded-full border-2 transition-transform ${
                        coverColor === hex
                          ? "scale-110 border-gold ring-2 ring-primary/30"
                          : "border-transparent"
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={`Renk ${hex}`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="block text-xs font-bold text-surface-muted">
                Kısa Özet (Boş bırakılırsa metinden otomatik üretilir, dilerseniz kendiniz yazabilirsiniz)
              </label>
              <button
                type="button"
                onClick={() =>
                  setSummaryTr(
                    generateAutoBookSummary({
                      titleTr,
                      madrasaSlug,
                      chapters,
                      quizCount: quiz.length,
                      flashcardCount: flashcards.length,
                    }),
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-cream-border bg-surface px-2.5 py-1 text-[11px] font-bold text-primary transition-colors hover:border-primary hover:bg-primary-light/50"
              >
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Otomatik Özet Oluştur
              </button>
            </div>
            <textarea
              rows={2}
              value={summaryTr}
              onChange={(e) => setSummaryTr(e.target.value)}
              placeholder="İsterseniz kendiniz yazın ya da yukarıdan otomatik oluşturun..."
              className="mt-1.5 w-full rounded-xl border border-cream-border bg-surface px-3 py-2.5 text-sm text-ink"
            />
          </div>

          {/* Bölümler ve Paragraflar */}
          <div className="space-y-4 border-t border-cream-border pt-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-ink">
                Bölümler ve Paragraflar ({chapters.length})
              </h2>
              <button
                type="button"
                onClick={() =>
                  setChapters((prev) => [
                    ...prev,
                    {
                      id: `ch-${prev.length + 1}`,
                      titleAr: `الْفَصْلُ ${prev.length + 1}`,
                      titleTr: `${prev.length + 1}. Bölüm`,
                      paragraphs: [
                        {
                          id: `ch${prev.length + 1}-p1`,
                          arabic: "",
                          turkish: "",
                        },
                      ],
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-xl bg-primary-light px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary hover:text-white"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Bölüm Ekle
              </button>
            </div>

            {chapters.map((ch, cIdx) => (
              <div
                key={ch.id}
                className="space-y-3 rounded-2xl border border-cream-border bg-surface p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black text-primary">
                    Bölüm {cIdx + 1}
                  </span>
                  {chapters.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setChapters((prev) =>
                          prev.filter((_, idx) => idx !== cIdx),
                        )
                      }
                      className="text-xs font-bold text-red-500 hover:underline"
                    >
                      Bölümü Sil
                    </button>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    value={ch.titleTr}
                    onChange={(e) =>
                      setChapters((prev) =>
                        prev.map((item, idx) =>
                          idx === cIdx
                            ? { ...item, titleTr: e.target.value }
                            : item,
                        ),
                      )
                    }
                    placeholder="Bölüm başlığı (TR)"
                    className="rounded-xl border border-cream-border bg-white px-3 py-2 text-sm font-semibold text-ink"
                  />
                  <input
                    type="text"
                    dir="rtl"
                    value={ch.titleAr}
                    onChange={(e) =>
                      setChapters((prev) =>
                        prev.map((item, idx) =>
                          idx === cIdx
                            ? { ...item, titleAr: e.target.value }
                            : item,
                        ),
                      )
                    }
                    placeholder="عنوان الفصل"
                    className="font-arabic rounded-xl border border-cream-border bg-white px-3 py-2 text-base font-bold text-ink"
                  />
                </div>

                {ch.paragraphs.map((para, pIdx) => (
                  <div
                    key={para.id}
                    className="space-y-2 rounded-xl border border-cream-border bg-white p-3"
                  >
                    <div className="flex items-center justify-between text-[11px] font-bold text-surface-muted">
                      <span>Paragraf {pIdx + 1}</span>
                      {ch.paragraphs.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setChapters((prev) =>
                              prev.map((item, idx) =>
                                idx === cIdx
                                  ? {
                                      ...item,
                                      paragraphs: item.paragraphs.filter(
                                        (_, i) => i !== pIdx,
                                      ),
                                    }
                                  : item,
                              ),
                            )
                          }
                          className="text-red-500 hover:underline"
                        >
                          Sil
                        </button>
                      )}
                    </div>
                    <textarea
                      dir="rtl"
                      rows={3}
                      value={para.arabic}
                      onChange={(e) =>
                        setChapters((prev) =>
                          prev.map((item, idx) =>
                            idx === cIdx
                              ? {
                                  ...item,
                                  paragraphs: item.paragraphs.map((p, i) =>
                                    i === pIdx
                                      ? { ...p, arabic: e.target.value }
                                      : p,
                                  ),
                                }
                              : item,
                          ),
                        )
                      }
                      placeholder="Harekeli Arapça paragraf metni..."
                      className="font-arabic w-full rounded-lg border border-cream-border bg-surface px-3 py-2 text-base leading-relaxed text-ink"
                    />
                    <textarea
                      rows={2}
                      value={para.turkish ?? ""}
                      onChange={(e) =>
                        setChapters((prev) =>
                          prev.map((item, idx) =>
                            idx === cIdx
                              ? {
                                  ...item,
                                  paragraphs: item.paragraphs.map((p, i) =>
                                    i === pIdx
                                      ? { ...p, turkish: e.target.value }
                                      : p,
                                  ),
                                }
                              : item,
                          ),
                        )
                      }
                      placeholder="Türkçe çevirisi (isteğe bağlı, okuma ekranında açılır-kapanır görünür)"
                      className="w-full rounded-lg border border-cream-border bg-surface px-3 py-2 text-xs text-ink"
                    />
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() =>
                    setChapters((prev) =>
                      prev.map((item, idx) =>
                        idx === cIdx
                          ? {
                              ...item,
                              paragraphs: [
                                ...item.paragraphs,
                                {
                                  id: `ch${cIdx + 1}-p${item.paragraphs.length + 1}`,
                                  arabic: "",
                                  turkish: "",
                                },
                              ],
                            }
                          : item,
                      ),
                    )
                  }
                  className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Paragraf Ekle
                </button>
              </div>
            ))}
          </div>

          {/* Alt Aksiyonlar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-cream-border pt-4">
            <label className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
              <input
                type="checkbox"
                checked={published}
                onChange={(e) => setPublished(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-primary"
              />
              Kütüphane rafında yayınla
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setJsonInput(buildJsonFromForm());
                  setTab("json");
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-cream-border bg-surface px-4 py-2.5 text-xs font-bold text-ink hover:border-primary"
              >
                <Code2 className="h-4 w-4" aria-hidden="true" />
                JSON Olarak İncele
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleSaveJson(buildJsonFromForm())}
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-primary-dark disabled:opacity-60"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                {isPending ? "Kaydediliyor..." : "Kaydet ve Yayınla"}
              </button>
            </div>
          </div>
        </div>
      ) : tab === "ocr" ? (
        /* ============================================================
           SEKME 2: HAM METİN / OCR OTOMATİK BÖLÜM AYRIŞTIRICI
           ============================================================ */
        <div className="space-y-5 rounded-2xl border border-cream-border bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-ink">
                Ham Metin / OCR Bölüm Ayrıştırıcı
              </h2>
              <p className="mt-0.5 text-xs text-surface-muted">
                Arapça OCR veya <code>.txt</code>/<code>.md</code> metnini
                yükleyin; sayfa numaraları temizlenir,{" "}
                <span className="font-arabic">الفصل / الباب / الدرس</span> ve
                başlık satırları otomatik bölüm olarak ayrılır.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                ref={ocrFileInputRef}
                type="file"
                accept=".txt,.md,text/plain,text/markdown"
                onChange={(e) => void handleOcrFileChange(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => ocrFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-cream-border bg-surface px-3.5 py-2 text-xs font-bold text-ink transition-colors hover:border-primary"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                .txt / .md Dosya Seç
              </button>
            </div>
          </div>

          <textarea
            dir="rtl"
            rows={10}
            value={ocrText}
            onChange={(e) => setOcrText(e.target.value)}
            placeholder={`Örnek:\nالْفَصْلُ الْأَوَّلُ: طَلَبُ الْعِلْمِ\nالْعِلْمُ نُورٌ يُضِيءُ الطَّرِيقَ...\n\nالْفَصْلُ الثَّانِي: أَدَبُ الطَّالِبِ\nمِنْ أَدَبِ الطَّالِبِ الصَّبْرُ وَالِاحْتِرَامُ...`}
            className="font-arabic w-full rounded-xl border border-cream-border bg-surface p-3.5 text-base leading-relaxed text-ink outline-none focus:border-primary"
          />

          {/* Ayrıştırma Seçenekleri */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cream-border bg-surface/70 px-4 py-3">
            <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-ink">
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={ocrOptions.stripPageNumbers}
                  onChange={(e) =>
                    setOcrOptions((prev) => ({
                      ...prev,
                      stripPageNumbers: e.target.checked,
                    }))
                  }
                  className="h-3.5 w-3.5 rounded text-primary"
                />
                Sayfa numaralarını temizle
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={ocrOptions.detectShortHeadings}
                  onChange={(e) =>
                    setOcrOptions((prev) => ({
                      ...prev,
                      detectShortHeadings: e.target.checked,
                    }))
                  }
                  className="h-3.5 w-3.5 rounded text-primary"
                />
                Boş satır arası kısa başlıkları algıla
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={ocrOptions.joinWrappedLines}
                  onChange={(e) =>
                    setOcrOptions((prev) => ({
                      ...prev,
                      joinWrappedLines: e.target.checked,
                    }))
                  }
                  className="h-3.5 w-3.5 rounded text-primary"
                />
                Satır sonu kırılmalarını birleştir
              </label>
            </div>

            <button
              type="button"
              onClick={() => runOcrParse()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-primary-dark"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              Bölümleri Otomatik Ayrıştır
            </button>
          </div>

          {/* Canlı Önizleme + 1 Tıkla Başlık/Paragraf Düzeltme */}
          {ocrBlocks.length > 0 && (
            <div className="space-y-3 border-t border-cream-border pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black text-ink">
                    Önizleme ve Hızlı Düzeltme
                  </h3>
                  <p className="text-xs text-surface-muted">
                    Yanlış algılanan satırı tek tıkla{" "}
                    <strong>Başlık ↔ Paragraf</strong> yapabilir veya
                    silebilirsiniz.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={applyOcrBlocksToForm}
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#C88E26] bg-gradient-to-b from-[#F8DC95] via-[#EBB951] to-[#D99B2E] px-4 py-2 text-xs font-black text-[#0F2A4A] shadow-[0_3px_0_#9A6B1A] hover:brightness-105"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  Bölümleri Forma Aktar (
                  {ocrBlocksToChapters(ocrBlocks).length} Bölüm)
                </button>
              </div>

              <ul className="max-h-[420px] space-y-2 overflow-y-auto pe-1">
                {ocrBlocks.map((block) => (
                  <li
                    key={block.id}
                    className={`flex items-start justify-between gap-3 rounded-xl border p-3 ${
                      block.kind === "heading"
                        ? "border-primary/40 bg-primary-light/40"
                        : "border-cream-border bg-surface/60"
                    }`}
                  >
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setOcrBlocks((prev) =>
                            prev.map((item) =>
                              item.id === block.id
                                ? {
                                    ...item,
                                    kind:
                                      item.kind === "heading"
                                        ? "paragraph"
                                        : "heading",
                                  }
                                : item,
                            ),
                          )
                        }
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition-colors ${
                          block.kind === "heading"
                            ? "bg-primary text-white hover:bg-primary-dark"
                            : "border border-cream-border bg-white text-surface-muted hover:border-primary hover:text-primary"
                        }`}
                      >
                        <Heading className="h-3 w-3" aria-hidden="true" />
                        {block.kind === "heading" ? "Başlık" : "Paragraf"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setOcrBlocks((prev) =>
                            prev.filter((item) => item.id !== block.id),
                          )
                        }
                        aria-label="Satırı sil"
                        className="rounded-lg p-1 text-surface-muted hover:bg-red-50 hover:text-red-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    <p
                      dir="rtl"
                      className={`font-arabic flex-1 text-right leading-relaxed text-ink ${
                        block.kind === "heading"
                          ? "text-base font-bold text-primary"
                          : "text-sm"
                      }`}
                    >
                      {block.text}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        /* ============================================================
           SEKME 3: JSON YÜKLE / YAPIŞTIR + HAZIR AI ŞABLONU
           ============================================================ */
        <div className="space-y-5 rounded-2xl border border-cream-border bg-white p-6 shadow-sm">
          {/* Hazır AI Prompt Şablonu Kutusu */}
          <div className="rounded-2xl border border-[#DFCEAE] bg-[#FAF6EE] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-primary">
                  <Sparkles className="h-3.5 w-3.5 text-[#C88E26]" aria-hidden="true" />
                  Tek Tıkla Hazır AI Şablonu (Çeviri + Sözlük + Arapça Test)
                </p>
                <p className="mt-1 text-xs leading-relaxed text-surface-muted">
                  Seviyeyi seçip şablonu kopyalayın, Gemini/Claude sohbetine
                  yapıştırıp sonuna kitap metninizi ekleyin. Çıkan JSON’ı aşağıya
                  yükleyin veya yapıştırın.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={promptMadrasaSlug}
                  onChange={(e) => setPromptMadrasaSlug(e.target.value)}
                  aria-label="Şablon için medrese seviyesi"
                  className="rounded-xl border border-cream-border bg-white px-3 py-2 text-xs font-bold text-ink"
                >
                  {MADRASA_LEVELS.map((m) => (
                    <option key={m.slug} value={m.slug}>
                      Sv.{m.level} — {m.shortNameTr}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void copyAiPrompt()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-primary-dark"
                >
                  {promptCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Kopyalandı
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      AI Şablonunu Kopyala
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black text-ink">
                JSON Dosyası Yükle veya Yapıştır
              </h2>
              <p className="text-xs text-surface-muted">
                Hazırlanan kitap JSON’unu doğrudan dosya olarak seçebilir veya
                aşağıya yapıştırabilirsiniz.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={jsonFileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleJsonFileChange(e)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => jsonFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-cream-border bg-surface px-3 py-1.5 text-xs font-bold text-ink hover:border-primary"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                .json Dosya Seç
              </button>
              <button
                type="button"
                onClick={() => setJsonInput(SAMPLE_JSON_TEMPLATE)}
                className="rounded-xl border border-cream-border bg-surface px-3 py-1.5 text-xs font-bold text-ink hover:border-primary"
              >
                Örnek Şablonu Doldur
              </button>
            </div>
          </div>

          {/* Anlık JSON Doğrulama Özeti */}
          {liveJsonPreview.book ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
                Geçerli JSON:{" "}
                <strong>{liveJsonPreview.book.titleTr}</strong> ·{" "}
                {liveJsonPreview.book.chapters.length} bölüm ·{" "}
                {liveJsonPreview.book.chapters.reduce(
                  (sum, c) => sum + c.paragraphs.length,
                  0,
                )}{" "}
                paragraf ·{" "}
                {Object.keys(liveJsonPreview.book.glossary).length} sözlük ·{" "}
                {liveJsonPreview.book.flashcards.length} kart ·{" "}
                {liveJsonPreview.book.quiz.length} soru
              </span>
              <button
                type="button"
                onClick={() => loadBookIntoForm(liveJsonPreview.book!)}
                className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-800 shadow-sm hover:bg-emerald-100"
              >
                Formda Düzenle
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{liveJsonPreview.error}</span>
            </div>
          )}

          <textarea
            rows={16}
            value={jsonInput}
            onChange={(e) => setJsonInput(e.target.value)}
            spellCheck={false}
            className="w-full rounded-xl border border-cream-border bg-surface p-3.5 font-mono text-xs leading-relaxed text-ink"
          />

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={isPending || !liveJsonPreview.book}
              onClick={() => handleSaveJsonWithPublishOverride(false)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cream-border bg-surface px-4 py-2.5 text-xs font-bold text-ink transition-colors hover:border-primary disabled:opacity-50"
            >
              Taslak Olarak Kaydet
            </button>
            <button
              type="button"
              disabled={isPending || !liveJsonPreview.book}
              onClick={() => handleSaveJsonWithPublishOverride(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-primary-dark disabled:opacity-50"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              {isPending ? "Yayınlanıyor..." : "JSON’dan Kaydet ve Yayınla"}
            </button>
          </div>
        </div>
      )}

      {/* ============================================================
          MEVCUT KİTAPLAR (SUPABASE + KOD TABANLI)
         ============================================================ */}
      <section className="rounded-2xl border border-cream-border bg-white p-6 shadow-sm">
        <h2 className="flex items-center gap-2 text-lg font-black text-ink">
          <BookOpen className="h-5 w-5 text-primary" aria-hidden="true" />
          Kütüphanelerdeki Kitaplar ({dbBooks.length + codeBooks.length})
        </h2>

        {dbBooks.length === 0 && codeBooks.length === 0 ? (
          <p className="mt-3 text-sm text-surface-muted">
            Henüz kayıtlı kitap yok.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-cream-border">
            {[...dbBooks, ...codeBooks].map((book) => {
              const madrasa = MADRASA_LEVELS.find(
                (m) => m.slug === book.madrasaSlug,
              );
              return (
                <li
                  key={`${book.source}-${book.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: book.coverColor }}
                      />
                      <p className="font-bold text-ink">{book.titleTr}</p>
                      <span className="rounded-full bg-primary-light px-2 py-0.5 text-[11px] font-bold text-primary">
                        {madrasa
                          ? `Sv.${madrasa.level} · ${madrasa.shortNameTr}`
                          : book.madrasaSlug}
                      </span>
                      <span className="rounded-full bg-cream px-2 py-0.5 text-[10px] font-bold text-surface-muted">
                        {book.source === "supabase" ? "Panel (DB)" : "Yerleşik JSON"}
                      </span>
                    </div>
                    <p dir="rtl" className="font-arabic mt-0.5 text-sm text-surface-muted">
                      {book.titleAr}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      href={`/kutuphane/${book.madrasaSlug}/${book.slug}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-cream-border bg-surface px-2.5 py-1.5 text-xs font-bold text-ink hover:border-primary"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      Aç
                    </Link>
                    <button
                      type="button"
                      onClick={() => loadBookIntoForm(book)}
                      className="inline-flex items-center gap-1 rounded-lg border border-cream-border bg-surface px-2.5 py-1.5 text-xs font-bold text-ink hover:border-primary"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      Düzenle
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyJson(book)}
                      className="inline-flex items-center gap-1 rounded-lg border border-cream-border bg-surface px-2.5 py-1.5 text-xs font-bold text-ink hover:border-primary"
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      JSON
                    </button>
                    {book.source === "supabase" && (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleDelete(book)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-600 hover:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Sil
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
