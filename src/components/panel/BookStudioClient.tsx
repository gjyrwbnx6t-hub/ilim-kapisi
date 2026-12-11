"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  BookOpen,
  Code2,
  Copy,
  ExternalLink,
  FilePlus2,
  Pencil,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { MADRASA_LEVELS } from "@/data/madrasas";
import {
  slugifyBookSlug,
  type BookChapter,
  type BookDocument,
  type BookFlashcard,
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
  const [tab, setTab] = useState<"form" | "json">("form");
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
  const [estimatedMinutes, setEstimatedMinutes] = useState("8");
  const [published, setPublished] = useState(true);
  const [chapters, setChapters] = useState<BookChapter[]>([
    {
      id: "ch-1",
      titleAr: "الْفَصْلُ الْأَوَّلُ",
      titleTr: "1. Bölüm",
      paragraphs: [{ id: "ch1-p1", arabic: "", turkish: "" }],
    },
  ]);
  const [flashcards, setFlashcards] = useState<BookFlashcard[]>([]);
  const [quiz, setQuiz] = useState<BookQuizQuestion[]>([]);

  // JSON Sekmesi
  const [jsonInput, setJsonInput] = useState(SAMPLE_JSON_TEMPLATE);

  const loadBookIntoForm = (book: BookDocument) => {
    setMadrasaSlug(book.madrasaSlug);
    setTitleTr(book.titleTr);
    setTitleAr(book.titleAr);
    setSlug(book.slug);
    setAuthor(book.author ?? "");
    setSummaryTr(book.summaryTr);
    setCoverColor(book.coverColor);
    setEstimatedMinutes(String(book.estimatedMinutes));
    setPublished(book.published);
    setChapters(book.chapters);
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
    return JSON.stringify(
      {
        slug: cleanSlug,
        madrasaSlug,
        titleAr: titleAr.trim(),
        titleTr: titleTr.trim(),
        author: author.trim() || undefined,
        summaryTr: summaryTr.trim() || "Dereceli Arapça okuma metni.",
        coverColor,
        estimatedMinutes: Math.max(1, Number.parseInt(estimatedMinutes, 10) || 8),
        published,
        chapters,
        glossary: {},
        flashcards,
        quiz,
      },
      null,
      2,
    );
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

      {/* Sekme Seçici: Form ↔ Tek Tıkla JSON */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full bg-cream p-1">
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
            onClick={() => setTab("json")}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold transition-colors ${
              tab === "json"
                ? "bg-white text-ink shadow-sm"
                : "text-surface-muted hover:text-ink"
            }`}
          >
            <Code2 className="h-4 w-4" aria-hidden="true" />
            JSON Yapıştır / İçe Aktar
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

            <div className="flex flex-wrap items-end gap-4">
              <div className="w-28">
                <label className="block text-xs font-bold text-surface-muted">
                  Tahmini Süre (dk)
                </label>
                <input
                  type="number"
                  min={1}
                  max={600}
                  value={estimatedMinutes}
                  onChange={(e) => setEstimatedMinutes(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-cream-border bg-surface px-3 py-2.5 text-sm font-bold text-ink"
                />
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
            <label className="block text-xs font-bold text-surface-muted">
              Kısa Özet (Kitap Önizleme Modalında görünür)
            </label>
            <textarea
              rows={2}
              value={summaryTr}
              onChange={(e) => setSummaryTr(e.target.value)}
              placeholder="Bu kitapta neler yer alıyor?"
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
      ) : (
        /* ============================================================
           SEKME 2: TEK TIKLA JSON YAPIŞTIR / İÇE AKTAR
           ============================================================ */
        <div className="space-y-4 rounded-2xl border border-cream-border bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-black text-ink">
                Tek Tıkla JSON İçe Aktar
              </h2>
              <p className="text-xs text-surface-muted">
                Hazırlanan kitap JSON’unu (bölümler, çeviriler, sözlük, hızlı
                kartlar ve kavrama testi dahil) buraya yapıştırıp anında
                yayınlayabilirsin.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setJsonInput(SAMPLE_JSON_TEMPLATE)}
              className="rounded-xl border border-cream-border bg-surface px-3 py-1.5 text-xs font-bold text-ink hover:border-primary"
            >
              Örnek Şablonu Doldur
            </button>
          </div>

          <textarea
            rows={18}
            value={jsonInput}
            onChange={(e) => setJsonInput(e.target.value)}
            spellCheck={false}
            className="w-full rounded-xl border border-cream-border bg-surface p-3.5 font-mono text-xs leading-relaxed text-ink"
          />

          <div className="flex justify-end">
            <button
              type="button"
              disabled={isPending}
              onClick={() => handleSaveJson(jsonInput)}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-primary-dark disabled:opacity-60"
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
