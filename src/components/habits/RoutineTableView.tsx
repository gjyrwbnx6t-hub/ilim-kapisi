"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  BarChart3,
  Calendar,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Hash,
  HelpCircle,
  LayoutGrid,
  Pencil,
  Plus,
  Settings,
  Table2,
  Trash2,
  X,
} from "lucide-react";
import RoutineHeatmapCards, {
  HABIT_CARD_COLORS,
} from "@/components/habits/RoutineHeatmapCards";

export type RoutineTableColumnType = "number" | "check";
export type RoutineCheckStatus = "check" | "cross" | "question";
export type RoutineTableCellValue = number | boolean | RoutineCheckStatus | "-";
export type RoutineTableViewMode = "table" | "heatmap";

export interface RoutineTableColumn {
  id: string;
  name: string;
  type: RoutineTableColumnType;
  unit?: string;
  color?: string;
  /** Alışkanlığın başlangıç tarihi (YYYY-MM-DD); öncesindeki günler kilitli görünür */
  startDate?: string;
}

export interface RoutineTableSettings {
  /** 0=Pazar, 1=Pazartesi, 2=Salı, 3=Çarşamba, 4=Perşembe, 5=Cuma, 6=Cumartesi */
  weekStartDay: number;
  /** İsteğe bağlı: belirli bir ayın kaçıncı günden başlayacağı (örn. "2026-10": 5 -> 5 Ekim) */
  monthStartDays?: Record<string, number>;
  /** Tablo görünümü veya HabitKit tarzı ısı haritası kart görünümü */
  viewMode?: RoutineTableViewMode;
}

export interface RoutineTableData {
  columns: RoutineTableColumn[];
  cells: Record<string, Record<string, RoutineTableCellValue>>;
  settings: RoutineTableSettings;
}

export const DEFAULT_ROUTINE_TABLE_DATA: RoutineTableData = {
  columns: [],
  cells: {},
  settings: {
    weekStartDay: 1, // Pazartesi (Bitiş: Pazar)
    monthStartDays: {},
  },
};

export function normalizeRoutineTableData(raw: unknown): RoutineTableData {
  if (!raw || typeof raw !== "object") {
    return {
      columns: [],
      cells: {},
      settings: { weekStartDay: 1, monthStartDays: {} },
    };
  }
  const obj = raw as Partial<RoutineTableData>;
  const columns: RoutineTableColumn[] = Array.isArray(obj.columns)
    ? obj.columns
        .filter(
          (col): col is RoutineTableColumn =>
            Boolean(col) &&
            typeof col === "object" &&
            typeof col.id === "string" &&
            typeof col.name === "string" &&
            col.name.trim().length > 0 &&
            (col.type === "number" || col.type === "check"),
        )
        .map((col) => ({
          id: col.id,
          name: col.name.trim(),
          type: col.type,
          ...(typeof col.unit === "string" && col.unit.trim()
            ? { unit: col.unit.trim() }
            : {}),
          ...(typeof col.color === "string" && /^#[0-9A-Fa-f]{6}$/.test(col.color)
            ? { color: col.color }
            : {}),
          ...(typeof col.startDate === "string" &&
          /^\d{4}-\d{2}-\d{2}$/.test(col.startDate)
            ? { startDate: col.startDate }
            : {}),
        }))
    : [];

  const cells: Record<string, Record<string, RoutineTableCellValue>> = {};
  if (obj.cells && typeof obj.cells === "object") {
    for (const [dateKey, row] of Object.entries(obj.cells)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !row || typeof row !== "object") {
        continue;
      }
      const cleanRow: Record<string, RoutineTableCellValue> = {};
      for (const [colId, val] of Object.entries(row)) {
        if (val === true || val === "check") {
          cleanRow[colId] = "check";
        } else if (val === "cross" || val === "question" || val === "-") {
          cleanRow[colId] = val;
        } else if (typeof val === "number" && Number.isFinite(val)) {
          cleanRow[colId] = val;
        }
      }
      if (Object.keys(cleanRow).length > 0) {
        cells[dateKey] = cleanRow;
      }
    }
  }

  const rawStart = obj.settings?.weekStartDay;
  const weekStartDay =
    typeof rawStart === "number" && Number.isInteger(rawStart) && rawStart >= 0 && rawStart <= 6
      ? rawStart
      : 1;

  const monthStartDays: Record<string, number> = {};
  if (obj.settings?.monthStartDays && typeof obj.settings.monthStartDays === "object") {
    for (const [monthKey, day] of Object.entries(obj.settings.monthStartDays)) {
      if (/^\d{4}-\d{2}$/.test(monthKey) && typeof day === "number" && day >= 1 && day <= 31) {
        monthStartDays[monthKey] = Math.floor(day);
      }
    }
  }

  const viewMode: RoutineTableViewMode =
    obj.settings?.viewMode === "heatmap" ? "heatmap" : "table";

  return {
    columns,
    cells,
    settings: {
      weekStartDay,
      monthStartDays,
      viewMode,
    },
  };
}

export function isEmptyRoutineTableData(data?: RoutineTableData): boolean {
  if (!data) return true;
  return (
    data.columns.length === 0 &&
    Object.keys(data.cells).length === 0 &&
    data.settings.weekStartDay === 1 &&
    Object.keys(data.settings.monthStartDays ?? {}).length === 0
  );
}

const WEEKDAYS = [
  { id: 1, label: "Pazartesi", short: "Pzt" },
  { id: 2, label: "Salı", short: "Sal" },
  { id: 3, label: "Çarşamba", short: "Çar" },
  { id: 4, label: "Perşembe", short: "Per" },
  { id: 5, label: "Cuma", short: "Cum" },
  { id: 6, label: "Cumartesi", short: "Cmt" },
  { id: 0, label: "Pazar", short: "Paz" },
] as const;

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

const MONTHS_SHORT_TR = [
  "Oca",
  "Şub",
  "Mar",
  "Nis",
  "May",
  "Haz",
  "Tem",
  "Ağu",
  "Eyl",
  "Eki",
  "Kas",
  "Ara",
] as const;

function resolveCheckStatus(
  val: RoutineTableCellValue | undefined,
): RoutineCheckStatus | null {
  if (val === true || val === "check") return "check";
  if (val === "cross" || val === "question") return val;
  return null;
}

function getNextCheckStatus(
  current: RoutineCheckStatus | null,
): RoutineCheckStatus | null {
  if (current === null) return "check";
  if (current === "check") return "cross";
  if (current === "cross") return "question";
  return null;
}

