"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Hand,
  Menu,
  Minus,
  Play,
  Plus,
  RotateCcw,
  ScrollText,
  Settings,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { stripArabicTashkeel } from "@/lib/book-arabic";
import {
  EMPTY_TEXT_PROGRESS,
  type EzberReadingMode,
  type EzberTextDocument,
  type EzberTextSection,
  type EzberVerse,
  type SectionMemStatus,
  type TextProgressEntry,
} from "@/lib/ezber-types";

interface MetinTekrarPanelProps {
  texts: EzberTextDocument[];
  progressById: Record<string, TextProgressEntry>;
  hiddenTextIds: string[];
  readingMode: EzberReadingMode;
  onToggleHideText: (textId: string) => void;
  onReorderTexts: (orderedIds: string[]) => void;
  onSetReadingMode: (mode: EzberReadingMode) => void;
  onIncrementTotalReview: (textId: string) => void;
  onAdjustSectionReview: (textId: string, sectionId: string, delta: number) => void;
  onCycleSectionStatus: (textId: string, sectionId: string) => void;
  onAddCustomText: (doc: EzberTextDocument) => void;
  onDeleteCustomText: (textId: string) => void;
}

interface StitchedPage {
  globalPageNumber: number; // 1..N across all stitched texts
  textId: string;
  textIndex: number;
  textTitleAr: string;
  textTitleTr: string;
  textAuthorTr: string;
  textCategoryLabel: string;
  textFormat: "prose" | "poetry";
  textAccentHex: string;
  textIsCustom?: boolean;
  pageInText: number;
  totalPagesInText: number;
  isTextStart: boolean;
  isTextEnd: boolean;
  sectionId: string;
  sectionIndex: number;
  totalSectionsInText: number;
  sectionTitleAr: string;
  sectionTitleTr?: string;
  pageInSection: number;
  totalPagesInSection: number;
  isSectionStart: boolean;
  verses?: EzberVerse[];
  paragraphs?: string[];
}

const VERSES_PER_PAGE = 10;
const PROSE_CHARS_PER_PAGE = 680;

function paginateSingleText(doc: EzberTextDocument): Array<{
  sectionId: string;
  sectionIndex: number;
  sectionTitleAr: string;
  sectionTitleTr?: string;
  pageInSection: number;
  totalPagesInSection: number;
  isSectionStart: boolean;
  verses?: EzberVerse[];
  paragraphs?: string[];
}> {
  const out: Array<{
    sectionId: string;
    sectionIndex: number;
    sectionTitleAr: string;
    sectionTitleTr?: string;
    pageInSection: number;
    totalPagesInSection: number;
    isSectionStart: boolean;
    verses?: EzberVerse[];
    paragraphs?: string[];
  }> = [];

  doc.sections.forEach((section: EzberTextSection, sectionIndex: number) => {
    const sectionChunks: Array<{ verses?: EzberVerse[]; paragraphs?: string[] }> = [];

    if (section.verses && section.verses.length > 0) {
      for (let i = 0; i < section.verses.length; i += VERSES_PER_PAGE) {
        sectionChunks.push({
          verses: section.verses.slice(i, i + VERSES_PER_PAGE),
        });
      }
    } else if (section.paragraphs && section.paragraphs.length > 0) {
      let currentGroup: string[] = [];
      let currentLen = 0;

      for (const para of section.paragraphs) {
        const plainLen = stripArabicTashkeel(para).length;
        if (currentGroup.length > 0 && currentLen + plainLen > PROSE_CHARS_PER_PAGE) {
          sectionChunks.push({ paragraphs: currentGroup });
          currentGroup = [para];
          currentLen = plainLen;
        } else {
          currentGroup.push(para);
          currentLen += plainLen;
        }
      }
      if (currentGroup.length > 0) {
        sectionChunks.push({ paragraphs: currentGroup });
      }
    } else {
      sectionChunks.push({ paragraphs: [] });
    }

    const totalInSec = sectionChunks.length;
    sectionChunks.forEach((chunk, idx) => {
      out.push({
        sectionId: section.id,
        sectionIndex,
        sectionTitleAr: section.titleAr,
        sectionTitleTr: section.titleTr,
        pageInSection: idx + 1,
        totalPagesInSection: totalInSec,
        isSectionStart: idx === 0,
        ...chunk,
      });
    });
  });

  return out;
}

function buildStitchedPages(docs: EzberTextDocument[]): StitchedPage[] {
  const all: StitchedPage[] = [];
  let globalPage = 1;

  docs.forEach((doc, textIndex) => {
    const localPages = paginateSingleText(doc);
    const totalInText = localPages.length;
    localPages.forEach((lp, idx) => {
      all.push({
        globalPageNumber: globalPage++,
        textId: doc.id,
        textIndex,
        textTitleAr: doc.titleAr,
        textTitleTr: doc.titleTr,
        textAuthorTr: doc.authorTr,
        textCategoryLabel: doc.categoryLabelTr,
        textFormat: doc.format,
        textAccentHex: doc.accentHex,
        textIsCustom: doc.isCustom,
        pageInText: idx + 1,
        totalPagesInText: totalInText,
        isTextStart: idx === 0,
        isTextEnd: idx === totalInText - 1,
        totalSectionsInText: doc.sections.length,
        ...lp,
      });
    });
  });

  return all;
}

const STATUS_META: Record<
  SectionMemStatus,
  { label: string; badgeClass: string; nextHint: string }
> = {
  none: {
    label: "Başlanmadı",
    badgeClass:
      "border-[#DFCEAE] bg-[#FAF6EE] text-[#5B6B7C] hover:border-[#C88E26]",
    nextHint: "Ezberleniyor yap",
  },
  learning: {
    label: "Ezberleniyor",
    badgeClass:
      "border-[#E5A93C] bg-[#FDF4DD] text-[#9A6B1A] hover:bg-[#FCEAC0]",
    nextHint: "Ezberlendi yap",
  },
  memorized: {
    label: "Ezberlendi",
    badgeClass:
      "border-emerald-500/70 bg-emerald-50 text-emerald-800 hover:bg-emerald-100",
    nextHint: "Sıfırla",
  },
};

interface TextThemePalette {
  headerFrom: string;
  headerTo: string;
  headerBorder: string;
  headerMetaText: string;
  outerBg: string;
  outerBorder: string;
  stripBg: string;
  stripBorder: string;
  frameOuterBorder: string;
  frameInnerBorder: string;
  paperBg: string;
  coverBg: string;
  badgeBg: string;
  badgeText: string;
  dividerColor: string;
}

