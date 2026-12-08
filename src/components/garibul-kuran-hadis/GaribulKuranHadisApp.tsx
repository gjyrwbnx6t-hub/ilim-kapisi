"use client";

import { useMemo, useState } from "react";
import {
  BookMarked,
  BookOpen,
  Check,
  Clock3,
  Layers3,
  Library,
  Pencil,
  RefreshCw,
  Search,
  Settings2,
  Sparkles,
} from "lucide-react";
import { useSitePreferences } from "@/components/settings/SitePreferencesProvider";
import type {
  GaribulFlashcard,
  GaribulSource,
  GaribulSourceKind,
} from "@/data/garibulKuranHadis";

type Tab = "learn" | "archive" | "menu";
type SourceFilter = "all" | GaribulSourceKind;

interface GaribulKuranHadisAppProps {
  sources: GaribulSource[];
  totalCardCount: number;
}

const WEEK_DAYS = ["Pz", "Pt", "Sa", "Ça", "Pe", "Cu", "Ct"] as const;

function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

function TabBar({
  active,
  onChange,
}: {
  active: Tab;
  onChange: (tab: Tab) => void;
}) {
  const tabs: { id: Tab; label: string }[] = [
    { id: "learn", label: "Öğren" },
    { id: "archive", label: "Kelime Arşivi" },
    { id: "menu", label: "Menü" },
  ];

  return (
    <nav className="mx-auto flex w-fit gap-1 rounded-lg bg-slate-200 p-1">
      {tabs.map((tab) => {
        const isActive = active === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={cx(
              "rounded-lg px-4 py-2 text-sm font-semibold transition-colors",
              isActive
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-800",
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-2 px-1 text-xs font-semibold uppercase text-slate-500">
      {children}
    </p>
  );
}

function ListCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
      {children}
    </div>
  );
}

function ListRow({
  icon,
  title,
  subtitle,
  disabled,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  disabled?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex w-full items-center gap-4 border-b border-slate-100 px-5 py-4 text-left transition-colors last:border-b-0 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block text-[17px] font-semibold text-slate-900">
          {title}
        </span>
        {subtitle && (
          <span className="mt-0.5 block text-sm text-slate-500">
            {subtitle}
          </span>
        )}
      </span>
    </button>
  );
}

function ProgressRing({ value, max }: { value: number; max: number }) {
  const ratio = max > 0 ? Math.min(value / max, 1) : 0;
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - ratio);

  return (
    <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden>
      <circle
        cx="32"
        cy="32"
        r={radius}
        fill="none"
        stroke="#e2e8f0"
        strokeWidth="5"
      />
      <circle
        cx="32"
        cy="32"
        r={radius}
        fill="none"
        stroke="#D4A017"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        transform="rotate(-90 32 32)"
      />
    </svg>
  );
}

function SourceBadge({ kind }: { kind: GaribulSourceKind }) {
  const isQuran = kind === "quran";

  return (
    <span
      className={cx(
        "inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold",
        isQuran
          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
          : "border-sky-200 bg-sky-50 text-sky-700",
      )}
    >
      {isQuran ? "Kur'an" : "Hadis"}
    </span>
  );
}

function EmptyShelf() {
  return (
    <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-5 py-8 text-center">
      <Library className="mx-auto mb-3 h-9 w-9 text-slate-300" aria-hidden="true" />
      <p className="font-semibold text-slate-800">Henüz kart yok</p>
      <p className="mt-1 text-sm text-slate-500">
        Kaynak hazır, kartlar yüklendiğinde burada görünecek.
      </p>
    </div>
  );
}

function LearnPanel({
  sources,
  totalCardCount,
  onOpenArchive,
}: {
  sources: GaribulSource[];
  totalCardCount: number;
  onOpenArchive: () => void;
}) {
  const todayIndex = new Date().getDay();
  const readySourceCount = sources.filter((source) => source.cards.length > 0).length;
  const hasCards = totalCardCount > 0;

  return (
    <div className="space-y-6">
      <SectionLabel>Çalışma</SectionLabel>
      <ListCard>
        <ListRow
          icon={
            <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary-light text-primary">
              <Layers3 className="h-5 w-5" strokeWidth={2.2} />
            </span>
          }
          title={`${readySourceCount} kaynak seçili`}
          subtitle={`${totalCardCount} kart`}
          onClick={onOpenArchive}
        />
        <ListRow
          icon={
            <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-amber-100 text-amber-800">
              <Sparkles className="h-5 w-5" strokeWidth={2.2} />
            </span>
          }
          title="Yeni kelime öğren"
          subtitle="0 kelime"
          disabled={!hasCards}
        />
        <ListRow
          icon={
            <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-sky-100 text-sky-700">
              <Clock3 className="h-5 w-5" strokeWidth={2.2} />
            </span>
          }
          title="Kelimeleri tekrar et"
          subtitle="0 tekrar"
          disabled={!hasCards}
        />
        <ListRow
          icon={
            <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-emerald-100 text-emerald-800">
              <RefreshCw className="h-5 w-5" strokeWidth={2.2} />
            </span>
          }
          title="Kartları gözat"
          subtitle="0 kart"
          disabled={!hasCards}
        />
      </ListCard>

      <SectionLabel>İstatistikler</SectionLabel>
      <ListCard>
        <div className="border-b border-slate-100 px-5 py-5">
          <div className="flex justify-between">
            {WEEK_DAYS.map((day, index) => {
              const isToday = index === todayIndex;
              return (
                <div key={`${day}-${index}`} className="flex flex-col items-center gap-1">
                  <span
                    className={cx(
                      "flex h-9 w-9 items-center justify-center rounded-lg text-sm font-semibold",
                      isToday
                        ? "bg-ink text-white"
                        : "bg-slate-100 text-slate-500",
                    )}
                  >
                    {day}
                  </span>
                  {isToday && <span className="h-1.5 w-1.5 rounded-full bg-gold" />}
                </div>
              );
            })}
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-slate-50 px-4 py-3">
              <p className="text-sm font-semibold text-slate-900">Güncel seri</p>
              <p className="mt-1 text-sm text-slate-500">0 gün</p>
            </div>
            <div className="rounded-lg bg-slate-50 px-4 py-3">
              <p className="text-sm font-semibold text-slate-900">Ezberlenen</p>
              <p className="mt-1 text-sm text-slate-500">0 kelime</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 px-5 py-5">
          <ProgressRing value={0} max={20} />
          <div className="flex-1">
            <p className="text-sm font-semibold text-slate-900">Bugün öğrenilen</p>
            <p className="mt-1 flex items-center gap-2 text-3xl font-bold text-slate-900">
              0/20
              <button
                type="button"
                disabled
                className="rounded-lg p-1 text-slate-300"
                aria-label="Günlük hedefi düzenle"
              >
                <Pencil className="h-4 w-4" strokeWidth={2.2} />
              </button>
            </p>
            <p className="mt-1 text-xs text-slate-500">Günlük kelime hedefi</p>
          </div>
        </div>
      </ListCard>
    </div>
  );
}

function ArchivePanel({
  sources,
  totalCardCount,
}: {
  sources: GaribulSource[];
  totalCardCount: number;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<SourceFilter>("all");

  const allCards = useMemo(
    () =>
      sources.flatMap((source) =>
        source.cards.map((card) => ({
          ...card,
          sourceTitle: source.title,
          sourceKind: source.kind,
        })),
      ),
    [sources],
  );

  const filteredSources = useMemo(
    () =>
      sources.filter((source) => {
        if (filter !== "all" && source.kind !== filter) return false;
        const normalizedQuery = query.trim().toLocaleLowerCase("tr-TR");
        if (!normalizedQuery) return true;
        return (
          source.title.toLocaleLowerCase("tr-TR").includes(normalizedQuery) ||
          source.subtitle.toLocaleLowerCase("tr-TR").includes(normalizedQuery) ||
          source.titleAr?.includes(query.trim())
        );
      }),
    [filter, query, sources],
  );

  const filteredCards = useMemo(
    () =>
      allCards.filter((card) => {
        if (filter !== "all" && card.sourceKind !== filter) return false;
        const normalizedQuery = query.trim().toLocaleLowerCase("tr-TR");
        if (!normalizedQuery) return true;
        return (
          card.word.toLocaleLowerCase("tr-TR").includes(normalizedQuery) ||
          card.meaning.toLocaleLowerCase("tr-TR").includes(normalizedQuery) ||
          card.example?.includes(query.trim())
        );
      }),
    [allCards, filter, query],
  );

  return (
    <div className="space-y-5">
      <ListCard>
        <div className="border-b border-slate-100 px-5 py-4">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              strokeWidth={2}
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Kaynak veya kelime ara"
              className="w-full rounded-lg border border-slate-200 bg-white py-3 pl-10 pr-3 text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-primary focus:ring-2 focus:ring-primary/15"
              aria-label="Kaynak veya kelime ara"
            />
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            {[
              { id: "all" as const, label: "Tümü" },
              { id: "quran" as const, label: "Kur'an" },
              { id: "hadith" as const, label: "Hadis" },
            ].map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setFilter(option.id)}
                className={cx(
                  "rounded-lg border px-3 py-2 text-sm font-semibold transition-colors",
                  filter === option.id
                    ? "border-primary bg-primary text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Kaynaklar</h2>
              <p className="text-sm text-slate-500">{totalCardCount} kart</p>
            </div>
            <span className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-700">
              {sources.length} kitap
            </span>
          </div>

          <div className="space-y-3">
            {filteredSources.map((source) => (
              <div
                key={source.id}
                className="rounded-lg border border-slate-200 bg-slate-50 p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold text-slate-900">{source.title}</h3>
                      <SourceBadge kind={source.kind} />
                    </div>
                    {source.titleAr && (
                      <p dir="rtl" className="mt-1 font-arabic text-lg text-slate-800">
                        {source.titleAr}
                      </p>
                    )}
                    <p className="mt-1 text-sm text-slate-500">{source.subtitle}</p>
                  </div>
                  <span className="shrink-0 rounded-lg bg-white px-3 py-1.5 text-sm font-bold text-slate-700">
                    {source.cards.length}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {filteredSources.length === 0 && <EmptyShelf />}
        </div>
      </ListCard>

      <ListCard>
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-lg font-bold text-slate-900">Kartlar</h2>
          <p className="text-sm text-slate-500">{filteredCards.length} sonuç</p>
        </div>
        <div className="px-5 py-4">
          {filteredCards.length === 0 ? (
            <EmptyShelf />
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredCards.map((card: GaribulFlashcard & { sourceTitle: string }) => (
                <div key={card.id} className="py-4">
                  <p className="font-arabic text-2xl font-bold text-slate-900" dir="rtl">
                    {card.word}
                  </p>
                  <p className="mt-1 font-semibold text-slate-700">{card.meaning}</p>
                  <p className="mt-1 text-sm text-slate-500">{card.sourceTitle}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </ListCard>
    </div>
  );
}

function MenuPanel({ totalCardCount }: { totalCardCount: number }) {
  return (
    <ListCard>
      <ListRow
        icon={
          <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
            <Settings2 className="h-5 w-5" strokeWidth={2.2} />
          </span>
        }
        title="Ayarlar"
        subtitle="Yakında"
      />
      <ListRow
        icon={
          <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary-light text-primary">
            <Check className="h-5 w-5" strokeWidth={2.2} />
          </span>
        }
        title="Kart durumu"
        subtitle={`${totalCardCount} kart`}
      />
    </ListCard>
  );
}

export default function GaribulKuranHadisApp({
  sources,
  totalCardCount,
}: GaribulKuranHadisAppProps) {
  const { direction, language } = useSitePreferences();
  const [tab, setTab] = useState<Tab>("learn");

  const content = useMemo(() => {
    switch (tab) {
      case "learn":
        return (
          <LearnPanel
            sources={sources}
            totalCardCount={totalCardCount}
            onOpenArchive={() => setTab("archive")}
          />
        );
      case "archive":
        return (
          <ArchivePanel sources={sources} totalCardCount={totalCardCount} />
        );
      case "menu":
        return <MenuPanel totalCardCount={totalCardCount} />;
      default:
        return null;
    }
  }, [sources, tab, totalCardCount]);

  return (
    <div
      dir={direction}
      className={cx(
        "min-h-[calc(100vh-4rem)] bg-slate-100 px-4 py-6 sm:px-6",
        language === "ar" && "font-arabic",
      )}
    >
      <div className="mx-auto w-full max-w-lg">
        <TabBar active={tab} onChange={setTab} />

        <header className="mt-8 text-center">
          <p className="mb-3 inline-flex items-center gap-2 rounded-lg border border-gold/30 bg-amber-50 px-3 py-1 text-sm font-semibold text-amber-800">
            <BookMarked className="h-4 w-4" aria-hidden="true" />
            Kelime Kartları
          </p>
          <h1 className="text-4xl font-bold text-slate-900">
            {"Garibü'l Kur'an ve'l Hadis"}
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-slate-500">
            {"Müfredatü'l Kur'an, Riyazü's-Sâlihîn ve benzeri kaynaklar."}
          </p>
        </header>

        <div className="mt-8">{content}</div>

        <div className="mt-8 grid grid-cols-2 gap-3">
          <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <BookOpen className="mb-2 h-5 w-5 text-primary" aria-hidden="true" />
            <p className="text-sm font-semibold text-slate-900">Kaynak</p>
            <p className="mt-1 text-sm text-slate-500">{sources.length} kitap</p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <Library className="mb-2 h-5 w-5 text-gold" aria-hidden="true" />
            <p className="text-sm font-semibold text-slate-900">Kart</p>
            <p className="mt-1 text-sm text-slate-500">{totalCardCount} kelime</p>
          </div>
        </div>
      </div>
    </div>
  );
}
