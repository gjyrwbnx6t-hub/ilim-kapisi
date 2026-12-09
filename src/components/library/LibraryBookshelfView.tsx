"use client";

import { useEffect } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BookMarked,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Library,
  MapPin,
  Sparkles,
} from "lucide-react";
import {
  MADRASA_LEVELS,
  type LibraryBook,
  type MadrasaLevel,
} from "@/data/madrasas";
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

/**
 * Kitaplık sol ve sağ iç kenarlarında yer alan ince İznik çini şeridi.
 */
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
            {/* Çini tabanı */}
            <rect width="26" height="36" fill="#1D4E89" />
            {/* Kenar altın ince cetvel */}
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
            {/* Krem 8 köşeli İznik baklava yıldızı */}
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
            {/* Üst / alt birleşim noktaları */}
            <circle cx="13" cy="0" r="1.4" fill="#E5A93C" />
            <circle cx="13" cy="36" r="1.4" fill="#E5A93C" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${patternId})`} />
      </svg>
    </div>
  );
}

/**
 * 7. seviye (Sahn-ı Semân) görseli hazır olana kadar hero kartında gösterilen
 * küçük Osmanlı kubbe amblemi.
 */
function HeroFallbackEmblem({ accentHex }: { accentHex: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      className="h-full w-full drop-shadow-sm"
      aria-hidden="true"
    >
      <circle
        cx="60"
        cy="60"
        r="52"
        fill="#FAF6EE"
        stroke="#DFCEAE"
        strokeWidth="2.5"
      />
      <path
        d="M34 74 C34 44, 86 44, 86 74 Z"
        fill={accentHex}
        stroke="#0F2A4A"
        strokeWidth="2"
      />
      <rect
        x="26"
        y="74"
        width="68"
        height="12"
        rx="4"
        fill="#E8D8BC"
        stroke="#B99B6B"
        strokeWidth="1.6"
      />
      <line
        x1="60"
        y1="46"
        x2="60"
        y2="30"
        stroke="#E5A93C"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="60" cy="35" r="3" fill="#E5A93C" />
      <path
        d="M56 28 A4.8 4.8 0 1 0 64 28 A3.4 3.4 0 1 1 56 28 Z"
        fill="#E5A93C"
      />
    </svg>
  );
}

/**
 * Boş raflara sıcak bir kütüphane atmosferi katan küçük pirinç kandil süsü.
 */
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
      {/* İç sıcak ışık */}
      <ellipse cx="18" cy="30" rx="3.4" ry="6" fill="#F4B942" opacity="0.8" />
      <ellipse cx="18" cy="31" rx="1.6" ry="3.2" fill="#FFFDF9" />
      {/* Kubbe başlık */}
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

/**
 * Kitap eklendiğinde raflarda görünecek bez ciltli kitap sırtı kartı.
 */
function ShelfBookSpine({
  book,
  index,
  isAr,
}: {
  book: LibraryBook;
  index: number;
  isAr: boolean;
}) {
  const color =
    book.coverColor ?? DEFAULT_BOOK_COLORS[index % DEFAULT_BOOK_COLORS.length];

  return (
    <div
      title={isAr ? book.titleAr : book.titleTr}
      className="group relative flex h-24 w-16 shrink-0 flex-col justify-between overflow-hidden rounded-t-md rounded-b-[2px] border border-black/20 p-2 text-white shadow-[2px_0_6px_rgba(32,18,8,0.28)] transition-transform hover:-translate-y-1 sm:h-28 sm:w-20"
      style={{ backgroundColor: color }}
    >
      {/* Altın cilt şeridi */}
      <span
        aria-hidden="true"
        className="h-[2px] w-full rounded-full bg-[#F4CC76]/80"
      />
      <p className="line-clamp-3 text-center text-[10px] font-extrabold leading-tight drop-shadow-sm sm:text-[11px]">
        {isAr ? book.titleAr : book.titleTr}
      </p>
      <span
        aria-hidden="true"
        className="h-[2px] w-full rounded-full bg-[#F4CC76]/80"
      />
    </div>
  );
}

/**
 * 3 raf arasına kitapları dengeli dağıtır.
 */
function distributeBooksToShelves(books: LibraryBook[]): LibraryBook[][] {
  const shelves: LibraryBook[][] = [[], [], []];
  books.forEach((book, idx) => {
    const shelfIndex = Math.min(2, Math.floor(idx / 5));
    shelves[shelfIndex].push(book);
  });
  return shelves;
}

export default function LibraryBookshelfView({
  madrasa,
}: {
  madrasa: MadrasaLevel;
}) {
  const { language, direction } = useSitePreferences();
  const isAr = language === "ar";

  // Kullanıcı kütüphane içinden başka bir seviyeye geçtiyse ana sayfa karuselini de senkronla
  useEffect(() => {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, String(madrasa.level));
    } catch {
      // yoksay
    }
  }, [madrasa.level]);

  const currentIdx = MADRASA_LEVELS.findIndex((m) => m.slug === madrasa.slug);
  const prevMadrasa = currentIdx > 0 ? MADRASA_LEVELS[currentIdx - 1] : null;
  const nextMadrasa =
    currentIdx >= 0 && currentIdx < MADRASA_LEVELS.length - 1
      ? MADRASA_LEVELS[currentIdx + 1]
      : null;

  const title = isAr
    ? `مكتبة ${madrasa.nameAr}`
    : `${madrasa.nameTr} Kütüphanesi`;
  const shortName = isAr ? madrasa.shortNameAr : madrasa.shortNameTr;
  const city = isAr ? madrasa.cityAr : madrasa.cityTr;
  const readingLevel = isAr ? madrasa.readingLevelAr : madrasa.readingLevelTr;
  const description = isAr ? madrasa.descriptionAr : madrasa.descriptionTr;

  const BackIcon = isAr ? ArrowRight : ArrowLeft;
  const PrevChevron = isAr ? ChevronRight : ChevronLeft;
  const NextChevron = isAr ? ChevronLeft : ChevronRight;

  const shelves = distributeBooksToShelves(madrasa.books);
  const hasBooks = madrasa.books.length > 0;

  return (
    <div
      dir={direction}
      className={`mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 sm:py-8 ${
        isAr ? "font-arabic" : ""
      }`}
    >
      {/* ============================================================
          1. ÜST MEDRESE SEVİYE HERO KARTI
         ============================================================ */}
      <section className="lobby-card relative overflow-hidden rounded-3xl border border-cream-border bg-cream-light p-4 shadow-sm sm:p-6">
        {/* Üst ince renk aksan şeridi */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-1.5"
          style={{
            background: `linear-gradient(90deg, #1D4E89 0%, ${madrasa.accentHex} 50%, #E5A93C 100%)`,
          }}
        />

        {/* Üst Yardımcı Çubuk */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-cream-border bg-surface px-3 py-1 text-xs font-extrabold text-ink transition-colors hover:border-primary/50 hover:text-primary"
          >
            <BackIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isAr ? "العودة للرئيسية" : "Ana Sayfaya Dön"}</span>
          </Link>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DFCEAE] bg-[#FAF2E1] px-3 py-1 text-xs font-extrabold text-[#8A5D12]">
            <BookMarked className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {isAr
                ? `${madrasa.books.length} كتاب`
                : `${madrasa.books.length} Kitap`}
            </span>
          </span>
        </div>

        {/* Ana Bilgi Satırı */}
        <div className="mt-4 flex flex-col items-center gap-4 text-center sm:flex-row sm:items-center sm:text-start">
          {/* Minyatür Önizleme */}
          <div className="relative flex h-24 w-24 shrink-0 items-center justify-center sm:h-28 sm:w-28">
            <span
              aria-hidden="true"
              className="madrasa-ground-shadow pointer-events-none absolute bottom-0.5 left-1/2 h-4 w-[72%] -translate-x-1/2 rounded-full blur-[2px]"
            />
            {madrasa.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={madrasa.image}
                alt={isAr ? madrasa.nameAr : madrasa.nameTr}
                width={640}
                height={640}
                className="madrasa-diorama-img-sm relative z-10 h-full w-full object-contain"
              />
            ) : (
              <HeroFallbackEmblem accentHex={madrasa.accentHex} />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <span
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-black text-white shadow-sm"
                style={{ backgroundColor: madrasa.accentHex }}
              >
                {isAr
                  ? `المستوى ${madrasa.level} / ٧`
                  : `Seviye ${madrasa.level} / 7`}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-cream-border bg-surface px-2.5 py-0.5 text-[11px] font-bold text-surface-muted">
                <MapPin className="h-3 w-3" aria-hidden="true" />
                {city}
              </span>
            </div>

            <h1 className="mt-1.5 text-xl font-black tracking-tight text-ink sm:text-2xl">
              {title}
            </h1>

            <p className="mt-0.5 text-xs font-extrabold text-primary">
              {readingLevel}
            </p>

            <p className="mt-1.5 text-sm leading-relaxed text-surface-muted">
              {description}
            </p>
          </div>
        </div>

        {/* 1–7 Hızlı Seviye Geçiş Şeridi */}
        <div className="mt-5 border-t border-cream-border/80 pt-3.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-surface-muted">
              <Library className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              {isAr ? "جميع مستويات القراءة (١–٧)" : "Tüm Okuma Seviyeleri (1–7)"}
            </span>
          </div>

          <nav
            aria-label={isAr ? "التنقل بين المكتبات" : "Kütüphane seviyeleri"}
            className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5"
          >
            {MADRASA_LEVELS.map((item) => {
              const active = item.slug === madrasa.slug;
              const pillName = isAr ? item.shortNameAr : item.shortNameTr;

              return (
                <Link
                  key={item.slug}
                  href={`/kutuphane/${item.slug}`}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-extrabold transition-all ${
                    active
                      ? "border-transparent text-white shadow-sm"
                      : "border-cream-border bg-surface text-ink hover:border-primary/50 hover:text-primary"
                  }`}
                  style={
                    active ? { backgroundColor: item.accentHex } : undefined
                  }
                >
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-black ${
                      active
                        ? "bg-white/25 text-white"
                        : "bg-cream text-surface-muted"
                    }`}
                  >
                    {item.level}
                  </span>
                  <span>{pillName}</span>
                </Link>
              );
            })}
          </nav>
        </div>
      </section>

      {/* ============================================================
          2. SICAK CEVİZ AHŞAP KİTAPLIK + İZNİK ÇİNİ KENAR SÜSLEMELERİ
         ============================================================ */}
      <section
        aria-label={isAr ? "رفوف المكتبة" : "Kütüphane Rafları"}
        className="mt-6"
      >
        {/* Ahşap Kitaplık Üst Taç (Korniş) */}
        <div className="mx-2 rounded-t-[20px] border-x-2 border-t-2 border-[#3C2111] bg-gradient-to-b from-[#8B5833] via-[#6D4123] to-[#512D16] px-4 py-2.5 shadow-[inset_0_2px_0_rgba(244,204,118,0.35)] sm:mx-3">
          <div className="flex items-center justify-between gap-2">
            <span className="h-[2px] flex-1 rounded-full bg-gradient-to-r from-transparent via-[#E5A93C]/70 to-[#E5A93C]/85" />
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5A93C]/70 bg-[#2E180B]/70 px-3.5 py-0.5 text-[11px] font-black tracking-wide text-[#F7DB9C] shadow-inner">
              <BookOpen className="h-3.5 w-3.5 text-[#E5A93C]" aria-hidden="true" />
              <span>{shortName}</span>
            </span>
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
                    <div className="relative flex min-h-[126px] items-end justify-center px-3 pt-6 sm:min-h-[146px] sm:px-6">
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
                          <div className="relative z-10 flex w-full flex-wrap items-end justify-start gap-2.5 sm:gap-3">
                            {shelfBooks.map((book, bookIdx) => (
                              <ShelfBookSpine
                                key={book.id}
                                book={book}
                                index={shelfIdx * 5 + bookIdx}
                                isAr={isAr}
                              />
                            ))}
                          </div>
                        ) : (
                          <div className="relative z-10 flex w-full items-end justify-center gap-3 pb-0.5 opacity-60">
                            {slotHeights.slice(0, 3).map((heightClass, sIdx) => (
                              <div
                                key={sIdx}
                                aria-hidden="true"
                                className={`library-empty-slot ${heightClass} w-11 rounded-t-md border border-dashed border-[#B7986C]/60 bg-[#FAF6EE]/40 sm:w-14`}
                              />
                            ))}
                          </div>
                        )
                      ) : isMiddleEmptyShelf ? (
                        /* Orta Raf: Boş Durum Pirinç / Parşömen Bilgi Plaketi */
                        <div className="relative z-10 flex w-full items-end justify-between gap-2 pb-2 sm:gap-4">
                          <div
                            aria-hidden="true"
                            className="library-empty-slot hidden h-24 w-12 shrink-0 rounded-t-md border border-dashed border-[#B7986C]/55 bg-[#FAF6EE]/35 sm:block"
                          />

                          <div className="library-plaque mx-auto my-auto flex max-w-md flex-col items-center rounded-2xl border border-[#D6B882] bg-gradient-to-b from-[#FFFDF8] to-[#F6ECDA] px-4 py-3 text-center shadow-[0_6px_16px_rgba(74,43,23,0.12)] sm:px-6 sm:py-3.5">
                            <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#E5A93C]/60 bg-[#FAF2E1] text-[#9A6B1A]">
                              <Sparkles className="h-4 w-4" aria-hidden="true" />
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
                        /* Üst ve Alt Boş Raflar: Zarif Kitap Yuvası Silüetleri + Kandil */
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
                      {/* Üst parlama kenarı */}
                      <div className="h-[3px] bg-gradient-to-r from-[#8D5B34] via-[#BC8858] to-[#8D5B34]" />
                      {/* Ana ahşap kalınlığı */}
                      <div className="h-4 bg-gradient-to-b from-[#966136] via-[#7A4B28] to-[#563118] shadow-[inset_0_-1px_0_rgba(32,16,6,0.45)] sm:h-[18px]" />
                      {/* Raf altı yumuşak gölge */}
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

      {/* ============================================================
          3. ALT ÖNCEKİ / SONRAKİ MEDRESE GEÇİŞ ÇUBUĞU
         ============================================================ */}
      <nav
        aria-label={isAr ? "المستوى السابق والتالي" : "Önceki ve sonraki seviye"}
        className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2"
      >
        {prevMadrasa ? (
          <Link
            href={`/kutuphane/${prevMadrasa.slug}`}
            className="lobby-card group flex items-center gap-3 rounded-2xl border border-cream-border bg-cream-light px-4 py-3 shadow-sm transition-all hover:border-primary/50"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface text-primary transition-transform group-hover:-translate-x-0.5">
              <PrevChevron className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-surface-muted">
                {isAr
                  ? `المستوى السابق · ${prevMadrasa.level}/٧`
                  : `Önceki Seviye · ${prevMadrasa.level}/7`}
              </p>
              <p className="truncate text-sm font-black text-ink">
                {isAr ? prevMadrasa.nameAr : prevMadrasa.nameTr}
              </p>
            </div>
          </Link>
        ) : (
          <div className="hidden sm:block" />
        )}

        {nextMadrasa ? (
          <Link
            href={`/kutuphane/${nextMadrasa.slug}`}
            className="lobby-card group flex items-center justify-between gap-3 rounded-2xl border border-cream-border bg-cream-light px-4 py-3 text-end shadow-sm transition-all hover:border-primary/50"
          >
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold text-surface-muted">
                {isAr
                  ? `المستوى التالي · ${nextMadrasa.level}/٧`
                  : `Sonraki Seviye · ${nextMadrasa.level}/7`}
              </p>
              <p className="truncate text-sm font-black text-ink">
                {isAr ? nextMadrasa.nameAr : nextMadrasa.nameTr}
              </p>
            </div>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface text-primary transition-transform group-hover:translate-x-0.5">
              <NextChevron className="h-4 w-4" aria-hidden="true" />
            </span>
          </Link>
        ) : (
          <div className="hidden sm:block" />
        )}
      </nav>
    </div>
  );
}
