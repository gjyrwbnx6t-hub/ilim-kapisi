"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  BookMarked,
  BookOpen,
  Check,
  Compass,
  GraduationCap,
  Layers3,
  LayoutGrid,
  Lock,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Table2,
  Trash2,
  User,
  X,
} from "lucide-react";
import { courses, getCourseBySlug } from "@/data/courses";
import type { PublishedBookShortcut } from "@/lib/books-store";
import type { DepartmentAccessState } from "@/lib/department-access";
import { useFavorites } from "@/hooks/useFavorites";

export type HomeShortcutKind = "book" | "module" | "course";

export type HomeShortcutIconName =
  | "book"
  | "layers"
  | "table"
  | "grid"
  | "barChart"
  | "graduation"
  | "sparkles"
  | "bookMarked"
  | "user"
  | "compass";

export interface PinnedHomeShortcut {
  id: string;
  kind: HomeShortcutKind;
  href: string;
  titleTr: string;
  titleAr?: string;
  subtitle?: string;
  icon: HomeShortcutIconName;
  color?: string;
}

const STORAGE_KEY = "ilim-kapisi-home-shortcuts-v1";
const SLOT_COUNT = 4;

type ShortcutSlots = [
  PinnedHomeShortcut | null,
  PinnedHomeShortcut | null,
  PinnedHomeShortcut | null,
  PinnedHomeShortcut | null,
];

const EMPTY_SLOTS: ShortcutSlots = [null, null, null, null];

function readStoredSlots(): ShortcutSlots | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const next: ShortcutSlots = [null, null, null, null];
    for (let i = 0; i < SLOT_COUNT; i += 1) {
      const item = parsed[i];
      if (
        item &&
        typeof item === "object" &&
        typeof item.id === "string" &&
        typeof item.href === "string" &&
        typeof item.titleTr === "string"
      ) {
        next[i] = item as PinnedHomeShortcut;
      }
    }
    return next;
  } catch {
    return null;
  }
}

function writeStoredSlots(slots: ShortcutSlots): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(slots));
  } catch {
    // quota hatasını yoksay
  }
}

function ShortcutIcon({
  name,
  className,
}: {
  name: HomeShortcutIconName;
  className?: string;
}) {
  switch (name) {
    case "book":
      return <BookOpen className={className} aria-hidden="true" />;
    case "layers":
      return <Layers3 className={className} aria-hidden="true" />;
    case "table":
      return <Table2 className={className} aria-hidden="true" />;
    case "grid":
      return <LayoutGrid className={className} aria-hidden="true" />;
    case "barChart":
      return <BarChart3 className={className} aria-hidden="true" />;
    case "graduation":
      return <GraduationCap className={className} aria-hidden="true" />;
    case "sparkles":
      return <Sparkles className={className} aria-hidden="true" />;
    case "bookMarked":
      return <BookMarked className={className} aria-hidden="true" />;
    case "user":
      return <User className={className} aria-hidden="true" />;
    default:
      return <Compass className={className} aria-hidden="true" />;
  }
}

type PickerTab = "books" | "modules" | "courses";

interface HomeShortcutsSectionProps {
  availableBooks: PublishedBookShortcut[];
  departmentAccess: DepartmentAccessState;
  isTeacher: boolean;
  isAr: boolean;
  dueCount: number;
}

