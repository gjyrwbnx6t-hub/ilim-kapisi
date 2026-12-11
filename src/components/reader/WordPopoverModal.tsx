"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Check, Plus, Trash2, Volume2, X } from "lucide-react";
import type { BookWordLookupResult } from "@/lib/book-types";

export interface WordBubbleAnchor {
  x: number;
  top: number;
  bottom: number;
}

interface WordPopoverModalProps {
  arabicWord: string;
  normalizedKey: string;
  anchor: WordBubbleAnchor;
  lookup: BookWordLookupResult | null;
  isAuthed: boolean;
  isSavedToPersonal: boolean;
  isDarkTheme: boolean;
  onSpeak: (text: string) => void;
  onSavePersonalWord: (payload: {
    arabic: string;
    turkish: string;
    root?: string;
    pos?: string;
  }) => Promise<boolean>;
  onRemovePersonalWord: () => Promise<void>;
  onClose: () => void;
}

const BUBBLE_WIDTH = 272;

export default function WordPopoverModal({
  arabicWord,
  anchor,
  lookup,
  isAuthed,
  isSavedToPersonal,
  isDarkTheme,
  onSpeak,
  onSavePersonalWord,
  onRemovePersonalWord,
  onClose,
}: WordPopoverModalProps) {
  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const [customTurkish, setCustomTurkish] = useState(lookup?.tr ?? "");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setCustomTurkish(lookup?.tr ?? "");
    setFeedback(null);
  }, [arabicWord, lookup?.tr]);

  // Dışarı tıklama, Escape veya kaydırmada baloncuğu kapat
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (bubbleRef.current?.contains(target)) return;
      if (target.closest("[data-word-token='true']")) return;
      onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const onScroll = () => onClose();

    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll);
    };
  }, [onClose]);

  const viewportW =
    typeof window !== "undefined" ? window.innerWidth : 1024;
  const placeAbove = anchor.top > 200;
  const left = Math.max(
    12,
    Math.min(viewportW - BUBBLE_WIDTH - 12, anchor.x - BUBBLE_WIDTH / 2),
  );
  const arrowLeft = Math.max(
    20,
    Math.min(BUBBLE_WIDTH - 20, anchor.x - left),
  );

  const panelClass = isDarkTheme
    ? "border-[#2A4D78] bg-[#112540] text-[#F5EFE4]"
    : "border-[#DFCEAE] bg-[#FFFDF9] text-[#0F2A4A]";

  const arrowBorderClass = isDarkTheme
    ? "border-[#2A4D78] bg-[#112540]"
    : "border-[#DFCEAE] bg-[#FFFDF9]";

  const handleSave = async (event?: FormEvent) => {
    event?.preventDefault();
    const turkish = (lookup?.tr || customTurkish).trim();
    if (!turkish) {
      setFeedback("Kısa Türkçe anlamını yazın.");
      return;
    }
    setSaving(true);
    setFeedback(null);
    const ok = await onSavePersonalWord({
      arabic: lookup?.arabic || arabicWord,
      turkish,
      root: lookup?.root,
      pos: lookup?.pos,
    });
    setSaving(false);
    setFeedback(ok ? "Bana Özel’e eklendi!" : "Kaydedilemedi.");
  };

  return (
    <div
      ref={bubbleRef}
      role="dialog"
      aria-label="Kelime anlamı"
      data-reader-interactive="true"
      onClick={(e) => e.stopPropagation()}
      style={{
        left: `${left}px`,
        top: placeAbove ? `${anchor.top - 10}px` : `${anchor.bottom + 10}px`,
        width: `${BUBBLE_WIDTH}px`,
        transform: placeAbove ? "translateY(-100%)" : "translateY(0)",
      }}
      className={`fixed z-40 rounded-2xl border px-3.5 py-3 shadow-[0_12px_32px_rgba(15,42,74,0.22)] ${panelClass}`}
    >
      {/* Baloncuk Ok Ucu */}
      <span
        aria-hidden="true"
        style={{ left: `${arrowLeft}px` }}
        className={`pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 rotate-45 ${arrowBorderClass} ${
          placeAbove
            ? "-bottom-[6px] border-b border-r"
            : "-top-[6px] border-l border-t"
        }`}
      />

      {/* Üst Satır: Arapça Kelime + Seslendir + Kapat */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <p
            dir="rtl"
            className="font-arabic text-xl font-bold leading-none"
          >
            {lookup?.arabic || arabicWord}
          </p>
          <button
            type="button"
            onClick={() => onSpeak(lookup?.arabic || arabicWord)}
            aria-label="Telaffuzu dinle"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1D4E89]/15 text-[#1D4E89] transition-colors hover:bg-[#1D4E89]/25"
          >
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Kapat"
          className="rounded-md p-1 opacity-55 hover:opacity-100"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Mana */}
      {lookup ? (
        <div className="mt-2 space-y-1.5">
          <p className="text-sm font-extrabold leading-snug">{lookup.tr}</p>
          {(lookup.pos || lookup.root) && (
            <div className="flex flex-wrap items-center gap-1 text-[11px]">
              {lookup.pos && (
                <span className="rounded-full bg-[#1D4E89]/15 px-2 py-0.5 font-bold text-[#3B82C4]">
                  {lookup.pos}
                </span>
              )}
              {lookup.root && (
                <span className="rounded-full bg-[#E5A93C]/20 px-2 py-0.5 font-bold text-[#C88E26]">
                  Kök:{" "}
                  <span dir="rtl" className="font-arabic">
                    {lookup.root}
                  </span>
                </span>
              )}
            </div>
          )}
          {lookup.note && (
            <p className="text-[11px] leading-relaxed opacity-75">
              {lookup.note}
            </p>
          )}
        </div>
      ) : (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="mt-2 space-y-1.5"
        >
          <p className="text-[11px] leading-snug opacity-70">
            Sözlükte bulunamadı. Anlamını yazıp ekleyebilirsin:
          </p>
          <input
            type="text"
            value={customTurkish}
            onChange={(e) => setCustomTurkish(e.target.value)}
            placeholder="Türkçe anlamı..."
            className={`w-full rounded-lg border px-2.5 py-1.5 text-xs font-medium outline-none focus:border-[#1D4E89] ${
              isDarkTheme
                ? "border-[#2A4D78] bg-[#0B192C] text-white"
                : "border-[#DFCEAE] bg-white text-[#0F2A4A]"
            }`}
          />
        </form>
      )}

      {/* Alt Aksiyon: Bana Özel */}
      <div className="mt-2.5 border-t border-current/10 pt-2">
        {!isAuthed ? (
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="opacity-70">Bana Özel için giriş yap</span>
            <Link
              href="/giris"
              className="shrink-0 rounded-lg bg-[#E5A93C] px-2.5 py-1 font-black text-[#0F2A4A]"
            >
              Giriş
            </Link>
          </div>
        ) : isSavedToPersonal ? (
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-600">
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Bana Özel’de kayıtlı
            </span>
            <button
              type="button"
              onClick={() => void onRemovePersonalWord()}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold text-red-500 hover:bg-red-500/10"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
              Çıkar
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#C88E26] bg-[#F8DC95]/70 px-3 py-1.5 text-[11px] font-black text-[#0F2A4A] transition-colors hover:bg-[#F4CC76] disabled:opacity-60"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {saving ? "Ekleniyor..." : "Bana Özel’e Ekle"}
          </button>
        )}

        {feedback && (
          <p className="mt-1 text-center text-[11px] font-bold text-[#C88E26]">
            {feedback}
          </p>
        )}
      </div>
    </div>
  );
}
