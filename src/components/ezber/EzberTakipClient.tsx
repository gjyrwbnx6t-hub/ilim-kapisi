"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookOpenCheck, Grid3X3, ScrollText } from "lucide-react";
import { BUILTIN_EZBER_TEXTS } from "@/data/ezber";
import MetinTekrarPanel from "@/components/ezber/MetinTekrarPanel";
import QuranGridPanel from "@/components/ezber/QuranGridPanel";
import {
  createEmptyEzberStore,
  EMPTY_TEXT_PROGRESS,
  EZBER_STORAGE_KEY,
  normalizeEzberStore,
  QURAN_TOTAL_PAGES,
  type EzberReadingMode,
  type EzberStore,
  type EzberTextDocument,
  type SectionMemStatus,
} from "@/lib/ezber-types";

type ActiveTab = "metinler" | "kuran";

function getLocalDateIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export default function EzberTakipClient() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("metinler");
  const [store, setStore] = useState<EzberStore>(() => createEmptyEzberStore());
  const [hydrated, setHydrated] = useState(false);

  const saveTimerRef = useRef<number | null>(null);
  const latestStoreRef = useRef<EzberStore>(store);
  latestStoreRef.current = store;

  // 1. Yerel depolamadan ve varsa sunucudan yükle
  useEffect(() => {
    let localStore = createEmptyEzberStore();
    try {
      const raw = window.localStorage.getItem(EZBER_STORAGE_KEY);
      if (raw) {
        localStore = normalizeEzberStore(JSON.parse(raw));
        setStore(localStore);
      }
    } catch {
      // yoksay
    }
    setHydrated(true);

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/ezber-takip/record", { cache: "no-store" });
        if (cancelled || res.status === 204 || !res.ok) return;
        const payload = (await res.json()) as {
          data?: unknown;
          updatedAt?: string | null;
        };
        if (!payload.data) return;
        const remoteStore = normalizeEzberStore(payload.data);
        const localTime = Date.parse(localStore.updatedAt || "") || 0;
        const remoteTime =
          Date.parse(payload.updatedAt || remoteStore.updatedAt || "") || 0;

        const hasLocalData =
          Object.keys(localStore.texts).length > 0 ||
          Object.keys(localStore.quranPages).length > 0 ||
          localStore.customTexts.length > 0 ||
          localStore.hiddenTextIds.length > 0 ||
          localStore.textOrder.length > 0;

        if (!hasLocalData || remoteTime > localTime) {
          setStore(remoteStore);
          try {
            window.localStorage.setItem(
              EZBER_STORAGE_KEY,
              JSON.stringify(remoteStore),
            );
          } catch {
            // yoksay
          }
        }
      } catch {
        // çevrimdışı/yerel çalışmaya devam et
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const persistStore = useCallback((next: EzberStore) => {
    try {
      window.localStorage.setItem(EZBER_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // yoksay
    }
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      void fetch("/api/ezber-takip/record", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: latestStoreRef.current }),
      }).catch(() => {
        // yerel kayıt korundu
      });
    }, 650);
  }, []);

  const updateStore = useCallback(
    (updater: (prev: EzberStore) => EzberStore) => {
      setStore((prev) => {
        const next: EzberStore = {
          ...updater(prev),
          updatedAt: new Date().toISOString(),
        };
        persistStore(next);
        return next;
      });
    },
    [persistStore],
  );

  // Metin aksiyonları
  const handleIncrementTotalReview = useCallback(
    (textId: string) => {
      const nowIso = new Date().toISOString();
      const todayKey = getLocalDateIso();
      updateStore((prev) => {
        const cur = prev.texts[textId] ?? EMPTY_TEXT_PROGRESS;
        return {
          ...prev,
          texts: {
            ...prev.texts,
            [textId]: {
              ...cur,
              totalReviews: cur.totalReviews + 1,
              lastReviewedAt: nowIso,
              reviewHistory: [...cur.reviewHistory, todayKey].slice(-60),
            },
          },
        };
      });
    },
    [updateStore],
  );

  const handleAdjustSectionReview = useCallback(
    (textId: string, sectionId: string, delta: number) => {
      const nowIso = new Date().toISOString();
      updateStore((prev) => {
        const cur = prev.texts[textId] ?? EMPTY_TEXT_PROGRESS;
        const nextVal = Math.max(0, (cur.sectionReviews[sectionId] ?? 0) + delta);
        return {
          ...prev,
          texts: {
            ...prev.texts,
            [textId]: {
              ...cur,
              lastReviewedAt: delta > 0 ? nowIso : cur.lastReviewedAt,
              sectionReviews: {
                ...cur.sectionReviews,
                [sectionId]: nextVal,
              },
            },
          },
        };
      });
    },
    [updateStore],
  );

  const handleCycleSectionStatus = useCallback(
    (textId: string, sectionId: string) => {
      const order: SectionMemStatus[] = ["none", "learning", "memorized"];
      updateStore((prev) => {
        const cur = prev.texts[textId] ?? EMPTY_TEXT_PROGRESS;
        const curSt = cur.sectionStatus[sectionId] ?? "none";
        const nextSt = order[(order.indexOf(curSt) + 1) % order.length];
        return {
          ...prev,
          texts: {
            ...prev.texts,
            [textId]: {
              ...cur,
              sectionStatus: {
                ...cur.sectionStatus,
                [sectionId]: nextSt,
              },
            },
          },
        };
      });
    },
    [updateStore],
  );

  const handleAddCustomText = useCallback(
    (doc: EzberTextDocument) => {
      updateStore((prev) => ({
        ...prev,
        customTexts: [doc, ...prev.customTexts],
        textOrder:
          prev.textOrder.length > 0
            ? [...prev.textOrder, doc.id]
            : prev.textOrder,
      }));
    },
    [updateStore],
  );

  const handleDeleteCustomText = useCallback(
    (textId: string) => {
      updateStore((prev) => {
        const nextTexts = { ...prev.texts };
        delete nextTexts[textId];
        return {
          ...prev,
          customTexts: prev.customTexts.filter((t) => t.id !== textId),
          hiddenTextIds: prev.hiddenTextIds.filter((id) => id !== textId),
          textOrder: prev.textOrder.filter((id) => id !== textId),
          texts: nextTexts,
        };
      });
    },
    [updateStore],
  );

  const handleReorderTexts = useCallback(
    (orderedIds: string[]) => {
      updateStore((prev) => ({
        ...prev,
        textOrder: Array.from(new Set(orderedIds)),
      }));
    },
    [updateStore],
  );

  const handleToggleHideText = useCallback(
    (textId: string) => {
      updateStore((prev) => {
        const exists = prev.hiddenTextIds.includes(textId);
        return {
          ...prev,
          hiddenTextIds: exists
            ? prev.hiddenTextIds.filter((id) => id !== textId)
            : [...prev.hiddenTextIds, textId],
        };
      });
    },
    [updateStore],
  );

  const handleSetReadingMode = useCallback(
    (mode: EzberReadingMode) => {
      updateStore((prev) => ({
        ...prev,
        readingMode: mode,
      }));
    },
    [updateStore],
  );

  // Kur'an 606 sayfa çentik / yıldız aksiyonları
  const handleAdjustQuranReview = useCallback(
    (page: number, delta: number) => {
      if (page < 1 || page > QURAN_TOTAL_PAGES) return;
      updateStore((prev) => {
        const key = String(page);
        const current = prev.quranPageReviews[key] ?? 0;
        const nextVal = Math.max(0, current + delta);
        const nextRevs = { ...prev.quranPageReviews };
        const nextPages = { ...prev.quranPages };
        if (nextVal <= 0) {
          delete nextRevs[key];
          delete nextPages[key];
        } else {
          nextRevs[key] = nextVal;
          nextPages[key] = nextVal >= 5 ? "solid" : "memorized";
        }
        return {
          ...prev,
          quranPages: nextPages,
          quranPageReviews: nextRevs,
        };
      });
    },
    [updateStore],
  );

  const handleResetQuranPage = useCallback(
    (page: number) => {
      if (page < 1 || page > QURAN_TOTAL_PAGES) return;
      updateStore((prev) => {
        const key = String(page);
        const nextRevs = { ...prev.quranPageReviews };
        const nextPages = { ...prev.quranPages };
        delete nextRevs[key];
        delete nextPages[key];
        return {
          ...prev,
          quranPages: nextPages,
          quranPageReviews: nextRevs,
        };
      });
    },
    [updateStore],
  );

  const handleBatchQuranReview = useCallback(
    (from: number, to: number, mode: "add" | "subtract" | "reset", amount = 1) => {
      const start = Math.max(1, Math.min(from, to));
      const end = Math.min(QURAN_TOTAL_PAGES, Math.max(from, to));
      updateStore((prev) => {
        const nextRevs = { ...prev.quranPageReviews };
        const nextPages = { ...prev.quranPages };
        for (let p = start; p <= end; p++) {
          const key = String(p);
          const cur = nextRevs[key] ?? 0;
          const nextVal =
            mode === "reset"
              ? 0
              : mode === "add"
                ? cur + amount
                : Math.max(0, cur - amount);
          if (nextVal <= 0) {
            delete nextRevs[key];
            delete nextPages[key];
          } else {
            nextRevs[key] = nextVal;
            nextPages[key] = nextVal >= 5 ? "solid" : "memorized";
          }
        }
        return {
          ...prev,
          quranPages: nextPages,
          quranPageReviews: nextRevs,
        };
      });
    },
    [updateStore],
  );

  const allTexts = useMemo(() => {
    const combined = [...BUILTIN_EZBER_TEXTS, ...store.customTexts];
    if (store.textOrder.length === 0) return combined;
    const byId = new Map(combined.map((doc) => [doc.id, doc]));
    const ordered: EzberTextDocument[] = [];
    for (const id of store.textOrder) {
      const found = byId.get(id);
      if (found) {
        ordered.push(found);
        byId.delete(id);
      }
    }
    for (const rest of byId.values()) {
      ordered.push(rest);
    }
    return ordered;
  }, [store.customTexts, store.textOrder]);

  const quranDoneCount = useMemo(() => {
    let count = 0;
    for (const val of Object.values(store.quranPageReviews)) {
      if (val > 0) count += 1;
    }
    return count;
  }, [store.quranPageReviews]);

  return (
    <div className="mx-auto w-full max-w-4xl flex-1 px-2.5 pb-10 pt-4 sm:px-5 sm:pt-6">
      {/* Üst Başlık ve İki Ana Sekme Seçici */}
      <div className="mb-4 rounded-3xl border-2 border-[#DFCEAE] bg-[#FFFDF9] p-3.5 shadow-[0_6px_22px_rgba(15,42,74,0.06)] sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-[#E5A93C] bg-gradient-to-b from-[#2B66A8] via-[#1D4E89] to-[#0F2A4A] text-[#F4CC76] shadow-[0_3px_0_#0F2A4A]">
              <BookOpenCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-lg font-black tracking-tight text-[#0F2A4A] sm:text-xl">
                Ezber Takip
              </h1>
              <p className="text-xs font-semibold text-[#5B6B7C]">
                İlmî metin tekrarları ve 604 sayfalık Medine Mushafı hıfz çizelgesi
              </p>
            </div>
          </div>

          {!hydrated && (
            <span className="text-[11px] font-bold text-[#8A7960]">Yükleniyor…</span>
          )}
        </div>

        {/* İki Ana Seçenek Sekmesi */}
        <div
          role="tablist"
          aria-label="Ezber Takip Modları"
          className="mt-3.5 grid grid-cols-2 gap-1.5 rounded-2xl border border-[#E5D7BF] bg-[#FAF6EE] p-1 sm:gap-2 sm:p-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "metinler"}
            onClick={() => setActiveTab("metinler")}
            className={`flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-black transition-all sm:gap-2 sm:px-3 sm:py-2.5 sm:text-sm ${
              activeTab === "metinler"
                ? "border border-[#5D95CE]/70 bg-gradient-to-b from-[#2F70B5] via-[#1D4E89] to-[#163B68] text-white shadow-[0_3px_0_#0F2A4A]"
                : "text-[#5B6B7C] hover:bg-white/70 hover:text-[#0F2A4A]"
            }`}
          >
            <ScrollText className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
            <span className="whitespace-nowrap">Metin Tekrarları</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-extrabold sm:text-[10px] ${
                activeTab === "metinler"
                  ? "bg-white/20 text-white"
                  : "bg-[#EAE0CE] text-[#5B6B7C]"
              }`}
            >
              {allTexts.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "kuran"}
            onClick={() => setActiveTab("kuran")}
            className={`flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-black transition-all sm:gap-2 sm:px-3 sm:py-2.5 sm:text-sm ${
              activeTab === "kuran"
                ? "border border-[#C88E26] bg-gradient-to-b from-[#F9E2AA] via-[#EFC264] to-[#DDA136] text-[#0F2A4A] shadow-[0_3px_0_#9A6B1A]"
                : "text-[#5B6B7C] hover:bg-white/70 hover:text-[#0F2A4A]"
            }`}
          >
            <Grid3X3 className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
            <span className="whitespace-nowrap">Kur’ân Ezberi</span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-extrabold sm:text-[10px] ${
                activeTab === "kuran"
                  ? "bg-[#0F2A4A]/15 text-[#0F2A4A]"
                  : "bg-[#EAE0CE] text-[#5B6B7C]"
              }`}
            >
              {quranDoneCount}/{QURAN_TOTAL_PAGES}
            </span>
          </button>
        </div>
      </div>

      {/* Seçili Sekme İçeriği */}
      {activeTab === "metinler" ? (
        <MetinTekrarPanel
          texts={allTexts}
          progressById={store.texts}
          hiddenTextIds={store.hiddenTextIds}
          readingMode={store.readingMode}
          onToggleHideText={handleToggleHideText}
          onReorderTexts={handleReorderTexts}
          onSetReadingMode={handleSetReadingMode}
          onIncrementTotalReview={handleIncrementTotalReview}
          onAdjustSectionReview={handleAdjustSectionReview}
          onCycleSectionStatus={handleCycleSectionStatus}
          onAddCustomText={handleAddCustomText}
          onDeleteCustomText={handleDeleteCustomText}
        />
      ) : (
        <QuranGridPanel
          pageReviews={store.quranPageReviews}
          onAdjustPageReview={handleAdjustQuranReview}
          onResetPageReview={handleResetQuranPage}
          onBatchPageReview={handleBatchQuranReview}
        />
      )}
    </div>
  );
}
