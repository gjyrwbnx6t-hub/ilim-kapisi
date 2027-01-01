"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookMarked,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Languages,
  Layers3,
  Library,
  Lock,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  Sparkles,
  Volume2,
  Wrench,
  X,
} from "lucide-react";
import { useSitePreferences } from "@/components/settings/SitePreferencesProvider";
import {
  getKelimatulKuranCards,
  KELIMATUL_KURAN_SURAHS,
} from "@/data/kelimatulKuran";
import { normalizeArabicLookupKey } from "@/lib/book-arabic";
import {
  ARABIC_LETTERS_ORDER,
  GARIB_PUBLIC_OPEN,
  isSourceSupportedInMode,
  type GaribCard,
  type GaribCardProgressRecord,
  type GaribSourceId,
  type GaribSourceKind,
  type GaribStudyMode,
} from "@/lib/garib-types";
import type { GaribSourceWithCards } from "@/lib/garib-store";
import {
  computeGaribStreak,
  DEFAULT_GARIB_PREFS,
  readGaribActivityDays,
  readLocalGaribPrefs,
  readLocalGaribProgress,
  recordGaribActivityToday,
  writeLocalGaribPrefs,
  writeLocalGaribProgress,
  type GaribUserPrefs,
} from "@/lib/garib-client-storage";
import {
  advanceSuccessfulReview,
  createInitialProgress,
  isProgressDue,
  recordIncorrectReview,
  SPACED_REPETITION_INTERVALS,
} from "@/lib/rearapca-srs.mjs";

type Tab = "learn" | "archive" | "menu";
type LearnView = "home" | "learn-new" | "review" | "browse";
type ArchiveSourceFilter = "all" | GaribSourceId;
const ARCHIVE_PAGE_SIZE = 50;

interface GaribulKuranHadisAppProps {
  sources: GaribSourceWithCards[];
  totalCardCount: number;
  initialProgress?: GaribCardProgressRecord[];
  isTeacher?: boolean;
}

const WEEK_DAYS = ["Pz", "Pt", "Sa", "Ça", "Pe", "Cu", "Ct"] as const;
const DAILY_GOAL_PRESETS = [5, 10, 15, 20, 30, 50] as const;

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
    <nav className="mx-auto flex w-fit gap-1 rounded-full bg-cream p-1">
      {tabs.map((tab) => {
        const isActive = active === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={cx(
              "rounded-full px-4 py-2 text-sm font-semibold transition-colors",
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

function StudyModeToggle({
  mode,
  onChange,
  compact = false,
}: {
  mode: GaribStudyMode;
  onChange: (next: GaribStudyMode) => void;
  compact?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label="Çalışma dili modu"
      className={cx(
        "inline-grid grid-cols-2 rounded-xl border border-cream-border bg-cream/80 p-1",
        compact ? "text-xs" : "w-full text-xs sm:text-sm",
      )}
    >
      <button
        type="button"
        onClick={() => onChange("ar-ar")}
        aria-pressed={mode === "ar-ar"}
        className={cx(
          "rounded-lg px-3 py-1.5 font-bold transition-all",
          mode === "ar-ar"
            ? "bg-primary text-white shadow-sm"
            : "text-surface-muted hover:text-ink",
        )}
      >
        Arapça → Arapça
      </button>
      <button
        type="button"
        onClick={() => onChange("ar-tr")}
        aria-pressed={mode === "ar-tr"}
        className={cx(
          "rounded-lg px-3 py-1.5 font-bold transition-all",
          mode === "ar-tr"
            ? "bg-primary text-white shadow-sm"
            : "text-surface-muted hover:text-ink",
        )}
      >
        Arapça → Türkçe
      </button>
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
      {children}
    </p>
  );
}

function ListCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-cream-border bg-white shadow-sm">
      {children}
    </div>
  );
}

function ListRow({
  icon,
  title,
  subtitle,
  badge,
  disabled,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  disabled?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex w-full items-center gap-4 border-b border-slate-100 px-5 py-4 text-left transition-colors last:border-b-0 hover:bg-surface disabled:cursor-not-allowed disabled:opacity-55"
    >
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block text-base font-bold text-slate-900">
          {title}
        </span>
        {subtitle && (
          <span className="mt-0.5 block text-xs font-medium text-slate-500 sm:text-sm">
            {subtitle}
          </span>
        )}
      </span>
      {badge}
    </button>
  );
}

function ProgressRing({ value, max }: { value: number; max: number }) {
  const ratio = max > 0 ? Math.min(value / max, 1) : 0;
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - ratio);

  return (
    <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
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

function SourceBadge({ kind }: { kind: GaribSourceKind }) {
  const isQuran = kind === "quran";
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-lg border px-2 py-0.5 text-[11px] font-bold",
        isQuran
          ? "border-primary/25 bg-primary-light text-primary"
          : "border-sky-200 bg-sky-50 text-sky-700",
      )}
    >
      {isQuran ? "Kur'an" : "Hadis"}
    </span>
  );
}

function ProgressBadge({ record }: { record?: GaribCardProgressRecord }) {
  if (!record) {
    return (
      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
        Yeni
      </span>
    );
  }
  if (record.status === "mastered") {
    return (
      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
        Ezberlendi
      </span>
    );
  }
  if (record.status === "already_known") {
    return (
      <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">
        Bilinen
      </span>
    );
  }
  const stageLabel =
    SPACED_REPETITION_INTERVALS[record.reviewStage]?.label ?? "Tekrar";
  return (
    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
      Aşama {record.reviewStage + 1}/6 · {stageLabel}
    </span>
  );
}

function speakArabicText(text: string, audioRef: React.MutableRefObject<HTMLAudioElement | null>) {
  if (typeof window === "undefined") return;
  if (audioRef.current) {
    audioRef.current.pause();
    audioRef.current.src = "";
    audioRef.current = null;
  }
  const url = `/api/rearapca/tts?text=${encodeURIComponent(text.slice(0, 180))}&lang=ar-SA`;
  const audio = new Audio(url);
  audioRef.current = audio;
  audio.play().catch(() => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = "ar-SA";
      window.speechSynthesis.speak(utter);
    }
  });
}

