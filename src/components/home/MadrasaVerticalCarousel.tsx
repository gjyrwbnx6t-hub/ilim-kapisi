"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  MapPin,
} from "lucide-react";
import { MADRASA_LEVELS, type MadrasaLevel } from "@/data/madrasas";
import { useSitePreferences } from "@/components/settings/SitePreferencesProvider";

const STORAGE_KEY = "ilim-kapisi-active-madrasa-level";

/**
 * 7. seviye (Sahn-ı Semân) görseli üretilene kadar aynı çerçevede görünen
 * zarif Osmanlı kubbeli geçici amblem.
 */
function MadrasaPlaceholderDiorama({
  madrasa,
  isAr,
}: {
  madrasa: MadrasaLevel;
  isAr: boolean;
}) {
  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center">
      <svg
        viewBox="0 0 180 180"
        className="madrasa-diorama-img h-[152px] w-[152px] transition-all duration-300 group-hover:-translate-y-1 group-hover:scale-[1.035] sm:h-[176px] sm:w-[176px]"
        aria-hidden="true"
      >
        {/* İzometrik taş kaide */}
        <polygon
          points="90,152 154,118 90,86 26,118"
          fill="#E8D8BC"
          stroke="#B99B6B"
          strokeWidth="2"
        />
        <polygon
          points="26,118 90,152 90,164 26,130"
          fill="#CBB084"
          stroke="#A18152"
          strokeWidth="1.5"
        />
        <polygon
          points="154,118 90,152 90,164 154,130"
          fill="#B69463"
          stroke="#8C6D40"
          strokeWidth="1.5"
        />

        {/* Avlu tabanı */}
        <polygon
          points="90,141 138,116 90,93 42,116"
          fill="#FAF6EE"
          stroke="#D7C3A0"
          strokeWidth="1.2"
        />

        {/* Ana kubbe gövdesi */}
        <ellipse
          cx="90"
          cy="104"
          rx="32"
          ry="13"
          fill="#FAF6EE"
          stroke="#1D4E89"
          strokeWidth="2"
        />
        <path
          d="M58 104 C58 64, 122 64, 122 104 Z"
          fill={madrasa.accentHex}
          stroke="#0F2A4A"
          strokeWidth="2"
        />
        {/* Kubbe nervür ışığı */}
        <path
          d="M78 72 C74 84, 73 94, 74 103 M90 67 L90 103 M102 72 C106 84, 107 94, 106 103"
          fill="none"
          stroke="#F4CC76"
          strokeOpacity="0.6"
          strokeWidth="1.4"
        />
        {/* Altın alem */}
        <line
          x1="90"
          y1="67"
          x2="90"
          y2="52"
          stroke="#E5A93C"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="90" cy="57" r="3" fill="#E5A93C" />
        <path
          d="M86 50 A5 5 0 1 0 94 50 A3.6 3.6 0 1 1 86 50 Z"
          fill="#E5A93C"
        />

        {/* Yan medrese küçük kubbeleri */}
        <path
          d="M44 114 C44 98, 66 98, 66 114 Z"
          fill="#2B66A8"
          stroke="#0F2A4A"
          strokeWidth="1.6"
        />
        <path
          d="M114 114 C114 98, 136 98, 136 114 Z"
          fill="#2B66A8"
          stroke="#0F2A4A"
          strokeWidth="1.6"
        />

        {/* İki zarif Osmanlı minaresi */}
        <rect
          x="45"
          y="58"
          width="6"
          height="50"
          rx="2"
          fill="#FAF6EE"
          stroke="#1D4E89"
          strokeWidth="1.5"
        />
        <polygon points="44,58 48,44 52,58" fill="#1D4E89" />
        <rect
          x="129"
          y="58"
          width="6"
          height="50"
          rx="2"
          fill="#FAF6EE"
          stroke="#1D4E89"
          strokeWidth="1.5"
        />
        <polygon points="128,58 132,44 136,58" fill="#1D4E89" />
      </svg>

      <span className="absolute bottom-2 rounded-full border border-[#DFCEAE] bg-[#FFFDF9]/95 px-2.5 py-0.5 text-[10px] font-extrabold text-[#5B6B7C] shadow-sm">
        {isAr ? "المجسم قريباً" : "Minyatür görsel yakında"}
      </span>
    </div>
  );
}