const TEXT_THEME_BY_ID: Record<string, TextThemePalette> = {
  // 1. Ümmü'l-Berâhîn — İznik Çini Mavisi
  "ummul-berahin": {
    headerFrom: "#D8E8F8",
    headerTo: "#C0DAF4",
    headerBorder: "#96BCE2",
    headerMetaText: "#1E446E",
    outerBg: "#E6F0FA",
    outerBorder: "#B4CEE8",
    stripBg: "#D8E7F7",
    stripBorder: "#B9D1EA",
    frameOuterBorder: "#7FA7CE",
    frameInnerBorder: "#B4CEE8",
    paperBg: "#F3F8FE",
    coverBg: "#E6F0FA",
    badgeBg: "#DFECFA",
    badgeText: "#1D4E89",
    dividerColor: "#DCE9F7",
  },
  // 2. el-Harîdetü'l-Behiyye — Zümrüt Yeşili
  "haridetul-behiyye": {
    headerFrom: "#D3F0E0",
    headerTo: "#B8E4CC",
    headerBorder: "#8AC8A6",
    headerMetaText: "#165736",
    outerBg: "#E3F5EB",
    outerBorder: "#AAD6BC",
    stripBg: "#D3EEDF",
    stripBorder: "#B0DBBF",
    frameOuterBorder: "#6EAF8A",
    frameInnerBorder: "#A9D5BA",
    paperBg: "#F2FBF6",
    coverBg: "#E4F5EC",
    badgeBg: "#DCF2E6",
    badgeText: "#16653E",
    dividerColor: "#D8EFE2",
  },
  // 3. Cevheretü't-Tevhîd — Turkuaz / Firuze
  "cevheretut-tevhid": {
    headerFrom: "#CAEDF2",
    headerTo: "#ADE0E9",
    headerBorder: "#7CC0CD",
    headerMetaText: "#105366",
    outerBg: "#DFF4F7",
    outerBorder: "#9FD3DC",
    stripBg: "#CDEBF0",
    stripBorder: "#A6D6DF",
    frameOuterBorder: "#5CA5B4",
    frameInnerBorder: "#9ACFD9",
    paperBg: "#F0FAFC",
    coverBg: "#E0F4F7",
    badgeBg: "#D6F0F5",
    badgeText: "#0E647B",
    dividerColor: "#D4EDF2",
  },
  // 4. Nuhbetü'l-Fiker — Safran Parşömeni
  "nuhbetul-fiker": {
    headerFrom: "#F8E3B2",
    headerTo: "#EED08B",
    headerBorder: "#D9B368",
    headerMetaText: "#6E4D16",
    outerBg: "#FAF0D7",
    outerBorder: "#DFC38D",
    stripBg: "#F4E4BE",
    stripBorder: "#E4CC99",
    frameOuterBorder: "#C29C5B",
    frameInnerBorder: "#DCC18E",
    paperBg: "#FDF8EC",
    coverBg: "#F7EBD0",
    badgeBg: "#F5E7C6",
    badgeText: "#8C5819",
    dividerColor: "#EFE3C6",
  },
  // 5. Ukûdü Resmi'l-Müftî — Gül Kurusu
  "ukudu-resmil-mufti": {
    headerFrom: "#F5D8DA",
    headerTo: "#EBC0C4",
    headerBorder: "#D4999E",
    headerMetaText: "#6E262B",
    outerBg: "#FAE8E9",
    outerBorder: "#DFB2B6",
    stripBg: "#F4D9DC",
    stripBorder: "#E4B9BD",
    frameOuterBorder: "#BF7F85",
    frameInnerBorder: "#DBAEB2",
    paperBg: "#FDF4F5",
    coverBg: "#F8E6E8",
    badgeBg: "#F5DFE1",
    badgeText: "#8B3036",
    dividerColor: "#F2DFE1",
  },
  // 6. es-Süllemü'l-Münevrak — Lavanta / Mor
  "sullemu-munevrak": {
    headerFrom: "#E4DCF7",
    headerTo: "#D2C5F0",
    headerBorder: "#B09DDB",
    headerMetaText: "#42326B",
    outerBg: "#EEE9FA",
    outerBorder: "#C4B6E5",
    stripBg: "#E3DCF6",
    stripBorder: "#C9BCE7",
    frameOuterBorder: "#9280C4",
    frameInnerBorder: "#BEB1DF",
    paperBg: "#F7F4FD",
    coverBg: "#ECE7F9",
    badgeBg: "#E7E0F8",
    badgeText: "#534084",
    dividerColor: "#E5DDF7",
  },
  // 7. Minhâcü'l-Vüsûl — Yeşim / Petrol Yeşili
  "minhacul-vusul": {
    headerFrom: "#CCEBE6",
    headerTo: "#AEE0D8",
    headerBorder: "#7BBFB4",
    headerMetaText: "#13544B",
    outerBg: "#E0F4F0",
    outerBorder: "#9FD1C9",
    stripBg: "#CEEBE5",
    stripBorder: "#A5D5CD",
    frameOuterBorder: "#5CA398",
    frameInnerBorder: "#9ACED6",
    paperBg: "#F1FAF8",
    coverBg: "#E1F4F0",
    badgeBg: "#D6EFEA",
    badgeText: "#166258",
    dividerColor: "#D5ECE8",
  },
};

const FALLBACK_THEMES: TextThemePalette[] = Object.values(TEXT_THEME_BY_ID);

function getTextTheme(textId: string, index = 0): TextThemePalette {
  return (
    TEXT_THEME_BY_ID[textId] ??
    FALLBACK_THEMES[Math.abs(index) % FALLBACK_THEMES.length]
  );
}

