"use client";

import { useEffect, useState } from "react";
import { BookOpen, CheckCircle2, Sparkles } from "lucide-react";
import type { MadrasaLevel } from "@/data/madrasas";
import type { StudentReadingPaceProfile } from "@/lib/book-estimation";
import type {
  BookReadingProgressRecord,
  BookShelfSummary,
} from "@/lib/book-types";
import { readAllLocalBookProgress } from "@/lib/book-reader-storage";
import BookPreviewModal from "@/components/library/BookPreviewModal";
import { useSitePreferences } from "@/components/settings/SitePreferencesProvider";

const STORAGE_KEY = "ilim-kapisi-active-madrasa-level";

const SHELF_EMPTY_SLOT_HEIGHTS: readonly (readonly string[])[] = [
  ["h-20", "h-24", "h-[76px]", "h-[88px]", "h-20"],
  ["h-24", "h-20"],
  ["h-[84px]", "h-20", "h-24", "h-[78px]", "h-[86px]"],
];

const DEFAULT_BOOK_COLORS = [
  "#1D4E89",
  "#8C3B2B",
  "#1A6A54",
  "#6B4226",
  "#3B526B",
  "#9A6B1A",
] as const;

function IznikTileBorderStrip({ side }: { side: "left" | "right" }) {
  const patternId = `iznik-bookshelf-tile-${side}`;

  return (
    <div
      aria-hidden="true"
      className="relative h-full w-full overflow-hidden bg-[#163B68]"
    >
      <svg className="h-full w-full" preserveAspectRatio="none">
        <defs>
          <pattern
            id={patternId}
            width="26"
            height="36"
            patternUnits="userSpaceOnUse"
          >
            <rect width="26" height="36" fill="#1D4E89" />
            <line
              x1="1"
              y1="0"
              x2="1"
              y2="36"
              stroke="#E5A93C"
              strokeOpacity="0.65"
              strokeWidth="1"
            />
            <line
              x1="25"
              y1="0"
              x2="25"
              y2="36"
              stroke="#E5A93C"
              strokeOpacity="0.65"
              strokeWidth="1"
            />
            <polygon
              points="13,3 22,18 13,33 4,18"
              fill="none"
              stroke="#FAF6EE"
              strokeOpacity="0.82"
              strokeWidth="1.2"
            />
            <polygon
              points="13,9 18.5,18 13,27 7.5,18"
              fill="#3B82C4"
              fillOpacity="0.55"
              stroke="#F4CC76"
              strokeOpacity="0.85"
              strokeWidth="0.9"
            />
            <circle cx="13" cy="18" r="2.2" fill="#FAF6EE" />
            <circle cx="13" cy="0" r="1.4" fill="#E5A93C" />
            <circle cx="13" cy="36" r="1.4" fill="#E5A93C" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>
    </div>
  );
}

function BrassShelfLantern() {
  return (
    <svg
      viewBox="0 0 36 52"
      className="h-12 w-8 shrink-0 opacity-85"
      aria-hidden="true"
    >
      <ellipse cx="18" cy="48" rx="11" ry="2.5" fill="#7A4B28" opacity="0.35" />
      <path
        d="M11 46 L25 46 L22 41 L14 41 Z"
        fill="#C88E26"
        stroke="#7A4F0F"
        strokeWidth="1.2"
      />
      <rect
        x="12"
        y="19"
        width="12"
        height="22"
        rx="3"
        fill="#FCE9B8"
        stroke="#B67F1E"
        strokeWidth="1.4"
      />
      <ellipse cx="18" cy="30" rx="3.4" ry="6" fill="#F4B942" opacity="0.8" />
      <ellipse cx="18" cy="31" rx="1.6" ry="3.2" fill="#FFFDF9" />
      <path
        d="M10 19 C10 11, 26 11, 26 19 Z"
        fill="#B67F1E"
        stroke="#7A4F0F"
        strokeWidth="1.2"
      />
      <circle
        cx="18"
        cy="9"
        r="2.6"
        fill="none"
        stroke="#9A6B1A"
        strokeWidth="1.4"
      />
    </svg>
  );
}