export default function MadrasaVerticalCarousel() {
  const { language } = useSitePreferences();
  const isAr = language === "ar";
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  // Son görüntülenen medrese seviyesini geri yükle
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    try {
      const savedRaw = window.sessionStorage.getItem(STORAGE_KEY);
      const savedLevel = savedRaw ? Number.parseInt(savedRaw, 10) : 1;
      if (
        Number.isFinite(savedLevel) &&
        savedLevel >= 1 &&
        savedLevel <= MADRASA_LEVELS.length
      ) {
        const idx = savedLevel - 1;
        setActiveIndex(idx);
        if (idx > 0) {
          el.scrollTo({
            top: idx * el.clientHeight,
            behavior: "auto",
          });
        }
      }
    } catch {
      // sessionStorage kapalıysa varsayılan 1. seviyede kal
    }
  }, []);

  const persistLevel = useCallback((index: number) => {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, String(index + 1));
    } catch {
      // yoksay
    }
  }, []);

  const scrollToIndex = useCallback(
    (nextIndex: number) => {
      const clamped = Math.max(
        0,
        Math.min(MADRASA_LEVELS.length - 1, nextIndex),
      );
      setActiveIndex(clamped);
      persistLevel(clamped);
      const el = scrollerRef.current;
      if (!el) return;
      el.scrollTo({
        top: clamped * el.clientHeight,
        behavior: "smooth",
      });
    },
    [persistLevel],
  );

  const handleScroll = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      const el = scrollerRef.current;
      if (!el || el.clientHeight <= 0) return;
      const idx = Math.max(
        0,
        Math.min(
          MADRASA_LEVELS.length - 1,
          Math.round(el.scrollTop / el.clientHeight),
        ),
      );
      setActiveIndex((prev) => {
        if (prev !== idx) {
          persistLevel(idx);
        }
        return idx;
      });
    });
  }, [persistLevel]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const activeMadrasa = MADRASA_LEVELS[activeIndex] ?? MADRASA_LEVELS[0];
  const EnterArrow = isAr ? ChevronLeft : ChevronRight;

  return (
    <section
      aria-label={
        isAr
          ? "سبع مدارس مصغّرة لمستويات القراءة"
          : "7 Okuma Seviyesi Minyatür Medreseleri"
      }
      className="relative my-auto w-full"
    >
      <h1 className="sr-only">{isAr ? "بوابة العلم" : "İlim Kapısı"}</h1>

      {/* Aktif medresenin rengine göre çok hafif ortam ışığı */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[44%] h-48 w-48 -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl transition-colors duration-500 sm:h-56 sm:w-56"
        style={{ backgroundColor: `${activeMadrasa.accentHex}24` }}
      />

      {/* Dikey Snap Kaydırmalı 7 Medrese Sahnesi */}
      <div
        ref={scrollerRef}
        onScroll={handleScroll}
        className="no-scrollbar relative h-[264px] w-full snap-y snap-mandatory overflow-y-auto overscroll-y-contain scroll-smooth sm:h-[304px]"
      >
        {MADRASA_LEVELS.map((madrasa, index) => {
          const name = isAr ? madrasa.nameAr : madrasa.nameTr;
          const city = isAr ? madrasa.cityAr : madrasa.cityTr;

          return (
            <div
              key={madrasa.slug}
              className="flex h-full w-full shrink-0 snap-center snap-always items-center justify-center px-10 sm:px-14"
            >
              <Link
                href={`/kutuphane/${madrasa.slug}`}
                aria-label={
                  isAr
                    ? `${madrasa.nameAr} — المستوى ${madrasa.level} من ٧ — ادخل المكتبة`
                    : `${madrasa.nameTr} — Seviye ${madrasa.level}/7 — Kütüphaneye gir`
                }
                className="group relative flex h-full w-full max-w-[330px] flex-col items-center justify-center py-1 text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:rounded-3xl"
              >
                {/* 3D Şeffaf Minyatür Medrese Görseli + Tema Duyarlı Zemin Gölgesi */}
                <div className="relative flex h-[170px] w-[178px] shrink-0 items-center justify-center sm:h-[202px] sm:w-[212px]">
                  {/* İzometrik adanın altındaki eliptik temas gölgesi */}
                  <span
                    aria-hidden="true"
                    className="madrasa-ground-shadow pointer-events-none absolute bottom-1.5 left-1/2 h-7 w-[74%] -translate-x-1/2 rounded-full blur-[3px] transition-all duration-300 group-hover:w-[68%] group-hover:opacity-75"
                  />

                  {madrasa.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={madrasa.image}
                      alt={name}
                      width={640}
                      height={640}
                      loading={index <= 1 ? "eager" : "lazy"}
                      decoding="async"
                      draggable={false}
                      className="madrasa-diorama-img relative z-10 h-full w-full select-none object-contain transition-all duration-300 group-hover:-translate-y-1 group-hover:scale-[1.035] group-active:translate-y-0 group-active:scale-[0.98]"
                    />
                  ) : (
                    <MadrasaPlaceholderDiorama madrasa={madrasa} isAr={isAr} />
                  )}
                </div>

                {/* Alt İsim Plakası + Seviye Rozeti + Kütüphane Giriş Hapı */}
                <div className="-mt-1 flex flex-col items-center">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-surface-muted">
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black text-white shadow-sm"
                      style={{ backgroundColor: madrasa.accentHex }}
                    >
                      {isAr
                        ? `المستوى ${madrasa.level}/٧`
                        : `Seviye ${madrasa.level}/7`}
                    </span>
                    <span aria-hidden="true" className="opacity-45">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-0.5 truncate">
                      <MapPin className="h-3 w-3 opacity-75" aria-hidden="true" />
                      {city}
                    </span>
                  </div>

                  <h2 className="mt-0.5 line-clamp-1 text-base font-black tracking-tight text-ink sm:text-xl">
                    {name}
                  </h2>

                  <span className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-[#163B68] px-3.5 py-1 text-[11px] font-extrabold text-[#FAF6EE] shadow-sm transition-all group-hover:bg-[#1D4E89] group-hover:shadow">
                    <BookOpen
                      className="h-3.5 w-3.5 text-[#F4CC76]"
                      aria-hidden="true"
                    />
                    <span>{isAr ? "ادخل المكتبة" : "Kütüphaneye Gir"}</span>
                    <EnterArrow
                      className="h-3.5 w-3.5 text-[#F4CC76] transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </span>
                </div>
              </Link>
            </div>
          );
        })}
      </div>

      {/* Sağ Dikey Asansör: Yukarı / 1–7 Nokta Seçici / Aşağı */}
      <div
        aria-label={isAr ? "التنقل بين المدارس" : "Medreseler arası geçiş"}
        className="lobby-card absolute end-0.5 top-1/2 z-20 flex -translate-y-1/2 flex-col items-center gap-0.5 rounded-full border border-[#DFCEAE] bg-[#FFFDF9]/90 px-1 py-1.5 shadow-sm backdrop-blur-sm sm:end-1.5"
      >
        <button
          type="button"
          onClick={() => scrollToIndex(activeIndex - 1)}
          disabled={activeIndex === 0}
          aria-label={isAr ? "المدرسة السابقة" : "Önceki medrese"}
          className="flex h-6 w-6 items-center justify-center rounded-full text-ink transition-colors hover:bg-primary/10 hover:text-primary disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <ChevronUp className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="flex flex-col items-center gap-1 py-0.5">
          {MADRASA_LEVELS.map((madrasa, idx) => {
            const isActive = idx === activeIndex;
            const label = isAr
              ? `${madrasa.level}. ${madrasa.nameAr}`
              : `${madrasa.level}. ${madrasa.nameTr}`;

            return (
              <button
                key={madrasa.slug}
                type="button"
                onClick={() => scrollToIndex(idx)}
                title={label}
                aria-label={label}
                aria-current={isActive ? "true" : undefined}
                className={`flex items-center justify-center rounded-full transition-all ${
                  isActive
                    ? "h-6 w-6 text-[11px] font-black text-white shadow-sm"
                    : "h-4 w-4 hover:scale-125"
                }`}
                style={
                  isActive
                    ? { backgroundColor: madrasa.accentHex }
                    : undefined
                }
              >
                {isActive ? (
                  madrasa.level
                ) : (
                  <span className="h-2 w-2 rounded-full bg-[#C7B89E] transition-colors hover:bg-primary" />
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => scrollToIndex(activeIndex + 1)}
          disabled={activeIndex === MADRASA_LEVELS.length - 1}
          aria-label={isAr ? "المدرسة التالية" : "Sonraki medrese"}
          className="flex h-6 w-6 items-center justify-center rounded-full text-ink transition-colors hover:bg-primary/10 hover:text-primary disabled:opacity-30 disabled:hover:bg-transparent"
        >
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