function getWeekdayInfo(dayId: number) {
  return WEEKDAYS.find((d) => d.id === ((dayId % 7) + 7) % 7) ?? WEEKDAYS[0];
}

function getWeekEndDay(weekStartDay: number): number {
  return (weekStartDay + 6) % 7;
}

function getWeekStartFromEnd(weekEndDay: number): number {
  return (weekEndDay + 1) % 7;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function makeMonthKey(year: number, monthIndex: number): string {
  return `${year}-${pad2(monthIndex + 1)}`;
}

function makeDateIso(year: number, monthIndex: number, day: number): string {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

function getDaysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function formatNumberSummary(value: number): string {
  const rounded = Math.round(value * 1000) / 1000;
  if (Number.isInteger(rounded)) return rounded.toLocaleString("tr-TR");
  return rounded.toLocaleString("tr-TR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

function formatEditableNumber(val: RoutineTableCellValue | undefined): string {
  if (val === "-") return "-";
  if (typeof val === "number" && Number.isFinite(val)) {
    return String(val).replace(".", ",");
  }
  return "";
}

export interface RoutineNumberInputProps {
  value: RoutineTableCellValue | undefined;
  onCommit: (raw: string) => void;
  ariaLabel: string;
  placeholder?: string;
  title?: string;
  className?: string;
  disabled?: boolean;
  autoFocus?: boolean;
}

/**
 * Ondalıklı sayıları (1,5 / 1.5 / 0,5) ve "yapılmadı" işareti olarak "-"
 * karakterini yazarken virgül/noktayı silmeden kabul eden kontrollü hücre girdisi.
 */
export function RoutineNumberInput({
  value,
  onCommit,
  ariaLabel,
  placeholder = "·",
  title = "Sayı girin (örn. 1,5) veya yapılmadı için - yazın",
  className = "",
  disabled = false,
  autoFocus = false,
}: RoutineNumberInputProps) {
  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState("");

  const externalText = formatEditableNumber(value);
  const displayValue = isFocused ? draft : externalText;

  const handleChange = (rawInput: string) => {
    const normalized = rawInput.replace(/[—–]/g, "-").trim();

    if (normalized === "") {
      setDraft("");
      onCommit("");
      return;
    }

    if (normalized === "-") {
      setDraft("-");
      onCommit("-");
      return;
    }

    // Yalnızca rakam ve en fazla bir ondalık ayırıcı (, veya .) kabul et
    if (!/^\d*[.,]?\d*$/.test(normalized)) {
      return;
    }

    setDraft(normalized);

    // Ara durumlar ("." veya ",") hariç geçerli sayı oluştuğunda anında kaydet
    const numericStr = normalized.replace(",", ".");
    if (numericStr !== "." && !numericStr.endsWith(".")) {
      const parsed = Number(numericStr);
      if (Number.isFinite(parsed) && parsed >= 0) {
        onCommit(numericStr);
      }
    }
  };

  const handleBlur = () => {
    const normalized = draft.replace(/[—–]/g, "-").trim();
    if (!normalized || normalized === "." || normalized === ",") {
      onCommit("");
    } else if (normalized === "-") {
      onCommit("-");
    } else {
      const numericStr = normalized.replace(",", ".");
      const parsed = Number(numericStr);
      if (Number.isFinite(parsed) && parsed >= 0) {
        onCommit(String(parsed));
      }
    }
    setIsFocused(false);
  };

  return (
    <input
      type="text"
      inputMode="text"
      autoFocus={autoFocus}
      disabled={disabled}
      value={displayValue}
      onFocus={(e) => {
        setDraft(externalText);
        setIsFocused(true);
        e.currentTarget.select();
      }}
      onChange={(e) => handleChange(e.target.value)}
      onBlur={handleBlur}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.currentTarget.blur();
        }
      }}
      aria-label={ariaLabel}
      placeholder={placeholder}
      title={title}
      className={className}
    />
  );
}

interface RoutineTableViewProps {
  data: RoutineTableData;
  today: string;
  direction: "ltr" | "rtl";
  language: "tr" | "ar";
  onChange: (updater: (prev: RoutineTableData) => RoutineTableData) => void;
  onBack: () => void;
}

export default function RoutineTableView({
  data,
  today,
  direction,
  language,
  onChange,
  onBack,
}: RoutineTableViewProps) {
  const initialDate = useMemo(() => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(today)) {
      const [y, m] = today.split("-").map(Number);
      return { year: y, month: m - 1 };
    }
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  }, [today]);

  const [selectedYear, setSelectedYear] = useState(initialDate.year);
  const [selectedMonth, setSelectedMonth] = useState(initialDate.month);
  const [monthsBarOpen, setMonthsBarOpen] = useState(false);
  const tableScrollRef = useRef<HTMLDivElement | null>(null);
  const todayRowRef = useRef<HTMLTableRowElement | null>(null);

  const viewMode: RoutineTableViewMode =
    data.settings.viewMode === "heatmap" ? "heatmap" : "table";

  const setViewMode = (nextMode: RoutineTableViewMode) => {
    onChange((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        viewMode: nextMode,
      },
    }));
  };

  // Modallar
  const [columnModalOpen, setColumnModalOpen] = useState(false);
  const [editingColumnId, setEditingColumnId] = useState<string | null>(null);
  const [colName, setColName] = useState("");
  const [colType, setColType] = useState<RoutineTableColumnType>("check");
  const [colUnit, setColUnit] = useState("");
  const [colColor, setColColor] = useState<string>(HABIT_CARD_COLORS[0].hex);
  const [colStartDate, setColStartDate] = useState<string>("");
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Tablo açıldığında veya bugünün bulunduğu aya gelindiğinde bugünün satırını tablo içinde ortaya kaydır
  useEffect(() => {
    if (viewMode !== "table") return;
    if (!today) return;
    const timer = window.setTimeout(() => {
      const rowEl = todayRowRef.current;
      if (!rowEl) return;
      const container = tableScrollRef.current;
      if (container) {
        const containerRect = container.getBoundingClientRect();
        const rowRect = rowEl.getBoundingClientRect();
        const theadHeight =
          container.querySelector("thead")?.getBoundingClientRect().height ?? 44;
        const rowTopInContainer =
          rowRect.top - containerRect.top + container.scrollTop;
        const visibleHeight = container.clientHeight - theadHeight;
        const targetScrollTop =
          rowTopInContainer -
          theadHeight -
          Math.max(0, (visibleHeight - rowRect.height) / 2);
        container.scrollTo({
          top: Math.max(0, targetScrollTop),
          behavior: "smooth",
        });
      } else {
        rowEl.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      }
    }, 90);
    return () => window.clearTimeout(timer);
  }, [selectedMonth, selectedYear, today, viewMode]);

  const monthKey = makeMonthKey(selectedYear, selectedMonth);
  const daysInMonth = getDaysInMonth(selectedYear, selectedMonth);
  const customStartDay = Math.min(
    daysInMonth,
    Math.max(1, data.settings.monthStartDays?.[monthKey] ?? 1),
  );

  const weekStartDay = data.settings.weekStartDay;
  const weekEndDay = getWeekEndDay(weekStartDay);
  const weekStartInfo = getWeekdayInfo(weekStartDay);
  const weekEndInfo = getWeekdayInfo(weekEndDay);

  // Seçili ayın gün satırları
  const monthRows = useMemo(() => {
    const rows: Array<{
      day: number;
      iso: string;
      label: string;
      shortLabel: string;
      weekday: number;
      isWeekStart: boolean;
      isToday: boolean;
    }> = [];
    const monthName = MONTHS_TR[selectedMonth];
    const monthShort = MONTHS_SHORT_TR[selectedMonth];

    for (let day = customStartDay; day <= daysInMonth; day += 1) {
      const dateObj = new Date(selectedYear, selectedMonth, day);
      const weekday = dateObj.getDay();
      const iso = makeDateIso(selectedYear, selectedMonth, day);
      rows.push({
        day,
        iso,
        label: `${day} ${monthName}`,
        shortLabel: `${day} ${monthShort}`,
        weekday,
        isWeekStart: day > customStartDay && weekday === weekStartDay,
        isToday: iso === today,
      });
    }
    return rows;
  }, [customStartDay, daysInMonth, selectedMonth, selectedYear, today, weekStartDay]);

  // Her ay kutucuğu için girilmiş gün sayısı özeti
  const monthFilledCounts = useMemo(() => {
    const counts = new Array<number>(12).fill(0);
    const yearPrefix = `${selectedYear}-`;
    for (const [iso, row] of Object.entries(data.cells)) {
      if (!iso.startsWith(yearPrefix)) continue;
      const hasAnyValue = Object.values(row).some(
        (val) =>
          resolveCheckStatus(val) !== null ||
          val === "-" ||
          (typeof val === "number" && Number.isFinite(val)),
      );
      if (!hasAnyValue) continue;
      const monthIdx = Number(iso.slice(5, 7)) - 1;
      if (monthIdx >= 0 && monthIdx < 12) {
        counts[monthIdx] += 1;
      }
    }
    return counts;
  }, [data.cells, selectedYear]);

  // Seçili ay için sütun bazlı toplamlar ve başlangıç tarihinden sonraki aktif gün sayısı
  const columnTotals = useMemo(() => {
    const totals: Record<string, { sum: number; activeDays: number }> = {};
    for (const col of data.columns) {
      let sum = 0;
      let activeDays = 0;
      for (const row of monthRows) {
        if (col.startDate && row.iso < col.startDate) continue;
        activeDays += 1;
        const val = data.cells[row.iso]?.[col.id];
        if (col.type === "check") {
          if (resolveCheckStatus(val) === "check") sum += 1;
        } else if (typeof val === "number" && Number.isFinite(val)) {
          sum += val;
        }
      }
      totals[col.id] = { sum, activeDays };
    }
    return totals;
  }, [data.cells, data.columns, monthRows]);

  // Sütun sayısı arttıkça özellikle mobilde sütun genişliğini dinamik küçült
  const colCount = data.columns.length;
  const density = useMemo(() => {
    if (colCount >= 8) {
      return {
        dayColClass: "w-[58px] min-w-[58px] sm:w-[96px] sm:min-w-[96px] px-1.5 sm:px-3",
        dataColClass: "w-[36px] min-w-[36px] sm:min-w-[52px]",
        addColClass: "w-8 min-w-[32px]",
        headerTextClass: "text-[9px] sm:text-[11px]",
        headerPadClass: "px-0.5 py-2 sm:px-1.5",
        cellHeightClass: "h-8 sm:h-9",
        badgeSizeClass: "h-5 w-5 sm:h-6 sm:w-6",
        iconSizeClass: "h-3 w-3 sm:h-3.5 sm:w-3.5",
        inputTextClass: "text-[11px] sm:text-xs px-0.5",
        showHeaderMeta: false,
        compactDayLabel: true,
      };
    }
    if (colCount >= 5) {
      return {
        dayColClass: "w-[64px] min-w-[64px] sm:w-[100px] sm:min-w-[100px] px-2 sm:px-3",
        dataColClass: "w-[44px] min-w-[44px] sm:min-w-[64px]",
        addColClass: "w-9 min-w-[36px]",
        headerTextClass: "text-[10px] sm:text-xs",
        headerPadClass: "px-1 py-2 sm:px-2",
        cellHeightClass: "h-8 sm:h-9",
        badgeSizeClass: "h-5 w-5 sm:h-6 sm:w-6",
        iconSizeClass: "h-3.5 w-3.5",
        inputTextClass: "text-xs px-1",
        showHeaderMeta: false,
        compactDayLabel: true,
      };
    }
    if (colCount >= 3) {
      return {
        dayColClass: "w-[74px] min-w-[74px] sm:w-[104px] sm:min-w-[104px] px-2 sm:px-3",
        dataColClass: "w-[58px] min-w-[58px] sm:min-w-[78px]",
        addColClass: "w-10 min-w-[40px]",
        headerTextClass: "text-[11px] sm:text-xs",
        headerPadClass: "px-1 py-2 sm:px-2",
        cellHeightClass: "h-9",
        badgeSizeClass: "h-6 w-6",
        iconSizeClass: "h-3.5 w-3.5",
        inputTextClass: "text-xs sm:text-sm px-1",
        showHeaderMeta: false,
        compactDayLabel: true,
      };
    }
    return {
      dayColClass: "w-[92px] min-w-[92px] sm:w-[112px] sm:min-w-[112px] px-2.5 sm:px-3",
      dataColClass: "min-w-[76px] sm:min-w-[96px]",
      addColClass: "w-12 min-w-[48px]",
      headerTextClass: "text-xs",
      headerPadClass: "px-2 py-2.5",
      cellHeightClass: "h-10",
      badgeSizeClass: "h-6 w-6",
      iconSizeClass: "h-4 w-4",
      inputTextClass: "text-sm px-2",
      showHeaderMeta: true,
      compactDayLabel: false,
    };
  }, [colCount]);

  const openAddColumn = () => {
    setEditingColumnId(null);
    setColName("");
    setColType("check");
    setColUnit("");
    setColColor(
      HABIT_CARD_COLORS[data.columns.length % HABIT_CARD_COLORS.length].hex,
    );
    setColStartDate("");
    setColumnModalOpen(true);
  };

  const openEditColumn = (col: RoutineTableColumn) => {
    const idx = data.columns.findIndex((c) => c.id === col.id);
    setEditingColumnId(col.id);
    setColName(col.name);
    setColType(col.type);
    setColUnit(col.unit ?? "");
    setColColor(
      col.color ??
        HABIT_CARD_COLORS[(idx >= 0 ? idx : 0) % HABIT_CARD_COLORS.length].hex,
    );
    setColStartDate(col.startDate ?? "");
    setColumnModalOpen(true);
  };

  const handleSaveColumn = (event: FormEvent) => {
    event.preventDefault();
    const trimmedName = colName.trim();
    if (!trimmedName) return;
    const trimmedUnit = colType === "number" ? colUnit.trim() : "";
    const cleanStartDate = /^\d{4}-\d{2}-\d{2}$/.test(colStartDate.trim())
      ? colStartDate.trim()
      : undefined;

    onChange((prev) => {
      if (editingColumnId) {
        return {
          ...prev,
          columns: prev.columns.map((c) =>
            c.id === editingColumnId
              ? {
                  ...c,
                  name: trimmedName,
                  type: colType,
                  color: colColor,
                  startDate: cleanStartDate,
                  ...(trimmedUnit ? { unit: trimmedUnit } : { unit: undefined }),
                }
              : c,
          ),
        };
      }
      const newCol: RoutineTableColumn = {
        id: `col-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
        name: trimmedName,
        type: colType,
        color: colColor,
        ...(cleanStartDate ? { startDate: cleanStartDate } : {}),
        ...(trimmedUnit ? { unit: trimmedUnit } : {}),
      };
      return {
        ...prev,
        columns: [...prev.columns, newCol],
      };
    });

    setColumnModalOpen(false);
  };

  const handleDeleteColumn = (columnId: string) => {
    onChange((prev) => {
      const nextCells: Record<string, Record<string, RoutineTableCellValue>> = {};
      for (const [iso, row] of Object.entries(prev.cells)) {
        const rest = { ...row };
        delete rest[columnId];
        if (Object.keys(rest).length > 0) {
          nextCells[iso] = rest;
        }
      }
      return {
        ...prev,
        columns: prev.columns.filter((c) => c.id !== columnId),
        cells: nextCells,
      };
    });
    if (editingColumnId === columnId) {
      setColumnModalOpen(false);
    }
  };

  const cycleCheckCell = (iso: string, columnId: string) => {
    onChange((prev) => {
      const prevRow = prev.cells[iso] ?? {};
      const current = resolveCheckStatus(prevRow[columnId]);
      const nextStatus = getNextCheckStatus(current);
      const nextRow = { ...prevRow };
      if (nextStatus) {
        nextRow[columnId] = nextStatus;
      } else {
        delete nextRow[columnId];
      }
      const nextCells = { ...prev.cells };
      if (Object.keys(nextRow).length > 0) {
        nextCells[iso] = nextRow;
      } else {
        delete nextCells[iso];
      }
      return { ...prev, cells: nextCells };
    });
  };

  const toggleBinaryCheckCell = (iso: string, columnId: string) => {
    onChange((prev) => {
      const prevRow = prev.cells[iso] ?? {};
      const isDone = resolveCheckStatus(prevRow[columnId]) === "check";
      const nextRow = { ...prevRow };
      if (isDone) {
        delete nextRow[columnId];
      } else {
        nextRow[columnId] = "check";
      }
      const nextCells = { ...prev.cells };
      if (Object.keys(nextRow).length > 0) {
        nextCells[iso] = nextRow;
      } else {
        delete nextCells[iso];
      }
      return { ...prev, cells: nextCells };
    });
  };

  const updateNumberCell = (iso: string, columnId: string, raw: string) => {
    const cleaned = raw.replace(",", ".").trim();
    onChange((prev) => {
      const prevRow = prev.cells[iso] ?? {};
      const nextRow = { ...prevRow };
      if (!cleaned || cleaned === ".") {
        delete nextRow[columnId];
      } else if (cleaned === "-" || cleaned === "—" || cleaned === "–") {
        nextRow[columnId] = "-";
      } else {
        const parsed = Number(cleaned);
        if (!Number.isFinite(parsed) || parsed < 0) return prev;
        nextRow[columnId] = Math.round(parsed * 1000) / 1000;
      }
      const nextCells = { ...prev.cells };
      if (Object.keys(nextRow).length > 0) {
        nextCells[iso] = nextRow;
      } else {
        delete nextCells[iso];
      }
      return { ...prev, cells: nextCells };
    });
  };

  const updateWeekStart = (nextStartDay: number) => {
    onChange((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        weekStartDay: nextStartDay,
      },
    }));
  };

  const updateMonthStartDay = (day: number) => {
    const safeDay = Math.min(daysInMonth, Math.max(1, Math.floor(day) || 1));
    onChange((prev) => {
      const nextMap = { ...(prev.settings.monthStartDays ?? {}) };
      if (safeDay === 1) {
        delete nextMap[monthKey];
      } else {
        nextMap[monthKey] = safeDay;
      }
      return {
        ...prev,
        settings: {
          ...prev.settings,
          monthStartDays: nextMap,
        },
      };
    });
  };

  return (
    <div
      dir={direction}
      className={`min-h-screen bg-slate-100 ${language === "ar" ? "font-arabic" : ""}`}
    >
      <div className="mx-auto w-full max-w-5xl px-4 pb-6 pt-4 sm:px-5">
        {/* Üst Çubuk (3 sabit yuvarlak buton + başlık + ekle) */}
        <div className="mb-5 flex items-center justify-between gap-2">
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm transition-colors hover:border-primary/30 hover:text-primary"
              aria-label="Tablo ayarları"
              title="Tablo ayarları"
            >
              <Settings className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onBack}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm transition-colors hover:border-primary/30 hover:text-primary"
              aria-label="İstatistikler"
              title="İstatistikler"
            >
              <BarChart3 className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-current="page"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-primary bg-primary text-white shadow-sm transition-colors"
              aria-label="Tablo"
              title="Tablo"
            >
              <Table2 className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="min-w-0 text-center">
            <h1 className="truncate text-lg font-black text-primary sm:text-2xl">
              Rutin Tablosu
            </h1>
            <p className="hidden text-[11px] font-semibold text-surface-muted sm:block">
              Hafta: {weekStartInfo.label} → {weekEndInfo.label}
            </p>
          </div>

          <button
            type="button"
            onClick={openAddColumn}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-white shadow-sm transition-colors hover:bg-primary-dark"
            aria-label="Sütun ekle"
            title="Yeni sütun ekle"
          >
            <Plus className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Açılır-Kapanır İnce Aylar Sekmesi */}
        <section className="mb-3 overflow-hidden rounded-2xl border border-cream-border bg-white shadow-xs">
          <div className="flex items-center justify-between gap-2 px-3 py-1.5">
            <button
              type="button"
              onClick={() => setMonthsBarOpen((prev) => !prev)}
              aria-expanded={monthsBarOpen}
              className="flex min-w-0 flex-1 items-center gap-2 py-0.5 text-left"
            >
              <Calendar
                className="h-3.5 w-3.5 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span className="truncate text-xs font-extrabold text-ink">
                {MONTHS_TR[selectedMonth]} {selectedYear}
              </span>
              <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-bold text-surface-muted">
                {monthFilledCounts[selectedMonth] > 0
                  ? `${monthFilledCounts[selectedMonth]} gün`
                  : "Boş"}
              </span>
              <ChevronDown
                className={`ml-auto h-4 w-4 shrink-0 text-surface-muted transition-transform duration-200 ${
                  monthsBarOpen ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            <div className="flex shrink-0 items-center gap-1 border-l border-cream-border pl-2">
              <button
                type="button"
                onClick={() => {
                  if (selectedMonth === 0) {
                    setSelectedYear((y) => y - 1);
                    setSelectedMonth(11);
                  } else {
                    setSelectedMonth((m) => m - 1);
                  }
                }}
                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-ink hover:bg-surface"
                aria-label="Önceki ay"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (selectedMonth === 11) {
                    setSelectedYear((y) => y + 1);
                    setSelectedMonth(0);
                  } else {
                    setSelectedMonth((m) => m + 1);
                  }
                }}
                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-ink hover:bg-surface"
                aria-label="Sonraki ay"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Hızlı Görünüm Değiştirici: Tablo ↔ Isı Haritası Kartları */}
            <div
              role="group"
              aria-label="Görünüm modu"
              className="flex shrink-0 items-center gap-0.5 rounded-xl border border-cream-border bg-surface p-0.5"
            >
              <button
                type="button"
                onClick={() => setViewMode("table")}
                aria-pressed={viewMode === "table"}
                aria-label="Tablo görünümü"
                title="Tablo görünümü"
                className={`inline-flex h-6 items-center gap-1 rounded-lg px-2 text-[11px] font-bold transition-colors ${
                  viewMode === "table"
                    ? "bg-primary text-white shadow-xs"
                    : "text-surface-muted hover:text-ink"
                }`}
              >
                <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Tablo</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("heatmap")}
                aria-pressed={viewMode === "heatmap"}
                aria-label="Kart görünümü"
                title="Isı haritası kart görünümü"
                className={`inline-flex h-6 items-center gap-1 rounded-lg px-2 text-[11px] font-bold transition-colors ${
                  viewMode === "heatmap"
                    ? "bg-primary text-white shadow-xs"
                    : "text-surface-muted hover:text-ink"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Kartlar</span>
              </button>
            </div>
          </div>

          {monthsBarOpen && (
            <div className="border-t border-cream-border bg-surface/60 px-3 py-2.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-surface-muted">
                  Ay Kutucuğu Seç
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setSelectedYear((y) => y - 1)}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 bg-white text-ink hover:border-primary"
                    aria-label="Önceki yıl"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <span className="min-w-[3.2rem] text-center text-xs font-black text-primary">
                    {selectedYear}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedYear((y) => y + 1)}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 bg-white text-ink hover:border-primary"
                    aria-label="Sonraki yıl"
                  >
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
                {MONTHS_TR.map((monthName, idx) => {
                  const isSelected = idx === selectedMonth;
                  const filledDays = monthFilledCounts[idx];
                  return (
                    <button
                      key={monthName}
                      type="button"
                      onClick={() => {
                        setSelectedMonth(idx);
                        setMonthsBarOpen(false);
                      }}
                      className={`flex flex-col items-start rounded-xl border px-2.5 py-1.5 text-left transition-all ${
                        isSelected
                          ? "border-primary bg-primary text-white shadow-xs"
                          : "border-cream-border bg-white text-ink hover:border-primary/40"
                      }`}
                    >
                      <span className="text-xs font-bold leading-tight">
                        {monthName}
                      </span>
                      <span
                        className={`text-[10px] font-semibold ${
                          isSelected ? "text-white/80" : "text-surface-muted"
                        }`}
                      >
                        {filledDays > 0 ? `${filledDays} gün` : "Boş"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {viewMode === "heatmap" ? (
          <RoutineHeatmapCards
            data={data}
            year={selectedYear}
            selectedMonth={selectedMonth}
            todayIso={today}
            onToggleBinaryCheck={toggleBinaryCheckCell}
            onUpdateNumber={updateNumberCell}
            onEditColumn={openEditColumn}
            onAddColumn={openAddColumn}
          />
        ) : (
        /* Seçili Ayın Tablo Kutucuğu */
        <section className="overflow-hidden rounded-3xl border-2 border-ink/85 bg-white shadow-md">
          {/* Ay Başlık Bandı */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-ink/85 bg-surface px-4 py-3.5 sm:px-5">
            <div>
              <h2 className="text-lg font-black text-ink">
                {MONTHS_TR[selectedMonth]} {selectedYear}
              </h2>
              <p className="text-xs font-medium text-surface-muted">
                {customStartDay}–{daysInMonth} {MONTHS_TR[selectedMonth]} ·{" "}
                {data.columns.length} sütun
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-cream-border bg-white px-3 py-1.5 text-xs font-bold text-ink transition-colors hover:border-primary"
              >
                <Settings className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                {weekStartInfo.short} – {weekEndInfo.short}
              </button>
              <button
                type="button"
                onClick={openAddColumn}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-primary-dark"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Sütun Ekle
              </button>
            </div>
          </div>

          {/* İlk Giriş Boş Sütun Bilgilendirmesi */}
          {data.columns.length === 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-950 sm:px-5">
              <span>
                Henüz sütun eklemedin. Sağ üstteki <strong>+</strong> butonuna
                basarak <strong>sayısal</strong> veya <strong>tik işaretli</strong>{" "}
                sütunlarını oluşturabilirsin.
              </span>
              <button
                type="button"
                onClick={openAddColumn}
                className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-white hover:bg-primary-dark"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                İlk Sütunu Ekle
              </button>
            </div>
          )}

          {/* Dijital Çizelge Tablosu (Başlıklar dikey kaydırmada, Günler yatay kaydırmada sabit) */}
          <div
            ref={tableScrollRef}
            className="max-h-[calc(100dvh-136px)] min-h-[320px] overflow-auto overscroll-contain"
          >
            <table
              className={`w-full border-separate border-spacing-0 text-center ${
                colCount >= 3 ? "table-fixed" : ""
              }`}
            >
              <thead>
                <tr className="bg-surface">
                  <th
                    scope="col"
                    className={`sticky left-0 top-0 z-30 border-b-[3px] border-r-2 border-ink bg-surface py-2.5 text-left text-xs font-black text-ink shadow-[0_2px_4px_rgba(15,42,74,0.08)] sm:text-sm ${density.dayColClass}`}
                  >
                    Günler
                  </th>

                  {data.columns.map((col) => (
                    <th
                      key={col.id}
                      scope="col"
                      className={`sticky top-0 z-20 border-b-[3px] border-r-2 border-ink bg-surface align-middle shadow-[0_2px_4px_rgba(15,42,74,0.08)] ${density.dataColClass} ${density.headerPadClass}`}
                    >
                      <button
                        type="button"
                        onClick={() => openEditColumn(col)}
                        className="group mx-auto flex w-full flex-col items-center gap-0.5 rounded-md px-0.5 py-0.5 transition-colors hover:bg-primary-light/60"
                        title={`${col.name} — düzenle veya sil`}
                      >
                        <span
                          className={`flex max-w-full items-center justify-center gap-0.5 font-black leading-tight text-ink group-hover:text-primary ${density.headerTextClass}`}
                        >
                          <span className="truncate">{col.name}</span>
                          {density.showHeaderMeta && (
                            <Pencil className="h-3 w-3 shrink-0 opacity-40 group-hover:opacity-100" />
                          )}
                        </span>
                        {density.showHeaderMeta ? (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-surface-muted">
                            {col.type === "check" ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-600" />
                                Tik
                              </>
                            ) : (
                              <>
                                <Hash className="h-3 w-3 text-primary" />
                                {col.unit ? col.unit : "Sayı"}
                              </>
                            )}
                          </span>
                        ) : col.unit ? (
                          <span className="truncate text-[9px] font-bold text-surface-muted">
                            {col.unit}
                          </span>
                        ) : null}
                      </button>
                    </th>
                  ))}

                  {/* Tablo içi + Sütun Ekle hücresi */}
                  <th
                    scope="col"
                    className={`sticky top-0 z-20 border-b-[3px] border-ink bg-surface px-1 py-2 shadow-[0_2px_4px_rgba(15,42,74,0.08)] ${density.addColClass}`}
                  >
                    <button
                      type="button"
                      onClick={openAddColumn}
                      className="mx-auto inline-flex h-7 w-7 items-center justify-center rounded-full border border-dashed border-primary/50 bg-white text-primary transition-colors hover:border-primary hover:bg-primary hover:text-white"
                      aria-label="Yeni sütun ekle"
                      title="Yeni sütun ekle"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </th>
                </tr>
              </thead>

              <tbody>
                {monthRows.map((row, rowIdx) => {
                  const cellTopBorderClass =
                    rowIdx === 0
                      ? ""
                      : row.isWeekStart
                        ? "border-t-[3px] border-t-ink"
                        : "border-t border-t-slate-300";

                  return (
                    <tr
                      key={row.iso}
                      ref={row.isToday ? todayRowRef : undefined}
                      data-today-row={row.isToday ? "true" : undefined}
                      className={row.isToday ? "bg-amber-100/75" : ""}
                    >
                      {/* Gün hücresi (solda sabit) */}
                      <th
                        scope="row"
                        className={`sticky left-0 z-10 border-r-2 border-r-ink py-1.5 text-left text-[11px] font-bold whitespace-nowrap sm:text-xs ${cellTopBorderClass} ${density.dayColClass} ${
                          row.isToday
                            ? "bg-amber-200 font-black text-primary shadow-[inset_4px_0_0_#D99B2E]"
                            : "bg-white text-ink"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          {density.compactDayLabel ? (
                            <>
                              <span className="sm:hidden">{row.shortLabel}</span>
                              <span className="hidden sm:inline">{row.label}</span>
                            </>
                          ) : (
                            <span>{row.label}</span>
                          )}
                          <span
                            className={`text-[9px] font-semibold text-surface-muted ${
                              colCount >= 5 ? "hidden sm:inline" : ""
                            }`}
                          >
                            {getWeekdayInfo(row.weekday).short}
                          </span>
                        </div>
                      </th>

                      {data.columns.map((col) => {
                        const isBeforeStart = Boolean(
                          col.startDate && row.iso < col.startDate,
                        );

                        if (isBeforeStart) {
                          return (
                            <td
                              key={col.id}
                              aria-disabled="true"
                              title={`Başlangıç tarihinden (${col.startDate}) önce`}
                              className={`border-r-2 border-r-ink bg-[#2B313C] p-0 align-middle ${cellTopBorderClass}`}
                            >
                              <div
                                className={`flex w-full cursor-not-allowed select-none items-center justify-center ${density.cellHeightClass}`}
                              />
                            </td>
                          );
                        }

                        const cellVal = data.cells[row.iso]?.[col.id];

                        if (col.type === "check") {
                          const status = resolveCheckStatus(cellVal);
                          const statusLabel =
                            status === "check"
                              ? "Tamamlandı"
                              : status === "cross"
                                ? "Yapılmadı"
                                : status === "question"
                                  ? "Belirsiz"
                                  : "Boş";

                          const cellBgClass =
                            status === "check"
                              ? row.isToday
                                ? "bg-emerald-100/80 hover:bg-emerald-100"
                                : "bg-emerald-50 hover:bg-emerald-100"
                              : status === "cross"
                                ? row.isToday
                                  ? "bg-red-100/80 hover:bg-red-100"
                                  : "bg-red-50 hover:bg-red-100"
                                : status === "question"
                                  ? row.isToday
                                    ? "bg-amber-100/90 hover:bg-slate-200/80"
                                    : "bg-slate-100 hover:bg-slate-200/80"
                                  : row.isToday
                                    ? "bg-amber-100/75 hover:bg-amber-200/60"
                                    : "bg-white hover:bg-slate-50";

                          const badgeClass =
                            status === "check"
                              ? "bg-emerald-600 text-white shadow-xs"
                              : status === "cross"
                                ? "bg-red-500 text-white shadow-xs"
                                : status === "question"
                                  ? "bg-slate-400 text-white shadow-xs"
                                  : "border border-slate-200 bg-transparent text-transparent";

                          return (
                            <td
                              key={col.id}
                              className={`border-r-2 border-r-ink p-0 align-middle ${cellTopBorderClass}`}
                            >
                              <button
                                type="button"
                                onClick={() => cycleCheckCell(row.iso, col.id)}
                                aria-label={`${row.label} — ${col.name}: ${statusLabel}`}
                                title="Dokun: ✓ Tik → ✕ Çarpı → ? Soru → Boş"
                                className={`flex w-full items-center justify-center transition-colors ${density.cellHeightClass} ${cellBgClass}`}
                              >
                                <span
                                  className={`flex items-center justify-center rounded-md transition-all ${density.badgeSizeClass} ${badgeClass}`}
                                >
                                  {status === "cross" ? (
                                    <X
                                      className={density.iconSizeClass}
                                      strokeWidth={3}
                                    />
                                  ) : status === "question" ? (
                                    <HelpCircle
                                      className={density.iconSizeClass}
                                      strokeWidth={2.75}
                                    />
                                  ) : (
                                    <Check
                                      className={density.iconSizeClass}
                                      strokeWidth={3}
                                    />
                                  )}
                                </span>
                              </button>
                            </td>
                          );
                        }

                        const isDash = cellVal === "-";

                        return (
                          <td
                            key={col.id}
                            className={`border-r-2 border-r-ink p-0 align-middle ${cellTopBorderClass} ${
                              isDash ? "bg-red-50/60" : ""
                            }`}
                          >
                            <RoutineNumberInput
                              value={cellVal}
                              onCommit={(raw) =>
                                updateNumberCell(row.iso, col.id, raw)
                              }
                              ariaLabel={`${row.label} — ${col.name}`}
                              placeholder="·"
                              title="Sayı girin (örn. 1,5) veya yapılmadı için - yazın"
                              className={`w-full bg-transparent text-center font-bold outline-none placeholder:text-slate-300 focus:bg-primary-light/40 ${density.cellHeightClass} ${density.inputTextClass} ${
                                isDash ? "text-red-500" : "text-ink"
                              }`}
                            />
                          </td>
                        );
                      })}

                      {/* Sağdaki + sütunu için boş gövde hücresi */}
                      <td
                        className={`${cellTopBorderClass} ${
                          row.isToday ? "bg-amber-100/75" : "bg-slate-50/40"
                        }`}
                      />
                    </tr>
                  );
                })}
              </tbody>

              {data.columns.length > 0 && (
                <tfoot>
                  <tr className="bg-surface font-black text-ink">
                    <td
                      className={`sticky left-0 z-10 border-r-2 border-t-[3px] border-ink bg-surface py-2 text-left text-[10px] uppercase tracking-wider text-primary sm:text-xs ${density.dayColClass}`}
                    >
                      Toplam
                    </td>
                    {data.columns.map((col) => {
                      const info = columnTotals[col.id] ?? {
                        sum: 0,
                        activeDays: monthRows.length,
                      };
                      return (
                        <td
                          key={col.id}
                          className="truncate border-r-2 border-t-[3px] border-ink bg-surface px-1 py-2 text-[10px] font-black text-primary sm:text-xs"
                        >
                          {col.type === "check"
                            ? colCount >= 5
                              ? `${info.sum}`
                              : `${info.sum}/${info.activeDays}`
                            : `${formatNumberSummary(info.sum)}${
                                col.unit && colCount < 5 ? ` ${col.unit}` : ""
                              }`}
                        </td>
                      );
                    })}
                    <td className="border-t-[3px] border-ink bg-surface" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>
        )}
      </div>

      {/* ================================================================
          SÜTUN EKLE / DÜZENLE MODALI
         ================================================================ */}
      {columnModalOpen && (
        <div
          onClick={() => setColumnModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2A4A]/55 px-4 backdrop-blur-[2px]"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="routine-col-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-cream-border bg-white p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2
                id="routine-col-modal-title"
                className="text-lg font-black text-primary"
              >
                {editingColumnId ? "Sütunu Düzenle" : "Yeni Sütun Ekle"}
              </h2>
              <button
                type="button"
                onClick={() => setColumnModalOpen(false)}
                aria-label="Kapat"
                className="rounded-lg p-1 text-surface-muted hover:text-ink"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveColumn} className="space-y-4">
              <div>
                <label
                  htmlFor="routine-col-name"
                  className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-surface-muted"
                >
                  Sütun Adı
                </label>
                <input
                  id="routine-col-name"
                  type="text"
                  required
                  autoFocus
                  value={colName}
                  onChange={(e) => setColName(e.target.value)}
                  placeholder="Örn: Kur'an, Kitap, Sabah Namazı..."
                  className="w-full rounded-xl border border-cream-border bg-surface px-3.5 py-2.5 text-sm font-semibold text-ink outline-none focus:border-primary"
                />
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-surface-muted">
                  Sütun Türü
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setColType("check")}
                    className={`flex flex-col items-start gap-1 rounded-2xl border-2 p-3.5 text-left transition-all ${
                      colType === "check"
                        ? "border-primary bg-primary-light/50 text-primary"
                        : "border-cream-border bg-surface text-ink hover:border-primary/40"
                    }`}
                  >
                    <CheckSquare className="h-5 w-5" aria-hidden="true" />
                    <span className="text-sm font-black">Tik İşaretli</span>
                    <span className="text-[11px] font-medium text-surface-muted">
                      Dokunarak ✓ yeşil tik, ✕ kırmızı çarpı veya ? soru işareti koy
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setColType("number")}
                    className={`flex flex-col items-start gap-1 rounded-2xl border-2 p-3.5 text-left transition-all ${
                      colType === "number"
                        ? "border-primary bg-primary-light/50 text-primary"
                        : "border-cream-border bg-surface text-ink hover:border-primary/40"
                    }`}
                  >
                    <Hash className="h-5 w-5" aria-hidden="true" />
                    <span className="text-sm font-black">Sayısal Veri</span>
                    <span className="text-[11px] font-medium text-surface-muted">
                      Sayfa, dakika veya adet gibi sayı gir
                    </span>
                  </button>
                </div>
              </div>

              {colType === "number" && (
                <div>
                  <label
                    htmlFor="routine-col-unit"
                    className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-surface-muted"
                  >
                    Birim (İsteğe Bağlı)
                  </label>
                  <input
                    id="routine-col-unit"
                    type="text"
                    value={colUnit}
                    onChange={(e) => setColUnit(e.target.value)}
                    placeholder="Örn: sf, dk, sa, kelime"
                    className="w-full rounded-xl border border-cream-border bg-surface px-3.5 py-2 text-sm font-semibold text-ink outline-none focus:border-primary"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="routine-col-start-date"
                  className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-surface-muted"
                >
                  Başlangıç Tarihi (İsteğe Bağlı)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="routine-col-start-date"
                    type="date"
                    value={colStartDate}
                    onChange={(e) => setColStartDate(e.target.value)}
                    className="flex-1 rounded-xl border border-cream-border bg-surface px-3.5 py-2 text-sm font-semibold text-ink outline-none focus:border-primary"
                  />
                  {colStartDate && (
                    <button
                      type="button"
                      onClick={() => setColStartDate("")}
                      className="rounded-xl border border-cream-border px-3 py-2 text-xs font-bold text-surface-muted hover:text-ink"
                    >
                      Temizle
                    </button>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-surface-muted">
                  Bu tarihten önceki kutular koyu gri kilitli görünür ve veri
                  girilemez.
                </p>
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-surface-muted">
                  Kart Rengi (Isı Haritası)
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {HABIT_CARD_COLORS.map((swatch) => {
                    const active = colColor === swatch.hex;
                    return (
                      <button
                        key={swatch.id}
                        type="button"
                        onClick={() => setColColor(swatch.hex)}
                        aria-label={swatch.label}
                        title={swatch.label}
                        className={`flex h-8 w-8 items-center justify-center rounded-full border-2 transition-transform ${
                          active
                            ? "scale-110 border-ink ring-2 ring-primary/30"
                            : "border-white shadow-xs hover:scale-105"
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      >
                        {active && (
                          <Check className="h-4 w-4 text-[#0A192B]" strokeWidth={3} />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2">
                {editingColumnId ? (
                  <button
                    type="button"
                    onClick={() => handleDeleteColumn(editingColumnId)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-700 hover:bg-red-100"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                    Sütunu Sil
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setColumnModalOpen(false)}
                    className="rounded-xl border border-cream-border bg-white px-4 py-2.5 text-xs font-bold text-surface-muted hover:text-ink"
                  >
                    İptal
                  </button>
                  <button
                    type="submit"
                    disabled={!colName.trim()}
                    className="rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-primary-dark disabled:opacity-40"
                  >
                    {editingColumnId ? "Değişiklikleri Kaydet" : "Sütunu Ekle"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================
          TABLOYA ÖZEL AYARLAR MODALI (Hafta Başlangıç / Bitiş & Ay Günü)
         ================================================================ */}
      {settingsOpen && (
        <div
          onClick={() => setSettingsOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2A4A]/55 px-4 backdrop-blur-[2px]"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="routine-table-settings-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-cream-border bg-white p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2
                id="routine-table-settings-title"
                className="text-lg font-black text-primary"
              >
                Tablo Ayarları
              </h2>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                aria-label="Kapat"
                className="rounded-lg p-1 text-surface-muted hover:text-ink"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-5">
              <div className="rounded-2xl border border-primary/15 bg-primary-light/35 px-4 py-3 text-xs leading-relaxed text-ink">
                Seçtiğin <strong>hafta başlangıcı</strong> ve{" "}
                <strong>hafta bitişi</strong> doğrultusunda tablodaki haftalar
                kalın yatay çizgilerle otomatik olarak ayrılır.
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="week-start-select"
                    className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-surface-muted"
                  >
                    Hafta Başlangıcı
                  </label>
                  <select
                    id="week-start-select"
                    value={weekStartDay}
                    onChange={(e) => updateWeekStart(Number(e.target.value))}
                    className="w-full rounded-xl border border-cream-border bg-surface px-3 py-2.5 text-sm font-bold text-ink outline-none focus:border-primary"
                  >
                    {WEEKDAYS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="week-end-select"
                    className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-surface-muted"
                  >
                    Hafta Bitişi
                  </label>
                  <select
                    id="week-end-select"
                    value={weekEndDay}
                    onChange={(e) =>
                      updateWeekStart(getWeekStartFromEnd(Number(e.target.value)))
                    }
                    className="w-full rounded-xl border border-cream-border bg-surface px-3 py-2.5 text-sm font-bold text-ink outline-none focus:border-primary"
                  >
                    {WEEKDAYS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="border-t border-cream-border pt-4">
                <label
                  htmlFor="month-start-day-input"
                  className="mb-1 block text-xs font-extrabold uppercase tracking-wider text-surface-muted"
                >
                  {MONTHS_TR[selectedMonth]} {selectedYear} Başlangıç Günü
                </label>
                <p className="mb-2 text-[11px] text-surface-muted">
                  Örneğin 5 yazarsan bu ayın tablosu{" "}
                  <strong>5 {MONTHS_TR[selectedMonth]}</strong> gününden başlar
                  (varsayılan: 1).
                </p>
                <div className="flex items-center gap-2">
                  <input
                    id="month-start-day-input"
                    type="number"
                    min={1}
                    max={daysInMonth}
                    value={customStartDay}
                    onChange={(e) => updateMonthStartDay(Number(e.target.value))}
                    className="w-24 rounded-xl border border-cream-border bg-surface px-3 py-2 text-center text-sm font-black text-ink outline-none focus:border-primary"
                  />
                  {customStartDay > 1 && (
                    <button
                      type="button"
                      onClick={() => updateMonthStartDay(1)}
                      className="rounded-xl border border-cream-border px-3 py-2 text-xs font-bold text-surface-muted hover:text-ink"
                    >
                      1&apos;ine Sıfırla
                    </button>
                  )}
                </div>
              </div>

              {data.columns.length > 0 && (
                <div className="border-t border-cream-border pt-4">
                  <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-surface-muted">
                    Sütunlar ({data.columns.length})
                  </p>
                  <div className="max-h-40 space-y-1.5 overflow-y-auto">
                    {data.columns.map((col) => (
                      <div
                        key={col.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-cream-border bg-surface px-3 py-2 text-xs"
                      >
                        <span className="truncate font-bold text-ink">
                          {col.name}{" "}
                          <span className="font-medium text-surface-muted">
                            ({col.type === "check" ? "Tik" : col.unit || "Sayı"})
                          </span>
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setSettingsOpen(false);
                              openEditColumn(col);
                            }}
                            className="rounded-lg p-1 text-primary hover:bg-primary-light"
                            aria-label={`${col.name} düzenle`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteColumn(col.id)}
                            className="rounded-lg p-1 text-red-600 hover:bg-red-50"
                            aria-label={`${col.name} sil`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-white hover:bg-primary-dark"
                >
                  Tamam
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