function GaribFlashcardView({
  card,
  sourceTitle,
  sourceKind,
  studyMode,
  revealed,
  onToggleReveal,
  onSpeak,
}: {
  card: GaribCard;
  sourceTitle: string;
  sourceKind: GaribSourceKind;
  studyMode: GaribStudyMode;
  revealed: boolean;
  onToggleReveal: () => void;
  onSpeak: (text: string) => void;
}) {
  const [peekOtherLang, setPeekOtherLang] = useState(false);
  const hasMeaningTr =
    card.meaningTr.trim().length > 0 && card.meaningTr !== card.meaningAr;

  useEffect(() => {
    setPeekOtherLang(false);
  }, [card.id, studyMode]);

  return (
    <div
      onClick={onToggleReveal}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onToggleReveal();
        }
      }}
      className="cursor-pointer rounded-3xl border-2 border-cream-border bg-white p-6 shadow-md transition-all hover:border-primary/40 sm:p-8"
    >
      {/* Üst Bilgi: Kaynak + Sure/Kök + Ses */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <SourceBadge kind={sourceKind} />
          <span className="text-xs font-bold text-surface-muted">
            {sourceTitle}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {card.surahNameAr && (
            <span
              dir="rtl"
              className="font-arabic rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-900 border border-amber-200/80"
            >
              {card.surahNameAr}
            </span>
          )}
          {card.root && (
            <span
              dir="rtl"
              className="font-arabic rounded-full bg-[#E5A93C]/20 px-2.5 py-0.5 text-xs font-bold text-[#9A6B1A]"
            >
              {card.root}
            </span>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSpeak(card.word);
            }}
            aria-label="Kelimeyi dinle"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-primary-light text-primary transition-colors hover:bg-primary hover:text-white"
          >
            <Volume2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Ön Yüz: Garîb Kelime + Ayet/Hadis Şahidi */}
      <div className="my-6 text-center">
        <p
          dir="rtl"
          className="font-arabic text-4xl font-bold leading-snug text-ink sm:text-5xl"
        >
          {card.word}
        </p>

        {card.exampleAr ? (
          <div className="mt-4 rounded-2xl border border-cream-border bg-surface px-4 py-3">
            <p
              dir="rtl"
              className="font-arabic text-lg leading-relaxed text-ink sm:text-xl"
            >
              {card.exampleAr}
            </p>
            {card.reference && (
              <p
                dir="rtl"
                className="font-arabic mt-1 text-xs font-bold text-surface-muted"
              >
                [{card.reference}]
              </p>
            )}
          </div>
        ) : card.surahNumber && card.surahNameTr ? (
          <p className="mt-3 text-xs font-semibold text-surface-muted">
            {card.surahNumber}. {card.surahNameTr} Suresi
          </p>
        ) : null}
      </div>

      {/* Arka Yüz: Arapça→Arapça veya Arapça→Türkçe */}
      {!revealed ? (
        <p className="border-t border-cream-border pt-4 text-center text-xs font-bold text-surface-muted">
          {studyMode === "ar-ar"
            ? "Arapça tefsir ve beyanını görmek için karta dokun"
            : "Türkçe anlamını görmek için karta dokun"}
        </p>
      ) : (
        <div
          onClick={(e) => e.stopPropagation()}
          className="space-y-3 border-t border-cream-border pt-4"
        >
          {studyMode === "ar-ar" || !hasMeaningTr ? (
            <>
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-primary">
                {card.sourceId === "kelimatul-kuran"
                  ? "التفسير والبيان (عربي ← عربي)"
                  : "Klasik Arapça Açıklama (عربي ← عربي)"}
              </p>
              <p
                dir="rtl"
                className="font-arabic rounded-2xl bg-primary-light/40 px-4 py-3 text-right text-xl font-bold leading-relaxed text-ink"
              >
                {card.meaningAr}
              </p>

              {hasMeaningTr && (
                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => setPeekOtherLang((prev) => !prev)}
                    className="inline-flex items-center gap-1 rounded-lg border border-cream-border bg-surface px-2.5 py-1 text-xs font-bold text-primary hover:border-primary"
                  >
                    <Languages className="h-3.5 w-3.5" aria-hidden="true" />
                    {peekOtherLang ? "Türkçeyi gizle" : "Türkçesini gör"}
                  </button>
                </div>
              )}

              {hasMeaningTr && peekOtherLang && (
                <div className="rounded-xl border border-cream-border bg-surface px-3.5 py-2.5 text-sm">
                  <p className="font-bold text-ink">{card.meaningTr}</p>
                  {card.noteTr && (
                    <p className="mt-1 text-xs leading-relaxed text-surface-muted">
                      {card.noteTr}
                    </p>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-primary">
                Türkçe Karşılık (تركي ← عربي)
              </p>
              <p className="text-lg font-black leading-snug text-ink">
                {card.meaningTr}
              </p>
              {card.noteTr && (
                <p className="text-xs leading-relaxed text-surface-muted">
                  {card.noteTr}
                </p>
              )}

              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => setPeekOtherLang((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-lg border border-cream-border bg-surface px-2.5 py-1 text-xs font-bold text-primary hover:border-primary"
                >
                  <Languages className="h-3.5 w-3.5" aria-hidden="true" />
                  {peekOtherLang
                    ? "Klasik Arapça ibareyi gizle"
                    : "Klasik Arapça ibareyi gör"}
                </button>
              </div>

              {peekOtherLang && (
                <p
                  dir="rtl"
                  className="font-arabic rounded-xl border border-cream-border bg-primary-light/35 px-3.5 py-2.5 text-right text-base font-bold leading-relaxed text-ink"
                >
                  {card.meaningAr}
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function GaribulKuranHadisApp({
  sources,
  totalCardCount,
  initialProgress = [],
  isTeacher = false,
}: GaribulKuranHadisAppProps) {
  const { direction, language } = useSitePreferences();
  const [tab, setTab] = useState<Tab>("learn");
  const [learnView, setLearnView] = useState<LearnView>("home");
  const [prefs, setPrefs] = useState<GaribUserPrefs>(DEFAULT_GARIB_PREFS);
  const [selectedLetter, setSelectedLetter] = useState<string>("all");
  const [selectedSurah, setSelectedSurah] = useState<number | "all">("all");
  const [progressMap, setProgressMap] = useState<
    Record<string, GaribCardProgressRecord>
  >(() => {
    const out: Record<string, GaribCardProgressRecord> = {};
    for (const row of initialProgress) out[row.cardId] = row;
    return out;
  });
  const [activityDays, setActivityDays] = useState<string[]>([]);
  const [sourcePickerOpen, setSourcePickerOpen] = useState(false);
  const [goalModalOpen, setGoalModalOpen] = useState(false);

  // Aktif oturum (Learn / Review / Browse) state
  const [sessionQueue, setSessionQueue] = useState<GaribCard[]>([]);
  const [sessionIndex, setSessionIndex] = useState(0);
  const [cardRevealed, setCardRevealed] = useState(false);
  const [sessionDoneCount, setSessionDoneCount] = useState(0);

  // Arşiv filtreleri
  const [archiveQuery, setArchiveQuery] = useState("");
  const [archiveFilter, setArchiveFilter] = useState<ArchiveSourceFilter>("all");
  const [archiveSurah, setArchiveSurah] = useState<number | "all">("all");
  const [archiveLetter, setArchiveLetter] = useState<string>("all");
  const [archiveVisibleCount, setArchiveVisibleCount] =
    useState<number>(ARCHIVE_PAGE_SIZE);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Yerel tercih & ilerlemeyi istemcide birleştir
  useEffect(() => {
    setPrefs(readLocalGaribPrefs());
    setActivityDays(readGaribActivityDays());
    const localProgress = readLocalGaribProgress();
    if (Object.keys(localProgress).length > 0) {
      setProgressMap((prev) => ({ ...localProgress, ...prev }));
    }
  }, []);

  const updatePrefs = useCallback((patch: Partial<GaribUserPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      writeLocalGaribPrefs(next);
      return next;
    });
  }, []);

  const saveCardProgress = useCallback((record: GaribCardProgressRecord) => {
    setProgressMap((prev) => {
      const next = { ...prev, [record.cardId]: record };
      writeLocalGaribProgress(next);
      return next;
    });
    setActivityDays(recordGaribActivityToday());

    void fetch("/api/garib/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(record),
    }).catch(() => {
      // Yerel kayıt korunur
    });
  }, []);

  // Kelimâtü'l-Kur'ân'ın yerleşik 114 surelik kartlarını istemcide birleştir
  // (SSR HTML boyutunu küçük tutar; Supabase'te aynı ID'li kart varsa üstüne yazar)
  const mergedSources = useMemo(() => {
    const kelimatCards = getKelimatulKuranCards();
    return sources.map((src) => {
      if (src.id !== "kelimatul-kuran") return src;
      const byId = new Map<string, GaribCard>();
      for (const card of kelimatCards) byId.set(card.id, card);
      for (const card of src.cards) byId.set(card.id, card);
      return { ...src, cards: [...byId.values()] };
    });
  }, [sources]);

  const sourceById = useMemo(
    () => new Map(mergedSources.map((s) => [s.id, s])),
    [mergedSources],
  );

  // Aktif çalışma modunda (Arapça→Arapça / Arapça→Türkçe) desteklenen kaynaklar
  const modeSources = useMemo(
    () =>
      mergedSources.filter((s) => isSourceSupportedInMode(s, prefs.studyMode)),
    [mergedSources, prefs.studyMode],
  );

  const effectiveSelectedSources = useMemo(() => {
    const modeIds = new Set(modeSources.map((s) => s.id));
    const filtered = prefs.selectedSources.filter((id) => modeIds.has(id));
    return filtered.length > 0 ? filtered : modeSources.map((s) => s.id);
  }, [modeSources, prefs.selectedSources]);

  const hasKelimatulKuranSelected =
    prefs.studyMode === "ar-ar" &&
    effectiveSelectedSources.includes("kelimatul-kuran");

  // Seçili kaynak, sure ve harflerdeki aktif kart havuzu
  const activeCards = useMemo(() => {
    const allowed = new Set(effectiveSelectedSources);
    return modeSources
      .filter((s) => allowed.has(s.id))
      .flatMap((s) => s.cards)
      .filter((card) => {
        if (hasKelimatulKuranSelected && selectedSurah !== "all") {
          if (card.surahNumber !== selectedSurah) return false;
        }
        if (selectedLetter !== "all" && card.letter !== selectedLetter) {
          return false;
        }
        return true;
      });
  }, [
    effectiveSelectedSources,
    hasKelimatulKuranSelected,
    modeSources,
    selectedLetter,
    selectedSurah,
  ]);

  const availableLetters = useMemo(() => {
    const allowed = new Set(effectiveSelectedSources);
    const set = new Set<string>();
    for (const s of modeSources) {
      if (!allowed.has(s.id)) continue;
      for (const c of s.cards) {
        if (
          hasKelimatulKuranSelected &&
          selectedSurah !== "all" &&
          c.surahNumber !== selectedSurah
        ) {
          continue;
        }
        set.add(c.letter);
      }
    }
    return ARABIC_LETTERS_ORDER.filter((letter) => set.has(letter));
  }, [
    effectiveSelectedSources,
    hasKelimatulKuranSelected,
    modeSources,
    selectedSurah,
  ]);

  // SRS Kuyrukları & İstatistikler
  const nowRef = useMemo(() => new Date(), [progressMap, learnView]);

  const unseenCards = useMemo(
    () => activeCards.filter((card) => !progressMap[card.id]),
    [activeCards, progressMap],
  );

  const dueCards = useMemo(
    () =>
      activeCards.filter((card) => {
        const rec = progressMap[card.id];
        if (!rec) return false;
        return isProgressDue(
          {
            status: rec.status,
            next_review_at: rec.nextReviewAt,
          },
          nowRef,
        );
      }),
    [activeCards, nowRef, progressMap],
  );

  const learningOrReviewingCards = useMemo(
    () =>
      activeCards.filter((card) => {
        const rec = progressMap[card.id];
        return rec && (rec.status === "learning" || rec.status === "reviewing");
      }),
    [activeCards, progressMap],
  );

  const stats = useMemo(() => {
    const todayPrefix = new Date().toLocaleDateString("en-CA");
    let learnedToday = 0;
    let masteredCount = 0;
    for (const rec of Object.values(progressMap)) {
      if (rec.status === "mastered") masteredCount += 1;
      if (rec.firstLearnedAt) {
        const localDay = new Date(rec.firstLearnedAt).toLocaleDateString(
          "en-CA",
        );
        if (localDay === todayPrefix) learnedToday += 1;
      }
    }
    return {
      learnedToday,
      masteredCount,
      streak: computeGaribStreak(activityDays),
    };
  }, [activityDays, progressMap]);

  const startLearnNew = () => {
    if (unseenCards.length === 0) return;
    setSessionQueue(unseenCards.slice(0, Math.max(10, prefs.dailyGoal)));
    setSessionIndex(0);
    setCardRevealed(false);
    setSessionDoneCount(0);
    setLearnView("learn-new");
  };

  const startReview = () => {
    const queue = dueCards.length > 0 ? dueCards : learningOrReviewingCards;
    if (queue.length === 0) return;
    setSessionQueue(queue);
    setSessionIndex(0);
    setCardRevealed(false);
    setSessionDoneCount(0);
    setLearnView("review");
  };

  const startBrowse = () => {
    if (activeCards.length === 0) return;
    setSessionQueue(activeCards);
    setSessionIndex(0);
    setCardRevealed(false);
    setLearnView("browse");
  };

  const handleLearnDecision = (knownAlready: boolean) => {
    const card = sessionQueue[sessionIndex];
    if (!card) return;
    const now = new Date();
    if (knownAlready) {
      saveCardProgress({
        cardId: card.id,
        status: "already_known",
        reviewStage: 0,
        nextReviewAt: null,
        firstLearnedAt: null,
        lastReviewedAt: now.toISOString(),
        correctCount: 0,
        incorrectCount: 0,
      });
    } else {
      const initial = createInitialProgress(now);
      saveCardProgress({
        cardId: card.id,
        status: initial.status as GaribCardProgressRecord["status"],
        reviewStage: initial.review_stage,
        nextReviewAt: initial.next_review_at,
        firstLearnedAt: initial.first_learned_at,
        lastReviewedAt: initial.last_reviewed_at,
        correctCount: 1,
        incorrectCount: 0,
      });
    }
    setSessionDoneCount((c) => c + 1);
    setCardRevealed(false);
    setSessionIndex((idx) => idx + 1);
  };

  const handleReviewDecision = (remembered: boolean) => {
    const card = sessionQueue[sessionIndex];
    if (!card) return;
    const prev = progressMap[card.id];
    const now = new Date();
    const currentState = {
      status: prev?.status ?? "learning",
      review_stage: prev?.reviewStage ?? 0,
      next_review_at: prev?.nextReviewAt ?? null,
      first_learned_at: prev?.firstLearnedAt ?? now.toISOString(),
    };
    const updated = remembered
      ? advanceSuccessfulReview(currentState, now)
      : recordIncorrectReview(currentState, now);

    saveCardProgress({
      cardId: card.id,
      status: updated.status as GaribCardProgressRecord["status"],
      reviewStage: updated.review_stage,
      nextReviewAt: updated.next_review_at,
      firstLearnedAt: updated.first_learned_at,
      lastReviewedAt: updated.last_reviewed_at,
      correctCount: (prev?.correctCount ?? 0) + updated.correct_count_delta,
      incorrectCount:
        (prev?.incorrectCount ?? 0) + updated.incorrect_count_delta,
    });

    if (!remembered) {
      // Hatırlanamayan kartı oturumun birkaç kart sonrasına tekrar ekle
      setSessionQueue((prevQueue) => {
        const nextQueue = [...prevQueue];
        const insertAt = Math.min(nextQueue.length, sessionIndex + 3);
        nextQueue.splice(insertAt, 0, card);
        return nextQueue;
      });
    } else {
      setSessionDoneCount((c) => c + 1);
    }

    setCardRevealed(false);
    setSessionIndex((idx) => idx + 1);
  };

  const handleSpeak = useCallback((text: string) => {
    speakArabicText(text, audioRef);
  }, []);

  // =========================================================================
  // ARŞİV SEKMESİ & HAFTALIK AKTİVİTE VERİLERİ (Hook kuralları için erken dönüşten önce)
  // =========================================================================
  const allCardsWithSource = useMemo(
    () =>
      mergedSources.flatMap((s) =>
        s.cards.map((card) => ({
          ...card,
          sourceTitle: s.shortTitle,
          sourceKind: s.kind,
          searchAr: normalizeArabicLookupKey(
            `${card.word} ${card.meaningAr} ${card.root ?? ""} ${card.exampleAr ?? ""} ${card.reference ?? ""}`,
          ),
        })),
      ),
    [mergedSources],
  );

  const archiveAvailableLetters = useMemo(() => {
    const set = new Set<string>();
    for (const card of allCardsWithSource) {
      if (archiveFilter !== "all" && card.sourceId !== archiveFilter) continue;
      if (
        (archiveFilter === "all" || archiveFilter === "kelimatul-kuran") &&
        archiveSurah !== "all" &&
        card.surahNumber !== archiveSurah
      ) {
        continue;
      }
      set.add(card.letter);
    }
    return ARABIC_LETTERS_ORDER.filter((letter) => set.has(letter));
  }, [allCardsWithSource, archiveFilter, archiveSurah]);

  const filteredArchiveCards = useMemo(() => {
    const q = archiveQuery.trim();
    const qLower = q.toLocaleLowerCase("tr-TR");
    const qAr = normalizeArabicLookupKey(q);
    return allCardsWithSource.filter((card) => {
      if (archiveFilter !== "all" && card.sourceId !== archiveFilter) {
        return false;
      }
      if (
        (archiveFilter === "all" || archiveFilter === "kelimatul-kuran") &&
        archiveSurah !== "all" &&
        card.surahNumber !== archiveSurah
      ) {
        return false;
      }
      if (archiveLetter !== "all" && card.letter !== archiveLetter) {
        return false;
      }
      if (!q) return true;
      return (
        (qAr.length > 0 && card.searchAr.includes(qAr)) ||
        card.word.includes(q) ||
        (card.root?.includes(q) ?? false) ||
        card.meaningAr.includes(q) ||
        card.meaningTr.toLocaleLowerCase("tr-TR").includes(qLower) ||
        (card.surahNameTr?.toLocaleLowerCase("tr-TR").includes(qLower) ??
          false) ||
        (card.exampleAr?.includes(q) ?? false) ||
        (card.reference?.includes(q) ?? false)
      );
    });
  }, [
    allCardsWithSource,
    archiveFilter,
    archiveLetter,
    archiveQuery,
    archiveSurah,
  ]);

  const visibleArchiveCards = useMemo(
    () => filteredArchiveCards.slice(0, archiveVisibleCount),
    [archiveVisibleCount, filteredArchiveCards],
  );

  useEffect(() => {
    setArchiveVisibleCount(ARCHIVE_PAGE_SIZE);
  }, [archiveFilter, archiveLetter, archiveQuery, archiveSurah]);

  const selectedSurahMeta = useMemo(
    () =>
      selectedSurah === "all"
        ? null
        : (KELIMATUL_KURAN_SURAHS.find((s) => s.number === selectedSurah) ??
          null),
    [selectedSurah],
  );

  const computedTotalCardCount = useMemo(
    () =>
      Math.max(
        totalCardCount,
        mergedSources.reduce((sum, s) => sum + s.cards.length, 0),
      ),
    [mergedSources, totalCardCount],
  );

  const todayIndex = new Date().getDay();
  const weekActivitySet = useMemo(() => {
    const set = new Set<number>();
    const now = new Date();
    const startOfWeek = new Date(now);
    startOfWeek.setHours(0, 0, 0, 0);
    startOfWeek.setDate(now.getDate() - now.getDay());
    for (const dayStr of activityDays) {
      const d = new Date(`${dayStr}T12:00:00`);
      if (d >= startOfWeek) set.add(d.getDay());
    }
    return set;
  }, [activityDays]);

  // =========================================================================
  // AKTİF ÇALIŞMA EKRANI (YENİ ÖĞREN / TEKRAR ET / GÖZAT)
  // =========================================================================
  if (tab === "learn" && learnView !== "home") {
    const currentCard = sessionQueue[sessionIndex];
    const isFinished = !currentCard;

    return (
      <div
        dir={direction}
        className={cx(
          "min-h-[calc(100vh-4rem)] bg-surface px-4 py-6 sm:px-6",
          language === "ar" && "font-arabic",
        )}
      >
        <div className="mx-auto w-full max-w-xl space-y-5">
          {/* Üst Oturum Barı */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setLearnView("home")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cream-border bg-white px-3 py-2 text-xs font-bold text-ink hover:border-primary"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Geri
            </button>

            <StudyModeToggle
              mode={prefs.studyMode}
              onChange={(mode) => updatePrefs({ studyMode: mode })}
              compact
            />

            <span className="text-xs font-extrabold text-surface-muted">
              {Math.min(sessionIndex + 1, sessionQueue.length)} /{" "}
              {sessionQueue.length}
            </span>
          </div>

          {isFinished ? (
            <div className="rounded-3xl border-2 border-cream-border bg-white p-8 text-center shadow-sm">
              <CheckCircle2
                className="mx-auto h-12 w-12 text-[#E5A93C]"
                aria-hidden="true"
              />
              <h2 className="mt-3 text-xl font-black text-ink">
                Oturum Tamamlandı!
              </h2>
              <p className="mt-1 text-sm text-surface-muted">
                {sessionDoneCount} garîb kelime kartı başarıyla işlendi.
              </p>
              <button
                type="button"
                onClick={() => setLearnView("home")}
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white hover:bg-primary-dark"
              >
                Garip Ana Ekranına Dön
              </button>
            </div>
          ) : (
            <>
              <GaribFlashcardView
                key={currentCard.id}
                card={currentCard}
                sourceTitle={
                  sourceById.get(currentCard.sourceId)?.title ??
                  currentCard.sourceId
                }
                sourceKind={
                  sourceById.get(currentCard.sourceId)?.kind ?? "quran"
                }
                studyMode={prefs.studyMode}
                revealed={cardRevealed}
                onToggleReveal={() => setCardRevealed((prev) => !prev)}
                onSpeak={handleSpeak}
              />

              {learnView === "learn-new" && (
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => handleLearnDecision(true)}
                    className="rounded-2xl border-2 border-cream-border bg-white px-4 py-3 text-sm font-bold text-surface-muted transition-colors hover:border-primary hover:text-ink"
                  >
                    Zaten Biliyorum
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLearnDecision(false)}
                    className="rounded-2xl border-2 border-[#C88E26] bg-gradient-to-b from-[#F8DC95] via-[#EBB951] to-[#D99B2E] px-4 py-3 text-sm font-black text-[#0F2A4A] shadow-[0_3px_0_#9A6B1A] hover:brightness-105"
                  >
                    Öğrendim · Tekrara Al
                  </button>
                </div>
              )}

              {learnView === "review" && (
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => handleReviewDecision(false)}
                    className="rounded-2xl border-2 border-red-200 bg-red-50 px-4 py-3 text-sm font-extrabold text-red-700 transition-colors hover:bg-red-100"
                  >
                    Hatırlamadım
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReviewDecision(true)}
                    className="rounded-2xl bg-primary px-4 py-3 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-primary-dark"
                  >
                    Hatırladım ✓
                  </button>
                </div>
              )}

              {learnView === "browse" && (
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={sessionIndex === 0}
                    onClick={() => {
                      setCardRevealed(false);
                      setSessionIndex((i) => Math.max(0, i - 1));
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-cream-border bg-white px-4 py-2.5 text-sm font-bold text-ink disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    Önceki
                  </button>
                  <button
                    type="button"
                    onClick={() => setCardRevealed((prev) => !prev)}
                    className="rounded-xl border border-primary/30 bg-primary-light px-4 py-2.5 text-xs font-bold text-primary"
                  >
                    {cardRevealed ? "Ön Yüz" : "Anlamı Göster"}
                  </button>
                  <button
                    type="button"
                    disabled={sessionIndex >= sessionQueue.length - 1}
                    onClick={() => {
                      setCardRevealed(false);
                      setSessionIndex((i) =>
                        Math.min(sessionQueue.length - 1, i + 1),
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40"
                  >
                    Sonraki
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      dir={direction}
      className={cx(
        "min-h-[calc(100vh-4rem)] bg-surface px-4 py-6 sm:px-6",
        language === "ar" && "font-arabic",
      )}
    >
      <div className="mx-auto w-full max-w-lg">
        <TabBar active={tab} onChange={setTab} />

        {/* Öğretmen hazırlık bandı (öğrencilere kilitli olduğunu hatırlatır) */}
        {isTeacher && !GARIB_PUBLIC_OPEN && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Öğrencilere kilitli (yalnızca öğretmenler önizleyebilir)
            </span>
            <Link
              href="/panel/garip"
              className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1 text-[11px] font-bold text-white hover:bg-primary-dark"
            >
              <Wrench className="h-3 w-3" aria-hidden="true" />
              Kart Stüdyosu
            </Link>
          </div>
        )}

        <header className="mt-6 text-center">
          <p className="mb-2.5 inline-flex items-center gap-2 rounded-lg border border-gold/30 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">
            <BookMarked className="h-3.5 w-3.5" aria-hidden="true" />
            Kelimâtü&apos;l-Kur&apos;ân · el-Müfredât · en-Nihâye
          </p>
          <h1 className="text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">
            Garibü&apos;l Kur&apos;an ve&apos;l Hadis
          </h1>
          <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-slate-500 sm:text-sm">
            Hasaneyn Mahlûf’un <em>Kelimâtü’l-Kur’ân</em>’ı (Arapça→Arapça),
            Râgıb el-İsfahânî’nin <em>el-Müfredât</em>’ı ve İbnü’l-Esîr’in{" "}
            <em>en-Nihâye</em>’siyle aralıklı tekrar.
          </p>
        </header>

        <div className="mt-6">
          {/* ============================================================
              1. ÖĞREN SEKMESİ
             ============================================================ */}
          {tab === "learn" && (
            <div className="space-y-6">
              {/* Çalışma Modu Seçici: Arapça→Arapça / Arapça→Türkçe */}
              <div>
                <SectionLabel>Kart Modu</SectionLabel>
                <StudyModeToggle
                  mode={prefs.studyMode}
                  onChange={(studyMode) => {
                    updatePrefs({ studyMode });
                    if (studyMode === "ar-tr") {
                      setSelectedSurah("all");
                    }
                    setSelectedLetter("all");
                  }}
                />
              </div>

              <div>
                <SectionLabel>Çalışma</SectionLabel>
                <ListCard>
                  <ListRow
                    icon={
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-light text-primary">
                        <Layers3 className="h-5 w-5" strokeWidth={2.2} />
                      </span>
                    }
                    title={`${effectiveSelectedSources.length} kaynak seçili`}
                    subtitle={
                      selectedSurahMeta
                        ? `${activeCards.length.toLocaleString("tr-TR")} kart · ${selectedSurahMeta.number}. ${selectedSurahMeta.nameTr} (${selectedSurahMeta.nameAr})${selectedLetter !== "all" ? ` · Harf: ${selectedLetter}` : ""}`
                        : selectedLetter === "all"
                          ? `${activeCards.length.toLocaleString("tr-TR")} aktif kart · Kaynak${hasKelimatulKuranSelected ? ", sure" : ""} ve harf seç`
                          : `${activeCards.length.toLocaleString("tr-TR")} kart · Harf: ${selectedLetter}`
                    }
                    onClick={() => setSourcePickerOpen((prev) => !prev)}
                  />
                  <ListRow
                    icon={
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                        <Sparkles className="h-5 w-5" strokeWidth={2.2} />
                      </span>
                    }
                    title="Yeni kelime öğren"
                    subtitle={`${unseenCards.length.toLocaleString("tr-TR")} yeni kelime`}
                    disabled={unseenCards.length === 0}
                    onClick={startLearnNew}
                  />
                  <ListRow
                    icon={
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
                        <Clock3 className="h-5 w-5" strokeWidth={2.2} />
                      </span>
                    }
                    title="Kelimeleri tekrar et"
                    subtitle={
                      dueCards.length > 0
                        ? `${dueCards.length} zamanı gelen tekrar`
                        : learningOrReviewingCards.length > 0
                          ? `Zamanı gelen yok · ${learningOrReviewingCards.length} erken tekrar`
                          : "0 tekrar"
                    }
                    badge={
                      dueCards.length > 0 ? (
                        <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-extrabold text-white">
                          {dueCards.length}
                        </span>
                      ) : undefined
                    }
                    disabled={
                      dueCards.length === 0 &&
                      learningOrReviewingCards.length === 0
                    }
                    onClick={startReview}
                  />
                  <ListRow
                    icon={
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-light text-primary">
                        <RefreshCw className="h-5 w-5" strokeWidth={2.2} />
                      </span>
                    }
                    title="Kartları gözat"
                    subtitle={`${activeCards.length.toLocaleString("tr-TR")} kart`}
                    disabled={activeCards.length === 0}
                    onClick={startBrowse}
                  />
                </ListCard>

                {/* Açılır Kaynak, Sure & Harf Seçici */}
                {sourcePickerOpen && (
                  <div className="mt-3 space-y-3 rounded-2xl border border-cream-border bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-black uppercase tracking-wider text-ink">
                        Kaynak Seçimi (
                        {prefs.studyMode === "ar-ar"
                          ? "Arapça → Arapça"
                          : "Arapça → Türkçe"}
                        )
                      </p>
                      <button
                        type="button"
                        onClick={() => setSourcePickerOpen(false)}
                        aria-label="Kapat"
                        className="rounded-lg p-1 text-surface-muted hover:text-ink"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    <div className="space-y-2">
                      {modeSources.map((src) => {
                        const checked = effectiveSelectedSources.includes(
                          src.id,
                        );
                        return (
                          <button
                            key={src.id}
                            type="button"
                            onClick={() => {
                              const next = checked
                                ? effectiveSelectedSources.filter(
                                    (id) => id !== src.id,
                                  )
                                : [...effectiveSelectedSources, src.id];
                              if (next.length === 0) return;
                              // Diğer modun seçili kaynaklarını koru
                              const otherModeSelected =
                                prefs.selectedSources.filter(
                                  (id) =>
                                    !modeSources.some((ms) => ms.id === id),
                                );
                              updatePrefs({
                                selectedSources: [...otherModeSelected, ...next],
                              });
                              if (!next.includes("kelimatul-kuran")) {
                                setSelectedSurah("all");
                              }
                              setSelectedLetter("all");
                            }}
                            className={cx(
                              "flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors",
                              checked
                                ? "border-primary bg-primary-light/40"
                                : "border-cream-border bg-surface",
                            )}
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-sm font-bold text-ink">
                                  {src.title}
                                </span>
                                <SourceBadge kind={src.kind} />
                                {src.supportedModes.length === 1 &&
                                  src.supportedModes[0] === "ar-ar" && (
                                    <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                                      114 Sure · عربي ← عربي
                                    </span>
                                  )}
                              </div>
                              <p
                                dir="rtl"
                                className="font-arabic mt-0.5 text-right text-xs text-surface-muted"
                              >
                                {src.titleAr} ·{" "}
                                {src.cards.length.toLocaleString("tr-TR")} kart
                              </p>
                            </div>
                            <span
                              className={cx(
                                "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border",
                                checked
                                  ? "border-primary bg-primary text-white"
                                  : "border-slate-300 bg-white",
                              )}
                            >
                              {checked && <Check className="h-3.5 w-3.5" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {prefs.studyMode === "ar-tr" && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2.5 text-xs text-amber-950">
                        <span>
                          <em>Kelimâtü&apos;l-Kur&apos;ân</em> (5.958 kart)
                          yalnızca <strong>Arapça → Arapça</strong> modunda
                          çalışılır.
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            updatePrefs({ studyMode: "ar-ar" });
                            setSelectedLetter("all");
                          }}
                          className="rounded-lg bg-primary px-2.5 py-1 text-[11px] font-bold text-white hover:bg-primary-dark"
                        >
                          Arapça → Arapça&apos;ya Geç
                        </button>
                      </div>
                    )}

                    {/* Sure Filtresi (Kelimâtü'l-Kur'ân seçiliyse) */}
                    {hasKelimatulKuranSelected && (
                      <div className="border-t border-cream-border pt-3">
                        <label
                          htmlFor="garib-learn-surah-filter"
                          className="mb-1.5 block text-xs font-bold text-surface-muted"
                        >
                          Sure Filtresi (Kelimâtü&apos;l-Kur&apos;ân · 114 Sure)
                        </label>
                        <select
                          id="garib-learn-surah-filter"
                          value={
                            selectedSurah === "all"
                              ? "all"
                              : String(selectedSurah)
                          }
                          onChange={(e) => {
                            const val = e.target.value;
                            setSelectedSurah(val === "all" ? "all" : Number(val));
                            setSelectedLetter("all");
                          }}
                          className="w-full rounded-xl border border-cream-border bg-surface px-3 py-2 text-xs font-bold text-ink outline-none focus:border-primary"
                        >
                          <option value="all">
                            Tüm Sureler (114 Sure)
                          </option>
                          {KELIMATUL_KURAN_SURAHS.map((s) => (
                            <option key={s.number} value={s.number}>
                              {s.number}. {s.nameTr} — {s.nameAr} ({s.count})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {availableLetters.length > 0 && (
                      <div className="border-t border-cream-border pt-3">
                        <p className="mb-2 text-xs font-bold text-surface-muted">
                          Harf Filtresi
                        </p>
                        <div className="flex flex-wrap gap-1.5" dir="rtl">
                          <button
                            type="button"
                            onClick={() => setSelectedLetter("all")}
                            className={cx(
                              "rounded-lg px-2.5 py-1 text-xs font-bold",
                              selectedLetter === "all"
                                ? "bg-primary text-white"
                                : "bg-surface text-ink hover:bg-cream",
                            )}
                          >
                            الكل
                          </button>
                          {availableLetters.map((letter) => (
                            <button
                              key={letter}
                              type="button"
                              onClick={() => setSelectedLetter(letter)}
                              className={cx(
                                "font-arabic rounded-lg px-2.5 py-1 text-sm font-bold",
                                selectedLetter === letter
                                  ? "bg-primary text-white"
                                  : "bg-surface text-ink hover:bg-cream",
                              )}
                            >
                              {letter}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* İstatistikler */}
              <div>
                <SectionLabel>İstatistikler</SectionLabel>
                <ListCard>
                  <div className="border-b border-slate-100 px-5 py-5">
                    <div className="flex justify-between">
                      {WEEK_DAYS.map((day, index) => {
                        const isToday = index === todayIndex;
                        const wasActive = weekActivitySet.has(index);
                        return (
                          <div
                            key={`${day}-${index}`}
                            className="flex flex-col items-center gap-1"
                          >
                            <span
                              className={cx(
                                "flex h-9 w-9 items-center justify-center rounded-lg text-sm font-semibold",
                                isToday
                                  ? "bg-ink text-white"
                                  : wasActive
                                    ? "bg-primary-light text-primary"
                                    : "bg-slate-100 text-slate-500",
                              )}
                            >
                              {day}
                            </span>
                            {(isToday || wasActive) && (
                              <span className="h-1.5 w-1.5 rounded-full bg-gold" />
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="mt-5 grid grid-cols-2 gap-3">
                      <div className="rounded-xl bg-surface px-4 py-3">
                        <p className="text-xs font-semibold text-surface-muted">
                          Güncel seri
                        </p>
                        <p className="mt-1 text-base font-black text-ink">
                          {stats.streak} gün
                        </p>
                      </div>
                      <div className="rounded-xl bg-surface px-4 py-3">
                        <p className="text-xs font-semibold text-surface-muted">
                          Ezberlenen
                        </p>
                        <p className="mt-1 text-base font-black text-ink">
                          {stats.masteredCount} kelime
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 px-5 py-5">
                    <ProgressRing
                      value={stats.learnedToday}
                      max={prefs.dailyGoal}
                    />
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-slate-900">
                        Bugün öğrenilen
                      </p>
                      <p className="mt-1 flex items-center gap-2 text-3xl font-bold text-slate-900">
                        {stats.learnedToday}/{prefs.dailyGoal}
                        <button
                          type="button"
                          onClick={() => setGoalModalOpen(true)}
                          className="rounded-lg p-1.5 text-primary transition-colors hover:bg-primary-light"
                          aria-label="Günlük hedefi düzenle"
                        >
                          <Pencil className="h-4 w-4" strokeWidth={2.2} />
                        </button>
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Günlük Garip kelime hedefi
                      </p>
                    </div>
                  </div>
                </ListCard>
              </div>
            </div>
          )}

          {/* ============================================================
              2. KELİME ARŞİVİ SEKMESİ
             ============================================================ */}
          {tab === "archive" && (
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
                      value={archiveQuery}
                      onChange={(event) => setArchiveQuery(event.target.value)}
                      placeholder="Kelime, sure, kök veya anlam ara (harekesiz de çalışır)"
                      className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 outline-none focus:border-primary"
                      aria-label="Kelime veya kaynak ara"
                    />
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(
                      [
                        { id: "all", label: "Tümü" },
                        { id: "kelimatul-kuran", label: "Kelimâtü'l-Kur'ân" },
                        { id: "mufredat", label: "el-Müfredât" },
                        { id: "nihaye", label: "en-Nihâye" },
                      ] as const
                    ).map((option) => (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => {
                          setArchiveFilter(option.id);
                          if (
                            option.id !== "all" &&
                            option.id !== "kelimatul-kuran"
                          ) {
                            setArchiveSurah("all");
                          }
                          setArchiveLetter("all");
                        }}
                        className={cx(
                          "rounded-xl border px-2.5 py-2 text-xs font-bold transition-colors",
                          archiveFilter === option.id
                            ? "border-primary bg-primary text-white"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                        )}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>

                  {(archiveFilter === "all" ||
                    archiveFilter === "kelimatul-kuran") && (
                    <div className="mt-3">
                      <select
                        value={
                          archiveSurah === "all" ? "all" : String(archiveSurah)
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          setArchiveSurah(val === "all" ? "all" : Number(val));
                          setArchiveLetter("all");
                        }}
                        aria-label="Arşivde sure filtrele"
                        className="w-full rounded-xl border border-slate-200 bg-surface px-3 py-2 text-xs font-bold text-ink outline-none focus:border-primary"
                      >
                        <option value="all">Tüm Sureler (114 Sure)</option>
                        {KELIMATUL_KURAN_SURAHS.map((s) => (
                          <option key={s.number} value={s.number}>
                            {s.number}. {s.nameTr} — {s.nameAr} ({s.count})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {archiveAvailableLetters.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1" dir="rtl">
                      <button
                        type="button"
                        onClick={() => setArchiveLetter("all")}
                        className={cx(
                          "rounded-md px-2 py-0.5 text-xs font-bold",
                          archiveLetter === "all"
                            ? "bg-primary text-white"
                            : "bg-surface text-ink",
                        )}
                      >
                        الكل
                      </button>
                      {archiveAvailableLetters.map((letter) => (
                        <button
                          key={letter}
                          type="button"
                          onClick={() => setArchiveLetter(letter)}
                          className={cx(
                            "font-arabic rounded-md px-2 py-0.5 text-sm font-bold",
                            archiveLetter === letter
                              ? "bg-primary text-white"
                              : "bg-surface text-ink",
                          )}
                        >
                          {letter}
                        </button>
                      ))}
                    </div>
                  )}

                  <p className="mt-3 text-[11px] font-semibold text-surface-muted">
                    {filteredArchiveCards.length.toLocaleString("tr-TR")} kart
                    bulundu
                    {filteredArchiveCards.length > visibleArchiveCards.length
                      ? ` · İlk ${visibleArchiveCards.length.toLocaleString("tr-TR")} kart gösteriliyor`
                      : ""}
                  </p>
                </div>

                <div className="divide-y divide-slate-100 px-5">
                  {filteredArchiveCards.length === 0 ? (
                    <div className="py-10 text-center text-sm text-surface-muted">
                      Eşleşen kart bulunamadı.
                    </div>
                  ) : (
                    visibleArchiveCards.map((card) => (
                      <div key={card.id} className="space-y-2 py-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <SourceBadge kind={card.sourceKind} />
                            <span className="rounded-full bg-primary-light/70 px-2 py-0.5 text-[10px] font-bold text-primary">
                              {card.sourceTitle}
                            </span>
                            {card.surahNameAr && (
                              <span
                                dir="rtl"
                                className="font-arabic rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-900"
                              >
                                {card.surahNameAr}
                              </span>
                            )}
                            <ProgressBadge record={progressMap[card.id]} />
                            {card.root && (
                              <span
                                dir="rtl"
                                className="font-arabic rounded-full bg-cream px-2 py-0.5 text-[11px] font-bold text-ink"
                              >
                                {card.root}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSpeak(card.word)}
                            aria-label="Telaffuzu dinle"
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-light text-primary"
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <p
                          dir="rtl"
                          className="font-arabic text-right text-2xl font-bold text-ink"
                        >
                          {card.word}
                        </p>
                        <p
                          dir="rtl"
                          className="font-arabic rounded-xl bg-surface px-3 py-2 text-right text-sm font-semibold leading-relaxed text-ink"
                        >
                          {card.meaningAr}
                        </p>
                        {card.meaningTr.trim() && (
                          <p className="text-sm font-bold text-slate-800">
                            {card.meaningTr}
                          </p>
                        )}
                        {card.exampleAr && (
                          <p
                            dir="rtl"
                            className="font-arabic text-right text-xs text-surface-muted"
                          >
                            «{card.exampleAr}»{" "}
                            {card.reference ? `[${card.reference}]` : ""}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>

                {filteredArchiveCards.length > visibleArchiveCards.length && (
                  <div className="border-t border-slate-100 p-4 text-center">
                    <button
                      type="button"
                      onClick={() =>
                        setArchiveVisibleCount((c) => c + ARCHIVE_PAGE_SIZE)
                      }
                      className="rounded-xl border border-primary/30 bg-primary-light px-4 py-2 text-xs font-bold text-primary transition-colors hover:bg-primary hover:text-white"
                    >
                      Daha fazla göster (
                      {Math.min(
                        ARCHIVE_PAGE_SIZE,
                        filteredArchiveCards.length -
                          visibleArchiveCards.length,
                      )}{" "}
                      kart daha)
                    </button>
                  </div>
                )}
              </ListCard>
            </div>
          )}

          {/* ============================================================
              3. MENÜ SEKMESİ
             ============================================================ */}
          {tab === "menu" && (
            <div className="space-y-4">
              <ListCard>
                <div className="border-b border-slate-100 px-5 py-4">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-surface-muted">
                    Varsayılan Kart Modu
                  </p>
                  <StudyModeToggle
                    mode={prefs.studyMode}
                    onChange={(studyMode) => updatePrefs({ studyMode })}
                  />
                </div>
                <ListRow
                  icon={
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                      <Settings2 className="h-5 w-5" strokeWidth={2.2} />
                    </span>
                  }
                  title="Günlük Hedef"
                  subtitle={`Günde ${prefs.dailyGoal} yeni kelime`}
                  onClick={() => setGoalModalOpen(true)}
                />
                {isTeacher && (
                  <Link
                    href="/panel/garip"
                    className="flex w-full items-center gap-4 border-b border-slate-100 px-5 py-4 text-left transition-colors hover:bg-surface"
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-light text-primary">
                      <Wrench className="h-5 w-5" strokeWidth={2.2} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-bold text-slate-900">
                        Garip Kart Stüdyosu (Öğretmen)
                      </span>
                      <span className="mt-0.5 block text-xs text-slate-500">
                        Metin parçalayıcı, AI şablonu ve JSON kart yükleyici
                      </span>
                    </span>
                  </Link>
                )}
                <ListRow
                  icon={
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                      <RotateCcw className="h-5 w-5" strokeWidth={2.2} />
                    </span>
                  }
                  title="Yerel ilerlemeyi sıfırla"
                  subtitle="Yalnızca bu cihazdaki Garip test kayıtlarını temizler"
                  onClick={() => {
                    setProgressMap({});
                    writeLocalGaribProgress({});
                  }}
                />
              </ListCard>
            </div>
          )}
        </div>

        {/* Alt Özet Kartları */}
        <div className="mt-6 grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-cream-border bg-white px-4 py-3 shadow-sm">
            <BookOpen className="mb-1.5 h-5 w-5 text-primary" aria-hidden="true" />
            <p className="text-xs font-bold text-surface-muted">Kaynak</p>
            <p className="mt-0.5 text-sm font-black text-ink">
              {mergedSources.length} klasik eser
            </p>
          </div>
          <div className="rounded-2xl border border-cream-border bg-white px-4 py-3 shadow-sm">
            <Library className="mb-1.5 h-5 w-5 text-gold" aria-hidden="true" />
            <p className="text-xs font-bold text-surface-muted">Toplam Kart</p>
            <p className="mt-0.5 text-sm font-black text-ink">
              {computedTotalCardCount.toLocaleString("tr-TR")} kelime
            </p>
          </div>
        </div>
      </div>

      {/* Günlük Hedef Düzenleme Modalı */}
      {goalModalOpen && (
        <div
          onClick={() => setGoalModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2A4A]/55 px-4 backdrop-blur-[2px]"
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border-2 border-cream-border bg-white p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-black text-ink">
                Günlük Garip Kelime Hedefi
              </h2>
              <button
                type="button"
                onClick={() => setGoalModalOpen(false)}
                aria-label="Kapat"
                className="rounded-lg p-1 text-surface-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {DAILY_GOAL_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    updatePrefs({ dailyGoal: preset });
                    setGoalModalOpen(false);
                  }}
                  className={cx(
                    "rounded-xl border py-2.5 text-sm font-black transition-colors",
                    prefs.dailyGoal === preset
                      ? "border-primary bg-primary text-white"
                      : "border-cream-border bg-surface text-ink hover:border-primary",
                  )}
                >
                  {preset} kelime
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
