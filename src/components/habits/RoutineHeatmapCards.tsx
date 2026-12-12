"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  CheckSquare,
  Hash,
  Pencil,
  Plus,
  X,
} from "lucide-react";
import type {
  RoutineCheckStatus,
  RoutineTableCellValue,
  RoutineTableColumn,
  RoutineTableData,
} from "@/components/habits/RoutineTableView";

export const HABIT_CARD_COLORS = [
  { id: "lime", hex: "#84CC16", label: "Fıstık Yeşili" },
  { id: "cyan", hex: "#22D3EE", label: "Turkuaz" },
  { id: "amber", hex: "#F59E0B", label: "Altın Sarısı" },
  { id: "violet", hex: "#A78BFA", label: "Mor" },
  { id: "emerald", hex: "#10B981", label: "Zümrüt" },
  { id: "rose", hex: "#FB7185", label: "Mercan" },
  { id: "sky", hex: "#38BDF8", label: "Gök Mavisi" },
] as const;

export function getColumnAccentHex(col: RoutineTableColumn, index: number): string {
  if (col.color && /^#[0-9A-Fa-f]{6}$/.test(col.color)) {
    return col.color;
  }
  return HABIT_CARD_COLORS[index % HABIT_CARD_COLORS.length].hex;
}

const MONTHS_TR = [
  "Ocak",
  "Şubat",
  "Mart",
  "Nisan",
  "Mayıs",
  "Haziran",
  "Temmuz",
  "Ağustos",
  "Eylül",
  "Ekim",
  "Kasım",
  "Aralık",
] as const;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function toIso(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function formatShortDateTr(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS_TR[(m ?? 1) - 1] ?? ""}`;
}

function resolveStatus(val: RoutineTableCellValue | undefined): RoutineCheckStatus | null {
  if (val === true || val === "check") return "check";
  if (val === "cross" || val === "question") return val;
  return null;
}

function hexWithAlpha(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

interface YearGridCell {
  iso: string;
  inYear: boolean;
  isToday: boolean;
  isFuture: boolean;
}

/**
 * Seçili yılın tüm haftalarını (7 satır x ~53 sütun), kullanıcının hafta başlangıcına göre üretir.
 */
function buildYearHeatmapCells(
  year: number,
  weekStartDay: number,
  todayIso: string,
): YearGridCell[] {
  const jan1 = new Date(year, 0, 1);
  const dec31 = new Date(year, 11, 31);
  const leadOffset = (jan1.getDay() - weekStartDay + 7) % 7;
  const start = new Date(year, 0, 1 - leadOffset);

  const endOffset = (weekStartDay + 6 - dec31.getDay() + 7) % 7;
  const end = new Date(year, 11, 31 + endOffset);

  const cells: YearGridCell[] = [];
  const cursor = new Date(start);
  while (cursor <= end) {
    const iso = toIso(cursor);
    cells.push({
      iso,
      inYear: cursor.getFullYear() === year,
      isToday: iso === todayIso,
      isFuture: Boolean(todayIso) && iso > todayIso,
    });
    cursor.setDate(cursor.getDate() + 1);
  }
  return cells;
}

function computeCheckStreak(
  cells: RoutineTableData["cells"],
  colId: string,
  todayIso: string,
): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(todayIso)) return 0;
  const [y, m, d] = todayIso.split("-").map(Number);
  const cursor = new Date(y, m - 1, d);
  let streak = 0;

  // Bugün henüz yapılmadıysa dünden saymaya başla
  if (resolveStatus(cells[toIso(cursor)]?.[colId]) !== "check") {
    cursor.setDate(cursor.getDate() - 1);
  }

  for (let i = 0; i < 366; i += 1) {
    const iso = toIso(cursor);
    if (resolveStatus(cells[iso]?.[colId]) === "check") {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

interface HeatmapCardItemProps {
  col: RoutineTableColumn;
  index: number;
  year: number;
  selectedMonth: number;
  todayIso: string;
  gridCells: YearGridCell[];
  allCells: RoutineTableData["cells"];
  onToggleBinaryCheck: (iso: string, colId: string) => void;
  onUpdateNumber: (iso: string, colId: string, raw: string) => void;
  onEditColumn: (col: RoutineTableColumn) => void;
}

function HeatmapCardItem({
  col,
  index,
  year,
  selectedMonth,
  todayIso,
  gridCells,
  allCells,
  onToggleBinaryCheck,
  onUpdateNumber,
  onEditColumn,
}: HeatmapCardItemProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [selectedDayIso, setSelectedDayIso] = useState<string | null>(null);
  const accent = getColumnAccentHex(col, index);

  // Mevcut haftayı / bugünü sağ kenara hizalı aç
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const todayIdx = gridCells.findIndex((c) => c.isToday);
    if (todayIdx >= 0) {
      const weekCol = Math.floor(todayIdx / 7);
      const targetX = Math.max(0, (weekCol + 2) * 14 - el.clientWidth);
      el.scrollLeft = targetX;
    } else {
      el.scrollLeft = el.scrollWidth;
    }
  }, [gridCells, year]);

  // Sayısal sütun için maksimum değer (renk tonlaması için) ve özetler
  const summary = useMemo(() => {
    const monthPrefix = `${year}-${pad2(selectedMonth + 1)}-`;
    let monthCount = 0;
    let monthSum = 0;
    let maxVal = 0;

    for (const cell of gridCells) {
      if (!cell.inYear) continue;
      const val = allCells[cell.iso]?.[col.id];
      if (col.type === "check") {
        if (resolveStatus(val) === "check" && cell.iso.startsWith(monthPrefix)) {
          monthCount += 1;
        }
      } else if (typeof val === "number" && Number.isFinite(val) && val > 0) {
        if (val > maxVal) maxVal = val;
        if (cell.iso.startsWith(monthPrefix)) {
          monthCount += 1;
          monthSum += val;
        }
      }
    }

    const streak =
      col.type === "check" ? computeCheckStreak(allCells, col.id, todayIso) : 0;

    return { monthCount, monthSum, maxVal, streak };
  }, [allCells, col.id, col.type, gridCells, selectedMonth, todayIso, year]);

  const activeTodayIso =
    todayIso || toIso(new Date());
  const isTodayBeforeStart = Boolean(
    col.startDate && activeTodayIso < col.startDate,
  );
  const todayVal = allCells[activeTodayIso]?.[col.id];
  const todayIsDone =
    col.type === "check" && resolveStatus(todayVal) === "check";
  const todayNumText =
    col.type === "number"
      ? todayVal === "-"
        ? "-"
        : typeof todayVal === "number" && Number.isFinite(todayVal)
          ? String(todayVal)
          : ""
      : "";

  const subtitle =
    col.type === "check"
      ? summary.streak > 0
        ? `${MONTHS_TR[selectedMonth]}: ${summary.monthCount} gün · ${summary.streak} gün seri`
        : `${MONTHS_TR[selectedMonth]}: ${summary.monthCount} gün tamamlandı`
      : `${MONTHS_TR[selectedMonth]}: ${summary.monthSum.toLocaleString("tr-TR")}${
          col.unit ? ` ${col.unit}` : ""
        } (${summary.monthCount} gün)`;

  const selectedCellVal = selectedDayIso
    ? allCells[selectedDayIso]?.[col.id]
    : undefined;

  return (
    <article
      className="overflow-hidden rounded-3xl border bg-[#0F2138] p-4 text-white shadow-md transition-all"
      style={{ borderColor: hexWithAlpha(accent, 0.35) }}
    >
      {/* Kart Başlığı */}
      <div className="mb-3.5 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onEditColumn(col)}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
          title="Sütunu ve rengini düzenle"
        >
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
            style={{
              backgroundColor: hexWithAlpha(accent, 0.2),
              color: accent,
            }}
          >
            {col.type === "check" ? (
              <CheckSquare className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Hash className="h-5 w-5" aria-hidden="true" />
            )}
          </span>
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 text-base font-extrabold leading-tight text-white">
              <span className="truncate">{col.name}</span>
              <Pencil className="h-3 w-3 shrink-0 text-slate-400" />
            </span>
            <span className="mt-0.5 block truncate text-xs font-medium text-slate-300/85">
              {subtitle}
            </span>
          </span>
        </button>

        {/* Sağ Üst: Bugün İçin Hızlı İşaretleme (Sadece Yaptı/Yapmadı) veya Sayı/Tire Girişi */}
        {col.type === "check" ? (
          <button
            type="button"
            disabled={isTodayBeforeStart}
            onClick={() => onToggleBinaryCheck(activeTodayIso, col.id)}
            aria-label={`Bugün — ${col.name}`}
            title={
              isTodayBeforeStart
                ? `Başlangıç tarihinden (${col.startDate}) önce`
                : "Bugünü işaretle: Yaptı / Yapmadı"
            }
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
            style={
              todayIsDone
                ? {
                    backgroundColor: accent,
                    borderColor: accent,
                    color: "#0A192B",
                  }
                : {
                    backgroundColor: hexWithAlpha(accent, 0.12),
                    borderColor: hexWithAlpha(accent, 0.55),
                    color: accent,
                  }
            }
          >
            {todayIsDone ? (
              <Check className="h-5 w-5" strokeWidth={3} />
            ) : (
              <Plus className="h-5 w-5" strokeWidth={2.5} />
            )}
          </button>
        ) : (
          <div
            className={`flex h-11 shrink-0 items-center rounded-2xl border-2 px-2.5 ${
              isTodayBeforeStart ? "opacity-40" : ""
            }`}
            style={{
              backgroundColor: hexWithAlpha(accent, 0.14),
              borderColor: hexWithAlpha(accent, 0.55),
            }}
          >
            <input
              type="text"
              inputMode="text"
              disabled={isTodayBeforeStart}
              value={todayNumText}
              onChange={(e) =>
                onUpdateNumber(activeTodayIso, col.id, e.target.value)
              }
              aria-label={`Bugün — ${col.name}`}
              placeholder="Bugün"
              className="w-12 bg-transparent text-center text-sm font-black text-white outline-none placeholder:text-[11px] placeholder:font-semibold placeholder:text-slate-300/70 disabled:cursor-not-allowed"
            />
            {col.unit && (
              <span
                className="ml-0.5 text-[11px] font-bold"
                style={{ color: accent }}
              >
                {col.unit}
              </span>
            )}
          </div>
        )}
      </div>

      {/* 7 Satırlı Yıllık Nokta Isı Haritası */}
      <div
        ref={scrollRef}
        className="overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <div
          className="grid w-max grid-flow-col grid-rows-7 gap-[3px]"
          role="grid"
          aria-label={`${col.name} ${year} ısı haritası`}
        >
          {gridCells.map((cell) => {
            if (!cell.inYear) {
              return (
                <span
                  key={cell.iso}
                  className="h-[11px] w-[11px] rounded-[3px] bg-transparent"
                  aria-hidden="true"
                />
              );
            }

            const isBeforeStart = Boolean(
              col.startDate && cell.iso < col.startDate,
            );

            if (isBeforeStart) {
              return (
                <span
                  key={cell.iso}
                  aria-disabled="true"
                  title={`${formatShortDateTr(cell.iso)} — başlangıç tarihinden önce`}
                  className="h-[11px] w-[11px] cursor-not-allowed rounded-[3px] bg-[#1E2530]"
                />
              );
            }

            const rawVal = allCells[cell.iso]?.[col.id];
            let bgColor = cell.isFuture
              ? hexWithAlpha(accent, 0.09)
              : hexWithAlpha(accent, 0.2);

            // Isı haritası görünümünde yalnızca "yaptı" (check) parlar;
            // tablo görünümündeki kırmızı çarpı ve gri soru işareti burada orijinal soluk renkte görünür.
            if (col.type === "check") {
              if (resolveStatus(rawVal) === "check") {
                bgColor = accent;
              }
            } else if (typeof rawVal === "number" && Number.isFinite(rawVal) && rawVal > 0) {
              const ratio = summary.maxVal > 0 ? rawVal / summary.maxVal : 1;
              const alpha = 0.45 + Math.min(1, ratio) * 0.55;
              bgColor = hexWithAlpha(accent, alpha);
            }

            const isSelected = selectedDayIso === cell.iso;

            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => {
                  if (col.type === "check") {
                    onToggleBinaryCheck(cell.iso, col.id);
                    setSelectedDayIso(cell.iso);
                  } else {
                    setSelectedDayIso((prev) =>
                      prev === cell.iso ? null : cell.iso,
                    );
                  }
                }}
                title={`${formatShortDateTr(cell.iso)} — ${col.name}`}
                aria-label={`${formatShortDateTr(cell.iso)} — ${col.name}`}
                className={`h-[11px] w-[11px] rounded-[3px] transition-transform hover:scale-125 ${
                  cell.isToday
                    ? "ring-[1.5px] ring-white ring-offset-1 ring-offset-[#0F2138]"
                    : isSelected
                      ? "ring-[1.5px] ring-gold"
                      : ""
                }`}
                style={{ backgroundColor: bgColor }}
              />
            );
          })}
        </div>
      </div>

      {/* Seçilen Gün İçin Hızlı Düzenleme / Bilgi Satırı */}
      {selectedDayIso && (
        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl bg-white/10 px-3 py-1.5 text-xs">
          <span className="font-bold text-slate-200">
            {formatShortDateTr(selectedDayIso)} {year}
          </span>
          {col.type === "check" ? (
            <div className="flex items-center gap-2">
              <span className="font-semibold text-white">
                {resolveStatus(selectedCellVal) === "check"
                  ? "✓ Yaptı"
                  : "Yapmadı"}
              </span>
              <button
                type="button"
                onClick={() => setSelectedDayIso(null)}
                aria-label="Kapat"
                className="text-slate-300 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                inputMode="text"
                autoFocus
                value={
                  selectedCellVal === "-"
                    ? "-"
                    : typeof selectedCellVal === "number" &&
                        Number.isFinite(selectedCellVal)
                      ? String(selectedCellVal)
                      : ""
                }
                onChange={(e) =>
                  onUpdateNumber(selectedDayIso, col.id, e.target.value)
                }
                placeholder="Sayı / -"
                className="w-16 rounded-lg border border-white/25 bg-[#0A192B] px-2 py-0.5 text-center text-xs font-bold text-white outline-none focus:border-gold"
              />
              {col.unit && (
                <span className="text-[11px] text-slate-300">{col.unit}</span>
              )}
              <button
                type="button"
                onClick={() => setSelectedDayIso(null)}
                aria-label="Kapat"
                className="ml-1 text-slate-300 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

interface RoutineHeatmapCardsProps {
  data: RoutineTableData;
  year: number;
  selectedMonth: number;
  todayIso: string;
  onToggleBinaryCheck: (iso: string, colId: string) => void;
  onUpdateNumber: (iso: string, colId: string, raw: string) => void;
  onEditColumn: (col: RoutineTableColumn) => void;
  onAddColumn: () => void;
}

export default function RoutineHeatmapCards({
  data,
  year,
  selectedMonth,
  todayIso,
  onToggleBinaryCheck,
  onUpdateNumber,
  onEditColumn,
  onAddColumn,
}: RoutineHeatmapCardsProps) {
  const gridCells = useMemo(
    () => buildYearHeatmapCells(year, data.settings.weekStartDay, todayIso),
    [data.settings.weekStartDay, todayIso, year],
  );

  if (data.columns.length === 0) {
    return (
      <div className="rounded-3xl border-2 border-dashed border-slate-300 bg-white px-6 py-12 text-center shadow-sm">
        <p className="text-sm font-bold text-ink">
          Henüz alışkanlık sütunu eklemedin.
        </p>
        <p className="mt-1 text-xs text-surface-muted">
          Sağ üstteki <strong>+</strong> butonuna basarak sütun eklediğinde her
          biri burada renkli nokta kartı olarak görünecek.
        </p>
        <button
          type="button"
          onClick={onAddColumn}
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white hover:bg-primary-dark"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          İlk Sütunu Ekle
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {data.columns.map((col, idx) => (
        <HeatmapCardItem
          key={col.id}
          col={col}
          index={idx}
          year={year}
          selectedMonth={selectedMonth}
          todayIso={todayIso}
          gridCells={gridCells}
          allCells={data.cells}
          onToggleBinaryCheck={onToggleBinaryCheck}
          onUpdateNumber={onUpdateNumber}
          onEditColumn={onEditColumn}
        />
      ))}
    </div>
  );
}