export default function HomeShortcutsSection({
  availableBooks,
  departmentAccess,
  isTeacher,
  isAr,
  dueCount,
}: HomeShortcutsSectionProps) {
  const { favorites: legacyFavorites } = useFavorites();
  const [slots, setSlots] = useState<ShortcutSlots>(EMPTY_SLOTS);
  const [hydrated, setHydrated] = useState(false);
  const [editMode, setEditMode] = useState(false);

  // Seçici Modal State
  const [pickerSlotIndex, setPickerSlotIndex] = useState<number | null>(null);
  const [pickerTab, setPickerTab] = useState<PickerTab>("books");
  const [query, setQuery] = useState("");

  useEffect(() => {
    const stored = readStoredSlots();
    if (stored) {
      setSlots(stored);
    } else if (legacyFavorites.length > 0) {
      // Eski favori derslerden açık olanları ilk açılışta aktar
      const migrated: ShortcutSlots = [null, null, null, null];
      let cursor = 0;
      for (const slug of legacyFavorites) {
        if (cursor >= SLOT_COUNT) break;
        const c = getCourseBySlug(slug);
        if (!c) continue;
        const allowed =
          (c.departments.includes("usul-al-fiqh") &&
            departmentAccess.allowUsulFiqh) ||
          (c.departments.includes("usul-al-din") &&
            departmentAccess.allowUsulDin);
        if (!allowed) continue;
        const deptLabel = c.departments
          .map((d) => (d === "usul-al-fiqh" ? "Usûl-i Fıkıh" : "Usûl-i Dîn"))
          .join(" · ");
        migrated[cursor] = {
          id: `course:${c.slug}`,
          kind: "course",
          href: `/courses/${c.slug}`,
          titleTr: c.titleTr || c.titleAr,
          titleAr: c.titleAr,
          subtitle: deptLabel,
          icon: "graduation",
        };
        cursor += 1;
      }
      setSlots(migrated);
    }
    setHydrated(true);
  }, [
    departmentAccess.allowUsulDin,
    departmentAccess.allowUsulFiqh,
    legacyFavorites,
  ]);

  useEffect(() => {
    if (pickerSlotIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPickerSlotIndex(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pickerSlotIndex]);

  const moduleOptions = useMemo<PinnedHomeShortcut[]>(() => {
    const base: PinnedHomeShortcut[] = [
      {
        id: "module:rearapca",
        kind: "module",
        href: "/rearapca",
        titleTr: dueCount > 0 ? `Rearapça (${dueCount})` : "Rearapça Tekrar",
        titleAr: "مراجعة المفردات",
        subtitle: "5.000 kelime aralıklı tekrar",
        icon: "layers",
      },
      {
        id: "module:rutin-table",
        kind: "module",
        href: "/rutin?view=table",
        titleTr: "Rutin Tablosu",
        titleAr: "جدول الروتين",
        subtitle: "Aylık çizelge görünümü",
        icon: "table",
      },
      {
        id: "module:rutin-heatmap",
        kind: "module",
        href: "/rutin?view=heatmap",
        titleTr: "Isı Haritası",
        titleAr: "خريطة العادات",
        subtitle: "Renkli yıllık nokta kartları",
        icon: "grid",
      },
      {
        id: "module:rutin-stats",
        kind: "module",
        href: "/rutin",
        titleTr: "Rutin İstatistik",
        titleAr: "إحصاءات الروتين",
        subtitle: "Günlük takip kartları",
        icon: "barChart",
      },
      {
        id: "module:kariyer",
        kind: "module",
        href: "/kariyer",
        titleTr: "Kariyer / GNO",
        titleAr: "المسار الأكاديمي",
        subtitle: "Üniversite ders ve not takibi",
        icon: "graduation",
      },
      {
        id: "module:profil",
        kind: "module",
        href: "/profil",
        titleTr: "Profilim",
        titleAr: "ملفي الشخصي",
        subtitle: "Rozetler ve okuma istatistikleri",
        icon: "user",
      },
    ];

    if (isTeacher) {
      base.push(
        {
          id: "module:studio-odevler",
          kind: "module",
          href: "/panel/odevler",
          titleTr: "Ödev Stüdyosu",
          subtitle: "Günlük bonus ödev oluştur & onayla",
          icon: "sparkles",
        },
        {
          id: "module:studio-kitaplar",
          kind: "module",
          href: "/panel/kitaplar",
          titleTr: "Kitap Stüdyosu",
          subtitle: "Kütüphaneye kitap ekle",
          icon: "book",
        },
        {
          id: "module:studio-garip",
          kind: "module",
          href: "/panel/garip",
          titleTr: "Garip Stüdyosu",
          subtitle: "el-Müfredât & en-Nihâye kartları",
          icon: "bookMarked",
        },
      );
    }

    return base;
  }, [dueCount, isTeacher]);

  const bookOptions = useMemo<PinnedHomeShortcut[]>(
    () =>
      availableBooks.map((book) => ({
        id: `book:${book.madrasaSlug}:${book.slug}`,
        kind: "book",
        href: `/kutuphane/${book.madrasaSlug}/${book.slug}`,
        titleTr: book.titleTr,
        titleAr: book.titleAr,
        subtitle: book.madrasaTitleTr,
        icon: "book",
        color: book.coverColor,
      })),
    [availableBooks],
  );

  const unlockedCourseOptions = useMemo<PinnedHomeShortcut[]>(() => {
    return courses
      .filter(
        (c) =>
          (c.departments.includes("usul-al-fiqh") &&
            departmentAccess.allowUsulFiqh) ||
          (c.departments.includes("usul-al-din") &&
            departmentAccess.allowUsulDin),
      )
      .map((c) => ({
        id: `course:${c.slug}`,
        kind: "course",
        href: `/courses/${c.slug}`,
        titleTr: c.titleTr || c.titleAr,
        titleAr: c.titleAr,
        subtitle: c.departments
          .map((d) => (d === "usul-al-fiqh" ? "Usûl-i Fıkıh" : "Usûl-i Dîn"))
          .join(" · "),
        icon: "graduation",
      }));
  }, [departmentAccess.allowUsulDin, departmentAccess.allowUsulFiqh]);

  const filteredOptions = useMemo(() => {
    const source =
      pickerTab === "books"
        ? bookOptions
        : pickerTab === "modules"
          ? moduleOptions
          : unlockedCourseOptions;
    const q = query.trim().toLocaleLowerCase("tr-TR");
    if (!q) return source;
    return source.filter(
      (opt) =>
        opt.titleTr.toLocaleLowerCase("tr-TR").includes(q) ||
        (opt.titleAr?.includes(query.trim()) ?? false) ||
        (opt.subtitle?.toLocaleLowerCase("tr-TR").includes(q) ?? false),
    );
  }, [bookOptions, moduleOptions, pickerTab, query, unlockedCourseOptions]);

  const pinnedIds = useMemo(
    () => new Set(slots.filter(Boolean).map((s) => s!.id)),
    [slots],
  );

  const filledCount = slots.filter(Boolean).length;

  const updateSlot = (index: number, nextItem: PinnedHomeShortcut | null) => {
    setSlots((prev) => {
      const next: ShortcutSlots = [...prev] as ShortcutSlots;
      // Aynı kısayol başka yuvadaysa oradan taşı
      if (nextItem) {
        for (let i = 0; i < SLOT_COUNT; i += 1) {
          if (i !== index && next[i]?.id === nextItem.id) {
            next[i] = null;
          }
        }
      }
      next[index] = nextItem;
      writeStoredSlots(next);
      return next;
    });
  };

  const openPickerForSlot = (index: number) => {
    setPickerSlotIndex(index);
    setQuery("");
    if (slots[index]?.kind === "module") setPickerTab("modules");
    else if (slots[index]?.kind === "course") setPickerTab("courses");
    else setPickerTab("books");
  };

  return (
    <>
      <div className="lobby-tray rounded-2xl border border-[#DFD5C3] bg-[#F1E9DA]/90 p-2 shadow-inner sm:p-3">
        <div className="mb-1.5 flex items-center justify-between gap-2 px-1 sm:mb-2">
          <span className="text-[11px] font-extrabold text-ink sm:text-xs">
            {isAr ? "الاختصارات السريعة" : "Hızlı Kısayollar"}
          </span>

          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-surface-muted sm:text-[11px]">
              {hydrated ? filledCount : 0}/4
            </span>
            {filledCount > 0 && (
              <button
                type="button"
                onClick={() => setEditMode((prev) => !prev)}
                aria-pressed={editMode}
                aria-label={isAr ? "تعديل الاختصارات" : "Kısayolları düzenle"}
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold transition-colors ${
                  editMode
                    ? "bg-primary text-white"
                    : "border border-[#D5C9B4] bg-white/80 text-ink hover:border-primary hover:text-primary"
                }`}
              >
                {editMode ? (
                  <>
                    <Check className="h-3 w-3" aria-hidden="true" />
                    {isAr ? "تم" : "Bitti"}
                  </>
                ) : (
                  <>
                    <Pencil className="h-2.5 w-2.5" aria-hidden="true" />
                    {isAr ? "تعديل" : "Düzenle"}
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
          {slots.map((slot, index) => {
            if (!slot) {
              return (
                <button
                  key={`empty-${index}`}
                  type="button"
                  onClick={() => openPickerForSlot(index)}
                  aria-label={`Yuva ${index + 1} — Favori Ekle`}
                  className="group flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#C7B99F] bg-[#FAF6EE]/70 px-1 py-2 text-center transition-colors hover:border-primary/60 hover:bg-[#FFFDF9] sm:px-1.5 sm:py-2.5"
                >
                  <Plus
                    className="h-4 w-4 text-[#8A7D66] transition-colors group-hover:text-primary sm:h-5 sm:w-5"
                    aria-hidden="true"
                  />
                  <span className="mt-1 text-[9px] font-bold leading-tight text-[#786D5A] group-hover:text-ink sm:mt-1.5 sm:text-[10px]">
                    {isAr ? "إضافة" : "Favori Ekle"}
                  </span>
                </button>
              );
            }

            const label =
              isAr && slot.titleAr ? slot.titleAr : slot.titleTr;

            if (editMode) {
              return (
                <div
                  key={slot.id}
                  className="lobby-card relative flex flex-col items-center justify-center rounded-xl border-2 border-primary/50 bg-[#FFFDF9] px-1 py-1.5 text-center shadow-xs sm:px-1.5 sm:py-2.5"
                >
                  <button
                    type="button"
                    onClick={() => updateSlot(index, null)}
                    aria-label={`${slot.titleTr} kısayolunu kaldır`}
                    className="absolute -right-1.5 -top-1.5 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-white shadow-sm hover:bg-red-600"
                  >
                    <X className="h-3 w-3" strokeWidth={3} />
                  </button>
                  <button
                    type="button"
                    onClick={() => openPickerForSlot(index)}
                    className="flex w-full flex-col items-center justify-center"
                    title="Değiştirmek için dokun"
                  >
                    <span
                      className="flex h-6 w-6 items-center justify-center rounded-lg bg-primary-light text-primary sm:h-7 sm:w-7"
                      style={
                        slot.color
                          ? { backgroundColor: `${slot.color}20`, color: slot.color }
                          : undefined
                      }
                    >
                      <ShortcutIcon name={slot.icon} className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    </span>
                    <span className="mt-1 line-clamp-2 min-h-[22px] text-[9px] font-extrabold leading-tight text-ink sm:mt-1.5 sm:min-h-[26px] sm:text-[11px]">
                      {label}
                    </span>
                  </button>
                </div>
              );
            }

            return (
              <Link
                key={slot.id}
                href={slot.href}
                className="lobby-card group relative flex flex-col items-center justify-center rounded-xl border border-[#DDD3BF] bg-[#FFFDF9] px-1 py-1.5 text-center shadow-[0_2px_0_#DDD3BF] transition-all hover:-translate-y-0.5 hover:border-primary/60 sm:px-1.5 sm:py-2.5"
              >
                <span
                  className="flex h-6 w-6 items-center justify-center rounded-lg bg-primary-light text-primary sm:h-7 sm:w-7"
                  style={
                    slot.color
                      ? { backgroundColor: `${slot.color}20`, color: slot.color }
                      : undefined
                  }
                >
                  <ShortcutIcon name={slot.icon} className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                </span>
                <span className="mt-1 line-clamp-2 min-h-[22px] text-[9px] font-extrabold leading-tight text-ink sm:mt-1.5 sm:min-h-[26px] sm:text-[11px]">
                  {label}
                </span>
              </Link>
            );
          })}
        </div>
      </div>

      {/* YERİNDE AÇILAN HIZLI KISAYOL SEÇİCİ MODALI */}
      {pickerSlotIndex !== null && (
        <div
          onClick={() => setPickerSlotIndex(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2A4A]/50 px-4 py-8 backdrop-blur-[2px]"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="shortcut-picker-title"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[78dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border-2 border-[#E5A93C] bg-[#FAF6EE] text-ink shadow-2xl"
          >
            {/* Başlık */}
            <div className="flex items-center justify-between gap-2 border-b border-[#E7DCC7] bg-ink px-4 py-3.5 text-white">
              <div>
                <h2
                  id="shortcut-picker-title"
                  className="text-sm font-black sm:text-base"
                >
                  {isAr ? "اختر اختصاراً" : "Hızlı Kısayol Seç"}
                </h2>
                <p className="text-[11px] font-semibold text-[#F4CC76]">
                  Yuva {pickerSlotIndex + 1} / 4 · Tek tıkla ana sayfaya sabitle
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerSlotIndex(null)}
                aria-label="Kapat"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Kategori Sekmeleri + Arama */}
            <div className="space-y-2.5 border-b border-[#E7DCC7] bg-white px-4 py-3">
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#EFE7D6] p-1">
                {(
                  [
                    {
                      id: "books" as const,
                      label: `Kitaplar (${bookOptions.length})`,
                      Icon: BookOpen,
                    },
                    {
                      id: "modules" as const,
                      label: "Modüller",
                      Icon: Compass,
                    },
                    {
                      id: "courses" as const,
                      label: `Dersler (${unlockedCourseOptions.length})`,
                      Icon: GraduationCap,
                    },
                  ] as const
                ).map((tab) => {
                  const active = pickerTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setPickerTab(tab.id);
                        setQuery("");
                      }}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-extrabold transition-colors ${
                        active
                          ? "bg-primary text-white shadow-xs"
                          : "text-surface-muted hover:text-ink"
                      }`}
                    >
                      <tab.Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Kitap, modül veya ders ara..."
                  className="w-full rounded-xl border border-[#E7DCC7] bg-surface py-2 pl-8 pr-3 text-xs font-semibold text-ink outline-none focus:border-primary"
                />
              </div>
            </div>

            {/* Seçenek Listesi */}
            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {pickerTab === "courses" && unlockedCourseOptions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#D8CBB3] bg-white px-4 py-8 text-center">
                  <Lock
                    className="mx-auto h-7 w-7 text-amber-600"
                    aria-hidden="true"
                  />
                  <p className="mt-2 text-xs font-black text-ink">
                    Henüz açık üniversite dersi yok
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-surface-muted">
                    Öğretmenin bölüm erişimini açtığında dersler burada
                    listelenir. Şimdilik <strong>Kitaplar</strong> veya{" "}
                    <strong>Modüller</strong> sekmelerinden dilediğini
                    sabitleyebilirsin.
                  </p>
                </div>
              ) : filteredOptions.length === 0 ? (
                <p className="py-8 text-center text-xs font-semibold text-surface-muted">
                  Eşleşen sonuç bulunamadı.
                </p>
              ) : (
                filteredOptions.map((option) => {
                  const alreadyPinned = pinnedIds.has(option.id);
                  const isCurrentSlot =
                    slots[pickerSlotIndex]?.id === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => {
                        updateSlot(pickerSlotIndex, option);
                        setPickerSlotIndex(null);
                      }}
                      className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-all ${
                        isCurrentSlot
                          ? "border-primary bg-primary-light/50"
                          : "border-[#E7DCC7] bg-white hover:border-primary"
                      }`}
                    >
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-light text-primary"
                        style={
                          option.color
                            ? {
                                backgroundColor: `${option.color}20`,
                                color: option.color,
                              }
                            : undefined
                        }
                      >
                        <ShortcutIcon name={option.icon} className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-black text-ink sm:text-sm">
                          {option.titleTr}
                        </p>
                        {option.titleAr && option.kind === "book" ? (
                          <p className="truncate text-[11px] font-medium text-surface-muted">
                            {option.subtitle} ·{" "}
                            <span className="font-arabic">{option.titleAr}</span>
                          </p>
                        ) : option.subtitle ? (
                          <p className="truncate text-[11px] font-medium text-surface-muted">
                            {option.subtitle}
                          </p>
                        ) : null}
                      </div>
                      {alreadyPinned && (
                        <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                          {isCurrentSlot ? "Seçili" : "Sabitli"}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {/* Alt Bar (Eğer dolu bir yuvayı düzenliyorsak kaldır butonu) */}
            {slots[pickerSlotIndex] && (
              <div className="border-t border-[#E7DCC7] bg-white px-4 py-3">
                <button
                  type="button"
                  onClick={() => {
                    updateSlot(pickerSlotIndex, null);
                    setPickerSlotIndex(null);
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Bu Yuvadaki Kısayolu Kaldır
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
