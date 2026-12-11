"use client";

import { useEffect } from "react";
import Link from "next/link";
import {
  BookOpen,
  CheckCircle2,
  Clock,
  HelpCircle,
  Layers3,
  Play,
  X,
} from "lucide-react";
import type { MadrasaLevel } from "@/data/madrasas";
import {
  estimateBookReadingMinutes,
  type StudentReadingPaceProfile,
} from "@/lib/book-estimation";
import type {
  BookReadingProgressRecord,
  BookShelfSummary,
} from "@/lib/book-types";
import { useSitePreferences } from "@/components/settings/SitePreferencesProvider";

interface BookPreviewModalProps {
  book: BookShelfSummary;
  madrasa: MadrasaLevel;
  progress: BookReadingProgressRecord | null;
  studentPaceProfile?: StudentReadingPaceProfile | null;
  onClose: () => void;
}

export default function BookPreviewModal({
  book,
  madrasa,
  progress,
  studentPaceProfile = null,
  onClose,
}: BookPreviewModalProps) {
  const { language, direction } = useSitePreferences();
  const isAr = language === "ar";

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const progressPercent = progress?.progressPercent ?? 0;
  const completedIds = new Set(progress?.completedChapterIds ?? []);
  const hasStarted = progressPercent > 0 || completedIds.size > 0;
  const readerHref = `/kutuphane/${madrasa.slug}/${book.slug}`;
  const durationEstimate = estimateBookReadingMinutes({
    wordCount: book.wordCount,
    madrasaLevel: madrasa.level,
    quizCount: book.quizCount,
    studentProfile: studentPaceProfile,
  });
  const displayMinutes =
    book.wordCount > 0 ? durationEstimate.minutes : book.estimatedMinutes;

  return (
    <div
      dir={direction}
      onClick={onClose}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-[#0F2A4A]/60 px-4 py-6 backdrop-blur-[2px] ${
        isAr ? "font-arabic" : ""
      }`}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="book-preview-title"
        onClick={(event) => event.stopPropagation()}
        className="lobby-card relative flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border-2 border-[#DFCEAE] bg-[#FFFDF9] text-ink shadow-2xl"
      >
        {/* Üst Kapak Başlık Alanı */}
        <div
          className="relative px-5 pb-5 pt-5 text-white"
          style={{
            background: `linear-gradient(135deg, ${book.coverColor} 0%, #0F2A4A 100%)`,
          }}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? "إغلاق" : "Kapat"}
            className="absolute end-3.5 top-3.5 flex h-8 w-8 items-center justify-center rounded-full bg-black/25 text-white/90 transition-colors hover:bg-black/40"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="flex items-start gap-4 pe-8">
            {/* Mini Ciltli Kitap Kapağı */}
            <div
              className="relative flex h-28 w-20 shrink-0 flex-col justify-between overflow-hidden rounded-lg border border-white/25 p-2 shadow-lg"
              style={{ backgroundColor: book.coverColor }}
            >
              <span className="h-[2px] w-full rounded-full bg-[#F4CC76]/85" />
              <p
                dir="rtl"
                className="font-arabic line-clamp-3 text-center text-xs font-bold leading-snug text-white"
              >
                {book.titleAr}
              </p>
              <span className="h-[2px] w-full rounded-full bg-[#F4CC76]/85" />
            </div>

            <div className="min-w-0 flex-1">
              <span className="inline-flex items-center rounded-full border border-[#F4CC76]/60 bg-black/25 px-2.5 py-0.5 text-[11px] font-extrabold text-[#F7DB9C]">
                {isAr
                  ? `المستوى ${madrasa.level}/٧ · ${madrasa.shortNameAr}`
                  : `Seviye ${madrasa.level}/7 · ${madrasa.shortNameTr}`}
              </span>

              <h2
                id="book-preview-title"
                className="mt-2 text-lg font-black leading-snug text-white sm:text-xl"
              >
                {isAr ? book.titleAr : book.titleTr}
              </h2>

              <p
                dir={isAr ? "ltr" : "rtl"}
                className={`mt-0.5 text-sm font-semibold text-white/85 ${
                  isAr ? "" : "font-arabic"
                }`}
              >
                {isAr ? book.titleTr : book.titleAr}
              </p>

              {book.author && (
                <p className="mt-1 text-xs text-white/70">{book.author}</p>
              )}
            </div>
          </div>

          {/* Meta Bilgi Hapları */}
          <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] font-bold text-white/90">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1">
              <BookOpen className="h-3.5 w-3.5 text-[#F4CC76]" aria-hidden="true" />
              {isAr ? `${book.chapterCount} فصول` : `${book.chapterCount} Bölüm`}
            </span>
            <span
              title={
                isAr
                  ? durationEstimate.labelAr
                  : `${durationEstimate.labelTr} (${book.wordCount} kelime)`
              }
              className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1"
            >
              <Clock className="h-3.5 w-3.5 text-[#F4CC76]" aria-hidden="true" />
              {isAr ? `~${displayMinutes} د` : `~${displayMinutes} dk`}
              {durationEstimate.personalized && (
                <span className="text-[10px] font-semibold text-[#F7DB9C]">
                  · {isAr ? durationEstimate.labelAr : durationEstimate.labelTr}
                </span>
              )}
            </span>
            {book.quizCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1">
                <HelpCircle className="h-3.5 w-3.5 text-[#F4CC76]" aria-hidden="true" />
                {isAr ? `${book.quizCount} أسئلة` : `${book.quizCount} Soruluk Test`}
              </span>
            )}
            {book.flashcardCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1">
                <Layers3 className="h-3.5 w-3.5 text-[#F4CC76]" aria-hidden="true" />
                {isAr ? `${book.flashcardCount} بطاقة` : `${book.flashcardCount} Hızlı Kart`}
              </span>
            )}
          </div>
        </div>

        {/* Gövde: Özet + İlerleme + İçindekiler */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <p className="text-sm leading-relaxed text-surface-muted">
            {isAr && book.summaryAr ? book.summaryAr : book.summaryTr}
          </p>

          {/* İlerleme Çubuğu */}
          <div className="rounded-2xl border border-cream-border bg-surface p-3.5">
            <div className="flex items-center justify-between text-xs font-extrabold">
              <span className="text-ink">
                {isAr ? "تقدم القراءة" : "Okuma İlerlemesi"}
              </span>
              <span className="text-primary">%{progressPercent}</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-cream-border/70">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#2D70B5] to-[#E5A93C] transition-all duration-300"
                style={{ width: `${Math.max(progressPercent, hasStarted ? 4 : 0)}%` }}
              />
            </div>
          </div>

          {/* İçindekiler Listesi */}
          <div>
            <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-surface-muted">
              {isAr ? "فهرس الفصول" : "İçindekiler"}
            </h3>
            <ul className="space-y-1.5">
              {book.chapters.map((chapter, idx) => {
                const isDone = completedIds.has(chapter.id);
                return (
                  <li key={chapter.id}>
                    <Link
                      href={`${readerHref}?chapter=${idx}`}
                      onClick={onClose}
                      className="flex items-center justify-between gap-3 rounded-xl border border-cream-border bg-surface px-3.5 py-2.5 text-sm transition-colors hover:border-primary/60 hover:bg-primary-light/40"
                    >
                      <div className="min-w-0 flex-1">
                        <p
                          dir="rtl"
                          className="font-arabic truncate text-right text-base font-bold text-ink"
                        >
                          {chapter.titleAr}
                        </p>
                      </div>
                      {isDone ? (
                        <CheckCircle2
                          className="h-4 w-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                      ) : (
                        <span className="shrink-0 rounded-full bg-cream px-2 py-0.5 text-[11px] font-bold text-surface-muted">
                          {idx + 1}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {/* Alt Aksiyon Çubuğu */}
        <div className="flex items-center gap-2.5 border-t border-cream-border bg-surface/80 px-5 py-3.5">
          <Link
            href={readerHref}
            onClick={onClose}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-[#C88E26] bg-gradient-to-b from-[#F8DC95] via-[#EBB951] to-[#D99B2E] px-4 py-3 text-sm font-black text-[#0F2A4A] shadow-[0_4px_0_#9A6B1A] transition-all hover:brightness-105 active:translate-y-0.5"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            <span>
              {hasStarted
                ? isAr
                  ? "متابعة القراءة"
                  : "Okumaya Devam Et"
                : isAr
                  ? "ابدأ القراءة"
                  : "Okumaya Başla"}
            </span>
          </Link>

          <button
            type="button"
            onClick={onClose}
            className="rounded-2xl border border-cream-border bg-cream-light px-4 py-3 text-sm font-bold text-surface-muted transition-colors hover:text-ink"
          >
            {isAr ? "إغلاق" : "Kapat"}
          </button>
        </div>
      </div>
    </div>
  );
}