function ShelfBookSpine({
  book,
  index,
  isAr,
  progress,
  onSelect,
}: {
  book: BookShelfSummary;
  index: number;
  isAr: boolean;
  progress: BookReadingProgressRecord | null;
  onSelect: () => void;
}) {
  const color =
    book.coverColor || DEFAULT_BOOK_COLORS[index % DEFAULT_BOOK_COLORS.length];
  const percent = progress?.progressPercent ?? 0;
  const isCompleted = Boolean(progress?.completedAt) || percent >= 100;

  return (
    <button
      type="button"
      onClick={onSelect}
      title={isAr ? book.titleAr : book.titleTr}
      className="group relative flex h-28 w-20 shrink-0 flex-col justify-between overflow-hidden rounded-t-lg rounded-b-[3px] border border-black/25 p-2 text-center text-white shadow-[3px_0_8px_rgba(32,18,8,0.34),inset_2px_0_0_rgba(255,255,255,0.2)] transition-all hover:-translate-y-1.5 hover:shadow-[4px_6px_14px_rgba(32,18,8,0.4)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C] sm:h-32 sm:w-24"
      style={{ backgroundColor: color }}
    >
      {isCompleted && (
        <span
          title={isAr ? "مكتمل" : "Tamamlandı"}
          className="absolute end-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#F4CC76] text-[#0F2A4A] shadow-sm"
        >
          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
        </span>
      )}

      {/* Üst altın şerit */}
      <span
        aria-hidden="true"
        className="h-[2px] w-full rounded-full bg-[#F4CC76]/85"
      />

      <div className="my-auto space-y-1 px-0.5">
        <p
          dir="rtl"
          className="font-arabic line-clamp-2 text-xs font-bold leading-snug drop-shadow-sm sm:text-[13px]"
        >
          {book.titleAr}
        </p>
        <p className="line-clamp-2 text-[9px] font-bold leading-tight text-white/85 sm:text-[10px]">
          {book.titleTr}
        </p>
      </div>

      {/* Alt ilerleme çizgisi veya altın cilt şeridi */}
      {percent > 0 ? (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/30">
          <div
            className="h-full rounded-full bg-[#F4CC76]"
            style={{ width: `${Math.min(100, percent)}%` }}
          />
        </div>
      ) : (
        <span
          aria-hidden="true"
          className="h-[2px] w-full rounded-full bg-[#F4CC76]/85"
        />
      )}
    </button>
  );
}

function distributeBooksToShelves(
  books: BookShelfSummary[],
): BookShelfSummary[][] {
  const shelves: BookShelfSummary[][] = [[], [], []];
  books.forEach((book, idx) => {
    const shelfIndex = Math.min(2, Math.floor(idx / 5));
    shelves[shelfIndex].push(book);
  });
  return shelves;
}

