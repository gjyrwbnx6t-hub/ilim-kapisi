"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type TouchEvent,
} from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Languages,
  List,
  Loader2,
  Palette,
  Pause,
  PenLine,
  Play,
  RotateCcw,
  ScrollText,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import type { MadrasaLevel } from "@/data/madrasas";
import type {
  BookAnnotationRecord,
  BookChapter,
  BookDocument,
  BookReadingProgressRecord,
  BookWordLookupResult,
  HighlightColor,
} from "@/lib/book-types";
import {
  countChapterArabicWords,
  isChapterEligibleForCompletionXp,
} from "@/lib/book-estimation";
import {
  buildPersonalWordKey,
  splitArabicForTts,
  stripArabicTashkeel,
  tokenizeArabicParagraph,
  type ArabicTextToken,
} from "@/lib/book-arabic";
import {
  DEFAULT_READER_PREFERENCES,
  readLocalBookAnnotations,
  readLocalBookProgress,
  readReaderPreferences,
  writeLocalBookAnnotations,
  writeLocalBookProgress,
  writeReaderPreferences,
  type ReaderFontId,
  type ReaderPreferences,
  type ReaderThemeId,
} from "@/lib/book-reader-storage";
import BookCompletionPanel from "@/components/reader/BookCompletionPanel";
import WordPopoverModal, {
  type WordBubbleAnchor,
} from "@/components/reader/WordPopoverModal";
import {
  dispatchGamificationReward,
  type GamificationRewardDelta,
} from "@/lib/gamification-types";

interface BookReaderClientProps {
  madrasa: MadrasaLevel;
  book: BookDocument;
  dictionary: Record<string, BookWordLookupResult>;
  isAuthed: boolean;
  initialChapterIndex: number;
  initialProgress: BookReadingProgressRecord | null;
  initialAnnotations: BookAnnotationRecord[];
  initialPersonalWordKeys: string[];
}

const THEME_STYLES: Record<
  ReaderThemeId,
  {
    label: string;
    pageBg: string;
    paperBg: string;
    text: string;
    muted: string;
    border: string;
    barBg: string;
    isDark: boolean;
    swatch: string;
  }
> = {
  parchment: {
    label: "Parşömen",
    pageBg: "bg-[#F5EFE0]",
    paperBg: "bg-[#FAF5E8]",
    text: "text-[#16283E]",
    muted: "text-[#5C6B7A]",
    border: "border-[#E2D4B7]",
    barBg: "bg-[#FAF5E8]/95",
    isDark: false,
    swatch: "#FAF5E8",
  },
  white: {
    label: "Beyaz",
    pageBg: "bg-[#F4F6F9]",
    paperBg: "bg-[#FFFFFF]",
    text: "text-[#111827]",
    muted: "text-[#5B6675]",
    border: "border-[#E2E7EE]",
    barBg: "bg-[#FFFFFF]/95",
    isDark: false,
    swatch: "#FFFFFF",
  },
  sepia: {
    label: "Sepya",
    pageBg: "bg-[#E8D8BC]",
    paperBg: "bg-[#F2E5CE]",
    text: "text-[#3B2614]",
    muted: "text-[#7A5B3E]",
    border: "border-[#D5BF9B]",
    barBg: "bg-[#F2E5CE]/95",
    isDark: false,
    swatch: "#F2E5CE",
  },
  navy: {
    label: "Gece",
    pageBg: "bg-[#081322]",
    paperBg: "bg-[#0D1D33]",
    text: "text-[#F2ECE1]",
    muted: "text-[#9EB0C5]",
    border: "border-[#213B5E]",
    barBg: "bg-[#0B192C]/95",
    isDark: true,
    swatch: "#0D1D33",
  },
};

const ARABIC_FONTS: Record<ReaderFontId, { label: string; family: string }> = {
  amiri: {
    label: "Amiri (Klasik)",
    family: '"Amiri", "Traditional Arabic", serif',
  },
  naskh: {
    label: "Noto Naskh",
    family: '"Noto Naskh Arabic", "Amiri", serif',
  },
  scheherazade: {
    label: "Şehrazad (Hat)",
    family: '"Scheherazade New", "Amiri", serif',
  },
  traditional: {
    label: "Traditional",
    family: '"Traditional Arabic", "Amiri", serif',
  },
};

const LEGACY_HIGHLIGHT_HEX: Record<string, string> = {
  gold: "#FFD84D",
  mint: "#52E09B",
  sky: "#52BFFF",
  rose: "#FF7597",
};

const DEFAULT_HIGHLIGHT_PALETTE: [string, string, string] = [
  "#FFD84D", // Canlı Sarı
  "#52E09B", // Canlı Yeşil
  "#52BFFF", // Canlı Mavi
];

const PRESET_HIGHLIGHT_SWATCHES: ReadonlyArray<{ hex: string; label: string }> = [
  { hex: "#FFD84D", label: "Canlı Sarı" },
  { hex: "#FFA94D", label: "Parlak Turuncu" },
  { hex: "#FF7597", label: "Canlı Pembe" },
  { hex: "#F472B6", label: "Fuşya" },
  { hex: "#C084FC", label: "Canlı Mor" },
  { hex: "#818CF8", label: "Lavanta" },
  { hex: "#52BFFF", label: "Gökyüzü Mavi" },
  { hex: "#2DD4BF", label: "Turkuaz" },
  { hex: "#52E09B", label: "Canlı Yeşil" },
  { hex: "#A3E635", label: "Limon Yeşili" },
  { hex: "#FB7185", label: "Mercan" },
  { hex: "#FBBF24", label: "Altın" },
];

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

