"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Eraser,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  QURAN_PAGES_PER_ROW,
  QURAN_TOTAL_PAGES,
  type QuranPageStatus,
} from "@/lib/ezber-types";

interface QuranGridPanelProps {
  pages: Record<string, Exclude<QuranPageStatus, "empty">>;
  pageReviews: Record<string, number>;
  onSetPageStatus: (page: number, status: QuranPageStatus) => void;
  onSetPageRange: (from: number, to: number, status: QuranPageStatus) => void;
  onAdjustPageReview: (page: number, delta: number) => void;
}

const BRUSHES: Array<{
  id: QuranPageStatus;
  label: string;
  shortLabel: string;
  cellClass: string;
  swatchClass: string;
}> = [
  {
    id: "memorized",
    label: "Ezberlendi",
    shortLabel: "Ezberlendi",
    cellClass: "border-emerald-600 bg-emerald-500 text-white",
    swatchClass: "bg-emerald-500 border-emerald-600",
  },
  {
    id: "solid",
    label: "Sağlam (Pişmiş)",
    shortLabel: "Sağlam",
    cellClass: "border-[#163B68] bg-[#1D4E89] text-white",
    swatchClass: "bg-[#1D4E89] border-[#163B68]",
  },
  {
    id: "learning",
    label: "Ezberleniyor",
    shortLabel: "Çalışılıyor",
    cellClass: "border-[#C88E26] bg-[#F4CC76] text-[#0F2A4A]",
    swatchClass: "bg-[#F4CC76] border-[#C88E26]",
  },
  {
    id: "review",
    label: "Tekrar Lazım",
    shortLabel: "Tekrar",
    cellClass: "border-rose-600 bg-rose-500 text-white",
    swatchClass: "bg-rose-500 border-rose-600",
  },
  {
    id: "empty",
    label: "Silgi",
    shortLabel: "Sil",
    cellClass: "border-[#DDD1BC] bg-[#F6EFE2] text-[#7A6A53]",
    swatchClass: "bg-[#F6EFE2] border-[#CBBBA0]",
  },
];

const STATUS_CELL_CLASS: Record<QuranPageStatus, string> = {
  empty:
    "border-[#DDD1BC] bg-[#F7F0E4] text-[#8A7960] hover:border-[#1D4E89]/60 hover:bg-[#EFE5D4]",
  learning:
    "border-[#C88E26] bg-[#F4CC76] text-[#0F2A4A] hover:brightness-95",
  memorized:
    "border-emerald-600 bg-emerald-500 text-white hover:bg-emerald-600",
  review: "border-rose-600 bg-rose-500 text-white hover:bg-rose-600",
  solid: "border-[#153A66] bg-[#1D4E89] text-white hover:bg-[#163B68]",
};

interface QuranRow {
  rowIndex: number; // 0..30
  label: string;
  title: string;
  startPage: number;
  endPage: number;
  pages: number[];
}

const QURAN_ROWS: QuranRow[] = (() => {
  const rows: QuranRow[] = [];
  const totalRows = Math.ceil(QURAN_TOTAL_PAGES / QURAN_PAGES_PER_ROW);
  for (let r = 0; r < totalRows; r++) {
    const startPage = r * QURAN_PAGES_PER_ROW + 1;
    const endPage = Math.min(QURAN_TOTAL_PAGES, startPage + QURAN_PAGES_PER_ROW - 1);
    const list: number[] = [];
    for (let p = startPage; p <= endPage; p++) list.push(p);
    rows.push({
      rowIndex: r,
      label: r < 30 ? `${r + 1}` : "Son",
      title:
        r < 30
          ? `${r + 1}. Cüz (${startPage}–${endPage}. Sayfa)`
          : `Son Sayfalar (${startPage}–${endPage})`,
      startPage,
      endPage,
      pages: list,
    });
  }
  return rows;
})();

