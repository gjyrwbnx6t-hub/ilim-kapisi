"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from "react";
import {
  Check,
  Eraser,
  Minus,
  PencilLine,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { getPageSurahVisual } from "@/data/quran-surahs";
import { QURAN_PAGES_PER_ROW, QURAN_TOTAL_PAGES } from "@/lib/ezber-types";
import {
  formatQuranTallySummary,
  getQuranTallyState,
  QURAN_TIER_META,
  type QuranStarTier,
  type QuranTallyState,
} from "@/lib/quran-tally";

type ActiveTool = "add" | "subtract" | "erase";
type BatchMode = "add" | "subtract" | "reset";

interface QuickMenuState {
  pageNum: number;
  x: number;
  y: number;
}

interface QuranGridPanelProps {
  pageReviews: Record<string, number>;
  onAdjustPageReview: (page: number, delta: number) => void;
  onResetPageReview: (page: number) => void;
  onBatchPageReview: (
    from: number,
    to: number,
    mode: BatchMode,
    amount?: number,
  ) => void;
}

interface QuranRow {
  rowIndex: number;
  juzNumber: number | null; // null = Fâtiha (1. sayfa), 1..30 = Cüz
  label: string;
  title: string;
  startPage: number;
  endPage: number;
  pages: number[];
}

/**
 * Arap usulü (Medine Mushafı — 604 sayfa) Cüz düzeni:
 * - Fâtiha: 1. sayfa
 * - 1. Cüz: 2–21 (21'de biter)
 * - 2. Cüz: 22–41 (41'de biter)
 * - ...
 * - 29. Cüz: 562–581 (581'de biter)
 * - 30. Cüz (Amme): 582–604 (604'te biter)
 */
const QURAN_ROWS: QuranRow[] = (() => {
  const rows: QuranRow[] = [
    {
      rowIndex: 0,
      juzNumber: null,
      label: "Fât",
      title: "Fâtiha Suresi (1. Sayfa)",
      startPage: 1,
      endPage: 1,
      pages: [1],
    },
  ];

  for (let juz = 1; juz <= 30; juz++) {
    const startPage = (juz - 1) * QURAN_PAGES_PER_ROW + 2;
    const endPage =
      juz < 30 ? juz * QURAN_PAGES_PER_ROW + 1 : QURAN_TOTAL_PAGES;
    const list: number[] = [];
    for (let p = startPage; p <= endPage; p++) list.push(p);
    rows.push({
      rowIndex: juz,
      juzNumber: juz,
      label: `${juz}`,
      title:
        juz === 1
          ? `1. Cüz (${startPage}–${endPage}. Sayfa · Fâtiha hariç 20 sayfa)`
          : juz === 30
            ? `30. Cüz · Amme (${startPage}–${endPage}. Sayfa)`
            : `${juz}. Cüz (${startPage}–${endPage}. Sayfa)`,
      startPage,
      endPage,
      pages: list,
    });
  }
  return rows;
})();

const STAR_PATH =
  "M12 1.8 L15.05 8.15 L22 9.1 L16.95 13.95 L18.2 20.85 L12 17.55 L5.8 20.85 L7.05 13.95 L2 9.1 L8.95 8.15 Z";

const TALLY_X = [6, 11.2, 16.4, 21.6] as const;

const LONG_PRESS_MS = 420;
const LONG_PRESS_MOVE_TOLERANCE = 8;

function TierStarIcon({
  tier,
  sizeClass = "h-[10px] w-[10px]",
  animate = false,
}: {
  tier: Exclude<QuranStarTier, "none">;
  sizeClass?: string;
  animate?: boolean;
}) {
  const meta = QURAN_TIER_META[tier];
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`shrink-0 drop-shadow-[0_1px_1.5px_rgba(15,42,74,0.42)] ${sizeClass} ${
        animate ? "quran-star-pop" : ""
      }`}
    >
      <path
        d={STAR_PATH}
        fill={`url(#quran-star-${tier})`}
        stroke={meta.starStroke}
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function TallyMarksSvg({
  tally,
  stroke,
  flashingFive,
  className = "h-[64%] w-[76%]",
}: {
  tally: number;
  stroke: string;
  flashingFive: boolean;
  className?: string;
}) {
  const visibleCount = flashingFive ? 4 : Math.min(4, Math.max(0, tally));
  if (visibleCount === 0 && !flashingFive) return null;

  return (
    <svg
      viewBox="0 0 28 24"
      aria-hidden="true"
      className={`pointer-events-none relative z-10 ${className}`}
    >
      {TALLY_X.slice(0, visibleCount).map((x, idx) => (
        <line
          key={idx}
          x1={x + 0.6}
          y1={4.2}
          x2={x - 0.6}
          y2={19.8}
          stroke={stroke}
          strokeWidth="2.35"
          strokeLinecap="round"
          className={
            flashingFive ? "opacity-85 transition-opacity duration-300" : ""
          }
        />
      ))}
      {flashingFive && (
        <line
          x1={3.2}
          y1={18.8}
          x2={24.8}
          y2={5.2}
          stroke="#E5A93C"
          strokeWidth="2.8"
          strokeLinecap="round"
          className="quran-tally-slash"
        />
      )}
    </svg>
  );
}

function QuranTallyCell({
  pageNum,
  state,
  isFlashingFive,
  isSelected = false,
  isMenuOpen = false,
  large = false,
  rowTitle,
  onQuickTap,
  onOpenQuickMenu,
}: {
  pageNum: number;
  state: QuranTallyState;
  isFlashingFive: boolean;
  isSelected?: boolean;
  isMenuOpen?: boolean;
  large?: boolean;
  rowTitle: string;
  onQuickTap: () => void;
  onOpenQuickMenu: (rect: DOMRect) => void;
}) {
  const surahVisual = getPageSurahVisual(pageNum);
  const summary = formatQuranTallySummary(pageNum, state);

  const pressTimerRef = useRef<number | null>(null);
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressFiredRef = useRef(false);

  const cancelLongPress = useCallback(() => {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    pressStartRef.current = null;
  }, []);

  useEffect(() => cancelLongPress, [cancelLongPress]);

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    // Sağ tık için contextmenu handler devreye girer
    if (event.pointerType === "mouse" && event.button !== 0) return;

    longPressFiredRef.current = false;
    pressStartRef.current = { x: event.clientX, y: event.clientY };
    const buttonEl = event.currentTarget;

    pressTimerRef.current = window.setTimeout(() => {
      longPressFiredRef.current = true;
      pressTimerRef.current = null;
      onOpenQuickMenu(buttonEl.getBoundingClientRect());
    }, LONG_PRESS_MS);
  };

  const handlePointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    if (!pressStartRef.current || pressTimerRef.current === null) return;
    const dx = Math.abs(event.clientX - pressStartRef.current.x);
    const dy = Math.abs(event.clientY - pressStartRef.current.y);
    if (dx > LONG_PRESS_MOVE_TOLERANCE || dy > LONG_PRESS_MOVE_TOLERANCE) {
      cancelLongPress();
    }
  };

  const handleClick = () => {
    if (longPressFiredRef.current) {
      longPressFiredRef.current = false;
      return;
    }
    onQuickTap();
  };

  const handleContextMenu = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    cancelLongPress();
    onOpenQuickMenu(event.currentTarget.getBoundingClientRect());
  };

  return (
    <button
      type="button"
      data-quran-page={pageNum}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={cancelLongPress}
      onPointerCancel={cancelLongPress}
      onPointerLeave={cancelLongPress}
      onClick={handleClick}
      onContextMenu={handleContextMenu}
      aria-label={`${summary} — ${surahVisual.labelTr}`}
      title={`${summary} · ${surahVisual.labelTr} (${rowTitle})`}
      style={{
        background: surahVisual.background,
        borderColor: surahVisual.borderColor,
        WebkitTouchCallout: "none",
      }}
      className={`relative flex select-none items-center justify-center overflow-visible border transition-all hover:brightness-[0.96] active:scale-95 ${
        large
          ? "h-12 w-full rounded-xl border-2"
          : "aspect-square w-full rounded-[6px] md:rounded-[7px]"
      } ${
        isSelected || isMenuOpen
          ? "z-10 ring-2 ring-[#0F2A4A] ring-offset-1"
          : ""
      }`}
    >
      {/* Kutucuğun üst çizgisini ortalayan, kutu sınırından taşmadan soldan sağa dizilen 1–3 yıldız */}
      {state.starCount > 0 && state.tier !== "none" && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute z-20 flex items-center justify-start ${
            large
              ? "-top-[6.5px] inset-x-[4px] gap-[2px]"
              : "-top-[4.5px] inset-x-[1.5px] gap-[0.5px] md:-top-[5px] md:inset-x-[2px]"
          }`}
        >
          {Array.from({ length: state.starCount }, (_, idx) => (
            <TierStarIcon
              key={`${state.tier}-${idx}`}
              tier={state.tier as Exclude<QuranStarTier, "none">}
              sizeClass={
                large
                  ? "h-[12px] w-[12px]"
                  : "h-[7.5px] w-[7.5px] md:h-[8.5px] md:w-[8.5px] lg:h-[9.5px] lg:w-[9.5px]"
              }
              animate={isFlashingFive && idx === state.starCount - 1}
            />
          ))}
        </span>
      )}

      {/* Çok silik arka plan sayfa numarası filigranı */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 flex items-center justify-center font-black leading-none text-[#0F2A4A]/[0.18] ${
          large ? "text-sm" : "text-[9.5px] md:text-[10.5px]"
        }`}
      >
        {pageNum}
      </span>

      {/* Çentik çizgileri (1–4) + 5. tıklamada kısa çapraz parlama */}
      <TallyMarksSvg
        tally={state.tally}
        stroke="#0F2A4A"
        flashingFive={isFlashingFive}
        className={large ? "h-7 w-9" : "h-[64%] w-[76%]"}
      />

      {/* Yakınlaştırma panelinde sağ alt köşede toplam tekrar mini etiketi */}
      {large && state.count > 0 && (
        <span className="pointer-events-none absolute bottom-0.5 right-1 text-[9px] font-black text-[#0F2A4A]/65">
          {state.count}×
        </span>
      )}
    </button>
  );
}