export default function MetinTekrarPanel({
  texts,
  progressById,
  hiddenTextIds,
  readingMode,
  onToggleHideText,
  onReorderTexts,
  onSetReadingMode,
  onIncrementTotalReview,
  onAdjustSectionReview,
  onCycleSectionStatus,
  onAddCustomText,
  onDeleteCustomText,
}: MetinTekrarPanelProps) {
  // null = Liste ekranı; "stitched" = görünür metinlerin uç uca birleşik okuyucusu; diğer id = silik metin tekil önizleme
  const [readerScope, setReaderScope] = useState<null | "stitched" | string>(null);

  // Sürükle-bırak ile sıra değiştirme (en soldaki yatay üç çizgi tutamağından)
  const [dragState, setDragState] = useState<{
    id: string;
    anchorY: number;
    currentY: number;
    order: string[];
  } | null>(null);
  const dragStateRef = useRef<{
    id: string;
    anchorY: number;
    currentY: number;
    order: string[];
    initialOrder: string[];
  } | null>(null);
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Okuyucu Ayarları
  const [showTashkeel, setShowTashkeel] = useState(true);
  const [quizHideMode, setQuizHideMode] = useState(false);
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});
  const [fontScale, setFontScale] = useState<0 | 1 | 2>(1);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sectionPickerOpen, setSectionPickerOpen] = useState(false);
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [justReviewedTextId, setJustReviewedTextId] = useState<string | null>(null);

  // Özel Metin Ekleme Modalı
  const [addOpen, setAddOpen] = useState(false);
  const [customTitleTr, setCustomTitleTr] = useState("");
  const [customTitleAr, setCustomTitleAr] = useState("");
  const [customAuthor, setCustomAuthor] = useState("");
  const [customBody, setCustomBody] = useState("");
  const [customFormat, setCustomFormat] = useState<"prose" | "poetry">("prose");

  // Referanslar: dikey kaydırma & yatay parmakla kaydırma (scroll-snap)
  const verticalPageRefs = useRef<Array<HTMLElement | null>>([]);
  const horizontalTrackRef = useRef<HTMLDivElement | null>(null);
  const scrollSyncRafRef = useRef<number | null>(null);
  const pendingInitialJumpRef = useRef<number | null>(null);
  const currentPageIndexRef = useRef(0);
  currentPageIndexRef.current = currentPageIndex;

  // Masaüstü fare ile yatay sürükleme (touch zaten native scroll-snap ile 60fps akıyor!)
  const mouseDragRef = useRef<{
    active: boolean;
    startX: number;
    startScrollLeft: number;
  }>({ active: false, startX: 0, startScrollLeft: 0 });

  const hiddenSet = useMemo(() => new Set(hiddenTextIds), [hiddenTextIds]);
  const visibleTexts = useMemo(
    () => texts.filter((t) => !hiddenSet.has(t.id)),
    [texts, hiddenSet],
  );

  // Liste görünümü için aktif sürükleme sırası (sürükleme bittiğinde store'a kaydedilir)
  const orderedListTexts = useMemo(() => {
    if (!dragState) return texts;
    const byId = new Map(texts.map((t) => [t.id, t]));
    return dragState.order
      .map((id) => byId.get(id))
      .filter((doc): doc is EzberTextDocument => Boolean(doc));
  }, [dragState, texts]);

  const isDraggingAny = dragState !== null;

  // En soldaki 3 çizgi tutamağından yukarı/aşağı sürükleme takibi
  useEffect(() => {
    if (!isDraggingAny) return;

    const handlePointerMove = (e: PointerEvent) => {
      const st = dragStateRef.current;
      if (!st) return;

      let order = st.order;
      let anchorY = st.anchorY;
      const idx = order.indexOf(st.id);

      if (idx > 0) {
        const prevId = order[idx - 1];
        const prevEl = rowRefs.current[prevId];
        const currEl = rowRefs.current[st.id];
        if (prevEl && currEl) {
          const prevRect = prevEl.getBoundingClientRect();
          const currRect = currEl.getBoundingClientRect();
          if (e.clientY < prevRect.top + prevRect.height / 2) {
            const nextOrder = [...order];
            nextOrder[idx] = prevId;
            nextOrder[idx - 1] = st.id;
            const step = currRect.top - prevRect.top;
            order = nextOrder;
            anchorY = anchorY - (step > 0 ? step : prevRect.height + 10);
          }
        }
      }

      const nextIdx = order.indexOf(st.id);
      if (nextIdx >= 0 && nextIdx < order.length - 1) {
        const nextId = order[nextIdx + 1];
        const nextEl = rowRefs.current[nextId];
        const currEl = rowRefs.current[st.id];
        if (nextEl && currEl) {
          const nextRect = nextEl.getBoundingClientRect();
          const currRect = currEl.getBoundingClientRect();
          if (e.clientY > nextRect.top + nextRect.height / 2) {
            const nextOrder = [...order];
            nextOrder[nextIdx] = nextId;
            nextOrder[nextIdx + 1] = st.id;
            const step = nextRect.top - currRect.top;
            order = nextOrder;
            anchorY = anchorY + (step > 0 ? step : nextRect.height + 10);
          }
        }
      }

      st.order = order;
      st.anchorY = anchorY;
      st.currentY = e.clientY;
      setDragState({
        id: st.id,
        anchorY,
        currentY: e.clientY,
        order,
      });
    };

    const finishDrag = () => {
      const st = dragStateRef.current;
      dragStateRef.current = null;
      setDragState(null);
      if (st) {
        const changed = st.order.some((id, i) => id !== st.initialOrder[i]);
        if (changed) {
          onReorderTexts(st.order);
        }
      }
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("pointerup", finishDrag);
    window.addEventListener("pointercancel", finishDrag);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", finishDrag);
      window.removeEventListener("pointercancel", finishDrag);
    };
  }, [isDraggingAny, onReorderTexts]);

  const startHandleDrag = (
    e: React.PointerEvent<HTMLButtonElement>,
    textId: string,
  ) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.preventDefault();
    e.stopPropagation();
    const initialOrder = texts.map((t) => t.id);
    const next = {
      id: textId,
      anchorY: e.clientY,
      currentY: e.clientY,
      order: initialOrder,
      initialOrder,
    };
    dragStateRef.current = next;
    setDragState({
      id: textId,
      anchorY: e.clientY,
      currentY: e.clientY,
      order: initialOrder,
    });
  };

  const handleMoveByKeyboard = (textId: string, delta: -1 | 1) => {
    const ids = texts.map((t) => t.id);
    const idx = ids.indexOf(textId);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= ids.length) return;
    const next = [...ids];
    [next[idx], next[target]] = [next[target], next[idx]];
    onReorderTexts(next);
  };

  // Görünür metinlerin uç uca birleştirilmiş sayfaları
  const visibleStitchedPages = useMemo(
    () => buildStitchedPages(visibleTexts),
    [visibleTexts],
  );

  // Aktif okuyucu kapsamındaki metinler & sayfalar
  const activeDocs = useMemo(() => {
    if (!readerScope) return [];
    if (readerScope === "stitched") return visibleTexts;
    const single = texts.find((t) => t.id === readerScope);
    return single ? [single] : [];
  }, [readerScope, visibleTexts, texts]);

  const readerPages = useMemo(() => {
    if (!readerScope) return [];
    if (readerScope === "stitched") return visibleStitchedPages;
    return buildStitchedPages(activeDocs);
  }, [readerScope, visibleStitchedPages, activeDocs]);

  // Her görünür metnin birleşik akıştaki başlangıç sayfa indeksi ve sayfa sayısı
  const textPageSpanById = useMemo(() => {
    const map: Record<string, { startIndex: number; startPage: number; pageCount: number }> = {};
    visibleStitchedPages.forEach((p, idx) => {
      if (!map[p.textId]) {
        map[p.textId] = {
          startIndex: idx,
          startPage: p.globalPageNumber,
          pageCount: p.totalPagesInText,
        };
      }
    });
    return map;
  }, [visibleStitchedPages]);

  const scrollToPageIndex = useCallback(
    (targetIdx: number, behavior: ScrollBehavior = "smooth") => {
      const clamped = Math.max(0, Math.min(readerPages.length - 1, targetIdx));
      setCurrentPageIndex(clamped);

      if (readingMode === "paged") {
        const track = horizontalTrackRef.current;
        if (track && track.clientWidth > 0) {
          track.scrollTo({
            left: clamped * track.clientWidth,
            behavior,
          });
        }
      } else {
        const el = verticalPageRefs.current[clamped];
        if (el) {
          el.scrollIntoView({ behavior, block: "start" });
        }
      }
    },
    [readerPages.length, readingMode],
  );

  // Okuyucuya girişte veya mod değişiminde hedeflenen sayfaya anında konumlan
  useEffect(() => {
    if (!readerScope || readerPages.length === 0) return;

    const target =
      pendingInitialJumpRef.current !== null
        ? Math.max(0, Math.min(readerPages.length - 1, pendingInitialJumpRef.current))
        : Math.max(0, Math.min(readerPages.length - 1, currentPageIndexRef.current));
    pendingInitialJumpRef.current = null;

    const rafId = window.requestAnimationFrame(() => {
      if (readingMode === "paged") {
        const track = horizontalTrackRef.current;
        if (track && track.clientWidth > 0) {
          track.scrollTo({ left: target * track.clientWidth, behavior: "instant" });
        }
      } else if (target > 0) {
        const el = verticalPageRefs.current[target];
        if (el) {
          el.scrollIntoView({ behavior: "instant", block: "start" });
        }
      }
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [readerScope, readingMode, readerPages.length]);

  // Pencere boyutu değişince yatay snap konumunu koru
  useEffect(() => {
    if (!readerScope || readingMode !== "paged") return;
    const onResize = () => {
      const track = horizontalTrackRef.current;
      if (track && track.clientWidth > 0) {
        track.scrollTo({
          left: currentPageIndex * track.clientWidth,
          behavior: "instant",
        });
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [readerScope, readingMode, currentPageIndex]);

  // Klavye ok tuşlarıyla sayfa çevirme (Parmakla Sayfa modunda)
  useEffect(() => {
    if (!readerScope || readingMode !== "paged" || sectionPickerOpen || settingsOpen) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") {
        scrollToPageIndex(currentPageIndex + 1, "smooth");
      } else if (e.key === "ArrowLeft") {
        scrollToPageIndex(currentPageIndex - 1, "smooth");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    readerScope,
    readingMode,
    currentPageIndex,
    sectionPickerOpen,
    settingsOpen,
    scrollToPageIndex,
  ]);

  // Dikey kaydırma modunda aktif sayfa & metin takibi
  useEffect(() => {
    if (!readerScope || readingMode !== "scroll" || readerPages.length === 0) {
      return;
    }
    const elements = verticalPageRefs.current
      .slice(0, readerPages.length)
      .filter(Boolean) as HTMLElement[];
    if (elements.length === 0 || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        let bestIdx: number | null = null;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio > bestRatio) {
            const idxAttr = entry.target.getAttribute("data-page-idx");
            if (idxAttr !== null) {
              bestRatio = entry.intersectionRatio;
              bestIdx = Number(idxAttr);
            }
          }
        }
        if (bestIdx !== null && !Number.isNaN(bestIdx)) {
          setCurrentPageIndex(bestIdx);
        }
      },
      { threshold: [0.2, 0.45, 0.7], rootMargin: "-100px 0px -30% 0px" },
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [readerScope, readingMode, readerPages.length]);

  const handleOpenStitchedAt = (startIdx = 0) => {
    if (visibleStitchedPages.length === 0) return;
    const safeIdx = Math.max(0, Math.min(visibleStitchedPages.length - 1, startIdx));
    pendingInitialJumpRef.current = safeIdx;
    setCurrentPageIndex(safeIdx);
    setReaderScope("stitched");
    setRevealedKeys({});
    setQuizHideMode(false);
    setSettingsOpen(false);
    setSectionPickerOpen(false);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  };

  const handleOpenTextFromList = (doc: EzberTextDocument, isHidden: boolean) => {
    if (isHidden) {
      pendingInitialJumpRef.current = 0;
      setCurrentPageIndex(0);
      setReaderScope(doc.id);
      setRevealedKeys({});
      setQuizHideMode(false);
      setSettingsOpen(false);
      setSectionPickerOpen(false);
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "instant" });
      }
      return;
    }

    const span = textPageSpanById[doc.id];
    handleOpenStitchedAt(span ? span.startIndex : 0);
  };

  const handleHorizontalScroll = () => {
    if (scrollSyncRafRef.current !== null) return;
    scrollSyncRafRef.current = window.requestAnimationFrame(() => {
      scrollSyncRafRef.current = null;
      const track = horizontalTrackRef.current;
      if (!track || track.clientWidth <= 0) return;
      const idx = Math.round(track.scrollLeft / track.clientWidth);
      const clamped = Math.max(0, Math.min(readerPages.length - 1, idx));
      setCurrentPageIndex((prev) => (prev === clamped ? prev : clamped));
    });
  };

  const handleTriggerReviewFlash = (textId: string) => {
    onIncrementTotalReview(textId);
    setJustReviewedTextId(textId);
    window.setTimeout(() => {
      setJustReviewedTextId((cur) => (cur === textId ? null : cur));
    }, 1200);
  };

  const toggleReveal = (key: string) => {
    setRevealedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const renderArabic = (text: string) =>
    showTashkeel ? text : stripArabicTashkeel(text);

  const fontSizeClass =
    fontScale === 0
      ? "text-[18px] leading-[2.05] sm:text-[20px]"
      : fontScale === 1
        ? "text-[21px] leading-[2.15] sm:text-[23px]"
        : "text-[25px] leading-[2.25] sm:text-[27px]";

  const handleCreateCustom = () => {
    const titleTr = customTitleTr.trim();
    const rawBody = customBody.trim();
    if (!titleTr || !rawBody) return;

    const lines = rawBody
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const section: EzberTextSection =
      customFormat === "poetry"
        ? {
            id: "sec-1",
            titleAr: customTitleAr.trim() || titleTr,
            titleTr: "Tam Metin",
            verses: lines.map((line, idx) => {
              const parts = line.split(/\s*(?:=|\*|\||\t|—|–)\s*/);
              return {
                number: idx + 1,
                sadr: parts[0] || line,
                ajuz: parts.slice(1).join(" ") || "",
              };
            }),
          }
        : {
            id: "sec-1",
            titleAr: customTitleAr.trim() || titleTr,
            titleTr: "Tam Metin",
            paragraphs: lines,
          };

    const doc: EzberTextDocument = {
      id: `custom-${Date.now()}`,
      titleAr: customTitleAr.trim() || titleTr,
      titleTr,
      authorAr: customAuthor.trim() || "نص خاص",
      authorTr: customAuthor.trim() || "Özel Metin",
      category: "diger",
      categoryLabelTr: "Özel Metin",
      format: customFormat,
      unitCountLabel:
        customFormat === "poetry"
          ? `${lines.length} Beyit · Manzume`
          : `${lines.length} Paragraf · Nesir`,
      descriptionTr: "Kendi eklediğin ezber ve tekrar metni.",
      accentHex: "#1D4E89",
      sections: [section],
      isCustom: true,
    };

    onAddCustomText(doc);
    setCustomTitleTr("");
    setCustomTitleAr("");
    setCustomAuthor("");
    setCustomBody("");
    setAddOpen(false);
  };

  // =================================================================
  // 1. UÇ UCA BİRLEŞİK METİN OKUYUCU (Dikey Kaydırmalı & Yatay Parmakla Kaydırma)
  // =================================================================
  if (readerScope && readerPages.length > 0) {
    const safePageIdx = Math.max(0, Math.min(readerPages.length - 1, currentPageIndex));
    const activePage = readerPages[safePageIdx];
    const activeProg = progressById[activePage.textId] ?? EMPTY_TEXT_PROGRESS;
    const remainingInText = activePage.totalPagesInText - activePage.pageInText;
    const remainingInStream = readerPages.length - activePage.globalPageNumber;
    const activeSecStatus = activeProg.sectionStatus[activePage.sectionId] ?? "none";
    const activeSecReviews = activeProg.sectionReviews[activePage.sectionId] ?? 0;
    const isStitchedMulti = readerScope === "stitched" && activeDocs.length > 1;
    const activeTheme = getTextTheme(activePage.textId, activePage.textIndex);

    const renderManuscriptPage = (page: StitchedPage, idx: number, attachVerticalRef: boolean) => {
      const prog = progressById[page.textId] ?? EMPTY_TEXT_PROGRESS;
      const secStatus = prog.sectionStatus[page.sectionId] ?? "none";
      const secMeta = STATUS_META[secStatus];
      const secRevs = prog.sectionReviews[page.sectionId] ?? 0;
      const leftInText = page.totalPagesInText - page.pageInText;
      const reviewedNow = justReviewedTextId === page.textId;
      const theme = getTextTheme(page.textId, page.textIndex);

      return (
        <article
          key={`page-${page.globalPageNumber}-${page.textId}`}
          ref={
            attachVerticalRef
              ? (el) => {
                  verticalPageRefs.current[idx] = el;
                }
              : undefined
          }
          data-page-idx={idx}
          data-reader-page={page.globalPageNumber}
          data-reader-text-id={page.textId}
          data-theme-paper={theme.paperBg}
          className="scroll-mt-36 overflow-hidden rounded-[26px] border shadow-[0_6px_22px_rgba(15,42,74,0.08)]"
          style={{
            backgroundColor: theme.outerBg,
            borderColor: theme.outerBorder,
          }}
        >
          {/* Sayfa Üst Şeridi */}
          <div
            className="flex items-center justify-between gap-2 border-b px-3.5 py-2 text-[11px] font-bold sm:px-5"
            style={{
              backgroundColor: theme.stripBg,
              borderColor: theme.stripBorder,
              color: theme.headerMetaText,
            }}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: page.textAccentHex }}
                aria-hidden="true"
              />
              <span className="truncate font-extrabold text-[#0F2A4A]">
                {page.textTitleTr}
              </span>
            </span>

            <span className="shrink-0 text-[11px] font-semibold opacity-90">
              {leftInText > 0
                ? `Metinde ${leftInText} sayfa kaldı`
                : "Metin sonu"}
            </span>

            <span
              className="inline-flex h-6 min-w-[28px] shrink-0 items-center justify-center rounded-full bg-white/90 px-2 text-[11px] font-black shadow-xs"
              style={{ color: theme.badgeText }}
            >
              {page.globalPageNumber}
            </span>
          </div>

          {/* Çift Çerçeveli Klasik Risâle Sayfa Gövdesi */}
          <div className="p-2.5 sm:p-4">
            <div
              className="rounded-2xl border-[1.5px] p-[3px]"
              style={{ borderColor: theme.frameOuterBorder }}
            >
              <div
                className="min-h-[380px] rounded-[13px] border px-4 py-5 sm:min-h-[450px] sm:px-7 sm:py-7"
                style={{
                  borderColor: theme.frameInnerBorder,
                  backgroundColor: theme.paperBg,
                }}
              >
                {/* Yeni Metin Başlangıcı Bandı (Uç uca geçişte hangi metne geçildiği net görünür) */}
                {page.isTextStart && (
                  <div
                    className="mb-4 rounded-2xl border px-4 py-3 text-center"
                    style={{
                      backgroundColor: theme.coverBg,
                      borderColor: theme.stripBorder,
                      borderTopWidth: "3px",
                      borderTopColor: page.textAccentHex,
                    }}
                  >
                    <span
                      className="inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white"
                      style={{ backgroundColor: page.textAccentHex }}
                    >
                      {isStitchedMulti
                        ? `${page.textIndex + 1}. Metin · ${page.textCategoryLabel}`
                        : page.textCategoryLabel}
                    </span>
                    <h2
                      dir="rtl"
                      className="mt-1.5 font-arabic text-2xl font-bold text-[#0F2A4A] sm:text-3xl"
                    >
                      {renderArabic(page.textTitleAr)}
                    </h2>
                    <p className="mt-0.5 text-xs font-extrabold text-[#1D4E89]">
                      {page.textTitleTr} ·{" "}
                      <span className="font-semibold text-[#475569]">
                        {page.textAuthorTr}
                      </span>
                    </p>
                  </div>
                )}

                {/* Bölüm Başlangıcı */}
                {page.isSectionStart && (
                  <div
                    className="mb-5 border-b pb-3.5 text-center"
                    style={{ borderColor: theme.dividerColor }}
                  >
                    <h3
                      dir="rtl"
                      className="font-arabic text-xl font-bold leading-relaxed text-[#0F2A4A] sm:text-2xl"
                    >
                      {renderArabic(page.sectionTitleAr)}
                    </h3>
                    {page.sectionTitleTr && (
                      <p
                        className="mt-0.5 text-xs font-bold"
                        style={{ color: theme.headerMetaText }}
                      >
                        {page.sectionTitleTr}
                      </p>
                    )}

                    <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => onCycleSectionStatus(page.textId, page.sectionId)}
                        title={secMeta.nextHint}
                        className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-extrabold transition-colors ${secMeta.badgeClass}`}
                      >
                        {secStatus === "memorized" && (
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{secMeta.label}</span>
                      </button>

                      <div className="inline-flex items-center overflow-hidden rounded-full border border-black/10 bg-white/80">
                        <button
                          type="button"
                          onClick={() =>
                            onAdjustSectionReview(page.textId, page.sectionId, -1)
                          }
                          disabled={secRevs <= 0}
                          aria-label="Bölüm tekrarını azalt"
                          className="px-2 py-1 text-[#5B6B7C] disabled:opacity-30"
                        >
                          <Minus className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <span className="min-w-[32px] text-center text-[11px] font-black text-[#0F2A4A]">
                          {secRevs}×
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onAdjustSectionReview(page.textId, page.sectionId, 1)
                          }
                          aria-label="Bölüm tekrarını artır"
                          className="px-2 py-1 text-[#1D4E89]"
                        >
                          <Plus className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Manzume (Beyitler) veya Nesir (Paragraflar) */}
                {page.verses && page.verses.length > 0 ? (
                  <div dir="rtl">
                    {page.verses.map((v, vIdx) => {
                      const revealKey = `${page.globalPageNumber}-v-${vIdx}`;
                      const hiddenAjuz = quizHideMode && !revealedKeys[revealKey];

                      return (
                        <div
                          key={revealKey}
                          className="grid grid-cols-1 gap-1.5 border-b py-2.5 last:border-b-0 sm:grid-cols-[2.2rem_1fr_auto_1fr] sm:items-baseline sm:gap-3 sm:py-3"
                          style={{ borderColor: theme.dividerColor }}
                        >
                          <span
                            className="inline-flex h-6 w-7 shrink-0 items-center justify-center rounded-lg font-sans text-[11px] font-extrabold"
                            style={{
                              backgroundColor: theme.badgeBg,
                              color: theme.badgeText,
                            }}
                          >
                            {v.number ?? vIdx + 1}
                          </span>

                          <p
                            className={`font-arabic font-medium text-[#0F2A4A] ${fontSizeClass}`}
                          >
                            {renderArabic(v.sadr)}
                          </p>

                          <span
                            aria-hidden="true"
                            className="hidden select-none text-xs sm:inline"
                            style={{ color: theme.frameOuterBorder }}
                          >
                            ❖
                          </span>

                          {v.ajuz ? (
                            <button
                              type="button"
                              onClick={() => {
                                if (quizHideMode) toggleReveal(revealKey);
                              }}
                              className={`text-start font-arabic font-medium transition-all ${fontSizeClass} ${
                                quizHideMode
                                  ? "cursor-pointer rounded-xl px-2 py-0.5 hover:bg-white/70"
                                  : "cursor-text"
                              } ${
                                hiddenAjuz
                                  ? "select-none text-transparent blur-[6px]"
                                  : "text-[#0F2A4A]"
                              } max-sm:pe-1 max-sm:ps-6 max-sm:text-end`}
                              style={
                                hiddenAjuz
                                  ? { backgroundColor: theme.badgeBg }
                                  : undefined
                              }
                            >
                              {renderArabic(v.ajuz)}
                            </button>
                          ) : (
                            <span />
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div dir="rtl" className="space-y-4">
                    {(page.paragraphs ?? []).map((para, pIdx) => {
                      const revealKey = `${page.globalPageNumber}-p-${pIdx}`;
                      const hiddenPara = quizHideMode && !revealedKeys[revealKey];

                      return (
                        <div
                          key={revealKey}
                          onClick={() => {
                            if (quizHideMode) toggleReveal(revealKey);
                          }}
                          className={`rounded-2xl font-arabic font-medium transition-all ${fontSizeClass} ${
                            quizHideMode
                              ? "cursor-pointer border border-dashed p-3 hover:bg-white/60"
                              : ""
                          } ${
                            hiddenPara
                              ? "select-none text-transparent blur-[6px]"
                              : "text-[#0F2A4A]"
                          }`}
                          style={
                            quizHideMode
                              ? {
                                  borderColor: theme.frameInnerBorder,
                                  backgroundColor: hiddenPara
                                    ? theme.badgeBg
                                    : undefined,
                                }
                              : undefined
                          }
                        >
                          {renderArabic(para)}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Her Metnin Son Sayfasında Hızlı "+1 Tekrar" */}
                {page.isTextEnd && (
                  <div
                    className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t pt-3.5"
                    style={{ borderColor: theme.dividerColor }}
                  >
                    <span
                      className="text-[11px] font-bold"
                      style={{ color: theme.headerMetaText }}
                    >
                      {page.textTitleTr} tamamlandı ({prog.totalReviews}× tekrar)
                    </span>
                    <button
                      type="button"
                      onClick={() => handleTriggerReviewFlash(page.textId)}
                      className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-black transition-all active:scale-95 ${
                        reviewedNow
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-black/15 bg-white text-[#0F2A4A] shadow-xs hover:brightness-95"
                      }`}
                    >
                      {reviewedNow ? (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>+1 Tekrar Kaydet</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </article>
      );
    };

    return (
      <div className="space-y-3">
        {/* Üst Yapışkan Okuyucu Başlığı — Aktif Metnin Rengine Göre Yumuşak Değişir */}
        <div
          className="sticky top-2 z-30 rounded-[26px] border p-2.5 shadow-[0_8px_24px_rgba(15,42,74,0.14)] backdrop-blur-md transition-colors duration-300 sm:p-3"
          style={{
            borderColor: activeTheme.headerBorder,
            backgroundImage: `linear-gradient(to bottom, ${activeTheme.headerFrom}, ${activeTheme.headerTo})`,
          }}
        >
          {/* Üst Satır: [ Geri ]  Aktif Metin & Sayfa Durumu  [ Göz | Ayarlar ] */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setReaderScope(null)}
              className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-[#FFFDF9]/95 px-3.5 text-xs font-black text-[#0F2A4A] shadow-sm transition-transform hover:brightness-105 active:scale-95"
            >
              <ChevronLeft className="h-4 w-4 -ms-1" aria-hidden="true" />
              Geri
            </button>

            <div className="min-w-0 flex-1 text-center">
              <p className="truncate text-sm font-black leading-tight text-[#0F2A4A]">
                {activePage.textTitleTr}
              </p>
              <p
                className="truncate text-[11px] font-bold"
                style={{ color: activeTheme.headerMetaText }}
              >
                Sayfa {activePage.globalPageNumber}/{readerPages.length} ·{" "}
                {remainingInText > 0
                  ? `Metinde ${remainingInText} sayfa kaldı`
                  : remainingInStream > 0
                    ? `Sıradaki metne geçiş · ${remainingInStream} sayfa kaldı`
                    : "Akış sonu"}
              </p>
            </div>

            <div className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#FFFDF9]/95 p-1 shadow-sm">
              <button
                type="button"
                onClick={() => {
                  setQuizHideMode((v) => !v);
                  setRevealedKeys({});
                }}
                aria-pressed={quizHideMode}
                aria-label={quizHideMode ? "Metni göster" : "Metni gizle (Ezber sına)"}
                title={quizHideMode ? "Metni göster" : "Metni gizle (Ezber sına)"}
                className={`inline-flex h-7 w-8 items-center justify-center rounded-full transition-colors ${
                  quizHideMode
                    ? "bg-[#0F2A4A] text-[#F4CC76]"
                    : "text-[#5E4315] hover:bg-[#F5E8C7]"
                }`}
              >
                {quizHideMode ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setSettingsOpen((v) => !v)}
                aria-expanded={settingsOpen}
                aria-label="Okuyucu ayarları"
                title="Okuyucu ayarları"
                className={`inline-flex h-7 w-8 items-center justify-center rounded-full transition-colors ${
                  settingsOpen
                    ? "bg-[#1D4E89] text-white"
                    : "text-[#5E4315] hover:bg-[#F5E8C7]"
                }`}
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Alt Satır: [ Metin / Bölüm Seç ]  +  [ Kaydırmalı | Parmakla Sayfa ] */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setSectionPickerOpen(true)}
              className="inline-flex min-w-0 flex-1 items-center justify-between gap-1.5 rounded-full bg-[#FFFDF9]/85 px-3 py-1.5 text-start text-xs font-extrabold text-[#4E3812] shadow-xs transition-colors hover:bg-[#FFFDF9]"
            >
              <span className="truncate">
                {isStitchedMulti
                  ? `${activePage.textIndex + 1}/${activeDocs.length} · `
                  : ""}
                Bölüm {activePage.sectionIndex + 1}/{activePage.totalSectionsInText}
              </span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>

            <div
              role="radiogroup"
              aria-label="Okuma düzeni"
              className="inline-flex shrink-0 items-center rounded-full bg-[#FFFDF9]/90 p-0.5 shadow-xs"
            >
              <button
                type="button"
                role="radio"
                aria-checked={readingMode === "scroll"}
                onClick={() => {
                  pendingInitialJumpRef.current = safePageIdx;
                  onSetReadingMode("scroll");
                }}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-black transition-all ${
                  readingMode === "scroll"
                    ? "bg-[#1D4E89] text-white shadow-xs"
                    : "text-[#6B5020] hover:text-[#0F2A4A]"
                }`}
              >
                <ScrollText className="h-3 w-3" aria-hidden="true" />
                <span>Kaydırmalı</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={readingMode === "paged"}
                onClick={() => {
                  pendingInitialJumpRef.current = safePageIdx;
                  onSetReadingMode("paged");
                }}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-black transition-all ${
                  readingMode === "paged"
                    ? "bg-[#1D4E89] text-white shadow-xs"
                    : "text-[#6B5020] hover:text-[#0F2A4A]"
                }`}
              >
                <Hand className="h-3 w-3" aria-hidden="true" />
                <span>Parmakla Sayfa</span>
              </button>
            </div>
          </div>

          {/* Ayarlar Açılır Paneli */}
          {settingsOpen && (
            <div className="mt-2.5 space-y-2.5 rounded-2xl border border-[#DFCEAE] bg-[#FFFDF9] p-3 text-xs shadow-lg">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-extrabold text-[#0F2A4A]">Hareke (تشكيل)</span>
                <button
                  type="button"
                  onClick={() => setShowTashkeel((v) => !v)}
                  aria-pressed={showTashkeel}
                  className={`rounded-full px-3 py-1 font-arabic text-xs font-bold transition-colors ${
                    showTashkeel
                      ? "bg-[#1D4E89] text-white"
                      : "border border-[#DFCEAE] bg-[#FAF6EE] text-[#5B6B7C]"
                  }`}
                >
                  {showTashkeel ? "تشكيل · Açık" : "تشكيل · Kapalı"}
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-extrabold text-[#0F2A4A]">Yazı Boyutu</span>
                <div className="inline-flex items-center gap-1 rounded-full border border-[#DFCEAE] bg-[#FAF6EE] p-0.5">
                  {(["Küçük", "Orta", "Büyük"] as const).map((lbl, idx) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => setFontScale(idx as 0 | 1 | 2)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold transition-colors ${
                        fontScale === idx
                          ? "bg-[#0F2A4A] text-white"
                          : "text-[#5B6B7C] hover:text-[#0F2A4A]"
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE5D1] pt-2.5">
                <div className="text-[11px] font-bold text-[#5B6B7C]">
                  {activePage.textTitleTr}:{" "}
                  <strong className="text-[#0F2A4A]">
                    {activeProg.totalReviews}×
                  </strong>{" "}
                  · Bölüm:{" "}
                  <strong className="text-[#0F2A4A]">
                    {STATUS_META[activeSecStatus].label}
                  </strong>{" "}
                  ({activeSecReviews}×)
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleTriggerReviewFlash(activePage.textId)}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-black transition-all ${
                      justReviewedTextId === activePage.textId
                        ? "bg-emerald-600 text-white"
                        : "bg-[#F4CC76] text-[#0F2A4A] hover:brightness-105"
                    }`}
                  >
                    {justReviewedTextId === activePage.textId ? (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>+1 Tekrar</span>
                  </button>

                  {activePage.textIsCustom && (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteCustomText(activePage.textId);
                        setReaderScope(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-700"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      Sil
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Ezber Sınama İpucu */}
        {quizHideMode && (
          <div className="flex items-center gap-2 rounded-2xl border border-[#E5A93C]/70 bg-[#FDF4DD] px-3.5 py-2 text-xs font-bold text-[#7A530B]">
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {activePage.textFormat === "poetry"
                ? "Ezber Sınama açık: Sol mısralar gizlendi. Kontrol için mısraya dokun."
                : "Ezber Sınama açık: Paragraflar gizlendi. Kontrol için paragrafa dokun."}
            </span>
          </div>
        )}

        {/* =======================================================
            MOD 1: DİKEY KAYDIRMALI (TÜM GÖRÜNÜR METİNLER UÇ UCA)
           ======================================================= */}
        {readingMode === "scroll" ? (
          <div data-reading-mode="scroll" className="space-y-4">
            {readerPages.map((page, idx) => renderManuscriptPage(page, idx, true))}
          </div>
        ) : (
          /* =======================================================
             MOD 2: GERÇEK PARMAKLA KAYDIRMALI SAYFA GEÇİŞİ (60FPS SCROLL-SNAP)
             ======================================================= */
          <div data-reading-mode="paged" className="space-y-3">
            {/* Yatay Parmakla Kaydırma Şeridi (Scroll-Snap — Tüm Görünür Metinler Uç Uca) */}
            <div
              ref={horizontalTrackRef}
              onScroll={handleHorizontalScroll}
              onPointerDown={(e) => {
                if (e.pointerType !== "mouse") return;
                const track = horizontalTrackRef.current;
                if (!track) return;
                mouseDragRef.current = {
                  active: true,
                  startX: e.clientX,
                  startScrollLeft: track.scrollLeft,
                };
              }}
              onPointerMove={(e) => {
                if (!mouseDragRef.current.active || e.pointerType !== "mouse") return;
                const track = horizontalTrackRef.current;
                if (!track) return;
                const dx = e.clientX - mouseDragRef.current.startX;
                track.scrollLeft = mouseDragRef.current.startScrollLeft - dx;
              }}
              onPointerUp={() => {
                mouseDragRef.current.active = false;
              }}
              onPointerLeave={() => {
                mouseDragRef.current.active = false;
              }}
              data-swipe-pager="true"
              className="flex w-full snap-x snap-mandatory items-start overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              style={{ WebkitOverflowScrolling: "touch", touchAction: "pan-x pan-y" }}
            >
              {readerPages.map((page, idx) => {
                // Akıcı 60fps parmakla kaydırma için aktif sayfanın +-2 komşusunu tam çiz, uzak sayfaları hafif tut
                const isNearby = Math.abs(idx - safePageIdx) <= 2;
                const slideTheme = getTextTheme(page.textId, page.textIndex);
                return (
                  <div
                    key={`slide-${page.globalPageNumber}`}
                    data-swipe-slide={page.globalPageNumber}
                    className="w-full shrink-0 snap-center snap-always px-0.5"
                  >
                    {isNearby ? (
                      renderManuscriptPage(page, idx, false)
                    ) : (
                      <div
                        className="min-h-[420px] rounded-[26px] border opacity-75"
                        style={{
                          backgroundColor: slideTheme.outerBg,
                          borderColor: slideTheme.outerBorder,
                        }}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Alt Sayfa Çevirme Çubuğu + Parmakla Kaydırma İpucu */}
            <div className="rounded-3xl border-2 border-[#DFCEAE] bg-[#FFFDF9] p-3 shadow-sm">
              <div className="mb-2 flex items-center justify-between text-[11px] font-bold text-[#6E5B3E]">
                <span className="inline-flex items-center gap-1">
                  <Hand className="h-3.5 w-3.5 text-[#1D4E89]" aria-hidden="true" />
                  <span>Parmakla sağa / sola kaydırarak sayfa çevir</span>
                </span>
                <span className="font-black text-[#0F2A4A]">
                  {safePageIdx + 1} / {readerPages.length}
                </span>
              </div>

              <div className="mb-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EFE6D6]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#2F70B5] to-[#1D4E89] transition-all duration-200"
                  style={{
                    width: `${Math.round(
                      ((safePageIdx + 1) / Math.max(1, readerPages.length)) * 100,
                    )}%`,
                  }}
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => scrollToPageIndex(safePageIdx - 1, "smooth")}
                  disabled={safePageIdx <= 0}
                  className="inline-flex items-center gap-1 rounded-2xl border border-[#DFCEAE] bg-[#FAF6EE] px-3.5 py-2 text-xs font-extrabold text-[#0F2A4A] transition-colors hover:bg-[#F2E9D8] disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  <span>Önceki</span>
                </button>

                <span className="truncate text-center text-[11px] font-extrabold text-[#1D4E89]">
                  {activePage.textTitleTr} ({activePage.pageInText}/
                  {activePage.totalPagesInText})
                </span>

                <button
                  type="button"
                  onClick={() => scrollToPageIndex(safePageIdx + 1, "smooth")}
                  disabled={safePageIdx >= readerPages.length - 1}
                  className="inline-flex items-center gap-1 rounded-2xl border-2 border-[#5D95CE]/70 bg-gradient-to-b from-[#2F70B5] via-[#1D4E89] to-[#163B68] px-4 py-2 text-xs font-extrabold text-white shadow-[0_3px_0_#0F2A4A] active:translate-y-0.5 disabled:opacity-40"
                >
                  <span>Sonraki</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 2. Fotoğraf Stili "Metin / Bölüm Seç" Atlama Penceresi */}
        {sectionPickerOpen && (
          <div
            onClick={() => setSectionPickerOpen(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2A4A]/45 px-4 py-8 backdrop-blur-[2px]"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Metin ve Bölüm Seç"
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[82dvh] w-full max-w-md flex-col overflow-hidden rounded-[28px] border-2 border-[#E0C88F] bg-[#F7F1E3] shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[#E5D5AE] bg-gradient-to-b from-[#F8E4AF] to-[#F1D58E] px-4 py-3">
                <button
                  type="button"
                  onClick={() => setSectionPickerOpen(false)}
                  className="rounded-full bg-[#FFFDF9] px-3 py-1 text-xs font-black text-[#0F2A4A] shadow-xs"
                >
                  Kapat
                </button>
                <h3 className="text-sm font-black text-[#0F2A4A]">
                  Metin & Bölüm Seç
                </h3>
                <span className="w-12" />
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-3.5">
                {activeDocs.map((doc) => {
                  const prog = progressById[doc.id] ?? EMPTY_TEXT_PROGRESS;
                  return (
                    <div key={doc.id} className="space-y-2">
                      <div className="flex items-center justify-between px-2">
                        <span className="flex items-center gap-1.5 text-xs font-black text-[#0F2A4A]">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: doc.accentHex }}
                            aria-hidden="true"
                          />
                          {doc.titleTr}
                        </span>
                        <span className="text-[10px] font-bold text-[#6E5B3E]">
                          {doc.sections.length} bölüm
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        {doc.sections.map((sec, sIdx) => {
                          const targetIdx = readerPages.findIndex(
                            (p) => p.textId === doc.id && p.sectionId === sec.id,
                          );
                          const isCurrent =
                            activePage.textId === doc.id &&
                            activePage.sectionId === sec.id;
                          const st = prog.sectionStatus[sec.id] ?? "none";

                          return (
                            <button
                              key={`${doc.id}-${sec.id}`}
                              type="button"
                              onClick={() => {
                                setSectionPickerOpen(false);
                                if (targetIdx >= 0) {
                                  scrollToPageIndex(targetIdx, "smooth");
                                }
                              }}
                              className={`flex w-full items-center justify-between gap-3 rounded-full border px-4 py-2.5 text-start transition-all ${
                                isCurrent
                                  ? "border-[#1D4E89] bg-[#EEF5FC] shadow-sm"
                                  : "border-[#E7DCC7] bg-[#FFFDF9] hover:border-[#C88E26]"
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-xs font-extrabold text-[#0F2A4A] sm:text-sm">
                                  {sIdx + 1}. {sec.titleTr || sec.titleAr}
                                </p>
                                <p
                                  dir="rtl"
                                  className="truncate font-arabic text-xs font-semibold text-[#6E5B3E]"
                                >
                                  {sec.titleAr}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-1.5">
                                {targetIdx >= 0 && (
                                  <span className="rounded-full bg-[#FAF2E1] px-2 py-0.5 text-[10px] font-extrabold text-[#9A6B1A]">
                                    s.{targetIdx + 1}
                                  </span>
                                )}
                                {st === "memorized" && (
                                  <CheckCircle2
                                    className="h-4 w-4 text-emerald-600"
                                    aria-hidden="true"
                                  />
                                )}
                                <ChevronRight
                                  className="h-4 w-4 text-[#8A7960]"
                                  aria-hidden="true"
                                />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =================================================================
  // 2. METİN LİSTESİ (Hap Satırlar + En Solda 3 Çizgi Tutamağı + Yerinde Silikleştirme)
  // =================================================================
  const renderPillRow = (doc: EzberTextDocument, isHidden: boolean, rowIdx: number) => {
    const prog = progressById[doc.id] ?? EMPTY_TEXT_PROGRESS;
    const memCount = doc.sections.filter(
      (s) => prog.sectionStatus[s.id] === "memorized",
    ).length;
    const span = !isHidden ? textPageSpanById[doc.id] : undefined;
    const theme = getTextTheme(doc.id, rowIdx);
    const isDraggingThis = dragState?.id === doc.id;
    const dragOffsetY = isDraggingThis
      ? dragState.currentY - dragState.anchorY
      : 0;

    return (
      <div
        key={doc.id}
        ref={(el) => {
          rowRefs.current[doc.id] = el;
        }}
        data-metin-row={doc.id}
        data-metin-hidden={isHidden ? "true" : "false"}
        data-metin-dragging={isDraggingThis ? "true" : "false"}
        className={`relative flex items-center gap-1.5 rounded-full border px-2 py-1.5 sm:gap-2 sm:px-3 sm:py-2 ${
          isDraggingThis
            ? "z-20 select-none shadow-[0_12px_28px_rgba(15,42,74,0.18)] ring-2 ring-[#1D4E89]/35"
            : "transition-all"
        } ${
          isHidden
            ? "border-dashed border-[#D7C9B0] bg-[#F5EFE2]/70"
            : "shadow-[0_3px_12px_rgba(15,42,74,0.05)] hover:brightness-[0.985]"
        }`}
        style={{
          ...(!isHidden
            ? {
                backgroundColor: theme.paperBg,
                borderColor: theme.outerBorder,
              }
            : {}),
          ...(isDraggingThis
            ? {
                transform: `translateY(${dragOffsetY}px) scale(1.015)`,
              }
            : {}),
        }}
      >
        {/* En Soldaki Yatay Üç Çizgi — Basılı Tutup Yukarı/Aşağı Sıra Değiştir */}
        <button
          type="button"
          data-drag-handle={doc.id}
          onPointerDown={(e) => startHandleDrag(e, doc.id)}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp") {
              e.preventDefault();
              handleMoveByKeyboard(doc.id, -1);
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              handleMoveByKeyboard(doc.id, 1);
            }
          }}
          aria-label={`${doc.titleTr} sırasını değiştir (yukarı/aşağı sürükle)`}
          title="Basılı tutup yukarı veya aşağı sürükleyerek sırayı değiştir"
          style={{ touchAction: "none" }}
          className={`inline-flex h-9 w-8 shrink-0 select-none items-center justify-center rounded-full transition-colors ${
            isDraggingThis
              ? "cursor-grabbing bg-[#1D4E89]/15 text-[#1D4E89]"
              : isHidden
                ? "cursor-grab text-[#9A8B74]/60 hover:bg-black/5 hover:text-[#5B6B7C]"
                : "cursor-grab text-[#8A7960] hover:bg-black/5 hover:text-[#0F2A4A]"
          }`}
        >
          <Menu className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => handleOpenTextFromList(doc, isHidden)}
          className={`flex min-w-0 flex-1 items-center justify-between gap-2 rounded-full px-2 py-1.5 text-start transition-opacity hover:bg-[#FAF6EE]/70 sm:px-3 ${
            isHidden ? "opacity-40" : ""
          }`}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: doc.accentHex }}
                aria-hidden="true"
              />
              <span className="truncate text-[14px] font-extrabold text-[#0F2A4A] sm:text-[15px]">
                {doc.titleTr}
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 ps-4.5 text-[11px] font-semibold text-[#6E5E46]">
              <span dir="rtl" className="font-arabic text-xs">
                {doc.titleAr}
              </span>
              {span && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-bold text-[#9A6B1A]">
                    s.{span.startPage}–{span.startPage + span.pageCount - 1}
                  </span>
                </>
              )}
              {prog.totalReviews > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-extrabold text-[#1D4E89]">
                    {prog.totalReviews}× tekrar
                  </span>
                </>
              )}
              {memCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-extrabold text-emerald-700">
                    {memCount}/{doc.sections.length} bölüm
                  </span>
                </>
              )}
            </div>
          </div>
        </button>

        {/* Göz İkonu — Satırı olduğu yerde silikleştirir ve uç uca akıştan çıkarır */}
        <button
          type="button"
          onClick={() => onToggleHideText(doc.id)}
          aria-pressed={isHidden}
          aria-label={
            isHidden
              ? `${doc.titleTr} metnini yeniden aktif et`
              : `${doc.titleTr} metnini silikleştir`
          }
          title={
            isHidden
              ? "Aktif et (uç uca akışa dahil et)"
              : "Silikleştir (uç uca akıştan çıkar)"
          }
          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-colors ${
            isHidden
              ? "border-[#D7C9B0] bg-white/80 text-[#7A6A53] hover:border-[#1D4E89]/50 hover:bg-[#EEF5FC] hover:text-[#1D4E89]"
              : "border-[#EAE0CE] bg-[#FAF6EE] text-[#7A6A53] hover:border-[#C88E26] hover:bg-[#FDF4DD] hover:text-[#0F2A4A]"
          }`}
        >
          {isHidden ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={() => handleOpenTextFromList(doc, isHidden)}
          aria-label={`${doc.titleTr} metnini aç`}
          className={`inline-flex h-9 w-7 shrink-0 items-center justify-center text-[#8A7960] transition-transform hover:translate-x-0.5 hover:text-[#0F2A4A] ${
            isHidden ? "opacity-40" : ""
          }`}
        >
          <ChevronRight className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* Uç Uca Birleşik Okuma Başlatma Kartı */}
      {visibleTexts.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[26px] border-2 border-[#DFC793] bg-gradient-to-r from-[#FDF4DD] via-[#FAF2DC] to-[#FFFDF9] p-3 shadow-sm sm:px-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-black text-[#0F2A4A] sm:text-sm">
              Uç Uca Metin Akışı ({visibleTexts.length} metin ·{" "}
              {visibleStitchedPages.length} sayfa)
            </p>
            <p className="text-[11px] font-semibold text-[#6E5B3E]">
              Gözü açık tüm metinler bu sırayla art arda eklenir; tek akışta kesintisiz tekrar et.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleOpenStitchedAt(0)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border-2 border-[#5D95CE]/70 bg-gradient-to-b from-[#2F70B5] via-[#1D4E89] to-[#163B68] px-4 py-2 text-xs font-black text-white shadow-[0_3px_0_#0F2A4A] transition-all hover:brightness-110 active:translate-y-0.5"
          >
            <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            <span>Uç Uca Oku</span>
          </button>
        </div>
      )}

      {/* Üst İnce Başlık & Okuma Modu Seçici */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-[#1D4E89]" aria-hidden="true" />
          <span className="text-xs font-black uppercase tracking-wider text-[#5B6B7C]">
            Metinler ({visibleTexts.length}/{texts.length})
          </span>
        </div>

        <div
          role="radiogroup"
          aria-label="Varsayılan okuma modu"
          className="inline-flex items-center rounded-full border border-[#DFCEAE] bg-[#FFFDF9] p-0.5 shadow-xs"
        >
          <button
            type="button"
            role="radio"
            aria-checked={readingMode === "scroll"}
            onClick={() => onSetReadingMode("scroll")}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-extrabold transition-colors ${
              readingMode === "scroll"
                ? "bg-[#1D4E89] text-white"
                : "text-[#5B6B7C] hover:text-[#0F2A4A]"
            }`}
          >
            <ScrollText className="h-3 w-3" aria-hidden="true" />
            <span>Kaydırmalı</span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={readingMode === "paged"}
            onClick={() => onSetReadingMode("paged")}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-extrabold transition-colors ${
              readingMode === "paged"
                ? "bg-[#1D4E89] text-white"
                : "text-[#5B6B7C] hover:text-[#0F2A4A]"
            }`}
          >
            <Hand className="h-3 w-3" aria-hidden="true" />
            <span>Parmakla Sayfa</span>
          </button>
        </div>
      </div>

      {/* Tüm Metinler — Tek Liste, En Solda 3 Çizgiyle Sıralama, Göz İkonuyla Yerinde Silikleştirme */}
      <div className="space-y-2.5">
        {orderedListTexts.map((doc, idx) =>
          renderPillRow(doc, hiddenSet.has(doc.id), idx),
        )}
      </div>

      {/* Yeni Özel Metin Ekle */}
      <div className="flex justify-center pt-2">
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#C88E26] bg-gradient-to-b from-[#F9E2AA] via-[#EFC264] to-[#DDA136] px-5 py-2 text-xs font-black text-[#0F2A4A] shadow-[0_3px_0_#9A6B1A] transition-all hover:brightness-105 active:translate-y-0.5"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Yeni Metin Ekle
        </button>
      </div>

      {/* Özel Metin Ekleme Modalı */}
      {addOpen && (
        <div
          onClick={() => setAddOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2A4A]/50 px-4 py-8 backdrop-blur-[2px]"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-custom-ezber-title"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border-2 border-[#E5A93C] bg-[#FAF6EE] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E7DCC7] bg-[#0F2A4A] px-4 py-3 text-white">
              <h3 id="add-custom-ezber-title" className="text-sm font-black">
                Yeni Ezber Metni Ekle
              </h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                aria-label="Kapat"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/15 hover:bg-white/25"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-extrabold text-[#0F2A4A]">
                    Metin Adı (Türkçe) *
                  </label>
                  <input
                    type="text"
                    value={customTitleTr}
                    onChange={(e) => setCustomTitleTr(e.target.value)}
                    placeholder="Örn: Erbaîn-i Nevevî"
                    className="mt-1 w-full rounded-xl border border-[#DFCEAE] bg-white px-3 py-2 text-xs font-semibold text-[#0F2A4A] outline-none focus:border-[#1D4E89]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-extrabold text-[#0F2A4A]">
                    Arapça Başlık
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={customTitleAr}
                    onChange={(e) => setCustomTitleAr(e.target.value)}
                    placeholder="الأربعون النووية"
                    className="mt-1 w-full rounded-xl border border-[#DFCEAE] bg-white px-3 py-2 font-arabic text-sm text-[#0F2A4A] outline-none focus:border-[#1D4E89]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-extrabold text-[#0F2A4A]">
                    Müellif (İsteğe Bağlı)
                  </label>
                  <input
                    type="text"
                    value={customAuthor}
                    onChange={(e) => setCustomAuthor(e.target.value)}
                    placeholder="İmam Nevevî"
                    className="mt-1 w-full rounded-xl border border-[#DFCEAE] bg-white px-3 py-2 text-xs font-semibold text-[#0F2A4A] outline-none focus:border-[#1D4E89]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-extrabold text-[#0F2A4A]">
                    Biçim
                  </label>
                  <div className="mt-1 grid grid-cols-2 gap-1 rounded-xl border border-[#DFCEAE] bg-white p-1">
                    <button
                      type="button"
                      onClick={() => setCustomFormat("prose")}
                      className={`rounded-lg py-1.5 text-[11px] font-extrabold ${
                        customFormat === "prose"
                          ? "bg-[#1D4E89] text-white"
                          : "text-[#5B6B7C]"
                      }`}
                    >
                      Nesir
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomFormat("poetry")}
                      className={`rounded-lg py-1.5 text-[11px] font-extrabold ${
                        customFormat === "poetry"
                          ? "bg-[#1D4E89] text-white"
                          : "text-[#5B6B7C]"
                      }`}
                    >
                      Manzume
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-extrabold text-[#0F2A4A]">
                  Metin İçeriği *{" "}
                  {customFormat === "poetry" && (
                    <span className="font-semibold text-[#5B6B7C]">
                      (Mısraları = veya * ile ayırabilirsin)
                    </span>
                  )}
                </label>
                <textarea
                  rows={7}
                  dir="rtl"
                  value={customBody}
                  onChange={(e) => setCustomBody(e.target.value)}
                  placeholder="Metni buraya yapıştır..."
                  className="mt-1 w-full rounded-xl border border-[#DFCEAE] bg-white p-3 font-arabic text-base leading-relaxed text-[#0F2A4A] outline-none focus:border-[#1D4E89]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="rounded-xl border border-[#DFCEAE] bg-white px-4 py-2 text-xs font-extrabold text-[#5B6B7C]"
                >
                  İptal
                </button>
                <button
                  type="button"
                  onClick={handleCreateCustom}
                  disabled={!customTitleTr.trim() || !customBody.trim()}
                  className="rounded-xl border-2 border-[#5D95CE]/70 bg-[#1D4E89] px-4 py-2 text-xs font-extrabold text-white disabled:opacity-45"
                >
                  Metni Kaydet
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