export default function QuranGridPanel({
  pages,
  pageReviews,
  onSetPageStatus,
  onSetPageRange,
  onAdjustPageReview,
}: QuranGridPanelProps) {
  const [activeBrush, setActiveBrush] = useState<QuranPageStatus>("memorized");
  const [wideNumberedMode, setWideNumberedMode] = useState(false);
  const [zoomRowIndex, setZoomRowIndex] = useState<number | null>(null);
  const [rangeOpen, setRangeOpen] = useState(false);
  const [rangeFrom, setRangeFrom] = useState("1");
  const [rangeTo, setRangeTo] = useState("20");
  const [selectedDetailPage, setSelectedDetailPage] = useState<number | null>(null);

  const isPaintingRef = useRef(false);
  const paintTargetStatusRef = useRef<QuranPageStatus>("memorized");

  useEffect(() => {
    const stopPainting = () => {
      isPaintingRef.current = false;
    };
    window.addEventListener("pointerup", stopPainting);
    window.addEventListener("pointercancel", stopPainting);
    return () => {
      window.removeEventListener("pointerup", stopPainting);
      window.removeEventListener("pointercancel", stopPainting);
    };
  }, []);

  const stats = useMemo(() => {
    let memorized = 0;
    let solid = 0;
    let learning = 0;
    let review = 0;
    for (const status of Object.values(pages)) {
      if (status === "memorized") memorized += 1;
      else if (status === "solid") solid += 1;
      else if (status === "learning") learning += 1;
      else if (status === "review") review += 1;
    }
    const doneTotal = memorized + solid;
    const percent = Math.round((doneTotal / QURAN_TOTAL_PAGES) * 1000) / 10;

    let completedJuz = 0;
    for (let j = 0; j < 30; j++) {
      const start = j * 20 + 1;
      const end = start + 19;
      let allDone = true;
      for (let p = start; p <= end; p++) {
        const st = pages[String(p)];
        if (st !== "memorized" && st !== "solid") {
          allDone = false;
          break;
        }
      }
      if (allDone) completedJuz += 1;
    }

    return { memorized, solid, learning, review, doneTotal, percent, completedJuz };
  }, [pages]);

  const handleCellPointerDown = (pageNum: number) => {
    const current = pages[String(pageNum)] ?? "empty";
    const nextStatus: QuranPageStatus =
      activeBrush !== "empty" && current === activeBrush ? "empty" : activeBrush;
    isPaintingRef.current = true;
    paintTargetStatusRef.current = nextStatus;
    onSetPageStatus(pageNum, nextStatus);
  };

  const handleCellPointerEnter = (pageNum: number) => {
    if (!isPaintingRef.current) return;
    onSetPageStatus(pageNum, paintTargetStatusRef.current);
  };

  const handleApplyRange = () => {
    const a = Math.max(1, Math.min(QURAN_TOTAL_PAGES, parseInt(rangeFrom, 10) || 1));
    const b = Math.max(1, Math.min(QURAN_TOTAL_PAGES, parseInt(rangeTo, 10) || 1));
    const from = Math.min(a, b);
    const to = Math.max(a, b);
    onSetPageRange(from, to, activeBrush);
    setRangeOpen(false);
  };

  const zoomedRow = zoomRowIndex !== null ? QURAN_ROWS[zoomRowIndex] ?? null : null;

  return (
    <div className="space-y-3.5">
      {/* Üst Özet Kartı */}
      <div className="rounded-3xl border-2 border-[#DFCEAE] bg-[#FFFDF9] p-3.5 shadow-sm sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#5B6B7C]">
              Kur’ân-ı Kerîm Hıfz Çizelgesi
            </p>
            <div className="mt-0.5 flex items-baseline gap-2">
              <span className="text-xl font-black text-[#0F2A4A] sm:text-2xl">
                {stats.doneTotal}
                <span className="text-sm font-bold text-[#5B6B7C]">
                  {" "}
                  / {QURAN_TOTAL_PAGES} sayfa
                </span>
              </span>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-black text-emerald-700">
                %{stats.percent}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="rounded-xl border border-[#DFCEAE] bg-[#FAF6EE] px-2.5 py-1 text-xs font-extrabold text-[#0F2A4A]">
              {stats.completedJuz} / 30 Cüz
            </span>
          </div>
        </div>

        {/* İlerleme Çubuğu */}
        <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[#EFE6D6]">
          <div className="flex h-full w-full">
            <div
              className="h-full bg-[#1D4E89] transition-all duration-300"
              style={{ width: `${(stats.solid / QURAN_TOTAL_PAGES) * 100}%` }}
            />
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${(stats.memorized / QURAN_TOTAL_PAGES) * 100}%` }}
            />
            <div
              className="h-full bg-[#F4CC76] transition-all duration-300"
              style={{ width: `${(stats.learning / QURAN_TOTAL_PAGES) * 100}%` }}
            />
            <div
              className="h-full bg-rose-500 transition-all duration-300"
              style={{ width: `${(stats.review / QURAN_TOTAL_PAGES) * 100}%` }}
            />
          </div>
        </div>

        {/* Durum Dağılımı */}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-bold text-[#5B6B7C]">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
            Ezberlendi: <strong className="text-[#0F2A4A]">{stats.memorized}</strong>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#1D4E89]" />
            Sağlam: <strong className="text-[#0F2A4A]">{stats.solid}</strong>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#F4CC76]" />
            Çalışılıyor: <strong className="text-[#0F2A4A]">{stats.learning}</strong>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
            Tekrar Lazım: <strong className="text-[#0F2A4A]">{stats.review}</strong>
          </span>
        </div>
      </div>

      {/* Fırça (Durum Seçici) + Toplu Aralık & Görünüm Kontrolleri */}
      <div className="rounded-2xl border-2 border-[#DFCEAE] bg-[#FFFDF9] p-2.5 shadow-sm sm:p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="radiogroup"
            aria-label="İşaretleme rengi"
            className="flex flex-wrap items-center gap-1.5"
          >
            {BRUSHES.map((brush) => {
              const active = activeBrush === brush.id;
              return (
                <button
                  key={brush.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setActiveBrush(brush.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold transition-all ${
                    active
                      ? "border-[#0F2A4A] bg-[#0F2A4A] text-white shadow-sm"
                      : "border-[#DFCEAE] bg-[#FAF6EE] text-[#0F2A4A] hover:border-[#1D4E89]/60"
                  }`}
                >
                  {brush.id === "empty" ? (
                    <Eraser className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <span
                      className={`h-3 w-3 rounded-[4px] border ${brush.swatchClass}`}
                      aria-hidden="true"
                    />
                  )}
                  <span>{brush.shortLabel}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setRangeOpen((v) => !v)}
              aria-expanded={rangeOpen}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold transition-colors ${
                rangeOpen
                  ? "border-[#C88E26] bg-[#FDF4DD] text-[#0F2A4A]"
                  : "border-[#DFCEAE] bg-[#FAF6EE] text-[#5B6B7C] hover:text-[#0F2A4A]"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Aralık</span>
            </button>

            <button
              type="button"
              onClick={() => setWideNumberedMode((v) => !v)}
              aria-pressed={wideNumberedMode}
              title="Mobilde büyük numaralı görünüm / ekrana sığdır"
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-extrabold transition-colors sm:hidden ${
                wideNumberedMode
                  ? "border-[#1D4E89] bg-[#1D4E89] text-white"
                  : "border-[#DFCEAE] bg-[#FAF6EE] text-[#5B6B7C]"
              }`}
            >
              {wideNumberedMode ? (
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{wideNumberedMode ? "Sığdır" : "Büyüt"}</span>
            </button>
          </div>
        </div>

        {/* Toplu Sayfa Aralığı İşaretleme Çubuğu */}
        {rangeOpen && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-xl border border-[#E5D7BF] bg-[#FAF6EE] p-2.5">
            <span className="text-[11px] font-extrabold text-[#0F2A4A]">
              Toplu İşaretle:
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
              onClick={handleApplyRange}
              className="inline-flex items-center gap-1 rounded-xl bg-[#1D4E89] px-3 py-1.5 text-[11px] font-extrabold text-white hover:brightness-110"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Uygula
            </button>
            <button
              type="button"
              onClick={() => {
                setRangeFrom("581");
                setRangeTo("606");
              }}
              className="rounded-lg border border-[#DFCEAE] bg-white px-2 py-1 text-[10px] font-bold text-[#5B6B7C] hover:text-[#0F2A4A]"
            >
              Amme (581–606)
            </button>
          </div>
        )}
      </div>

      {/* 606 KUTUCUKLUK ANA IZGARASI (HER SATIRDA TAM 20 KUTUCUK) */}
      <div className="rounded-3xl border-2 border-[#DFCEAE] bg-[#FFFDF9] p-2 shadow-sm sm:p-4">
        <div className="mb-2 flex items-center justify-between px-1 text-[11px] font-bold text-[#5B6B7C]">
          <span>Her satır 1 cüz (20 sayfa) · Toplam 606 kutucuk</span>
          <span className="text-[10px] text-[#9A6B1A]">
            Büyütmek için cüz numarasına dokun
          </span>
        </div>

        <div className={wideNumberedMode ? "overflow-x-auto pb-2" : ""}>
          <div
            className={`space-y-[3px] sm:space-y-1.5 ${
              wideNumberedMode ? "min-w-[660px]" : "w-full"
            }`}
          >
            {/* Üst Sütun Numaraları (1..20) */}
            <div className="flex items-center gap-1 sm:gap-2">
              <span className="w-6 shrink-0 text-center text-[9px] font-black text-[#9A6B1A] sm:w-9 sm:text-[10px]">
                Cüz
              </span>
              <div className="grid flex-1 grid-cols-[repeat(20,minmax(0,1fr))] gap-[2px] sm:gap-1">
                {Array.from({ length: QURAN_PAGES_PER_ROW }, (_, i) => (
                  <span
                    key={i}
                    className="text-center text-[8px] font-extrabold text-[#8A7960] sm:text-[10px]"
                  >
                    {i + 1}
                  </span>
                ))}
              </div>
            </div>

            {/* 31 Satır: 30 Cüz (600 kutu) + 31. Satır (601–606) */}
            {QURAN_ROWS.map((row) => {
              const rowDone = row.pages.filter((p) => {
                const st = pages[String(p)];
                return st === "memorized" || st === "solid";
              }).length;
              const isRowComplete = rowDone === row.pages.length;
              const isZoomed = zoomRowIndex === row.rowIndex;

              return (
                <div key={row.rowIndex} className="space-y-1.5">
                  <div className="flex items-center gap-1 sm:gap-2">
                    {/* Cüz Numarası Butonu (Dokununca o satırı büyütür) */}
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
                      className={`flex h-4 w-6 shrink-0 items-center justify-center rounded-md border text-[9px] font-black transition-colors sm:h-7 sm:w-9 sm:rounded-lg sm:text-[11px] ${
                        isZoomed
                          ? "border-[#0F2A4A] bg-[#0F2A4A] text-[#F4CC76]"
                          : isRowComplete
                            ? "border-emerald-500 bg-emerald-50 text-emerald-800"
                            : "border-[#E3D6C0] bg-[#FAF6EE] text-[#5B6B7C] hover:border-[#1D4E89] hover:text-[#0F2A4A]"
                      }`}
                    >
                      {row.label}
                    </button>

                    {/* 20 Kutucukluk Satır */}
                    <div
                      data-quran-row={row.rowIndex + 1}
                      className="grid flex-1 grid-cols-[repeat(20,minmax(0,1fr))] gap-[2px] sm:gap-1"
                    >
                      {row.pages.map((pageNum) => {
                        const status: QuranPageStatus =
                          pages[String(pageNum)] ?? "empty";

                        return (
                          <button
                            key={pageNum}
                            type="button"
                            data-quran-page={pageNum}
                            onPointerDown={(e) => {
                              e.preventDefault();
                              handleCellPointerDown(pageNum);
                            }}
                            onPointerEnter={() => handleCellPointerEnter(pageNum)}
                            aria-label={`${pageNum}. Sayfa — ${
                              BRUSHES.find((b) => b.id === status)?.label ?? "Boş"
                            }`}
                            title={`${pageNum}. Sayfa (${row.title})`}
                            className={`flex aspect-square w-full select-none items-center justify-center rounded-[3px] border text-[8px] font-extrabold leading-none transition-transform active:scale-90 sm:rounded-md sm:text-[9.5px] ${STATUS_CELL_CLASS[status]}`}
                          >
                            <span
                              className={
                                wideNumberedMode
                                  ? "inline text-[9.5px]"
                                  : "hidden sm:inline"
                              }
                            >
                              {pageNum}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Cüz Satırı Yakınlaştırma Paneli (Dokunulan Cüz İçin Büyük Numaralı 20 Kutu) */}
                  {isZoomed && zoomedRow && (
                    <div className="rounded-2xl border-2 border-[#1D4E89]/35 bg-[#FAF6EE] p-3 shadow-inner">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-black text-[#0F2A4A]">
                            {zoomedRow.title}
                          </p>
                          <p className="text-[11px] font-semibold text-[#5B6B7C]">
                            Tamamlanan: {rowDone}/{zoomedRow.pages.length} sayfa
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onSetPageRange(
                                zoomedRow.startPage,
                                zoomedRow.endPage,
                                activeBrush,
                              )
                            }
                            className="rounded-xl bg-[#1D4E89] px-2.5 py-1 text-[11px] font-extrabold text-white hover:brightness-110"
                          >
                            Tüm Satıra Uygula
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

                      <div className="mt-2.5 grid grid-cols-5 gap-1.5 sm:grid-cols-10">
                        {zoomedRow.pages.map((pageNum) => {
                          const status: QuranPageStatus =
                            pages[String(pageNum)] ?? "empty";
                          const rev = pageReviews[String(pageNum)] ?? 0;
                          const isSelected = selectedDetailPage === pageNum;

                          return (
                            <button
                              key={pageNum}
                              type="button"
                              onClick={() => {
                                handleCellPointerDown(pageNum);
                                setSelectedDetailPage(pageNum);
                              }}
                              className={`relative flex flex-col items-center justify-center rounded-xl border-2 py-2 text-xs font-black transition-all active:scale-95 ${
                                STATUS_CELL_CLASS[status]
                              } ${isSelected ? "ring-2 ring-[#E5A93C] ring-offset-1" : ""}`}
                            >
                              <span>{pageNum}</span>
                              {rev > 0 && (
                                <span className="mt-0.5 text-[9px] font-bold opacity-85">
                                  {rev}×
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {selectedDetailPage !== null &&
                        selectedDetailPage >= zoomedRow.startPage &&
                        selectedDetailPage <= zoomedRow.endPage && (
                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5D7BF] bg-white px-3 py-2">
                            <span className="text-xs font-extrabold text-[#0F2A4A]">
                              {selectedDetailPage}. Sayfa Tekrar Sayısı:
                            </span>
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  onAdjustPageReview(selectedDetailPage, -1)
                                }
                                disabled={(pageReviews[String(selectedDetailPage)] ?? 0) <= 0}
                                aria-label="Sayfa tekrarını azalt"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#DFCEAE] bg-[#FAF6EE] text-[#0F2A4A] disabled:opacity-35"
                              >
                                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <span className="min-w-[36px] text-center text-xs font-black text-[#1D4E89]">
                                {pageReviews[String(selectedDetailPage)] ?? 0}×
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  onAdjustPageReview(selectedDetailPage, 1)
                                }
                                aria-label="Sayfa tekrarını artır"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#1D4E89] bg-[#1D4E89] text-white"
                              >
                                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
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
      </div>
    </div>
  );
}