export default function QuranGridPanel({
  pageReviews,
  onAdjustPageReview,
  onResetPageReview,
  onBatchPageReview,
}: QuranGridPanelProps) {
  const [activeTool, setActiveTool] = useState<ActiveTool>("add");
  const [zoomRowIndex, setZoomRowIndex] = useState<number | null>(null);
  const [rangeOpen, setRangeOpen] = useState(false);
  const [rangeFrom, setRangeFrom] = useState("2");
  const [rangeTo, setRangeTo] = useState("21");
  const [selectedDetailPage, setSelectedDetailPage] = useState<number | null>(
    null,
  );
  const [quickMenu, setQuickMenu] = useState<QuickMenuState | null>(null);
  const [flashingPages, setFlashingPages] = useState<Record<number, number>>(
    {},
  );
  const flashTimersRef = useRef<Map<number, number>>(new Map());
  const quickMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const timers = flashTimersRef.current;
    return () => {
      for (const id of timers.values()) {
        window.clearTimeout(id);
      }
      timers.clear();
    };
  }, []);

  // Uzun basma mini kutucuğu dışına tıklanınca veya Escape'e basınca kapat
  useEffect(() => {
    if (!quickMenu) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setQuickMenu(null);
    };
    const handleOutsidePointer = (event: globalThis.PointerEvent) => {
      const target = event.target as Node | null;
      if (quickMenuRef.current && target && !quickMenuRef.current.contains(target)) {
        setQuickMenu(null);
      }
    };
    const handleScrollClose = () => setQuickMenu(null);

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("pointerdown", handleOutsidePointer, true);
    window.addEventListener("scroll", handleScrollClose, { passive: true });
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("pointerdown", handleOutsidePointer, true);
      window.removeEventListener("scroll", handleScrollClose);
    };
  }, [quickMenu]);

  const triggerFiveFlash = useCallback((pageNum: number) => {
    const prevTimer = flashTimersRef.current.get(pageNum);
    if (prevTimer !== undefined) {
      window.clearTimeout(prevTimer);
    }
    setFlashingPages((prev) => ({ ...prev, [pageNum]: Date.now() }));
    const timer = window.setTimeout(() => {
      setFlashingPages((prev) => {
        const next = { ...prev };
        delete next[pageNum];
        return next;
      });
      flashTimersRef.current.delete(pageNum);
    }, 390);
    flashTimersRef.current.set(pageNum, timer);
  }, []);

  const openQuickMenuForPage = useCallback((pageNum: number, rect: DOMRect) => {
    const POPOVER_W = 232;
    const POPOVER_H = 148;
    const MARGIN = 10;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let x = rect.left + rect.width / 2 - POPOVER_W / 2;
    x = Math.max(MARGIN, Math.min(vw - POPOVER_W - MARGIN, x));

    let y = rect.top - POPOVER_H - 10;
    if (y < MARGIN) {
      y = Math.min(vh - POPOVER_H - MARGIN, rect.bottom + 10);
    }

    setQuickMenu({ pageNum, x, y });
  }, []);

  const handleCellAction = useCallback(
    (pageNum: number) => {
      const current = pageReviews[String(pageNum)] ?? 0;
      if (activeTool === "add") {
        const next = current + 1;
        onAdjustPageReview(pageNum, 1);
        if (next > 0 && next % 5 === 0) {
          triggerFiveFlash(pageNum);
        }
      } else if (activeTool === "subtract") {
        if (current > 0) onAdjustPageReview(pageNum, -1);
      } else {
        if (current > 0) onResetPageReview(pageNum);
      }
    },
    [
      activeTool,
      onAdjustPageReview,
      onResetPageReview,
      pageReviews,
      triggerFiveFlash,
    ],
  );

  const stats = useMemo(() => {
    let startedPages = 0; // 1+ çentik
    let starredPages = 0; // 5+ tekrar (en az 1 yıldız)
    let firstRoundOnly = 0; // 1..4 çentik
    let bronzePages = 0;
    let silverPages = 0;
    let goldPages = 0;
    let amethystPages = 0;
    let totalMarks = 0;

    for (let p = 1; p <= QURAN_TOTAL_PAGES; p++) {
      const count = pageReviews[String(p)] ?? 0;
      if (count <= 0) continue;
      startedPages += 1;
      totalMarks += count;
      const st = getQuranTallyState(count);
      if (st.tier === "none") {
        firstRoundOnly += 1;
      } else {
        starredPages += 1;
        if (st.tier === "bronze") bronzePages += 1;
        else if (st.tier === "silver") silverPages += 1;
        else if (st.tier === "gold") goldPages += 1;
        else if (st.tier === "amethyst") amethystPages += 1;
      }
    }

    const percent = Math.round((startedPages / QURAN_TOTAL_PAGES) * 1000) / 10;

    let completedJuz = 0;
    for (let juz = 1; juz <= 30; juz++) {
      const start = juz === 1 ? 1 : (juz - 1) * 20 + 2;
      const end = juz < 30 ? juz * 20 + 1 : QURAN_TOTAL_PAGES;
      let allStarted = true;
      for (let p = start; p <= end; p++) {
        if ((pageReviews[String(p)] ?? 0) <= 0) {
          allStarted = false;
          break;
        }
      }
      if (allStarted) completedJuz += 1;
    }

    return {
      startedPages,
      starredPages,
      firstRoundOnly,
      bronzePages,
      silverPages,
      goldPages,
      amethystPages,
      totalMarks,
      percent,
      completedJuz,
    };
  }, [pageReviews]);

  const handleApplyRange = (mode: BatchMode, amount = 1) => {
    const a = Math.max(
      1,
      Math.min(QURAN_TOTAL_PAGES, parseInt(rangeFrom, 10) || 1),
    );
    const b = Math.max(
      1,
      Math.min(QURAN_TOTAL_PAGES, parseInt(rangeTo, 10) || 1),
    );
    onBatchPageReview(Math.min(a, b), Math.max(a, b), mode, amount);
    setRangeOpen(false);
  };

  const zoomedRow =
    zoomRowIndex !== null ? QURAN_ROWS[zoomRowIndex] ?? null : null;

  const quickMenuCount = quickMenu
    ? (pageReviews[String(quickMenu.pageNum)] ?? 0)
    : 0;
  const quickMenuTally = quickMenu
    ? getQuranTallyState(quickMenuCount)
    : null;
  const quickMenuSurahVisual = quickMenu
    ? getPageSurahVisual(quickMenu.pageNum)
    : null;

  return (
    <div className="space-y-3.5">
      {/* Tüm 604 kutu tarafından paylaşılan tekil SVG yıldız gradyan tanımları */}
      <svg
        aria-hidden="true"
        width={0}
        height={0}
        className="pointer-events-none absolute h-0 w-0 overflow-hidden"
      >
        <defs>
          {(["bronze", "silver", "gold", "amethyst"] as const).map((tier) => {
            const meta = QURAN_TIER_META[tier];
            return (
              <linearGradient
                key={tier}
                id={`quran-star-${tier}`}
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor={meta.starLight} />
                <stop offset="52%" stopColor={meta.starMid} />
                <stop offset="100%" stopColor={meta.starDark} />
              </linearGradient>
            );
          })}
        </defs>
      </svg>

      {/* 1. Üst Özet & Yıldız Kademe Dağılımı */}
      <div className="rounded-3xl border-2 border-[#DFCEAE] bg-[#FFFDF9] p-3.5 shadow-sm sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#5B6B7C]">
              Kur’ân-ı Kerîm Çentik & Yıldız Çizelgesi
            </p>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-2">
              <span className="text-xl font-black text-[#0F2A4A] sm:text-2xl">
                {stats.startedPages}
                <span className="text-sm font-bold text-[#5B6B7C]">
                  {" "}
                  / {QURAN_TOTAL_PAGES} sayfa
                </span>
              </span>
              <span className="rounded-full bg-primary-light px-2 py-0.5 text-xs font-black text-primary">
                %{stats.percent}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-xl border border-[#DFCEAE] bg-[#FAF6EE] px-2.5 py-1 text-xs font-extrabold text-[#0F2A4A]">
              {stats.starredPages} Yıldızlı
            </span>
            <span className="rounded-xl border border-[#DFCEAE] bg-[#FAF6EE] px-2.5 py-1 text-xs font-extrabold text-[#0F2A4A]">
              {stats.completedJuz} / 30 Cüz
            </span>
            <span className="rounded-xl border border-[#E5C98E] bg-[#FDF4DD] px-2.5 py-1 text-xs font-extrabold text-[#8A5A0A]">
              {stats.totalMarks.toLocaleString("tr-TR")} çentik
            </span>
          </div>
        </div>

        {/* Kademeli İlerleme Çubuğu */}
        <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[#EFE6D6]">
          <div className="flex h-full w-full">
            <div
              className={`h-full transition-all duration-300 ${QURAN_TIER_META.amethyst.barClass}`}
              style={{
                width: `${(stats.amethystPages / QURAN_TOTAL_PAGES) * 100}%`,
              }}
            />
            <div
              className={`h-full transition-all duration-300 ${QURAN_TIER_META.gold.barClass}`}
              style={{
                width: `${(stats.goldPages / QURAN_TOTAL_PAGES) * 100}%`,
              }}
            />
            <div
              className={`h-full transition-all duration-300 ${QURAN_TIER_META.silver.barClass}`}
              style={{
                width: `${(stats.silverPages / QURAN_TOTAL_PAGES) * 100}%`,
              }}
            />
            <div
              className={`h-full transition-all duration-300 ${QURAN_TIER_META.bronze.barClass}`}
              style={{
                width: `${(stats.bronzePages / QURAN_TOTAL_PAGES) * 100}%`,
              }}
            />
            <div
              className={`h-full transition-all duration-300 ${QURAN_TIER_META.none.barClass}`}
              style={{
                width: `${(stats.firstRoundOnly / QURAN_TOTAL_PAGES) * 100}%`,
              }}
            />
          </div>
        </div>

        {/* Yıldız Rütbe Dağılımı */}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] font-bold text-[#5B6B7C]">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#6096C8]" />
            İlk Tur (1–4):{" "}
            <strong className="text-[#0F2A4A]">{stats.firstRoundOnly}</strong>
          </span>
          <span className="inline-flex items-center gap-1">
            <TierStarIcon tier="bronze" sizeClass="h-3.5 w-3.5" />
            Bronz (5–19):{" "}
            <strong className="text-[#0F2A4A]">{stats.bronzePages}</strong>
          </span>
          <span className="inline-flex items-center gap-1">
            <TierStarIcon tier="silver" sizeClass="h-3.5 w-3.5" />
            Gümüş (20–34):{" "}
            <strong className="text-[#0F2A4A]">{stats.silverPages}</strong>
          </span>
          <span className="inline-flex items-center gap-1">
            <TierStarIcon tier="gold" sizeClass="h-3.5 w-3.5" />
            Altın (35–49):{" "}
            <strong className="text-[#0F2A4A]">{stats.goldPages}</strong>
          </span>
          <span className="inline-flex items-center gap-1">
            <TierStarIcon tier="amethyst" sizeClass="h-3.5 w-3.5" />
            Gri-Mor (50+):{" "}
            <strong className="text-[#0F2A4A]">{stats.amethystPages}</strong>
          </span>
        </div>
      </div>

      {/* 2. Araç Çubuğu (+1 Çentik / -1 Geri Al / Silgi + Toplu Aralık) */}
      <div className="rounded-2xl border-2 border-[#DFCEAE] bg-[#FFFDF9] p-2.5 shadow-sm sm:p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="radiogroup"
            aria-label="İşaretleme aracı"
            className="flex flex-wrap items-center gap-1.5"
          >
            <button
              type="button"
              role="radio"
              aria-checked={activeTool === "add"}
              onClick={() => setActiveTool("add")}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-all ${
                activeTool === "add"
                  ? "border-[#163B68] bg-[#1D4E89] text-white shadow-sm"
                  : "border-[#DFCEAE] bg-[#FAF6EE] text-[#0F2A4A] hover:border-[#1D4E89]/60"
              }`}
            >
              <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
              <span>+1 Çentik</span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={activeTool === "subtract"}
              onClick={() => setActiveTool("subtract")}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-all ${
                activeTool === "subtract"
                  ? "border-[#C88E26] bg-[#E5A93C] text-[#0F2A4A] shadow-sm"
                  : "border-[#DFCEAE] bg-[#FAF6EE] text-[#0F2A4A] hover:border-[#1D4E89]/60"
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>-1 Geri Al</span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={activeTool === "erase"}
              onClick={() => setActiveTool("erase")}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-all ${
                activeTool === "erase"
                  ? "border-[#0F2A4A] bg-[#0F2A4A] text-white shadow-sm"
                  : "border-[#DFCEAE] bg-[#FAF6EE] text-[#0F2A4A] hover:border-[#1D4E89]/60"
              }`}
            >
              <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Silgi</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setRangeOpen((v) => !v)}
            aria-expanded={rangeOpen}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition-colors ${
              rangeOpen
                ? "border-[#C88E26] bg-[#FDF4DD] text-[#0F2A4A]"
                : "border-[#DFCEAE] bg-[#FAF6EE] text-[#5B6B7C] hover:text-[#0F2A4A]"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Toplu Aralık</span>
          </button>
        </div>

        {/* Toplu Aralık İşlem Paneli */}
        {rangeOpen && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-xl border border-[#E5D7BF] bg-[#FAF6EE] p-2.5">
            <span className="text-[11px] font-extrabold text-[#0F2A4A]">
              Sayfa Aralığı:
            </span>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={1}
                max={QURAN_TOTAL_PAGES}
                value={rangeFrom}
                onChange={(e) => setRangeFrom(e.target.value)}
                aria-label="Başlangıç sayfası"
                className="w-16 rounded-lg border border-[#DFCEAE] bg-white px-2 py-1 text-center text-xs font-extrabold text-[#0F2A4A]"
              />
              <span className="text-xs font-bold text-[#5B6B7C]">–</span>
              <input
                type="number"
                min={1}
                max={QURAN_TOTAL_PAGES}
                value={rangeTo}
                onChange={(e) => setRangeTo(e.target.value)}
                aria-label="Bitiş sayfası"
                className="w-16 rounded-lg border border-[#DFCEAE] bg-white px-2 py-1 text-center text-xs font-extrabold text-[#0F2A4A]"
              />
            </div>

            <button
              type="button"
              onClick={() => handleApplyRange("add", 1)}
              className="inline-flex items-center gap-1 rounded-xl bg-[#1D4E89] px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:brightness-110"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              +1 Çentik
            </button>
            <button
              type="button"
              onClick={() => handleApplyRange("add", 5)}
              className="inline-flex items-center gap-1 rounded-xl bg-[#E5A93C] px-2.5 py-1.5 text-[11px] font-black text-[#0F2A4A] hover:brightness-105"
            >
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              +1 Yıldız (5)
            </button>
            <button
              type="button"
              onClick={() => handleApplyRange("subtract", 1)}
              className="rounded-xl border border-[#DFCEAE] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#0F2A4A] hover:border-[#1D4E89]"
            >
              -1
            </button>
            <button
              type="button"
              onClick={() => handleApplyRange("reset")}
              className="rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-bold text-red-600 hover:bg-red-100"
            >
              Sıfırla
            </button>
            <button
              type="button"
              onClick={() => {
                setRangeFrom("582");
                setRangeTo("604");
              }}
              className="rounded-lg border border-[#DFCEAE] bg-white px-2 py-1 text-[10px] font-bold text-[#5B6B7C] hover:text-[#0F2A4A]"
            >
              Amme (582–604)
            </button>
          </div>
        )}
      </div>

      {/* 3. 604 KUTUCUKLUK MEDİNE MUSHAFİ SURE RENKLİ ÇENTİK & YILDIZ IZGARASI */}
      <div className="rounded-3xl border-2 border-[#DFCEAE] bg-[#FFFDF9] p-2.5 shadow-sm sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-1 px-1 text-[11px] font-bold text-[#5B6B7C]">
          <span>Her sure farklı renkte · İki sureli sayfalar yarı yarıya</span>
          <span className="text-[10px] text-[#9A6B1A]">
            Uzun bas (veya sağ tık): hızlı artır · eksilt · sil
          </span>
        </div>

        <div className="space-y-3">
          {/* Masaüstü Üst Sütun Numaraları (1..20) */}
          <div className="hidden items-center gap-2 md:flex">
            <span className="w-9 shrink-0 text-center text-[10px] font-black text-[#9A6B1A]">
              Cüz
            </span>
            <div className="grid flex-1 grid-cols-[repeat(20,minmax(0,1fr))] gap-1.5">
              {Array.from({ length: QURAN_PAGES_PER_ROW }, (_, i) => (
                <span
                  key={i}
                  className="text-center text-[10px] font-extrabold text-[#8A7960]"
                >
                  {i + 1}
                </span>
              ))}
            </div>
          </div>

          {/* Fâtiha (1) + 30 Cüz (2–604) */}
          {QURAN_ROWS.map((row) => {
            const rowStarted = row.pages.filter(
              (p) => (pageReviews[String(p)] ?? 0) > 0,
            ).length;
            const rowStarred = row.pages.filter(
              (p) => (pageReviews[String(p)] ?? 0) >= 5,
            ).length;
            const isRowComplete = rowStarted === row.pages.length;
            const isZoomed = zoomRowIndex === row.rowIndex;

            return (
              <div key={row.rowIndex} className="space-y-2">
                <div className="flex items-start gap-1.5 md:items-center md:gap-2">
                  {/* Cüz / Fâtiha Numarası Butonu */}
                  <button
                    type="button"
                    onClick={() => {
                      setZoomRowIndex((prev) =>
                        prev === row.rowIndex ? null : row.rowIndex,
                      );
                      setSelectedDetailPage(null);
                    }}
                    title={`${row.title} — Yakınlaştır`}
                    aria-expanded={isZoomed}
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-[10px] font-black transition-colors md:h-8 md:w-9 md:text-[11px] ${
                      isZoomed
                        ? "border-[#0F2A4A] bg-[#0F2A4A] text-[#F4CC76]"
                        : isRowComplete
                          ? "border-[#C88E26] bg-[#FDF4DD] text-[#8A5A0A]"
                          : "border-[#E3D6C0] bg-[#FAF6EE] text-[#5B6B7C] hover:border-[#1D4E89] hover:text-[#0F2A4A]"
                    }`}
                  >
                    {row.label}
                  </button>

                  {/* Mobilde/küçük tablette 10'arlı, md+ masaüstünde 20'li */}
                  <div
                    data-quran-row={row.rowIndex}
                    className="grid flex-1 grid-cols-10 gap-x-1.5 gap-y-2.5 md:grid-cols-[repeat(20,minmax(0,1fr))] md:gap-x-1.5 md:gap-y-3"
                  >
                    {row.pages.map((pageNum) => {
                      const state = getQuranTallyState(
                        pageReviews[String(pageNum)] ?? 0,
                      );
                      return (
                        <QuranTallyCell
                          key={pageNum}
                          pageNum={pageNum}
                          state={state}
                          isFlashingFive={Boolean(flashingPages[pageNum])}
                          isMenuOpen={quickMenu?.pageNum === pageNum}
                          rowTitle={row.title}
                          onQuickTap={() => handleCellAction(pageNum)}
                          onOpenQuickMenu={(rect) =>
                            openQuickMenuForPage(pageNum, rect)
                          }
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Cüz Yakınlaştırma Paneli */}
                {isZoomed && zoomedRow && (
                  <div className="rounded-2xl border-2 border-[#1D4E89]/35 bg-[#FAF6EE] p-3.5 shadow-inner">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-black text-[#0F2A4A]">
                          {zoomedRow.title}
                        </p>
                        <p className="text-[11px] font-semibold text-[#5B6B7C]">
                          Başlanan: {rowStarted}/{zoomedRow.pages.length} ·
                          Yıldızlı: {rowStarred}/{zoomedRow.pages.length}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onBatchPageReview(
                              zoomedRow.startPage,
                              zoomedRow.endPage,
                              "add",
                              1,
                            )
                          }
                          className="rounded-xl bg-[#1D4E89] px-2.5 py-1 text-[11px] font-extrabold text-white hover:brightness-110"
                        >
                          Tüm Cüze +1
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onBatchPageReview(
                              zoomedRow.startPage,
                              zoomedRow.endPage,
                              "add",
                              5,
                            )
                          }
                          className="rounded-xl bg-[#E5A93C] px-2.5 py-1 text-[11px] font-black text-[#0F2A4A] hover:brightness-105"
                        >
                          Tüm Cüze +1 ★
                        </button>
                        <button
                          type="button"
                          onClick={() => setZoomRowIndex(null)}
                          aria-label="Yakınlaştırmayı kapat"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#DFCEAE] bg-white text-[#5B6B7C]"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-5 gap-x-2 gap-y-3.5 sm:grid-cols-10">
                      {zoomedRow.pages.map((pageNum) => {
                        const state = getQuranTallyState(
                          pageReviews[String(pageNum)] ?? 0,
                        );
                        return (
                          <QuranTallyCell
                            key={pageNum}
                            pageNum={pageNum}
                            state={state}
                            isFlashingFive={Boolean(flashingPages[pageNum])}
                            isSelected={selectedDetailPage === pageNum}
                            isMenuOpen={quickMenu?.pageNum === pageNum}
                            large
                            rowTitle={zoomedRow.title}
                            onQuickTap={() => {
                              handleCellAction(pageNum);
                              setSelectedDetailPage(pageNum);
                            }}
                            onOpenQuickMenu={(rect) =>
                              openQuickMenuForPage(pageNum, rect)
                            }
                          />
                        );
                      })}
                    </div>

                    {selectedDetailPage !== null &&
                      selectedDetailPage >= zoomedRow.startPage &&
                      selectedDetailPage <= zoomedRow.endPage && (
                        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5D7BF] bg-white px-3 py-2.5">
                          <span className="text-xs font-extrabold text-[#0F2A4A]">
                            {formatQuranTallySummary(
                              selectedDetailPage,
                              getQuranTallyState(
                                pageReviews[String(selectedDetailPage)] ?? 0,
                              ),
                            )}{" "}
                            ·{" "}
                            <span className="font-bold text-[#5B6B7C]">
                              {getPageSurahVisual(selectedDetailPage).labelTr}
                            </span>
                          </span>

                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                onAdjustPageReview(selectedDetailPage, -1)
                              }
                              disabled={
                                (pageReviews[String(selectedDetailPage)] ?? 0) <=
                                0
                              }
                              aria-label="1 çentik geri al"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#DFCEAE] bg-[#FAF6EE] text-[#0F2A4A] disabled:opacity-35"
                            >
                              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const cur =
                                  pageReviews[String(selectedDetailPage)] ?? 0;
                                onAdjustPageReview(selectedDetailPage, 1);
                                if ((cur + 1) % 5 === 0) {
                                  triggerFiveFlash(selectedDetailPage);
                                }
                              }}
                              aria-label="1 çentik ekle"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#1D4E89] bg-[#1D4E89] text-white"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onAdjustPageReview(selectedDetailPage, 5);
                                triggerFiveFlash(selectedDetailPage);
                              }}
                              className="rounded-lg bg-[#E5A93C] px-2 py-1 text-[11px] font-black text-[#0F2A4A]"
                            >
                              +1 ★
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onResetPageReview(selectedDetailPage)
                              }
                              disabled={
                                (pageReviews[String(selectedDetailPage)] ?? 0) <=
                                0
                              }
                              className="rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-bold text-red-600 disabled:opacity-35"
                            >
                              Sıfırla
                            </button>
                          </div>
                        </div>
                      )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. UZUN BASMA / SAĞ TIK KÜÇÜK HIZLI İŞLEM KUTUCUĞU */}
      {quickMenu && quickMenuTally && quickMenuSurahVisual && (
        <div
          ref={quickMenuRef}
          role="dialog"
          aria-label={`${quickMenu.pageNum}. Sayfa hızlı işlem`}
          style={{ left: `${quickMenu.x}px`, top: `${quickMenu.y}px` }}
          className="fixed z-50 w-[232px] rounded-2xl border-2 border-[#C88E26] bg-[#FFFDF9] p-3 text-[#0F2A4A] shadow-[0_14px_34px_rgba(15,42,74,0.28)]"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-black text-[#0F2A4A]">
                  {quickMenu.pageNum}. Sayfa
                </span>
                <span className="rounded-full bg-[#FAF2E1] px-2 py-0.5 text-[10px] font-extrabold text-[#8A5A0A]">
                  {quickMenuCount}×
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1">
                {quickMenuSurahVisual.surahs.map((surah) => (
                  <span
                    key={surah.number}
                    className="inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-bold text-[#0F2A4A]"
                    style={{
                      backgroundColor: surah.bgHex,
                      borderColor: surah.borderHex,
                    }}
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: surah.dotHex }}
                    />
                    {surah.nameTr}
                  </span>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setQuickMenu(null)}
              aria-label="Kapat"
              className="rounded-lg p-1 text-[#5B6B7C] hover:bg-[#FAF6EE] hover:text-[#0F2A4A]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <p className="mt-2 text-[11px] font-bold text-[#5B6B7C]">
            {quickMenuCount === 0
              ? "Henüz çentik yok"
              : [
                  quickMenuTally.starCount > 0
                    ? `${quickMenuTally.starCount} ${QURAN_TIER_META[quickMenuTally.tier].labelTr} ★`
                    : null,
                  quickMenuTally.tally > 0
                    ? `${quickMenuTally.tally} çentik`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" + ")}
          </p>

          <div className="mt-2.5 grid grid-cols-4 gap-1.5">
            <button
              type="button"
              disabled={quickMenuCount <= 0}
              onClick={() => onAdjustPageReview(quickMenu.pageNum, -1)}
              title="1 eksilt"
              className="flex flex-col items-center justify-center rounded-xl border border-[#DFCEAE] bg-[#FAF6EE] py-2 text-[11px] font-black text-[#0F2A4A] transition-colors hover:border-[#1D4E89] disabled:opacity-35"
            >
              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="mt-0.5 text-[10px]">-1</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onAdjustPageReview(quickMenu.pageNum, 1);
                if ((quickMenuCount + 1) % 5 === 0) {
                  triggerFiveFlash(quickMenu.pageNum);
                }
              }}
              title="1 artır"
              className="flex flex-col items-center justify-center rounded-xl bg-[#1D4E89] py-2 text-[11px] font-black text-white transition-colors hover:bg-[#163B68]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="mt-0.5 text-[10px]">+1</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onAdjustPageReview(quickMenu.pageNum, 5);
                triggerFiveFlash(quickMenu.pageNum);
              }}
              title="1 yıldız (+5) ekle"
              className="flex flex-col items-center justify-center rounded-xl bg-[#E5A93C] py-2 text-[11px] font-black text-[#0F2A4A] transition-all hover:brightness-105"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="mt-0.5 text-[10px]">+1 ★</span>
            </button>

            <button
              type="button"
              disabled={quickMenuCount <= 0}
              onClick={() => {
                onResetPageReview(quickMenu.pageNum);
                setQuickMenu(null);
              }}
              title="Sayfayı sıfırla"
              className="flex flex-col items-center justify-center rounded-xl border border-red-200 bg-red-50 py-2 text-[11px] font-black text-red-600 transition-colors hover:bg-red-100 disabled:opacity-35"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="mt-0.5 text-[10px]">Sil</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