export default function LibraryBookshelfView({
  madrasa,
  books,
  serverProgressBySlug = {},
  studentPaceProfile = null,
}: {
  madrasa: MadrasaLevel;
  books: BookShelfSummary[];
  serverProgressBySlug?: Record<string, BookReadingProgressRecord>;
  studentPaceProfile?: StudentReadingPaceProfile | null;
}) {
  const { language, direction } = useSitePreferences();
  const isAr = language === "ar";
  const [selectedBook, setSelectedBook] = useState<BookShelfSummary | null>(
    null,
  );
  const [localProgressMap, setLocalProgressMap] = useState<
    Record<string, BookReadingProgressRecord>
  >({});

  useEffect(() => {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, String(madrasa.level));
    } catch {
      // yoksay
    }
    setLocalProgressMap(readAllLocalBookProgress());
  }, [madrasa.level]);

  const getProgressForBook = (
    slug: string,
  ): BookReadingProgressRecord | null => {
    const server = serverProgressBySlug[slug];
    const local = localProgressMap[`${madrasa.slug}:${slug}`];
    if (server && local) {
      return server.progressPercent >= local.progressPercent ? server : local;
    }
    return server ?? local ?? null;
  };

  const title = isAr
    ? `مكتبة ${madrasa.nameAr}`
    : `${madrasa.nameTr} Kütüphanesi`;
  const shelves = distributeBooksToShelves(books);
  const hasBooks = books.length > 0;

  return (
    <div
      dir={direction}
      className={`mx-auto w-full max-w-4xl px-4 py-5 sm:px-6 sm:py-7 ${
        isAr ? "font-arabic" : ""
      }`}
    >
      {/* Sıcak Ceviz Ahşap Kitaplık + İznik Çini Kenar Süslemeleri */}
      <section aria-label={isAr ? "رفوف المكتبة" : "Kütüphane Rafları"}>
        {/* Ahşap Kitaplık Üst Taç (Korniş) */}
        <div className="mx-2 rounded-t-[20px] border-x-2 border-t-2 border-[#3C2111] bg-gradient-to-b from-[#8B5833] via-[#6D4123] to-[#512D16] px-4 py-2.5 shadow-[inset_0_2px_0_rgba(244,204,118,0.35)] sm:mx-3">
          <div className="flex items-center justify-between gap-2">
            <span className="h-[2px] flex-1 rounded-full bg-gradient-to-r from-transparent via-[#E5A93C]/70 to-[#E5A93C]/85" />
            <h1 className="inline-flex items-center gap-1.5 rounded-full border border-[#E5A93C]/70 bg-[#2E180B]/70 px-3.5 py-0.5 text-xs font-black tracking-wide text-[#F7DB9C] shadow-inner sm:text-sm">
              <BookOpen
                className="h-3.5 w-3.5 shrink-0 text-[#E5A93C]"
                aria-hidden="true"
              />
              <span>{title}</span>
            </h1>
            <span className="h-[2px] flex-1 rounded-full bg-gradient-to-l from-transparent via-[#E5A93C]/70 to-[#E5A93C]/85" />
          </div>
        </div>

        {/* Ana Ceviz Dolap Gövdesi */}
        <div className="rounded-[26px] border-2 border-[#3C2111] bg-gradient-to-b from-[#6F4528] via-[#59331B] to-[#432412] p-2.5 shadow-[0_18px_38px_rgba(15,42,74,0.18),inset_0_2px_0_rgba(244,204,118,0.22)] sm:p-3.5">
          {/* Sol Çini Şeridi · Orta 3 Ahşap Raf · Sağ Çini Şeridi */}
          <div className="grid grid-cols-[18px_1fr_18px] overflow-hidden rounded-[16px] border border-[#321B0D] sm:grid-cols-[26px_1fr_26px]">
            <IznikTileBorderStrip side="left" />

            {/* İç Kütüphane Oyuğu */}
            <div className="library-shelf-cavity relative flex flex-col bg-gradient-to-b from-[#E8D9C1] via-[#F5EBDC] to-[#EBE0CC] shadow-[inset_0_10px_24px_rgba(68,38,18,0.18)]">
              {[0, 1, 2].map((shelfIdx) => {
                const shelfBooks = shelves[shelfIdx];
                const slotHeights = SHELF_EMPTY_SLOT_HEIGHTS[shelfIdx];
                const isMiddleEmptyShelf = !hasBooks && shelfIdx === 1;

                return (
                  <div key={shelfIdx} className="relative flex flex-col">
                    {/* Raf Oyuğu Alanı */}
                    <div className="relative flex min-h-[144px] items-end justify-center px-3 pt-7 sm:min-h-[164px] sm:px-6">
                      {/* İnce dikey ahşap lambri arka çizgileri */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 opacity-[0.07]"
                        style={{
                          backgroundImage:
                            "repeating-linear-gradient(90deg, #5A351D 0px, #5A351D 1px, transparent 1px, transparent 48px)",
                        }}
                      />

                      {/* Köşe raf numarası etiketi */}
                      <span className="pointer-events-none absolute start-2.5 top-2 rounded-md border border-[#D4C1A1]/70 bg-[#FAF6EE]/75 px-1.5 py-0.5 text-[10px] font-extrabold text-[#7D5838] sm:start-3">
                        {isAr ? `الرف ${shelfIdx + 1}` : `Raf ${shelfIdx + 1}`}
                      </span>

                      {hasBooks ? (
                        shelfBooks.length > 0 ? (
                          <div className="relative z-10 flex w-full flex-wrap items-end justify-start gap-3 sm:gap-4">
                            {shelfBooks.map((book, bookIdx) => (
                              <ShelfBookSpine
                                key={book.id}
                                book={book}
                                index={shelfIdx * 5 + bookIdx}
                                isAr={isAr}
                                progress={getProgressForBook(book.slug)}
                                onSelect={() => setSelectedBook(book)}
                              />
                            ))}
                            {/* Yanına küçük pirinç kandil süsü */}
                            {shelfBooks.length < 4 && (
                              <div className="ms-auto hidden sm:block">
                                <BrassShelfLantern />
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="relative z-10 flex w-full items-end justify-center gap-3 pb-0.5 opacity-60">
                            {slotHeights
                              .slice(0, 3)
                              .map((heightClass, sIdx) => (
                                <div
                                  key={sIdx}
                                  aria-hidden="true"
                                  className={`library-empty-slot ${heightClass} w-11 rounded-t-md border border-b-0 border-dashed border-[#B7986C]/60 bg-[#FAF6EE]/40 sm:w-14`}
                                />
                              ))}
                          </div>
                        )
                      ) : isMiddleEmptyShelf ? (
                        <div className="relative z-10 flex w-full items-end justify-between gap-2 pb-2 sm:gap-4">
                          <div
                            aria-hidden="true"
                            className="library-empty-slot hidden h-24 w-12 shrink-0 rounded-t-md border border-dashed border-[#B7986C]/55 bg-[#FAF6EE]/35 sm:block"
                          />

                          <div className="library-plaque mx-auto my-auto flex max-w-md flex-col items-center rounded-2xl border border-[#D6B882] bg-gradient-to-b from-[#FFFDF8] to-[#F6ECDA] px-4 py-3 text-center shadow-[0_6px_16px_rgba(74,43,23,0.12)] sm:px-6 sm:py-3.5">
                            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#E5A93C]/60 bg-[#FAF2E1] text-[#9A6B1A]">
                              <Sparkles
                                className="h-4 w-4"
                                aria-hidden="true"
                              />
                            </span>
                            <p className="mt-1.5 text-sm font-black text-ink">
                              {isAr
                                ? "ستُضاف الكتب إلى هذه الرفوف قريباً"
                                : "Kitaplar yakında bu raflara eklenecek"}
                            </p>
                            <p className="mt-0.5 text-xs leading-relaxed text-surface-muted">
                              {isAr
                                ? "ستوضع نصوص القراءة العربية ومؤلفات هذا المستوى هنا تدريجياً."
                                : "Bu seviyeye ait Arapça okuma metinleri ve kitaplar zamanla buraya yerleştirilecek."}
                            </p>
                          </div>

                          <div
                            aria-hidden="true"
                            className="library-empty-slot hidden h-20 w-12 shrink-0 rounded-t-md border border-dashed border-[#B7986C]/55 bg-[#FAF6EE]/35 sm:block"
                          />
                        </div>
                      ) : (
                        <div className="relative z-10 flex w-full items-end justify-around gap-2 px-1 sm:gap-4">
                          {shelfIdx === 0 && (
                            <div className="hidden sm:block">
                              <BrassShelfLantern />
                            </div>
                          )}

                          <div className="flex flex-1 items-end justify-center gap-2.5 sm:gap-4">
                            {slotHeights.map((heightClass, sIdx) => (
                              <div
                                key={sIdx}
                                aria-hidden="true"
                                className={`library-empty-slot relative flex ${heightClass} w-11 flex-col items-center justify-between rounded-t-md border border-b-0 border-dashed border-[#B7986C]/65 bg-[#FAF6EE]/45 px-1.5 py-2 sm:w-14`}
                              >
                                <span className="h-[2px] w-full rounded-full bg-[#C7A87B]/40" />
                                <BookOpen className="h-3.5 w-3.5 text-[#B5956A]/55" />
                                <span className="h-[2px] w-full rounded-full bg-[#C7A87B]/40" />
                              </div>
                            ))}
                          </div>

                          {shelfIdx === 2 && (
                            <div className="hidden sm:block">
                              <BrassShelfLantern />
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Pahlı Sıcak Ceviz Ahşap Raf Tahtası */}
                    <div aria-hidden="true" className="relative z-20">
                      <div className="h-[3px] bg-gradient-to-r from-[#8D5B34] via-[#BC8858] to-[#8D5B34]" />
                      <div className="h-4 bg-gradient-to-b from-[#966136] via-[#7A4B28] to-[#563118] shadow-[inset_0_-1px_0_rgba(32,16,6,0.45)] sm:h-[18px]" />
                      {shelfIdx < 2 && (
                        <div className="h-2.5 bg-gradient-to-b from-[#2E1608]/30 to-transparent" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <IznikTileBorderStrip side="right" />
          </div>

          {/* Alt Ceviz Baza + İnce Pirinç Çizgi */}
          <div
            aria-hidden="true"
            className="mt-2 flex items-center justify-center gap-3 px-4 py-1"
          >
            <span className="h-[1.5px] flex-1 rounded-full bg-gradient-to-r from-transparent via-[#E5A93C]/45 to-[#E5A93C]/70" />
            <span className="h-1.5 w-1.5 rotate-45 bg-[#E5A93C]/80" />
            <span className="h-[1.5px] flex-1 rounded-full bg-gradient-to-l from-transparent via-[#E5A93C]/45 to-[#E5A93C]/70" />
          </div>
        </div>
      </section>

      {selectedBook && (
        <BookPreviewModal
          book={selectedBook}
          madrasa={madrasa}
          progress={getProgressForBook(selectedBook.slug)}
          studentPaceProfile={studentPaceProfile}
          onClose={() => setSelectedBook(null)}
        />
      )}
    </div>
  );
}