function resolveHighlightHex(color?: string | null): string {
  if (!color) return DEFAULT_HIGHLIGHT_PALETTE[0];
  const trimmed = color.trim();
  if (HEX_COLOR_REGEX.test(trimmed)) return trimmed.toUpperCase();
  return LEGACY_HIGHLIGHT_HEX[trimmed] ?? DEFAULT_HIGHLIGHT_PALETTE[0];
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = resolveHighlightHex(hex).slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function hexToHighlightRgba(hex: string, isDark: boolean): string {
  const { r, g, b } = hexToRgb(hex);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (isDark) {
    const alpha = lum > 0.72 ? 0.36 : 0.44;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  const alpha = lum > 0.78 ? 0.76 : lum > 0.6 ? 0.6 : 0.46;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function hexToPillTintRgba(hex: string, isDark: boolean): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${isDark ? 0.28 : 0.34})`;
}

const TTS_SPEEDS: readonly (0.75 | 1 | 1.25 | 1.5)[] = [0.75, 1, 1.25, 1.5];

const LAST_HIGHLIGHT_COLOR_KEY = "ilim-kapisi-last-highlight-color";
const HIGHLIGHT_PALETTE_KEY = "ilim-kapisi-highlight-palette";
const RANGE_NOTE_REGEX = /^range:(\d+)-(\d+)$/;

export default function BookReaderClient({
  madrasa,
  book,
  dictionary,
  isAuthed,
  initialChapterIndex,
  initialProgress,
  initialAnnotations,
  initialPersonalWordKeys,
}: BookReaderClientProps) {
  // Okuma tercihleri + hareke varsayılanı (Seviye 1-2 açık, 3-7 kapalı)
  const [prefs, setPrefs] = useState<ReaderPreferences>(
    DEFAULT_READER_PREFERENCES,
  );
  const [showTashkeel, setShowTashkeel] = useState<boolean>(
    madrasa.level <= 2,
  );

  // Odak modu (üst/alt araç çubuğu görünürlüğü)
  const [barsVisible, setBarsVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<"toc" | "bookmarks" | "notes" | null>(
    null,
  );

  // Aktif bölüm & tamamlama durumu
  const safeInitialChapter = Math.max(
    0,
    Math.min(
      book.chapters.length - 1,
      initialChapterIndex >= 0
        ? initialChapterIndex
        : (initialProgress?.lastChapterIndex ?? 0),
    ),
  );
  const [chapterIndex, setChapterIndex] = useState(safeInitialChapter);
  const [showCompletion, setShowCompletion] = useState(false);
  const [completedChapterIds, setCompletedChapterIds] = useState<string[]>(
    initialProgress?.completedChapterIds ?? [],
  );
  const [bestQuizScore, setBestQuizScore] = useState<number | null>(
    initialProgress?.bestQuizScore ?? null,
  );
  const [bookCompletedAt, setBookCompletedAt] = useState<string | null>(
    initialProgress?.completedAt ?? null,
  );
  const totalSecondsRef = useRef<number>(
    initialProgress?.totalReadingSeconds ?? 0,
  );
  const unsyncedSecondsRef = useRef<number>(0);
  const chapterSecondsRef = useRef<number>(0);
  const chapterReachedBottomRef = useRef<boolean>(false);

  // Paragraf / başlık çevirileri & not editörü
  const [openTranslations, setOpenTranslations] = useState<
    Record<string, boolean>
  >({});
  const [autoTranslations, setAutoTranslations] = useState<
    Record<string, string>
  >({});
  const [translatingIds, setTranslatingIds] = useState<Record<string, boolean>>(
    {},
  );
  const [translationErrors, setTranslationErrors] = useState<
    Record<string, string>
  >({});
  const [editingNoteParagraphId, setEditingNoteParagraphId] = useState<
    string | null
  >(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [highlightPalette, setHighlightPalette] = useState<
    [string, string, string]
  >(DEFAULT_HIGHLIGHT_PALETTE);
  const [activeHighlightColor, setActiveHighlightColor] = useState<string>(
    DEFAULT_HIGHLIGHT_PALETTE[0],
  );
  const [autoHighlightMode, setAutoHighlightMode] = useState(false);
  const [highlightMenuOpen, setHighlightMenuOpen] = useState(false);
  const [paletteEditorOpen, setPaletteEditorOpen] = useState(false);
  const [editingSlotIndex, setEditingSlotIndex] = useState<0 | 1 | 2>(0);
  const highlightMenuRef = useRef<HTMLDivElement | null>(null);

  // Yer imleri, vurgulamalar, notlar ve "Bana Özel" kelimeler
  const [annotations, setAnnotations] =
    useState<BookAnnotationRecord[]>(initialAnnotations);
  const [personalWordKeys, setPersonalWordKeys] = useState<Set<string>>(
    () => new Set(initialPersonalWordKeys),
  );

  // Tıklanan kelime baloncuğu
  const [selectedWord, setSelectedWord] = useState<{
    arabic: string;
    normalized: string;
    chapterId: string;
    paragraphId: string;
    anchor: WordBubbleAnchor;
  } | null>(null);

  // Metin seçimi 3 renkli vurgulama çubuğu
  const [textSelection, setTextSelection] = useState<{
    chapterId: string;
    paragraphId: string;
    startTokenIdx: number;
    endTokenIdx: number;
    selectedText: string;
    x: number;
    top: number;
    bottom: number;
  } | null>(null);

  // TTS Sesli Okuma durumu
  const [speakingParagraphId, setSpeakingParagraphId] = useState<string | null>(
    null,
  );
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ttsRunIdRef = useRef<number>(0);

  // Dokunmatik sayfa çevirme (RTL)
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  // İstemcide yerel tercihleri ve misafir/yerel verilerini yükle
  useEffect(() => {
    const loadedPrefs = readReaderPreferences();
    setPrefs(loadedPrefs);

    try {
      const savedPaletteRaw = window.localStorage.getItem(HIGHLIGHT_PALETTE_KEY);
      if (savedPaletteRaw) {
        const parsed = JSON.parse(savedPaletteRaw) as unknown;
        if (
          Array.isArray(parsed) &&
          parsed.length === 3 &&
          parsed.every((item) => typeof item === "string" && HEX_COLOR_REGEX.test(item))
        ) {
          setHighlightPalette([
            parsed[0].toUpperCase(),
            parsed[1].toUpperCase(),
            parsed[2].toUpperCase(),
          ]);
        }
      }
      const savedColor = window.localStorage.getItem(LAST_HIGHLIGHT_COLOR_KEY);
      if (savedColor) {
        setActiveHighlightColor(resolveHighlightHex(savedColor));
      }
    } catch {
      // yoksay
    }

    if (!isAuthed) {
      const localProg = readLocalBookProgress(madrasa.slug, book.slug);
      if (localProg) {
        if (initialChapterIndex < 0) {
          setChapterIndex(
            Math.max(
              0,
              Math.min(book.chapters.length - 1, localProg.lastChapterIndex),
            ),
          );
        }
        setCompletedChapterIds(localProg.completedChapterIds);
        setBestQuizScore(localProg.bestQuizScore);
        setBookCompletedAt(localProg.completedAt);
        totalSecondsRef.current = localProg.totalReadingSeconds;
      }
      const localAnn = readLocalBookAnnotations(madrasa.slug, book.slug);
      if (localAnn.length > 0) setAnnotations(localAnn);
    }
  }, [book.chapters.length, book.slug, initialChapterIndex, isAuthed, madrasa.slug]);

  const updatePrefs = useCallback((patch: Partial<ReaderPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      writeReaderPreferences(next);
      return next;
    });
  }, []);

  // İlerlemeyi kaydet (okuma sırasında XP sessizce işlenir; bildirim yalnızca kitap/test sonunda çıkar)
  const persistProgress = useCallback(
    async (opts: {
      nextChapterIndex: number;
      nextCompletedIds: string[];
      justCompletedChapterId?: string;
      chapterReadSeconds?: number;
      chapterWordCount?: number;
      markBookCompleted?: boolean;
      quizScore?: number | null;
      deltaSeconds?: number;
      showRewardToast?: boolean;
    }) => {
      const uniqueCompleted = [...new Set(opts.nextCompletedIds)];
      const ratio =
        book.chapters.length > 0
          ? Math.round((uniqueCompleted.length / book.chapters.length) * 100)
          : 0;
      const reachedPercent = Math.max(
        ratio,
        book.chapters.length > 0
          ? Math.round(((opts.nextChapterIndex + 1) / book.chapters.length) * 85)
          : 0,
      );
      const isFinished =
        Boolean(opts.markBookCompleted) ||
        Boolean(bookCompletedAt) ||
        uniqueCompleted.length >= book.chapters.length;
      const progressPercent = isFinished ? 100 : Math.min(99, reachedPercent);
      const nextCompletedAt = isFinished
        ? bookCompletedAt ?? new Date().toISOString()
        : null;
      const nextBestQuiz =
        typeof opts.quizScore === "number"
          ? Math.max(bestQuizScore ?? 0, opts.quizScore)
          : bestQuizScore;

      const deltaSec = Math.max(0, Math.round(opts.deltaSeconds ?? 0));
      totalSecondsRef.current += deltaSec;

      const record: BookReadingProgressRecord = {
        madrasaSlug: madrasa.slug,
        bookSlug: book.slug,
        lastChapterIndex: opts.nextChapterIndex,
        lastPageIndex: 0,
        completedChapterIds: uniqueCompleted,
        progressPercent,
        totalReadingSeconds: totalSecondsRef.current,
        completedAt: nextCompletedAt,
        bestQuizScore: nextBestQuiz,
      };

      writeLocalBookProgress(record);
      if (nextCompletedAt && !bookCompletedAt) {
        setBookCompletedAt(nextCompletedAt);
      }
      if (typeof nextBestQuiz === "number" && nextBestQuiz !== bestQuizScore) {
        setBestQuizScore(nextBestQuiz);
      }

      if (!isAuthed) return;

      try {
        const res = await fetch("/api/books/progress", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            madrasaSlug: madrasa.slug,
            bookSlug: book.slug,
            lastChapterIndex: opts.nextChapterIndex,
            completedChapterIds: uniqueCompleted,
            progressPercent,
            deltaSeconds: deltaSec,
            chapterReadSeconds: opts.chapterReadSeconds ?? 0,
            chapterWordCount: opts.chapterWordCount ?? 0,
            completedBook: isFinished,
            justCompletedChapterId: opts.justCompletedChapterId,
            quizScore: opts.quizScore ?? undefined,
            localDate: new Date().toLocaleDateString("en-CA"),
          }),
        });
        if (res.ok) {
          const payload = (await res.json()) as {
            gamification?: GamificationRewardDelta;
          };
          if (payload.gamification && opts.showRewardToast) {
            dispatchGamificationReward(payload.gamification);
          }
        }
      } catch {
        // Ağ kesintisinde yerel kayıt korunur
      }
    },
    [
      bestQuizScore,
      book.chapters.length,
      book.slug,
      bookCompletedAt,
      isAuthed,
      madrasa.slug,
    ],
  );

  // Bölüm değiştiğinde bölüm okuma sayacını sıfırla ve sayfa sonuna ulaşma durumunu izle
  useEffect(() => {
    chapterSecondsRef.current = 0;
    const checkBottom = () => {
      if (typeof window === "undefined") return;
      const docHeight = document.documentElement.scrollHeight;
      if (
        docHeight <= window.innerHeight + 120 ||
        window.scrollY + window.innerHeight >= docHeight - 240
      ) {
        chapterReachedBottomRef.current = true;
      }
    };
    chapterReachedBottomRef.current = false;
    const initTimer = window.setTimeout(checkBottom, 150);
    window.addEventListener("scroll", checkBottom, { passive: true });
    window.addEventListener("resize", checkBottom, { passive: true });
    return () => {
      window.clearTimeout(initTimer);
      window.removeEventListener("scroll", checkBottom);
      window.removeEventListener("resize", checkBottom);
    };
  }, [chapterIndex, prefs.mode]);

  // Aktif okuma süresini 1 saniyelik aralıkla takip et ve her 30 saniyede senkronla
  useEffect(() => {
    const tick = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      unsyncedSecondsRef.current += 1;
      if (!showCompletion) {
        chapterSecondsRef.current += 1;
      }
      if (unsyncedSecondsRef.current >= 30) {
        const delta = unsyncedSecondsRef.current;
        unsyncedSecondsRef.current = 0;
        void persistProgress({
          nextChapterIndex: chapterIndex,
          nextCompletedIds: completedChapterIds,
          deltaSeconds: delta,
        });
      }
    }, 1000);

    return () => {
      window.clearInterval(tick);
      const remaining = unsyncedSecondsRef.current;
      if (remaining >= 5) {
        unsyncedSecondsRef.current = 0;
        void persistProgress({
          nextChapterIndex: chapterIndex,
          nextCompletedIds: completedChapterIds,
          deltaSeconds: remaining,
        });
      }
    };
  }, [chapterIndex, completedChapterIds, persistProgress, showCompletion]);

  // TTS Durdurma
  const stopSpeaking = useCallback(() => {
    ttsRunIdRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = "";
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingParagraphId(null);
  }, []);

  useEffect(() => stopSpeaking, [stopSpeaking]);

  // Tek bir Arapça metni/kelimeyi seslendir
  const playChunksSequentially = useCallback(
    async (chunks: string[], runId: number) => {
      for (const chunk of chunks) {
        if (ttsRunIdRef.current !== runId) return;
        const playedViaApi = await new Promise<boolean>((resolve) => {
          const url = `/api/rearapca/tts?text=${encodeURIComponent(chunk)}&lang=ar-SA`;
          const audio = new Audio(url);
          audio.playbackRate = prefs.ttsSpeed;
          audioRef.current = audio;
          audio.onended = () => resolve(true);
          audio.onerror = () => resolve(false);
          audio.play().catch(() => resolve(false));
        });

        if (ttsRunIdRef.current !== runId) return;

        if (!playedViaApi && typeof window !== "undefined" && "speechSynthesis" in window) {
          await new Promise<void>((resolve) => {
            const utter = new SpeechSynthesisUtterance(chunk);
            utter.lang = "ar-SA";
            utter.rate = prefs.ttsSpeed;
            utter.onend = () => resolve();
            utter.onerror = () => resolve();
            window.speechSynthesis.speak(utter);
          });
        }
      }
    },
    [prefs.ttsSpeed],
  );

  const speakSingleWord = useCallback(
    (text: string) => {
      stopSpeaking();
      const runId = ttsRunIdRef.current;
      void playChunksSequentially([text.slice(0, 180)], runId);
    },
    [playChunksSequentially, stopSpeaking],
  );

  const toggleSpeakActiveChapter = useCallback(() => {
    if (speakingParagraphId) {
      stopSpeaking();
      return;
    }
    const chapter = book.chapters[chapterIndex];
    if (!chapter) return;
    stopSpeaking();
    const runId = ttsRunIdRef.current;

    void (async () => {
      for (const para of chapter.paragraphs) {
        if (ttsRunIdRef.current !== runId) return;
        setSpeakingParagraphId(para.id);
        await playChunksSequentially(splitArabicForTts(para.arabic), runId);
      }
      if (ttsRunIdRef.current === runId) {
        setSpeakingParagraphId(null);
      }
    })();
  }, [
    book.chapters,
    chapterIndex,
    playChunksSequentially,
    speakingParagraphId,
    stopSpeaking,
  ]);

  // Bölüm geçişi + gerçek okuma şartlı (asgari süre + kelime eşiği) sessiz tamamlama
  const goToChapter = useCallback(
    (nextIdx: number, markCurrentComplete = false) => {
      stopSpeaking();
      setShowCompletion(false);
      const currentChapter = book.chapters[chapterIndex];
      const spentOnChapter = chapterSecondsRef.current;
      const reachedBottom = chapterReachedBottomRef.current;
      const wordCount = currentChapter
        ? countChapterArabicWords(currentChapter)
        : 0;
      const eligibleForCompletion =
        markCurrentComplete &&
        Boolean(currentChapter) &&
        isChapterEligibleForCompletionXp({
          wordCount,
          chapterReadSeconds: spentOnChapter,
          reachedBottom,
        });

      let nextCompleted = completedChapterIds;
      let justCompletedId: string | undefined;

      if (
        eligibleForCompletion &&
        currentChapter &&
        !completedChapterIds.includes(currentChapter.id)
      ) {
        nextCompleted = [...completedChapterIds, currentChapter.id];
        setCompletedChapterIds(nextCompleted);
        justCompletedId = currentChapter.id;
      }

      const clamped = Math.max(0, Math.min(book.chapters.length - 1, nextIdx));
      setChapterIndex(clamped);

      const delta = unsyncedSecondsRef.current;
      unsyncedSecondsRef.current = 0;
      void persistProgress({
        nextChapterIndex: clamped,
        nextCompletedIds: nextCompleted,
        justCompletedChapterId: justCompletedId,
        chapterReadSeconds: spentOnChapter,
        chapterWordCount: wordCount,
        deltaSeconds: delta,
        showRewardToast: false,
      });

      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [
      book.chapters,
      chapterIndex,
      completedChapterIds,
      persistProgress,
      stopSpeaking,
    ],
  );

  const openCompletionHub = useCallback(() => {
    stopSpeaking();
    setShowCompletion(true);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [stopSpeaking]);

  const handleFinishBook = useCallback(() => {
    stopSpeaking();
    const currentChapter = book.chapters[chapterIndex];
    const spentOnChapter = chapterSecondsRef.current;
    const reachedBottom = chapterReachedBottomRef.current;
    const wordCount = currentChapter
      ? countChapterArabicWords(currentChapter)
      : 0;
    const eligibleCurrent =
      Boolean(currentChapter) &&
      isChapterEligibleForCompletionXp({
        wordCount,
        chapterReadSeconds: spentOnChapter,
        reachedBottom,
      });

    const nextCompleted =
      eligibleCurrent &&
      currentChapter &&
      !completedChapterIds.includes(currentChapter.id)
        ? [...completedChapterIds, currentChapter.id]
        : completedChapterIds;

    const justCompletedId =
      eligibleCurrent &&
      currentChapter &&
      !completedChapterIds.includes(currentChapter.id)
        ? currentChapter.id
        : undefined;

    const delta = unsyncedSecondsRef.current;
    unsyncedSecondsRef.current = 0;
    const totalWithDelta = totalSecondsRef.current + delta;
    const canMarkBookDone = totalWithDelta >= 30;

    setCompletedChapterIds(nextCompleted);
    setShowCompletion(true);

    void persistProgress({
      nextChapterIndex: book.chapters.length - 1,
      nextCompletedIds: nextCompleted,
      justCompletedChapterId: justCompletedId,
      chapterReadSeconds: spentOnChapter,
      chapterWordCount: wordCount,
      markBookCompleted: canMarkBookDone,
      deltaSeconds: delta,
      showRewardToast: canMarkBookDone,
    });

    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [
    book.chapters,
    chapterIndex,
    completedChapterIds,
    persistProgress,
    stopSpeaking,
  ]);

  // Klavye kısayolları (RTL sayfalı modda Sol ok = İleri, Sağ ok = Geri)
  useEffect(() => {
    if (prefs.mode !== "paged" || showCompletion || selectedWord || editingNoteParagraphId) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        if (chapterIndex < book.chapters.length - 1) {
          goToChapter(chapterIndex + 1, true);
        } else {
          handleFinishBook();
        }
      } else if (event.key === "ArrowRight" && chapterIndex > 0) {
        goToChapter(chapterIndex - 1, false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    book.chapters.length,
    chapterIndex,
    editingNoteParagraphId,
    goToChapter,
    handleFinishBook,
    prefs.mode,
    selectedWord,
    showCompletion,
  ]);

  // Dokunmatik sayfa çevirme (RTL: sağa kaydır -> sonraki bölüm, sola kaydır -> önceki)
  const handleTouchStart = (event: TouchEvent) => {
    if (prefs.mode !== "paged") return;
    const t = event.touches[0];
    if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (event: TouchEvent) => {
    if (prefs.mode !== "paged" || !touchStartRef.current) return;
    const t = event.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    if (dx > 0) {
      // RTL kitapta sağa kaydırmak bir sonraki sayfaya ilerletir
      if (chapterIndex < book.chapters.length - 1) {
        goToChapter(chapterIndex + 1, true);
      } else {
        handleFinishBook();
      }
    } else if (dx < 0 && chapterIndex > 0) {
      goToChapter(chapterIndex - 1, false);
    }
  };

  // Yer imi / Vurgulama / Not ekleme & silme
  const addAnnotation = useCallback(
    async (input: {
      chapterId: string;
      paragraphId: string;
      kind: "bookmark" | "highlight" | "note";
      color?: HighlightColor;
      selectedText?: string;
      noteText?: string;
    }) => {
      const tempId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const optimistic: BookAnnotationRecord = {
        id: tempId,
        madrasaSlug: madrasa.slug,
        bookSlug: book.slug,
        chapterId: input.chapterId,
        paragraphId: input.paragraphId,
        kind: input.kind,
        color: input.color ?? null,
        selectedText: input.selectedText ?? null,
        noteText: input.noteText ?? null,
        createdAt: new Date().toISOString(),
      };

      setAnnotations((prev) => {
        const next = [optimistic, ...prev];
        writeLocalBookAnnotations(madrasa.slug, book.slug, next);
        return next;
      });

      if (!isAuthed) return;

      try {
        const res = await fetch("/api/books/annotations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            madrasaSlug: madrasa.slug,
            bookSlug: book.slug,
            ...input,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { annotation?: BookAnnotationRecord };
          if (data.annotation) {
            setAnnotations((prev) => {
              const next = prev.map((item) =>
                item.id === tempId ? data.annotation! : item,
              );
              writeLocalBookAnnotations(madrasa.slug, book.slug, next);
              return next;
            });
          }
        }
      } catch {
        // yerel kayıt korunur
      }
    },
    [book.slug, isAuthed, madrasa.slug],
  );

  const deleteAnnotation = useCallback(
    async (id: string) => {
      setAnnotations((prev) => {
        const next = prev.filter((item) => item.id !== id);
        writeLocalBookAnnotations(madrasa.slug, book.slug, next);
        return next;
      });

      if (!isAuthed || id.startsWith("local-")) return;

      try {
        await fetch(`/api/books/annotations?id=${encodeURIComponent(id)}`, {
          method: "DELETE",
        });
      } catch {
        // yoksay
      }
    },
    [book.slug, isAuthed, madrasa.slug],
  );

  // Rearapça "Bana Özel" kelime ekleme / çıkarma
  const handleSavePersonalWord = async (payload: {
    arabic: string;
    turkish: string;
    root?: string;
    pos?: string;
  }): Promise<boolean> => {
    try {
      const res = await fetch("/api/books/personal-words", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          sourceBookSlug: book.slug,
          sourceMadrasaSlug: madrasa.slug,
          localDate: new Date().toLocaleDateString("en-CA"),
        }),
      });
      if (!res.ok) return false;
      const data = (await res.json()) as {
        wordKey?: string;
        gamification?: GamificationRewardDelta;
      };
      const key = data.wordKey || buildPersonalWordKey(payload.arabic);
      setPersonalWordKeys((prev) => new Set([...prev, key]));
      if (data.gamification) {
        dispatchGamificationReward(data.gamification);
      }
      return true;
    } catch {
      return false;
    }
  };

  const handleRemovePersonalWord = async (wordKey: string) => {
    setPersonalWordKeys((prev) => {
      const next = new Set(prev);
      next.delete(wordKey);
      return next;
    });
    try {
      await fetch(
        `/api/books/personal-words?wordKey=${encodeURIComponent(wordKey)}`,
        { method: "DELETE" },
      );
    } catch {
      // yoksay
    }
  };

  const theme = THEME_STYLES[prefs.theme];
  const arabicFontFamily = ARABIC_FONTS[prefs.font].family;

  const visibleChapters: Array<{ chapter: BookChapter; index: number }> =
    useMemo(() => {
      if (prefs.mode === "scroll") {
        return book.chapters.map((chapter, index) => ({ chapter, index }));
      }
      const ch = book.chapters[chapterIndex];
      return ch ? [{ chapter: ch, index: chapterIndex }] : [];
    }, [book.chapters, chapterIndex, prefs.mode]);

  const progressPercent =
    book.chapters.length > 0
      ? Math.round(
          (Math.max(completedChapterIds.length, chapterIndex + 1) /
            book.chapters.length) *
            100,
        )
      : 0;

  const bookmarks = annotations.filter((a) => a.kind === "bookmark");
  const notesAndHighlights = annotations.filter((a) => a.kind !== "bookmark");

  const selectHighlightColor = useCallback((color: HighlightColor) => {
    const resolved = resolveHighlightHex(color);
    setActiveHighlightColor(resolved);
    try {
      window.localStorage.setItem(LAST_HIGHLIGHT_COLOR_KEY, resolved);
    } catch {
      // yoksay
    }
  }, []);

  const updatePaletteSlot = useCallback(
    (slotIndex: 0 | 1 | 2, rawHex: string) => {
      const hex = resolveHighlightHex(rawHex);
      setHighlightPalette((prev) => {
        const next: [string, string, string] = [...prev] as [
          string,
          string,
          string,
        ];
        next[slotIndex] = hex;
        try {
          window.localStorage.setItem(HIGHLIGHT_PALETTE_KEY, JSON.stringify(next));
        } catch {
          // yoksay
        }
        return next;
      });
      selectHighlightColor(hex);
    },
    [selectHighlightColor],
  );

  const resetHighlightPalette = useCallback(() => {
    setHighlightPalette(DEFAULT_HIGHLIGHT_PALETTE);
    try {
      window.localStorage.removeItem(HIGHLIGHT_PALETTE_KEY);
    } catch {
      // yoksay
    }
    selectHighlightColor(DEFAULT_HIGHLIGHT_PALETTE[0]);
  }, [selectHighlightColor]);

  useEffect(() => {
    if (!highlightMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (
        highlightMenuRef.current &&
        !highlightMenuRef.current.contains(event.target as Node)
      ) {
        setHighlightMenuOpen(false);
        setPaletteEditorOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setHighlightMenuOpen(false);
        setPaletteEditorOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [highlightMenuOpen]);

  // Seçilen aralığı belirli renkle doğrudan vurgula
  const commitRangeHighlight = useCallback(
    (payload: {
      chapterId: string;
      paragraphId: string;
      startTokenIdx: number;
      endTokenIdx: number;
      selectedText: string;
      color: HighlightColor;
    }) => {
      const rangeKey = `range:${payload.startTokenIdx}-${payload.endTokenIdx}`;
      const existingSameRange = annotations.find(
        (a) =>
          a.kind === "highlight" &&
          a.paragraphId === payload.paragraphId &&
          a.noteText === rangeKey,
      );
      if (existingSameRange) {
        void deleteAnnotation(existingSameRange.id);
      }
      void addAnnotation({
        chapterId: payload.chapterId,
        paragraphId: payload.paragraphId,
        kind: "highlight",
        color: payload.color,
        selectedText: payload.selectedText.slice(0, 200),
        noteText: rangeKey,
      });
      selectHighlightColor(payload.color);
      if (typeof window !== "undefined") {
        window.getSelection()?.removeAllRanges();
      }
      setTextSelection(null);
    },
    [addAnnotation, annotations, deleteAnnotation, selectHighlightColor],
  );

  // Metin seçimi algılama (otomatik mod açıksa son renkle direk vurgular, kapalıysa 3 renk çubuğunu açar)
  const detectTextSelection = useCallback(() => {
    if (typeof window === "undefined") return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      setTextSelection(null);
      return;
    }

    const rawText = sel.toString().trim();
    if (!rawText) {
      setTextSelection(null);
      return;
    }

    const range = sel.getRangeAt(0);
    const startEl =
      range.startContainer.nodeType === Node.ELEMENT_NODE
        ? (range.startContainer as HTMLElement)
        : range.startContainer.parentElement;
    const paraEl = startEl?.closest<HTMLElement>("[data-para-id]");
    if (!paraEl) {
      setTextSelection(null);
      return;
    }

    const paragraphId = paraEl.dataset.paraId;
    const chapterId = paraEl.dataset.chapterId;
    if (!paragraphId || !chapterId) {
      setTextSelection(null);
      return;
    }

    const tokenEls = paraEl.querySelectorAll<HTMLElement>("[data-token-idx]");
    const matchedTokens: Array<{ idx: number; hasNonSpace: boolean }> = [];

    tokenEls.forEach((el) => {
      if (!range.intersectsNode(el)) return;
      if (el.contains(range.endContainer) && range.endOffset === 0) return;
      if (
        el.contains(range.startContainer) &&
        range.startOffset === (range.startContainer.textContent?.length ?? 0)
      ) {
        return;
      }
      const idx = Number(el.dataset.tokenIdx);
      if (Number.isFinite(idx)) {
        matchedTokens.push({
          idx,
          hasNonSpace: (el.textContent ?? "").trim().length > 0,
        });
      }
    });

    // Baş ve sondaki boşluk token'larını temizle (daha düzgün kenarlar için)
    matchedTokens.sort((a, b) => a.idx - b.idx);
    while (matchedTokens.length > 0 && !matchedTokens[0].hasNonSpace) {
      matchedTokens.shift();
    }
    while (
      matchedTokens.length > 0 &&
      !matchedTokens[matchedTokens.length - 1].hasNonSpace
    ) {
      matchedTokens.pop();
    }

    if (matchedTokens.length === 0) {
      setTextSelection(null);
      return;
    }

    const startTokenIdx = matchedTokens[0].idx;
    const endTokenIdx = matchedTokens[matchedTokens.length - 1].idx;

    if (autoHighlightMode) {
      setSelectedWord(null);
      commitRangeHighlight({
        chapterId,
        paragraphId,
        startTokenIdx,
        endTokenIdx,
        selectedText: rawText,
        color: activeHighlightColor,
      });
      return;
    }

    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      setTextSelection(null);
      return;
    }

    setSelectedWord(null);
    setTextSelection({
      chapterId,
      paragraphId,
      startTokenIdx,
      endTokenIdx,
      selectedText: rawText,
      x: rect.left + rect.width / 2,
      top: rect.top,
      bottom: rect.bottom,
    });
  }, [activeHighlightColor, autoHighlightMode, commitRangeHighlight]);

  useEffect(() => {
    if (!textSelection) return;
    const onScroll = () => setTextSelection(null);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        window.getSelection()?.removeAllRanges();
        setTextSelection(null);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [textSelection]);

  const applySelectionHighlight = useCallback(
    (color: HighlightColor) => {
      if (!textSelection) return;
      commitRangeHighlight({
        chapterId: textSelection.chapterId,
        paragraphId: textSelection.paragraphId,
        startTokenIdx: textSelection.startTokenIdx,
        endTokenIdx: textSelection.endTokenIdx,
        selectedText: textSelection.selectedText,
        color,
      });
    },
    [commitRangeHighlight, textSelection],
  );

  const removeSelectionHighlight = useCallback(() => {
    if (!textSelection) return;
    const overlapping = annotations.filter((a) => {
      if (a.kind !== "highlight" || a.paragraphId !== textSelection.paragraphId) {
        return false;
      }
      const match = a.noteText?.match(RANGE_NOTE_REGEX);
      if (!match) return false;
      const s = Number(match[1]);
      const e = Number(match[2]);
      return s <= textSelection.endTokenIdx && e >= textSelection.startTokenIdx;
    });
    for (const item of overlapping) {
      void deleteAnnotation(item.id);
    }
    if (typeof window !== "undefined") {
      window.getSelection()?.removeAllRanges();
    }
    setTextSelection(null);
  }, [annotations, deleteAnnotation, textSelection]);

  // Metin arka planına tek dokunuşta odak modu çubuklarını aç/kapat
  const handleCanvasClick = (event: MouseEvent<HTMLDivElement>) => {
    const sel = typeof window !== "undefined" ? window.getSelection() : null;
    if (sel && !sel.isCollapsed && sel.toString().trim().length > 0) {
      return;
    }
    const target = event.target as HTMLElement;
    if (target.closest("button, a, input, textarea, [data-reader-interactive='true']")) {
      return;
    }
    if (selectedWord) {
      setSelectedWord(null);
      return;
    }
    setTextSelection(null);
    setSettingsOpen(false);
    setBarsVisible((prev) => !prev);
  };

  const toggleItemTranslation = useCallback(
    async (opts: {
      id: string;
      arabic: string;
      existingTurkish?: string;
    }) => {
      const currentlyOpen = Boolean(openTranslations[opts.id]);
      if (currentlyOpen) {
        setOpenTranslations((prev) => ({ ...prev, [opts.id]: false }));
        return;
      }

      setOpenTranslations((prev) => ({ ...prev, [opts.id]: true }));
      const preset = opts.existingTurkish?.trim();
      if (preset || autoTranslations[opts.id] || translatingIds[opts.id]) {
        return;
      }

      setTranslatingIds((prev) => ({ ...prev, [opts.id]: true }));
      setTranslationErrors((prev) => {
        if (!prev[opts.id]) return prev;
        const next = { ...prev };
        delete next[opts.id];
        return next;
      });

      try {
        const res = await fetch("/api/books/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: opts.arabic }),
        });
        const data = (await res.json()) as {
          translation?: string;
          error?: string;
        };
        if (res.ok && data.translation) {
          setAutoTranslations((prev) => ({
            ...prev,
            [opts.id]: data.translation!,
          }));
        } else {
          setTranslationErrors((prev) => ({
            ...prev,
            [opts.id]: data.error ?? "Çeviri alınamadı.",
          }));
        }
      } catch {
        setTranslationErrors((prev) => ({
          ...prev,
          [opts.id]: "Çeviri hizmetine bağlanılamadı.",
        }));
      } finally {
        setTranslatingIds((prev) => ({ ...prev, [opts.id]: false }));
      }
    },
    [autoTranslations, openTranslations, translatingIds],
  );

  const selectedLookup = selectedWord
    ? dictionary[selectedWord.normalized] ?? null
    : null;
  const selectedPersonalKey = selectedWord
    ? buildPersonalWordKey(selectedLookup?.arabic || selectedWord.arabic)
    : "";

  return (
    <div
      className={`relative flex min-h-[100dvh] flex-1 flex-col transition-colors duration-300 ${theme.pageBg} ${theme.text}`}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* ============================================================
          1. YÜZEN ÜST ODAK ARAÇ ÇUBUĞU
         ============================================================ */}
      <header
        className={`fixed inset-x-0 top-0 z-30 border-b backdrop-blur-md transition-transform duration-200 ${theme.barBg} ${theme.border} ${
          barsVisible ? "translate-y-0" : "-translate-y-full"
        }`}
      >
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-3 py-2.5 sm:px-5">
          {/* Sol: Kütüphaneye Geri Dön + Kitap Başlığı */}
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href={`/kutuphane/${madrasa.slug}`}
              className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors hover:border-[#1D4E89] ${theme.border}`}
              title="Kütüphaneye dön"
              aria-label="Kütüphaneye dön"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </Link>
            <div className="min-w-0">
              <p className="truncate text-xs font-black sm:text-sm">
                {book.titleTr}
              </p>
              <p className={`truncate text-[11px] font-semibold ${theme.muted}`}>
                {madrasa.shortNameTr} · Bölüm {chapterIndex + 1}/
                {book.chapters.length}
              </p>
            </div>
          </div>

          {/* Sağ: Hızlı Okuma Araçları */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            {/* Hızlı Fosforlu Kalem (Apple Books tarzı: açıkken seçilen yeri son renkle direk vurgular) */}
            <div ref={highlightMenuRef} className="relative">
              <div
                style={
                  autoHighlightMode
                    ? {
                        backgroundColor: hexToPillTintRgba(
                          activeHighlightColor,
                          theme.isDark,
                        ),
                        borderColor: activeHighlightColor,
                      }
                    : undefined
                }
                className={`inline-flex h-9 items-center overflow-hidden rounded-full border shadow-sm transition-colors ${
                  autoHighlightMode ? "" : `${theme.border} ${theme.paperBg}`
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setAutoHighlightMode((prev) => !prev);
                    setHighlightMenuOpen(false);
                    setPaletteEditorOpen(false);
                  }}
                  aria-pressed={autoHighlightMode}
                  title={
                    autoHighlightMode
                      ? "Hızlı vurgulama açık (kapatmak için tıklayın)"
                      : "Hızlı vurgulamayı aç (seçilen yer son renkle direk boyanır)"
                  }
                  className="relative flex h-full items-center justify-center px-2.5 transition-opacity hover:opacity-80"
                >
                  <PenLine className="h-4 w-4" aria-hidden="true" />
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: activeHighlightColor }}
                    className="absolute bottom-1 h-[3px] w-4 rounded-full"
                  />
                </button>
                <span
                  aria-hidden="true"
                  className="h-4 w-px bg-current opacity-15"
                />
                <button
                  type="button"
                  onClick={() => {
                    setHighlightMenuOpen((prev) => {
                      if (prev) setPaletteEditorOpen(false);
                      return !prev;
                    });
                  }}
                  aria-expanded={highlightMenuOpen}
                  aria-label="Vurgulama rengini seç"
                  title="Vurgulama rengini seç ve paleti özelleştir"
                  className="flex h-full items-center justify-center px-2 transition-opacity hover:opacity-80"
                >
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${
                      highlightMenuOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </div>

              {highlightMenuOpen && (
                <div
                  role="menu"
                  aria-label="Hızlı vurgulama renkleri"
                  data-reader-interactive="true"
                  className={`absolute end-0 top-11 z-50 rounded-2xl border p-2.5 shadow-xl ${
                    paletteEditorOpen ? "w-[244px]" : "w-max"
                  } ${
                    theme.isDark
                      ? "border-[#2A4D78] bg-[#112540] text-[#F5EFE4]"
                      : "border-[#DFCEAE] bg-[#FFFDF9] text-[#0F2A4A]"
                  }`}
                >
                  {/* 3 Hızlı Renk + Palet Özelleştirme Butonu */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {highlightPalette.map((hex, slotIdx) => {
                        const isSelected =
                          resolveHighlightHex(activeHighlightColor) === hex;
                        const isEditing =
                          paletteEditorOpen && editingSlotIndex === slotIdx;
                        return (
                          <button
                            key={slotIdx}
                            type="button"
                            role="menuitemradio"
                            aria-checked={isSelected}
                            title={`Renk ${slotIdx + 1} (${hex})`}
                            aria-label={`Renk ${slotIdx + 1} seç`}
                            style={{ backgroundColor: hex }}
                            onClick={() => {
                              if (paletteEditorOpen) {
                                setEditingSlotIndex(slotIdx as 0 | 1 | 2);
                                selectHighlightColor(hex);
                              } else {
                                selectHighlightColor(hex);
                                setAutoHighlightMode(true);
                                setHighlightMenuOpen(false);
                              }
                            }}
                            className={`flex h-7 w-7 items-center justify-center rounded-full border border-black/20 shadow-sm transition-transform hover:scale-110 ${
                              isEditing
                                ? "scale-110 ring-2 ring-[#1D4E89] ring-offset-2"
                                : isSelected
                                  ? "ring-2 ring-[#0F2A4A] ring-offset-1"
                                  : ""
                            }`}
                          >
                            {isSelected && (
                              <Check
                                className="h-3.5 w-3.5 text-[#0F2A4A]"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <span
                      aria-hidden="true"
                      className="h-5 w-px bg-current opacity-15"
                    />

                    <button
                      type="button"
                      onClick={() => {
                        const activeIdx = highlightPalette.findIndex(
                          (h) => h === resolveHighlightHex(activeHighlightColor),
                        );
                        setEditingSlotIndex(
                          (activeIdx >= 0 ? activeIdx : 0) as 0 | 1 | 2,
                        );
                        setPaletteEditorOpen((prev) => !prev);
                      }}
                      aria-pressed={paletteEditorOpen}
                      aria-label="Renk paletini özelleştir"
                      title="Renk paletini özelleştir"
                      className={`flex h-7 w-7 items-center justify-center rounded-full border transition-colors ${
                        paletteEditorOpen
                          ? "border-[#1D4E89] bg-[#1D4E89] text-white"
                          : `${theme.border} opacity-75 hover:opacity-100`
                      }`}
                    >
                      <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Kişisel Renk Paleti Düzenleyici */}
                  {paletteEditorOpen && (
                    <div className="mt-3 border-t border-current/10 pt-2.5">
                      <p className="mb-2 text-[11px] font-extrabold opacity-75">
                        {editingSlotIndex + 1}. rengi değiştir:
                      </p>

                      <div className="grid grid-cols-6 gap-1.5">
                        {PRESET_HIGHLIGHT_SWATCHES.map((preset) => {
                          const isCurrent =
                            highlightPalette[editingSlotIndex] === preset.hex;
                          return (
                            <button
                              key={preset.hex}
                              type="button"
                              title={preset.label}
                              aria-label={`${preset.label} seç`}
                              style={{ backgroundColor: preset.hex }}
                              onClick={() =>
                                updatePaletteSlot(editingSlotIndex, preset.hex)
                              }
                              className={`flex h-7 w-7 items-center justify-center rounded-full border border-black/20 transition-transform hover:scale-110 ${
                                isCurrent
                                  ? "ring-2 ring-[#0F2A4A] ring-offset-1"
                                  : ""
                              }`}
                            >
                              {isCurrent && (
                                <Check
                                  className="h-3 w-3 text-[#0F2A4A]"
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-current/10 pt-2">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-current/15 px-2.5 py-1 text-[11px] font-bold transition-colors hover:border-[#1D4E89]">
                          <input
                            type="color"
                            value={highlightPalette[editingSlotIndex]}
                            onChange={(e) =>
                              updatePaletteSlot(
                                editingSlotIndex,
                                e.target.value,
                              )
                            }
                            aria-label="Özel renk seç"
                            className="h-4 w-4 cursor-pointer rounded border-0 bg-transparent p-0"
                          />
                          <span>Özel Renk</span>
                        </label>

                        <button
                          type="button"
                          onClick={resetHighlightPalette}
                          title="Varsayılan renklere dön"
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold opacity-70 transition-opacity hover:opacity-100"
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
                          Sıfırla
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Hareke Aç / Kapa */}
            <button
              type="button"
              onClick={() => setShowTashkeel((prev) => !prev)}
              aria-pressed={showTashkeel}
              title="Harekeleri aç/kapat"
              className={`rounded-xl border px-2.5 py-1.5 text-xs font-black transition-colors ${
                showTashkeel
                  ? "border-[#1D4E89] bg-[#1D4E89] text-white"
                  : `${theme.border} ${theme.muted} hover:border-[#1D4E89]`
              }`}
            >
              <span className="font-arabic text-sm leading-none">تشكيل</span>
            </button>

            {/* Bölümü Sesli Dinle */}
            <button
              type="button"
              onClick={toggleSpeakActiveChapter}
              title={speakingParagraphId ? "Seslendirmeyi durdur" : "Bölümü sesli dinle"}
              className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
                speakingParagraphId
                  ? "border-[#E5A93C] bg-[#E5A93C] text-[#0F2A4A]"
                  : `${theme.border} ${theme.muted} hover:border-[#1D4E89]`
              }`}
            >
              {speakingParagraphId ? (
                <Pause className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            {/* İçindekiler / Yer İmleri / Notlar Çekmecesi */}
            <button
              type="button"
              onClick={() => setDrawerTab("toc")}
              title="İçindekiler, yer imleri ve notlar"
              className={`relative flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${theme.border} ${theme.muted} hover:border-[#1D4E89]`}
            >
              <List className="h-4 w-4" aria-hidden="true" />
              {annotations.length > 0 && (
                <span className="absolute -end-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#E5A93C] px-1 text-[9px] font-black text-[#0F2A4A]">
                  {annotations.length}
                </span>
              )}
            </button>

            {/* Görünüm & Tipografi Ayarları */}
            <button
              type="button"
              onClick={() => setSettingsOpen((prev) => !prev)}
              aria-expanded={settingsOpen}
              title="Okuma görünümü, font ve hız ayarları"
              className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
                settingsOpen
                  ? "border-[#1D4E89] bg-[#1D4E89] text-white"
                  : `${theme.border} ${theme.muted} hover:border-[#1D4E89]`
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Açılır Görünüm & Tipografi Paneli */}
        {settingsOpen && (
          <div
            data-reader-interactive="true"
            className={`border-t px-4 py-4 ${theme.border}`}
          >
            <div className="mx-auto grid max-w-3xl gap-4 sm:grid-cols-2">
              {/* 4 Okuma Teması */}
              <div>
                <p className={`mb-2 text-[11px] font-extrabold uppercase tracking-wider ${theme.muted}`}>
                  Okuma Teması
                </p>
                <div className="grid grid-cols-4 gap-1.5">
                  {(Object.keys(THEME_STYLES) as ReaderThemeId[]).map((id) => {
                    const item = THEME_STYLES[id];
                    const active = prefs.theme === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => updatePrefs({ theme: id })}
                        className={`flex flex-col items-center gap-1 rounded-xl border-2 px-2 py-2 text-[11px] font-bold transition-all ${
                          active
                            ? "border-[#E5A93C] shadow-sm"
                            : `${theme.border} opacity-80 hover:opacity-100`
                        }`}
                      >
                        <span
                          className="h-5 w-5 rounded-full border border-black/20"
                          style={{ backgroundColor: item.swatch }}
                        />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Arapça Hat / Font Seçimi */}
              <div>
                <p className={`mb-2 text-[11px] font-extrabold uppercase tracking-wider ${theme.muted}`}>
                  Arapça Yazı Tipi
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {(Object.keys(ARABIC_FONTS) as ReaderFontId[]).map((id) => {
                    const active = prefs.font === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => updatePrefs({ font: id })}
                        className={`rounded-xl border px-2.5 py-2 text-xs font-bold transition-colors ${
                          active
                            ? "border-[#1D4E89] bg-[#1D4E89] text-white"
                            : `${theme.border} hover:border-[#1D4E89]`
                        }`}
                      >
                        {ARABIC_FONTS[id].label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Yazı Boyutu & Satır Aralığı */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <span className={`text-xs font-bold ${theme.muted}`}>
                    Yazı Boyutu ({prefs.fontSize}px)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updatePrefs({ fontSize: Math.max(18, prefs.fontSize - 2) })
                      }
                      className={`rounded-lg border px-3 py-1 text-xs font-black ${theme.border}`}
                    >
                      A-
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updatePrefs({ fontSize: Math.min(34, prefs.fontSize + 2) })
                      }
                      className={`rounded-lg border px-3 py-1 text-xs font-black ${theme.border}`}
                    >
                      A+
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className={`text-xs font-bold ${theme.muted}`}>
                    Satır Aralığı ({prefs.lineHeight.toFixed(1)})
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updatePrefs({
                          lineHeight: Math.max(
                            1.7,
                            Number((prefs.lineHeight - 0.2).toFixed(1)),
                          ),
                        })
                      }
                      className={`rounded-lg border px-3 py-1 text-xs font-black ${theme.border}`}
                    >
                      Sıkı
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updatePrefs({
                          lineHeight: Math.min(
                            2.6,
                            Number((prefs.lineHeight + 0.2).toFixed(1)),
                          ),
                        })
                      }
                      className={`rounded-lg border px-3 py-1 text-xs font-black ${theme.border}`}
                    >
                      Geniş
                    </button>
                  </div>
                </div>
              </div>

              {/* Okuma Modu + TTS Hızı + Vurgulama Rengi */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-bold ${theme.muted}`}>
                    Seslendirme Hızı
                  </span>
                  <div className="flex items-center gap-1">
                    {TTS_SPEEDS.map((speed) => (
                      <button
                        key={speed}
                        type="button"
                        onClick={() => updatePrefs({ ttsSpeed: speed })}
                        className={`rounded-lg border px-2 py-1 text-[11px] font-extrabold ${
                          prefs.ttsSpeed === speed
                            ? "border-[#E5A93C] bg-[#E5A93C] text-[#0F2A4A]"
                            : theme.border
                        }`}
                      >
                        {speed}x
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-bold ${theme.muted}`}>
                    Fosforlu Kalem Paleti
                  </span>
                  <div className="flex items-center gap-1.5">
                    {highlightPalette.map((hex, slotIdx) => {
                      const isActive =
                        resolveHighlightHex(activeHighlightColor) === hex;
                      return (
                        <div key={slotIdx} className="relative">
                          <button
                            type="button"
                            onClick={() => selectHighlightColor(hex)}
                            aria-label={`Palet rengi ${slotIdx + 1}`}
                            style={{ backgroundColor: hex }}
                            className={`h-6 w-6 rounded-full border-2 transition-transform ${
                              isActive
                                ? "scale-110 border-[#0F2A4A] ring-2 ring-[#E5A93C]"
                                : "border-black/15 opacity-85 hover:opacity-100"
                            }`}
                          />
                        </div>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => {
                        setSettingsOpen(false);
                        setHighlightMenuOpen(true);
                        setPaletteEditorOpen(true);
                      }}
                      title="Paleti özelleştir"
                      aria-label="Paleti özelleştir"
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors hover:border-[#1D4E89] ${theme.border}`}
                    >
                      <Palette className="h-3 w-3" aria-hidden="true" />
                      Düzenle
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* ============================================================
          2. ANA OKUMA KAĞIDI (Ekrana tek dokunuşla odak modu aç/kapa)
         ============================================================ */}
      <div
        onClick={handleCanvasClick}
        onMouseUp={() => {
          window.setTimeout(detectTextSelection, 0);
        }}
        onTouchEnd={() => {
          window.setTimeout(detectTextSelection, 60);
        }}
        className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-3 pb-28 pt-20 sm:px-6 sm:pt-24"
      >
        {showCompletion ? (
          <BookCompletionPanel
            book={book}
            madrasaSlug={madrasa.slug}
            showTashkeel={showTashkeel}
            isDarkTheme={theme.isDark}
            bestQuizScore={bestQuizScore}
            onQuizCompleted={(percent) => {
              setBestQuizScore((prev) =>
                prev === null ? percent : Math.max(prev, percent),
              );
              void persistProgress({
                nextChapterIndex: book.chapters.length - 1,
                nextCompletedIds: completedChapterIds,
                quizScore: percent,
                showRewardToast: true,
              });
            }}
            onSpeakArabic={speakSingleWord}
            onReturnToBook={() => setShowCompletion(false)}
          />
        ) : (
          <div className="space-y-8">
            {visibleChapters.map(({ chapter, index }) => {
              const isChapterDone = completedChapterIds.includes(chapter.id);

              return (
                <article
                  key={chapter.id}
                  id={`chapter-${chapter.id}`}
                  className={`rounded-3xl border p-5 shadow-sm transition-colors sm:p-9 ${theme.paperBg} ${theme.border}`}
                >
                  {/* Bölüm Başlığı + Yanında Tercüme Butonu */}
                  <div className={`border-b pb-4 ${theme.border}`}>
                    <div className="flex items-center justify-center gap-2 text-[11px] font-extrabold uppercase tracking-wider">
                      <span className={theme.muted}>
                        Bölüm {index + 1} / {book.chapters.length}
                      </span>
                      {isChapterDone && (
                        <CheckCircle2
                          className="h-3.5 w-3.5 text-[#E5A93C]"
                          aria-label="Tamamlandı"
                        />
                      )}
                    </div>
                    {(() => {
                      const titleKey = `title:${chapter.id}`;
                      const titleOpen = Boolean(openTranslations[titleKey]);
                      const titleLoading = Boolean(translatingIds[titleKey]);
                      const isGenericTr = /^\d+\.\s*bölüm$/i.test(
                        chapter.titleTr.trim(),
                      );
                      const presetTitleTr = isGenericTr
                        ? undefined
                        : chapter.titleTr.trim() || undefined;
                      const resolvedTitleTr =
                        presetTitleTr || autoTranslations[titleKey];

                      return (
                        <>
                          <div className="mt-2 flex items-center gap-3">
                            <button
                              type="button"
                              data-reader-interactive="true"
                              onClick={() =>
                                void toggleItemTranslation({
                                  id: titleKey,
                                  arabic: chapter.titleAr,
                                  existingTurkish: presetTitleTr,
                                })
                              }
                              aria-pressed={titleOpen}
                              aria-label="Bölüm başlığını çevir"
                              title="Başlık tercümesini göster/gizle"
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors sm:h-10 sm:w-10 ${
                                titleOpen
                                  ? "border-[#1D4E89] bg-[#1D4E89] text-white"
                                  : theme.isDark
                                    ? "border-[#2A4D78] bg-[#152B47]/80 text-[#5CA4E8] hover:border-[#5CA4E8]"
                                    : "border-[#D8CBB0] bg-white/80 text-[#1D4E89] hover:border-[#1D4E89]"
                              }`}
                            >
                              {titleLoading ? (
                                <Loader2
                                  className="h-4 w-4 animate-spin"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Languages className="h-4 w-4" aria-hidden="true" />
                              )}
                            </button>

                            <h1
                              dir="rtl"
                              style={{ fontFamily: arabicFontFamily }}
                              className="min-w-0 flex-1 text-center text-2xl font-bold leading-relaxed sm:text-3xl"
                            >
                              {showTashkeel
                                ? chapter.titleAr
                                : stripArabicTashkeel(chapter.titleAr)}
                            </h1>

                            <span
                              aria-hidden="true"
                              className="hidden h-9 w-9 shrink-0 sm:block sm:h-10 sm:w-10"
                            />
                          </div>

                          {titleOpen && (
                            <p
                              className={`mt-2.5 rounded-xl border px-3.5 py-2 text-center text-xs font-semibold leading-relaxed sm:text-sm ${theme.border} ${
                                theme.isDark
                                  ? "bg-[#091526]/80 text-[#CBD6E4]"
                                  : "bg-black/[0.03] text-[#3B4C5E]"
                              }`}
                            >
                              {titleLoading
                                ? "Çevriliyor..."
                                : resolvedTitleTr ||
                                  translationErrors[titleKey] ||
                                  "Çeviri bulunamadı."}
                            </p>
                          )}
                        </>
                      );
                    })()}
                  </div>

                  {/* Paragraflar */}
                  <div className="mt-6 space-y-6">
                    {chapter.paragraphs.map((para) => {
                      const tokens = tokenizeArabicParagraph(para.arabic);
                      const paragraphHighlight = annotations.find(
                        (a) =>
                          a.kind === "highlight" &&
                          a.paragraphId === para.id &&
                          !a.selectedText,
                      );
                      const wordHighlights = new Map<string, string>();
                      const tokenRangeHighlights = new Map<number, string>();
                      for (let aIdx = annotations.length - 1; aIdx >= 0; aIdx--) {
                        const ann = annotations[aIdx];
                        if (
                          ann.kind !== "highlight" ||
                          ann.paragraphId !== para.id ||
                          !ann.color
                        ) {
                          continue;
                        }
                        const resolvedHex = resolveHighlightHex(ann.color);
                        const rangeMatch = ann.noteText?.match(RANGE_NOTE_REGEX);
                        if (rangeMatch) {
                          const startIdx = Number(rangeMatch[1]);
                          const endIdx = Number(rangeMatch[2]);
                          for (let i = startIdx; i <= endIdx; i++) {
                            tokenRangeHighlights.set(i, resolvedHex);
                          }
                        } else if (ann.selectedText) {
                          wordHighlights.set(ann.selectedText, resolvedHex);
                        }
                      }
                      const paragraphNotes = annotations.filter(
                        (a) => a.kind === "note" && a.paragraphId === para.id,
                      );
                      const translationVisible = Boolean(
                        openTranslations[para.id],
                      );
                      const isTranslating = Boolean(translatingIds[para.id]);
                      const resolvedParaTranslation =
                        para.turkish?.trim() || autoTranslations[para.id];
                      const isSpeaking = speakingParagraphId === para.id;

                      const paraHighlightBg = paragraphHighlight?.color
                        ? hexToHighlightRgba(
                            paragraphHighlight.color,
                            theme.isDark,
                          )
                        : undefined;

                      // Bitişik aynı renk vurgulu token'ları tek kesintisiz <mark> içine grupla
                      const tokenRuns: Array<{
                        colorHex: string | null;
                        items: Array<{ token: ArabicTextToken; tIdx: number }>;
                      }> = [];
                      tokens.forEach((token, tIdx) => {
                        const colorHex =
                          tokenRangeHighlights.get(tIdx) ??
                          (token.isArabicWord
                            ? wordHighlights.get(token.normalized) ?? null
                            : null);
                        const lastRun = tokenRuns[tokenRuns.length - 1];
                        if (lastRun && lastRun.colorHex === colorHex) {
                          lastRun.items.push({ token, tIdx });
                        } else {
                          tokenRuns.push({
                            colorHex,
                            items: [{ token, tIdx }],
                          });
                        }
                      });

                      const renderTokenItem = (
                        token: ArabicTextToken,
                        tIdx: number,
                        insideMark: boolean,
                      ) => {
                        if (!token.isArabicWord) {
                          return (
                            <span key={tIdx} data-token-idx={tIdx}>
                              {token.text}
                            </span>
                          );
                        }

                        const displayWord = showTashkeel
                          ? token.text
                          : stripArabicTashkeel(token.text);
                        const hasDictHit = Boolean(dictionary[token.normalized]);

                        return (
                          <span
                            key={tIdx}
                            role="button"
                            tabIndex={0}
                            data-reader-interactive="true"
                            data-word-token="true"
                            data-token-idx={tIdx}
                            onClick={(event) => {
                              const sel =
                                typeof window !== "undefined"
                                  ? window.getSelection()
                                  : null;
                              if (
                                sel &&
                                !sel.isCollapsed &&
                                sel.toString().trim().length > 0
                              ) {
                                return;
                              }
                              const rect =
                                event.currentTarget.getBoundingClientRect();
                              setTextSelection(null);
                              setSelectedWord({
                                arabic: token.text,
                                normalized: token.normalized,
                                chapterId: chapter.id,
                                paragraphId: para.id,
                                anchor: {
                                  x: rect.left + rect.width / 2,
                                  top: rect.top,
                                  bottom: rect.bottom,
                                },
                              });
                            }}
                            onKeyDown={(event) => {
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault();
                                const rect =
                                  event.currentTarget.getBoundingClientRect();
                                setTextSelection(null);
                                setSelectedWord({
                                  arabic: token.text,
                                  normalized: token.normalized,
                                  chapterId: chapter.id,
                                  paragraphId: para.id,
                                  anchor: {
                                    x: rect.left + rect.width / 2,
                                    top: rect.top,
                                    bottom: rect.bottom,
                                  },
                                });
                              }
                            }}
                            className={`inline cursor-pointer select-text transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[#E5A93C] ${
                              insideMark
                                ? ""
                                : "rounded-[4px] hover:bg-[#E5A93C]/20"
                            } ${
                              hasDictHit
                                ? "decoration-[#E5A93C]/50 hover:underline hover:underline-offset-4"
                                : ""
                            }`}
                          >
                            {displayWord}
                          </span>
                        );
                      };

                      return (
                        <div
                          key={para.id}
                          id={`para-${para.id}`}
                          style={
                            paraHighlightBg
                              ? { backgroundColor: paraHighlightBg }
                              : undefined
                          }
                          className={`group rounded-2xl px-3 py-2.5 transition-colors sm:px-4 ${
                            isSpeaking
                              ? "ring-2 ring-[#E5A93C]"
                              : ""
                          }`}
                        >
                          {/* Arapça Metin + Yanında Tercüme Butonu */}
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              data-reader-interactive="true"
                              onClick={() =>
                                void toggleItemTranslation({
                                  id: para.id,
                                  arabic: para.arabic,
                                  existingTurkish: para.turkish,
                                })
                              }
                              aria-pressed={translationVisible}
                              aria-label="Paragrafı Türkçe’ye çevir"
                              title="Paragraf tercümesini göster/gizle"
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors sm:h-10 sm:w-10 ${
                                translationVisible
                                  ? "border-[#1D4E89] bg-[#1D4E89] text-white"
                                  : theme.isDark
                                    ? "border-[#2A4D78] bg-[#152B47]/80 text-[#5CA4E8] hover:border-[#5CA4E8]"
                                    : "border-[#D8CBB0] bg-white/80 text-[#1D4E89] hover:border-[#1D4E89]"
                              }`}
                            >
                              {isTranslating ? (
                                <Loader2
                                  className="h-4 w-4 animate-spin"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Languages className="h-4 w-4" aria-hidden="true" />
                              )}
                            </button>

                            <p
                              dir="rtl"
                              data-para-id={para.id}
                              data-chapter-id={chapter.id}
                              style={{
                                fontFamily: arabicFontFamily,
                                fontSize: `${prefs.fontSize}px`,
                                lineHeight: prefs.lineHeight,
                              }}
                              className="min-w-0 flex-1 select-text text-right"
                            >
                              {tokenRuns.map((run, runIdx) =>
                                run.colorHex ? (
                                  <mark
                                    key={`hl-${runIdx}`}
                                    style={{
                                      backgroundColor: hexToHighlightRgba(
                                        run.colorHex,
                                        theme.isDark,
                                      ),
                                      color: "inherit",
                                      WebkitBoxDecorationBreak: "clone",
                                      boxDecorationBreak: "clone",
                                    }}
                                    className="rounded-[6px] px-[0.12em] py-[0.04em]"
                                  >
                                    {run.items.map(({ token, tIdx }) =>
                                      renderTokenItem(token, tIdx, true),
                                    )}
                                  </mark>
                                ) : (
                                  run.items.map(({ token, tIdx }) =>
                                    renderTokenItem(token, tIdx, false),
                                  )
                                ),
                              )}
                            </p>
                          </div>

                          {/* Açılır-Kapanır Türkçe Çeviri */}
                          {translationVisible && (
                            <p
                              className={`mt-2.5 rounded-xl border px-3.5 py-2.5 text-sm leading-relaxed ${theme.border} ${
                                theme.isDark
                                  ? "bg-[#091526]/80 text-[#CBD6E4]"
                                  : "bg-black/[0.03] text-[#3B4C5E]"
                              }`}
                            >
                              {isTranslating
                                ? "Çevriliyor..."
                                : resolvedParaTranslation ||
                                  translationErrors[para.id] ||
                                  "Çeviri bulunamadı."}
                            </p>
                          )}

                          {/* Kayıtlı Kişisel Notlar */}
                          {paragraphNotes.length > 0 && (
                            <div className="mt-2 space-y-1.5">
                              {paragraphNotes.map((note) => (
                                <div
                                  key={note.id}
                                  className={`flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${theme.border} ${
                                    theme.isDark
                                      ? "bg-[#152C4B]/70"
                                      : "bg-[#FAF2E1]/80"
                                  }`}
                                >
                                  <p className="leading-relaxed">
                                    <span className="me-1.5 font-extrabold text-[#C88E26]">
                                      Not:
                                    </span>
                                    {note.noteText}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => void deleteAnnotation(note.id)}
                                    aria-label="Notu sil"
                                    className="shrink-0 opacity-60 hover:text-red-500 hover:opacity-100"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Yeni Not Ekleme Kutusu */}
                          {editingNoteParagraphId === para.id && (
                            <div
                              data-reader-interactive="true"
                              className="mt-2.5 flex gap-2"
                            >
                              <input
                                type="text"
                                value={noteDraft}
                                onChange={(e) => setNoteDraft(e.target.value)}
                                placeholder="Bu paragrafa çalışma notunu yaz..."
                                className={`flex-1 rounded-xl border px-3 py-2 text-xs outline-none focus:border-[#1D4E89] ${
                                  theme.isDark
                                    ? "border-[#284972] bg-[#091526] text-white"
                                    : "border-[#DFCEAE] bg-white text-[#0F2A4A]"
                                }`}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const cleaned = noteDraft.trim();
                                  if (!cleaned) return;
                                  void addAnnotation({
                                    chapterId: chapter.id,
                                    paragraphId: para.id,
                                    kind: "note",
                                    noteText: cleaned,
                                  });
                                  setNoteDraft("");
                                  setEditingNoteParagraphId(null);
                                }}
                                className="rounded-xl bg-[#1D4E89] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#163B68]"
                              >
                                Kaydet
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Bölüm Sonu Hızlı Geçiş (Akıcı Kaydırma modunda son bölümde Kitabı Bitir) */}
                  {prefs.mode === "scroll" &&
                    index === book.chapters.length - 1 && (
                      <div className="mt-8 flex justify-center border-t border-current/10 pt-6">
                        <button
                          type="button"
                          onClick={handleFinishBook}
                          className="inline-flex items-center gap-2 rounded-2xl border-2 border-[#C88E26] bg-gradient-to-b from-[#F8DC95] via-[#EBB951] to-[#D99B2E] px-6 py-3 text-sm font-black text-[#0F2A4A] shadow-[0_4px_0_#9A6B1A] transition-all hover:brightness-105"
                        >
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          Kitabı Tamamla · Test ve Hızlı Kartlar
                        </button>
                      </div>
                    )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* ============================================================
          3. YÜZEN ALT OKUMA ÇUBUĞU (RTL Sayfa Çevirme & Mod Değiştirme)
         ============================================================ */}
      <footer
        className={`fixed inset-x-0 bottom-0 z-30 border-t backdrop-blur-md transition-transform duration-200 ${theme.barBg} ${theme.border} ${
          barsVisible ? "translate-y-0" : "translate-y-full"
        }`}
      >
        <div className="mx-auto flex max-w-3xl flex-col gap-2 px-3 pb-[max(0.65rem,env(safe-area-inset-bottom))] pt-2.5 sm:px-5">
          {/* İnce İlerleme Çizgisi */}
          <div className="flex items-center gap-2.5">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-current/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#1D4E89] to-[#E5A93C] transition-all duration-300"
                style={{ width: `${Math.min(100, progressPercent)}%` }}
              />
            </div>
            <span className={`text-[11px] font-extrabold ${theme.muted}`}>
              %{Math.min(100, progressPercent)}
            </span>
          </div>

          {/* Alt Kontroller */}
          <div className="flex items-center justify-between gap-2">
            {/* Mod Değiştir: Sayfalı (RTL) ↔ Akıcı Kaydırma */}
            <button
              type="button"
              onClick={() =>
                updatePrefs({
                  mode: prefs.mode === "paged" ? "scroll" : "paged",
                })
              }
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${theme.border} hover:border-[#1D4E89]`}
            >
              {prefs.mode === "paged" ? (
                <>
                  <Columns2 className="h-3.5 w-3.5 text-[#3B82C4]" aria-hidden="true" />
                  <span>Sayfalı (RTL)</span>
                </>
              ) : (
                <>
                  <ScrollText className="h-3.5 w-3.5 text-[#3B82C4]" aria-hidden="true" />
                  <span>Akıcı Kaydırma</span>
                </>
              )}
            </button>

            {/* RTL Sayfa / Bölüm Gezintisi (Arapça kitap yönünde: sol=ileri, sağ=geri) */}
            {prefs.mode === "paged" && !showCompletion ? (
              <div className="flex items-center gap-1.5">
                {chapterIndex < book.chapters.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => goToChapter(chapterIndex + 1, true)}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#1D4E89] px-3.5 py-1.5 text-xs font-extrabold text-white transition-colors hover:bg-[#163B68]"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    Sonraki Bölüm
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleFinishBook}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#C88E26] bg-[#E5A93C] px-3.5 py-1.5 text-xs font-black text-[#0F2A4A] hover:brightness-105"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Kitabı Bitir
                  </button>
                )}

                <button
                  type="button"
                  disabled={chapterIndex === 0}
                  onClick={() => goToChapter(chapterIndex - 1, false)}
                  className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold disabled:opacity-35 ${theme.border}`}
                >
                  Önceki
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={openCompletionHub}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#C88E26] bg-[#E5A93C]/20 px-3 py-1.5 text-xs font-extrabold text-[#C88E26]"
              >
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                Test / Hızlı Kart
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* ============================================================
          4. YAN ÇEKMECE: İÇİNDEKİLER · YER İMLERİ · NOTLAR
         ============================================================ */}
      {drawerTab && (
        <div
          onClick={() => setDrawerTab(null)}
          className="fixed inset-0 z-40 flex justify-end bg-black/45 backdrop-blur-[1px]"
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className={`flex h-full w-[min(90vw,360px)] flex-col border-s p-4 shadow-2xl ${theme.paperBg} ${theme.border}`}
          >
            <div className="flex items-center justify-between gap-2 pb-3">
              <h2 className="text-sm font-black">Okuma Defteri</h2>
              <button
                type="button"
                onClick={() => setDrawerTab(null)}
                aria-label="Kapat"
                className="rounded-lg p-1.5 opacity-70 hover:opacity-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className={`grid grid-cols-3 gap-1 rounded-xl border p-1 text-xs font-bold ${theme.border}`}>
              {(
                [
                  ["toc", "Bölümler"],
                  ["bookmarks", `Yer İmi (${bookmarks.length})`],
                  ["notes", `Not (${notesAndHighlights.length})`],
                ] as const
              ).map(([tabId, label]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => setDrawerTab(tabId)}
                  className={`rounded-lg py-1.5 transition-colors ${
                    drawerTab === tabId
                      ? "bg-[#1D4E89] text-white"
                      : theme.muted
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="mt-4 flex-1 space-y-2 overflow-y-auto">
              {drawerTab === "toc" &&
                book.chapters.map((ch, idx) => {
                  const active = idx === chapterIndex && !showCompletion;
                  const done = completedChapterIds.includes(ch.id);
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => {
                        goToChapter(idx, false);
                        setDrawerTab(null);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl border p-3 text-start text-xs transition-colors ${
                        active
                          ? "border-[#1D4E89] bg-[#1D4E89]/15"
                          : `${theme.border} hover:border-[#1D4E89]`
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p dir="rtl" className="font-arabic truncate text-right text-sm font-bold">
                          {ch.titleAr}
                        </p>
                      </div>
                      {done && (
                        <CheckCircle2
                          className="h-4 w-4 shrink-0 text-[#E5A93C]"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}

              {drawerTab === "bookmarks" &&
                (bookmarks.length === 0 ? (
                  <p className={`py-8 text-center text-xs ${theme.muted}`}>
                    Henüz yer imi eklemedin.
                  </p>
                ) : (
                  bookmarks.map((bm) => {
                    const chIdx = book.chapters.findIndex(
                      (c) => c.id === bm.chapterId,
                    );
                    return (
                      <div
                        key={bm.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-xs ${theme.border}`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (chIdx >= 0) goToChapter(chIdx, false);
                            setDrawerTab(null);
                          }}
                          className="min-w-0 flex-1 text-start font-bold hover:underline"
                        >
                          {chIdx >= 0
                            ? book.chapters[chIdx].titleTr
                            : bm.chapterId}
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteAnnotation(bm.id)}
                          aria-label="Yer imini sil"
                          className="opacity-60 hover:text-red-500 hover:opacity-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    );
                  })
                ))}

              {drawerTab === "notes" &&
                (notesAndHighlights.length === 0 ? (
                  <p className={`py-8 text-center text-xs ${theme.muted}`}>
                    Henüz not veya vurgulama yok.
                  </p>
                ) : (
                  notesAndHighlights.map((item) => (
                    <div
                      key={item.id}
                      className={`flex items-start justify-between gap-2 rounded-xl border p-3 text-xs ${theme.border}`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <span className="inline-block rounded-full bg-[#E5A93C]/20 px-2 py-0.5 text-[10px] font-extrabold text-[#C88E26]">
                          {item.kind === "note" ? "Not" : "Vurgulama"}
                        </span>
                        {item.kind === "note" && item.noteText && (
                          <p>{item.noteText}</p>
                        )}
                        {item.selectedText && (
                          <p dir="rtl" className="font-arabic text-sm font-bold">
                            {item.selectedText}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void deleteAnnotation(item.id)}
                        aria-label="Sil"
                        className="opacity-60 hover:text-red-500 hover:opacity-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))
                ))}
            </div>
          </aside>
        </div>
      )}

      {/* ============================================================
          5. KELİME ANLAM BALONCUĞU (Tıklanan kelimenin hemen üstünde)
         ============================================================ */}
      {selectedWord && (
        <WordPopoverModal
          arabicWord={selectedWord.arabic}
          normalizedKey={selectedWord.normalized}
          anchor={selectedWord.anchor}
          lookup={selectedLookup}
          isAuthed={isAuthed}
          isSavedToPersonal={personalWordKeys.has(selectedPersonalKey)}
          isDarkTheme={theme.isDark}
          onSpeak={speakSingleWord}
          onSavePersonalWord={handleSavePersonalWord}
          onRemovePersonalWord={() =>
            handleRemovePersonalWord(selectedPersonalKey)
          }
          onClose={() => setSelectedWord(null)}
        />
      )}

      {/* ============================================================
          6. METİN SEÇİMİ 3 RENKLİ VURGULAMA ÇUBUĞU
         ============================================================ */}
      {textSelection && (() => {
        const viewportW =
          typeof window !== "undefined" ? window.innerWidth : 1024;
        const barW = 148;
        const clampedLeft = Math.max(
          12 + barW / 2,
          Math.min(viewportW - 12 - barW / 2, textSelection.x),
        );
        const placeAbove = textSelection.top > 72;
        const hasOverlap = annotations.some((a) => {
          if (
            a.kind !== "highlight" ||
            a.paragraphId !== textSelection.paragraphId
          ) {
            return false;
          }
          const m = a.noteText?.match(RANGE_NOTE_REGEX);
          if (!m) return false;
          return (
            Number(m[1]) <= textSelection.endTokenIdx &&
            Number(m[2]) >= textSelection.startTokenIdx
          );
        });

        return (
          <div
            role="toolbar"
            aria-label="Metin vurgulama renkleri"
            data-reader-interactive="true"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => e.stopPropagation()}
            style={{
              left: `${clampedLeft}px`,
              top: placeAbove
                ? `${textSelection.top - 10}px`
                : `${textSelection.bottom + 10}px`,
              transform: placeAbove
                ? "translate(-50%, -100%)"
                : "translate(-50%, 0)",
            }}
            className={`fixed z-50 flex items-center gap-2 rounded-full border px-3 py-1.5 shadow-[0_10px_28px_rgba(15,42,74,0.24)] ${
              theme.isDark
                ? "border-[#2A4D78] bg-[#112540] text-[#F5EFE4]"
                : "border-[#DFCEAE] bg-[#FFFDF9] text-[#0F2A4A]"
            }`}
          >
            {highlightPalette.map((hex, slotIdx) => (
              <button
                key={slotIdx}
                type="button"
                title={`Renk ${slotIdx + 1} ile vurgula`}
                aria-label={`Renk ${slotIdx + 1} ile vurgula`}
                style={{ backgroundColor: hex }}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => applySelectionHighlight(hex)}
                className="h-6 w-6 rounded-full border border-black/20 shadow-sm transition-transform hover:scale-110 active:scale-95"
              />
            ))}
            {hasOverlap && (
              <button
                type="button"
                title="Vurguyu kaldır"
                aria-label="Vurguyu kaldır"
                onMouseDown={(e) => e.preventDefault()}
                onClick={removeSelectionHighlight}
                className="flex h-6 w-6 items-center justify-center rounded-full border border-current/20 opacity-70 transition-opacity hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 ${
                theme.isDark
                  ? "border-[#2A4D78] bg-[#112540]"
                  : "border-[#DFCEAE] bg-[#FFFDF9]"
              } ${
                placeAbove
                  ? "-bottom-[5px] border-b border-r"
                  : "-top-[5px] border-l border-t"
              }`}
            />
          </div>
        );
      })()}
    </div>
  );
}
