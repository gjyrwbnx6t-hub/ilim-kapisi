"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Flame,
  GraduationCap,
  Layers3,
  LogIn,
  Map as MapIcon,
  Minus,
  Plus,
  RefreshCw,
  Scale,
  Settings,
  Snowflake,
  Sparkles,
  Star,
  Target,
  Trophy,
  User,
  X,
} from "lucide-react";
import type { BadgeIconName, BadgeTier } from "@/data/badges";
import { getCourseBySlug } from "@/data/courses";
import { useGamification } from "@/components/gamification/GamificationProvider";
import { useSitePreferences } from "@/components/settings/SitePreferencesProvider";
import { useFavorites } from "@/hooks/useFavorites";
import type { HomeLobbyData } from "@/lib/home-lobby-data";
import {
  clampDailyGoal,
  readDailyGoalFromStorage,
  writeDailyGoalToStorage,
} from "@/lib/rearapca-daily-goal";

const DAILY_GOAL_PRESETS = [5, 10, 15, 20, 30, 50] as const;

const BADGE_MEDALLION_STYLE: Record<BadgeTier, string> = {
  starter: "from-[#2C6CB0] to-[#163B68] border-[#E5A93C] text-[#FAF6EE]",
  bronze: "from-[#C88E38] to-[#8C5A18] border-[#F4CC76] text-[#FFFDF9]",
  silver: "from-[#6D859E] to-[#3B526B] border-[#DCE6F0] text-[#FFFDF9]",
  gold: "from-[#F4CC76] to-[#C88E26] border-[#FFF3D1] text-[#0F2A4A]",
  emerald: "from-[#235D97] to-[#0F2A4A] border-[#F4CC76] text-[#F4CC76]",
  diamond: "from-[#4F97D8] to-[#1D4E89] border-[#DCEBF8] text-[#FFFDF9]",
};

function LobbyBadgeIcon({
  name,
  className,
}: {
  name: BadgeIconName;
  className?: string;
}) {
  switch (name) {
    case "sparkles":
      return <Sparkles className={className} aria-hidden="true" />;
    case "refresh":
      return <RefreshCw className={className} aria-hidden="true" />;
    case "map":
      return <MapIcon className={className} aria-hidden="true" />;
    case "clipboard":
      return <ClipboardCheck className={className} aria-hidden="true" />;
    case "book":
      return <BookOpen className={className} aria-hidden="true" />;
    case "award":
      return <Award className={className} aria-hidden="true" />;
    case "flame":
      return <Flame className={className} aria-hidden="true" />;
    case "target":
      return <Target className={className} aria-hidden="true" />;
    case "layers":
      return <Layers3 className={className} aria-hidden="true" />;
    case "compass":
      return <Compass className={className} aria-hidden="true" />;
  }
}

export default function HomeGameLobby({ data }: { data: HomeLobbyData }) {
  const { language, direction } = useSitePreferences();
  const { liveState } = useGamification();
  const { favorites } = useFavorites();
  const isAr = language === "ar";

  const [dailyGoal, setDailyGoal] = useState(data.dailyGoal);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [draftGoal, setDraftGoal] = useState(String(data.dailyGoal));
  const [savingGoal, setSavingGoal] = useState(false);
  const [goalError, setGoalError] = useState<string | null>(null);

  useEffect(() => {
    if (!data.isAuthed) {
      const stored = readDailyGoalFromStorage();
      setDailyGoal(stored);
      setDraftGoal(String(stored));
    }
  }, [data.isAuthed]);

  useEffect(() => {
    if (!goalModalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !savingGoal) {
        setGoalModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goalModalOpen, savingGoal]);

  const openGoalModal = () => {
    setDraftGoal(String(dailyGoal));
    setGoalError(null);
    setGoalModalOpen(true);
  };

  const parsedDraftGoal = clampDailyGoal(Number.parseInt(draftGoal, 10));

  const saveDailyGoal = async (event?: FormEvent) => {
    event?.preventDefault();
    const nextGoal = clampDailyGoal(Number.parseInt(draftGoal, 10));
    setGoalError(null);

    if (!data.isAuthed) {
      const persisted = writeDailyGoalToStorage(nextGoal);
      setDailyGoal(persisted);
      setGoalModalOpen(false);
      return;
    }

    setSavingGoal(true);
    try {
      const response = await fetch("/api/rearapca/daily-goal", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dailyGoal: nextGoal }),
      });
      const payload = (await response.json()) as {
        dailyGoal?: number;
        error?: string;
      };
      if (!response.ok) {
        setGoalError(
          payload.error ??
            (isAr ? "تعذر حفظ الهدف اليومي." : "Günlük hedef kaydedilemedi."),
        );
        return;
      }
      const saved = writeDailyGoalToStorage(payload.dailyGoal ?? nextGoal);
      setDailyGoal(saved);
      setGoalModalOpen(false);
    } catch {
      setGoalError(
        isAr
          ? "تعذر الاتصال بالخادم. حاول مرة أخرى."
          : "Sunucuya bağlanılamadı. Tekrar deneyin.",
      );
    } finally {
      setSavingGoal(false);
    }
  };

  const level = liveState?.level ?? data.level;
  const totalXp = liveState?.totalXp ?? data.totalXp;
  const streak = liveState?.streak ?? data.effectiveStreak;
  const dailyGoalPercent = Math.min(
    100,
    Math.round((data.learnedToday / Math.max(1, dailyGoal)) * 100),
  );
  const dailyGoalDone = data.learnedToday >= dailyGoal;

  // 4'lü Favori Dersler & Görevler yuvaları
  const favoriteCourses = favorites
    .map((slug) => getCourseBySlug(slug))
    .filter((course): course is NonNullable<typeof course> => Boolean(course))
    .slice(0, 4);

  type SlotEntry =
    | { kind: "course"; slug: string; title: string }
    | { kind: "due"; count: number }
    | { kind: "empty"; index: number };

  const slots: SlotEntry[] = favoriteCourses.map((course) => ({
    kind: "course",
    slug: course.slug,
    title: isAr ? course.titleAr : course.titleTr || course.titleAr,
  }));

  if (slots.length < 4 && data.dueCount > 0) {
    slots.push({ kind: "due", count: data.dueCount });
  }

  while (slots.length < 4) {
    slots.push({ kind: "empty", index: slots.length });
  }

  return (
    <div
      dir={direction}
      className={`lobby-stage relative flex min-h-[100dvh] flex-1 flex-col overflow-hidden bg-[#FAF6EE] text-ink ${
        isAr ? "font-arabic" : ""
      }`}
    >
      {/* İnce İznik geometrik yıldız kafes dokusu */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.45]"
      >
        <defs>
          <pattern
            id="iznik-cream-lattice"
            width="64"
            height="64"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M32 0 L64 32 L32 64 L0 32 Z M32 10 L54 32 L32 54 L10 32 Z M0 0 L12 12 M64 0 L52 12 M0 64 L12 52 M64 64 L52 52"
              fill="none"
              stroke="#E7DCC7"
              strokeWidth="1"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#iznik-cream-lattice)" />
      </svg>

      {/* Yumuşak sıcak merkez ışığı */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-[42%] h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#E5A93C]/10 blur-3xl"
      />

      {/* Lobi Ana Kapsayıcı */}
      <div className="relative z-10 mx-auto flex w-full max-w-2xl flex-1 flex-col justify-between gap-3.5 px-3.5 pb-24 pt-3.5 sm:gap-4 sm:px-5 sm:pt-5">
        {/* ============================================================
            1. ÜST KAYNAK ÇUBUĞU (XP Takip · Toplam XP · Seri / Giriş)
           ============================================================ */}
        <header className="flex items-center justify-between gap-2">
          {/* Sol: Seviye Kalkanı + Çini Mavisi XP Barı */}
          <Link
            href={data.isAuthed ? "/profil#oyunlastirma" : "/giris"}
            title={isAr ? "تتبّع نقاط الخبرة والمستوى" : "XP ve Seviye Takibi"}
            className="group relative flex min-w-0 flex-1 max-w-[235px] items-center"
          >
            <span className="relative z-10 flex h-11 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#E5A93C] bg-gradient-to-b from-[#2B66A8] via-[#1D4E89] to-[#0F2A4A] text-base font-black text-white shadow-[0_3px_0_#0F2A4A] transition-transform group-hover:scale-105">
              {level}
            </span>

            <div className="-ms-2.5 flex flex-1 flex-col justify-center overflow-hidden rounded-e-full border-2 border-[#C8D7E8] bg-[#FFFDF9] py-1.5 pe-3 ps-4 shadow-sm">
              <div className="relative h-5 w-full overflow-hidden rounded-full bg-[#163B68]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#4F97D8] via-[#3B82C4] to-[#2463A6] transition-all duration-300"
                  style={{ width: `${Math.max(12, data.progressPercent)}%` }}
                />
                <span className="absolute inset-0 flex items-center justify-center text-[11px] font-extrabold tracking-tight text-white drop-shadow-[0_1px_1px_rgba(15,42,74,0.65)]">
                  {data.xpInCurrentLevel}/{data.xpForNextLevel} XP
                </span>
              </div>
            </div>
          </Link>

          {/* Sağ: Kaynak Hapları veya Giriş Butonu */}
          {data.isAuthed ? (
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <Link
                href="/profil#oyunlastirma"
                className="lobby-card inline-flex items-center gap-1.5 rounded-full border border-[#DFD5C3] bg-[#FFFDF9] px-3 py-1.5 text-xs font-extrabold text-ink shadow-sm transition-colors hover:border-primary/50"
              >
                <Sparkles
                  className="h-3.5 w-3.5 text-[#3B82C4]"
                  aria-hidden="true"
                />
                <span>{totalXp.toLocaleString(isAr ? "ar" : "tr-TR")} XP</span>
              </Link>

              <Link
                href="/profil#oyunlastirma"
                title={
                  data.freezeAvailableThisWeek
                    ? isAr
                      ? "الحماية الأسبوعية جاهزة"
                      : "Haftalık seri koruma hazır"
                    : isAr
                      ? "السلسلة اليومية"
                      : "Günlük çalışma serisi"
                }
                className="lobby-card inline-flex items-center gap-1 rounded-full border border-[#DFD5C3] bg-[#FFFDF9] px-3 py-1.5 text-xs font-extrabold text-ink shadow-sm transition-colors hover:border-[#E5A93C]"
              >
                <Flame
                  className="h-3.5 w-3.5 text-[#E5A93C]"
                  aria-hidden="true"
                />
                <span>{streak}</span>
                {data.freezeAvailableThisWeek && (
                  <Snowflake
                    className="h-3 w-3 text-[#3B82C4]"
                    aria-hidden="true"
                  />
                )}
              </Link>
            </div>
          ) : (
            <Link
              href="/giris"
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#C88E26] bg-gradient-to-b from-[#F7D996] via-[#EFC05B] to-[#DDA136] px-3.5 py-2 text-xs font-black text-[#0F2A4A] shadow-[0_3px_0_#9A6B1A] transition-transform hover:brightness-105 active:translate-y-0.5"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              {isAr ? "تسجيل الدخول" : "Giriş Yap"}
            </Link>
          )}
        </header>

        {/* ============================================================
            2. ÜST PROFİL + ROZET VİTRİNİ & SAĞ KONTROLLER
           ============================================================ */}
        <section className="grid grid-cols-12 items-start gap-2.5 sm:gap-3">
          {/* Sol Blok: Rozet Vitrini + İsim Soyisim Plakası */}
          <div className="col-span-7 flex flex-col gap-2 sm:col-span-8">
            {/* Rozet Vitrini (Parşömen Kart + Bal Altını Şerit Başlık) */}
            <Link
              href={data.isAuthed ? "/profil#oyunlastirma" : "/giris"}
              className="lobby-card group relative overflow-hidden rounded-2xl border-2 border-[#DFCEAE] bg-[#FBF6EA] px-3 pb-3 pt-2 shadow-sm transition-all hover:border-[#C8A96E]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-b-xl rounded-t-md border border-[#C88E26]/60 bg-gradient-to-b from-[#F7DB9C] to-[#E5A93C] px-3 py-0.5 text-[11px] font-black text-[#0F2A4A] shadow-sm">
                  {isAr ? "معرض الأوسمة" : "Rozet Vitrini"}
                </span>
                <span className="rounded-full border border-[#DFCEAE] bg-[#FFFDF9] px-2 py-0.5 text-[10px] font-extrabold text-[#5B6B7C]">
                  {data.unlockedBadgeCount}/{data.totalBadgeCount}
                </span>
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-1.5 sm:justify-start sm:gap-2.5">
                {data.featuredBadges.length > 0 ? (
                  data.featuredBadges.slice(0, 4).map((badge) => (
                    <span
                      key={badge.id}
                      title={isAr ? badge.titleAr : badge.titleTr}
                      className={`flex h-10 w-10 items-center justify-center rounded-full border-2 bg-gradient-to-b shadow-sm transition-transform group-hover:scale-105 ${BADGE_MEDALLION_STYLE[badge.tier]}`}
                    >
                      <LobbyBadgeIcon name={badge.icon} className="h-4 w-4" />
                    </span>
                  ))
                ) : (
                  <div className="flex items-center gap-2 py-1">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-[#DFCEAE] bg-[#F1E9DA] text-[#1D4E89]">
                      <Award className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-bold text-[#5B6B7C]">
                      {isAr
                        ? "ابدأ الدراسة لفتح أول وسام"
                        : "İlk rozetini kazanmak için çalışmaya başla"}
                    </span>
                  </div>
                )}
              </div>
            </Link>

            {/* İsim Soyisim + Öğrenilen Kelime Kupası */}
            <Link
              href={data.isAuthed ? "/profil" : "/giris"}
              className="lobby-card flex items-center justify-between gap-2 rounded-2xl border-2 border-[#1D4E89] bg-[#FFFDF9] px-3.5 py-2.5 shadow-[0_3px_0_#0F2A4A] transition-transform hover:brightness-[0.99] active:translate-y-0.5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-black text-ink">
                  {data.isAuthed
                    ? data.fullName || (isAr ? "طالب العلم" : "İlim Talebesi")
                    : isAr
                      ? "زائر"
                      : "Misafir Öğrenci"}
                </p>
                <p className="truncate text-[11px] font-semibold text-surface-muted">
                  {data.isAuthed
                    ? data.isTeacher
                      ? isAr
                        ? "معلم · إليم قابسي"
                        : "Öğretmen · İlim Kapısı"
                      : isAr
                        ? "طالب · إليم قابسي"
                        : "Öğrenci · İlim Kapısı"
                    : isAr
                      ? "سجّل الدخول لحفظ تقدمك"
                      : "Giriş yaparak ilerlemeni kaydet"}
                </p>
              </div>

              <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#FAF2E1] px-2.5 py-1 text-sm font-black text-[#9A6B1A]">
                <Trophy
                  className="h-4 w-4 text-[#D99B2B]"
                  aria-hidden="true"
                />
                <span>{data.totalLearnedWords}</span>
              </span>
            </Link>
          </div>

          {/* Sağ Blok: İznik Mavisi 3D Butonlar (Profilim & Ayarlar) + Bal Altını Günlük Hedef */}
          <div className="col-span-5 flex flex-col gap-2 sm:col-span-4">
            <div className="flex items-center gap-1.5">
              <Link
                href={data.isAuthed ? "/profil" : "/giris"}
                title={isAr ? "ملفي" : "Profilim"}
                className="flex flex-1 flex-col items-center justify-center rounded-2xl border-2 border-[#5D95CE]/70 bg-gradient-to-b from-[#2F70B5] via-[#1D4E89] to-[#163B68] px-2 py-2.5 text-white shadow-[0_4px_0_#0F2A4A,inset_0_1px_0_rgba(255,255,255,0.3)] transition-all hover:brightness-110 active:translate-y-0.5 active:shadow-[0_2px_0_#0F2A4A]"
              >
                <User className="h-5 w-5 text-[#FAF6EE]" aria-hidden="true" />
                <span className="mt-1 text-[10px] font-extrabold leading-none">
                  {isAr ? "ملفي" : "Profilim"}
                </span>
              </Link>

              <Link
                href="/ayarlar"
                title={isAr ? "الإعدادات" : "Ayarlar"}
                className="flex flex-1 flex-col items-center justify-center rounded-2xl border-2 border-[#5D95CE]/70 bg-gradient-to-b from-[#2F70B5] via-[#1D4E89] to-[#163B68] px-2 py-2.5 text-white shadow-[0_4px_0_#0F2A4A,inset_0_1px_0_rgba(255,255,255,0.3)] transition-all hover:brightness-110 active:translate-y-0.5 active:shadow-[0_2px_0_#0F2A4A]"
              >
                <Settings
                  className="h-5 w-5 text-[#FAF6EE]"
                  aria-hidden="true"
                />
                <span className="mt-1 text-[10px] font-extrabold leading-none">
                  {isAr ? "الإعدادات" : "Ayarlar"}
                </span>
              </Link>

              {data.isTeacher && (
                <Link
                  href="/panel"
                  title={isAr ? "لوحة التحكم" : "Öğretmen Paneli"}
                  className="flex flex-col items-center justify-center rounded-2xl border-2 border-[#C88E26] bg-gradient-to-b from-[#F7DB9C] via-[#EFC264] to-[#DDA136] px-2 py-2.5 text-[#0F2A4A] shadow-[0_4px_0_#9A6B1A] transition-all hover:brightness-105 active:translate-y-0.5"
                >
                  <GraduationCap className="h-5 w-5" aria-hidden="true" />
                  <span className="mt-1 text-[10px] font-black leading-none">
                    {isAr ? "لوحة" : "Panel"}
                  </span>
                </Link>
              )}
            </div>

            {/* Günlük Hedef Kartı (Bal Altını — yerinde yönetim modalını açar) */}
            <button
              type="button"
              onClick={openGoalModal}
              aria-haspopup="dialog"
              className="group relative w-full overflow-hidden rounded-2xl border-2 border-[#C88E26] bg-gradient-to-b from-[#F9E2AA] via-[#EFC264] to-[#DEA33B] px-3 py-2.5 text-start text-[#0F2A4A] shadow-[0_4px_0_#9A6B1A,inset_0_1px_0_rgba(255,255,255,0.5)] transition-all hover:brightness-105 active:translate-y-0.5 active:shadow-[0_2px_0_#9A6B1A]"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-[#5F3F08]">
                  {isAr ? "الهدف اليومي" : "GÜNLÜK HEDEF"}
                </span>
                {dailyGoalDone ? (
                  <CheckCircle2
                    className="h-3.5 w-3.5 text-[#1D4E89]"
                    aria-hidden="true"
                  />
                ) : (
                  <Target
                    className="h-3.5 w-3.5 text-[#6E490A]"
                    aria-hidden="true"
                  />
                )}
              </div>

              <div className="mt-1 flex items-baseline gap-1">
                <span className="text-base font-black leading-none text-[#0F2A4A]">
                  {data.learnedToday}/{dailyGoal}
                </span>
                <span className="text-[11px] font-bold text-[#3B2A0C]">
                  {dailyGoalDone
                    ? isAr
                      ? "مكتمل!"
                      : "tamam!"
                    : isAr
                      ? "كلمة"
                      : "kelime"}
                </span>
              </div>

              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#8D6217]/30">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#2D70B5] to-[#1D4E89] transition-all duration-300"
                  style={{ width: `${Math.max(8, dailyGoalPercent)}%` }}
                />
              </div>
            </button>
          </div>
        </section>

        {/* ============================================================
            3. MERKEZ İZNİK MADALYONU ("Şimdilik yeri hazır")
           ============================================================ */}
        <section
          aria-label={isAr ? "بوابة العلم" : "İlim Kapısı Meydanı"}
          className="my-auto flex flex-col items-center justify-center py-2 text-center"
        >
          {/* 8 Köşeli İznik Yıldız Madalyonu */}
          <div className="relative flex h-36 w-36 items-center justify-center sm:h-40 sm:w-40">
            <svg
              viewBox="0 0 160 160"
              className="h-full w-full drop-shadow-[0_10px_18px_rgba(15,42,74,0.18)]"
              aria-hidden="true"
            >
              {/* Dış krem yıldız */}
              <polygon
                points="80,6 102,22 132,28 138,58 154,80 138,102 132,132 102,138 80,154 58,138 28,132 22,102 6,80 22,58 28,28 58,22"
                fill="#FFFDF9"
                stroke="#C9B387"
                strokeWidth="2.5"
              />
              {/* İznik çini mavisi şerit */}
              <polygon
                points="80,16 99,30 124,36 130,61 144,80 130,99 124,124 99,130 80,144 61,130 36,124 30,99 16,80 30,61 36,36 61,30"
                fill="#1D4E89"
                stroke="#E5A93C"
                strokeWidth="2.5"
              />
              {/* İç sıcak krem zemin */}
              <polygon
                points="80,28 95,40 115,45 120,65 132,80 120,95 115,115 95,120 80,132 65,120 45,115 40,95 28,80 40,65 45,45 65,40"
                fill="#FAF6EE"
                stroke="#E5A93C"
                strokeWidth="1.5"
              />
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <Compass
                className="h-10 w-10 text-[#1D4E89]"
                strokeWidth={2}
                aria-hidden="true"
              />
              <BookOpen
                className="-mt-1 h-6 w-6 text-[#D99B2B]"
                strokeWidth={2.2}
                aria-hidden="true"
              />
            </div>
          </div>

          <h1 className="mt-2.5 text-2xl font-black tracking-tight text-ink sm:text-3xl">
            {isAr ? "بوابة العلم" : "İlim Kapısı"}
          </h1>

          <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#163B68] px-4 py-1 text-xs font-extrabold text-[#FAF6EE] shadow-sm">
            <Trophy className="h-3.5 w-3.5 text-[#F4CC76]" aria-hidden="true" />
            {isAr ? "الموسم ١ · الساحة جاهزة" : "Sezon 1 · Alan Hazır"}
          </span>
        </section>

        {/* ============================================================
            4. ALT AKSİYON ALANI: 4'LÜ FAVORİ YUVASI + 3'LÜ ÇİNİ & ALTIN DOCK
           ============================================================ */}
        <section className="space-y-3">
          {/* 4'lü Favori Dersler & Görevler Tepsisi */}
          <div className="lobby-tray rounded-2xl border border-[#DFD5C3] bg-[#F1E9DA]/90 p-2.5 shadow-inner sm:p-3">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-xs font-extrabold text-ink">
                {isAr ? "الدروس المفضلة والمهام" : "Favori Dersler & Görevler"}
              </span>
              <span className="text-[11px] font-bold text-surface-muted">
                {favoriteCourses.length}/4
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {slots.map((slot) => {
                if (slot.kind === "course") {
                  return (
                    <Link
                      key={slot.slug}
                      href={`/courses/${slot.slug}`}
                      className="lobby-card group relative flex flex-col items-center justify-center rounded-xl border border-[#DDD3BF] bg-[#FFFDF9] px-1.5 py-2.5 text-center shadow-[0_2px_0_#DDD3BF] transition-all hover:border-primary/60 hover:-translate-y-0.5"
                    >
                      <Star
                        className="absolute right-1.5 top-1.5 h-3.5 w-3.5 fill-[#E5A93C] text-[#C88E26]"
                        aria-hidden="true"
                      />
                      <BookOpen
                        className="h-5 w-5 text-[#1D4E89]"
                        aria-hidden="true"
                      />
                      <span className="mt-1.5 line-clamp-2 min-h-[26px] text-[10px] font-extrabold leading-tight text-ink sm:text-[11px]">
                        {slot.title}
                      </span>
                    </Link>
                  );
                }

                if (slot.kind === "due") {
                  return (
                    <Link
                      key="due-mission"
                      href="/rearapca"
                      className="group flex flex-col items-center justify-center rounded-xl border-2 border-[#7FAEDB] bg-[#EAF2FA] px-1.5 py-2.5 text-center shadow-[0_2px_0_#B8D2EC] transition-all hover:-translate-y-0.5"
                    >
                      <Target
                        className="h-5 w-5 text-[#1D4E89]"
                        aria-hidden="true"
                      />
                      <span className="mt-1.5 min-h-[26px] text-[10px] font-black leading-tight text-[#0F2A4A] sm:text-[11px]">
                        {isAr ? `${slot.count} مراجعة` : `${slot.count} Tekrar`}
                      </span>
                    </Link>
                  );
                }

                return (
                  <Link
                    key={`empty-${slot.index}`}
                    href="/departments/usul-al-fiqh"
                    className="group flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#C7B99F] bg-[#FAF6EE]/70 px-1.5 py-2.5 text-center transition-colors hover:border-primary/60 hover:bg-[#FFFDF9]"
                  >
                    <Plus
                      className="h-5 w-5 text-[#8A7D66] transition-colors group-hover:text-primary"
                      aria-hidden="true"
                    />
                    <span className="mt-1.5 text-[10px] font-bold leading-tight text-[#786D5A] group-hover:text-ink">
                      {isAr ? "أضف درساً" : "Favori Ekle"}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* 3'lü Ana Aksiyon Dock: Usûl-i Fıkıh · [Çalışmaya Başla] · Usûl-i Dîn */}
          <div className="rounded-[22px] border-2 border-[#4B82BD] bg-gradient-to-b from-[#255D9B] via-[#1D4E89] to-[#143761] p-2 shadow-[0_6px_0_#0F2A4A,0_12px_24px_rgba(15,42,74,0.2)]">
            <div className="grid grid-cols-[1fr_1.48fr_1fr] items-stretch gap-2">
              {/* Sol: Usûl-i Fıkıh */}
              <Link
                href="/departments/usul-al-fiqh"
                className="group flex flex-col items-center justify-center rounded-2xl border-2 border-[#639AD4]/60 bg-gradient-to-b from-[#2E6DB0] via-[#1D4E89] to-[#153A66] px-2 py-3 text-center text-white shadow-[0_4px_0_#0D2440,inset_0_2px_0_rgba(255,255,255,0.22)] transition-all hover:brightness-110 active:translate-y-0.5 active:shadow-[0_2px_0_#0D2440]"
              >
                <Scale
                  className="h-5 w-5 text-[#FAF6EE]"
                  aria-hidden="true"
                />
                <span className="mt-1.5 text-xs font-extrabold leading-tight sm:text-sm">
                  {isAr ? "أصول الفقه" : "Usûl-i Fıkıh"}
                </span>
              </Link>

              {/* Orta: Çalışmaya Başla (Yumuşak Bal Altını) */}
              <Link
                href="/rearapca"
                className="group relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-[#FCE7B2] bg-gradient-to-b from-[#F8DC95] via-[#EBB951] to-[#D99B2E] px-3 py-3 text-center text-[#0F2A4A] shadow-[0_5px_0_#9A6B1A,inset_0_2px_0_rgba(255,255,255,0.55)] transition-all hover:brightness-105 active:translate-y-[3px] active:shadow-[0_2px_0_#9A6B1A]"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-3 top-1 h-2 rounded-full bg-white/40 blur-[1px]"
                />
                <span className="relative text-base font-black tracking-tight sm:text-lg">
                  {isAr ? "ابدأ الدراسة" : "Çalışmaya Başla"}
                </span>
                <span className="relative mt-0.5 text-[11px] font-bold text-[#4C3409]">
                  {data.dueCount > 0
                    ? isAr
                      ? `${data.dueCount} مراجعة جاهزة`
                      : `${data.dueCount} tekrar hazır`
                    : isAr
                      ? "Rearapça اليومي"
                      : "Rearapça Günlük"}
                </span>
              </Link>

              {/* Sağ: Usûl-i Dîn */}
              <Link
                href="/departments/usul-al-din"
                className="group flex flex-col items-center justify-center rounded-2xl border-2 border-[#639AD4]/60 bg-gradient-to-b from-[#2E6DB0] via-[#1D4E89] to-[#153A66] px-2 py-3 text-center text-white shadow-[0_4px_0_#0D2440,inset_0_2px_0_rgba(255,255,255,0.22)] transition-all hover:brightness-110 active:translate-y-0.5 active:shadow-[0_2px_0_#0D2440]"
              >
                <BookOpen
                  className="h-5 w-5 text-[#FAF6EE]"
                  aria-hidden="true"
                />
                <span className="mt-1.5 text-xs font-extrabold leading-tight sm:text-sm">
                  {isAr ? "أصول الدين" : "Usûl-i Dîn"}
                </span>
              </Link>
            </div>
          </div>
        </section>
      </div>

      {/* Günlük Hedef Yerinde Yönetim Modalı */}
      {goalModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2A4A]/55 px-4 backdrop-blur-[2px]"
          onClick={() => {
            if (!savingGoal) setGoalModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="daily-goal-modal-title"
            onClick={(event) => event.stopPropagation()}
            className="lobby-card w-full max-w-sm rounded-2xl border-2 border-[#DFCEAE] bg-[#FFFDF9] p-5 text-ink shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#C88E26] bg-gradient-to-b from-[#F9E2AA] to-[#E5A93C] text-[#0F2A4A]">
                  <Target className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2
                    id="daily-goal-modal-title"
                    className="text-base font-black text-ink"
                  >
                    {isAr ? "الهدف اليومي للكلمات" : "Günlük Kelime Hedefi"}
                  </h2>
                  <p className="text-xs font-medium text-surface-muted">
                    {isAr
                      ? `اليوم: ${data.learnedToday} / ${dailyGoal} كلمة`
                      : `Bugün öğrenilen: ${data.learnedToday} / ${dailyGoal} kelime`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={savingGoal}
                onClick={() => setGoalModalOpen(false)}
                aria-label={isAr ? "إغلاق" : "Kapat"}
                className="rounded-lg p-1.5 text-surface-muted transition-colors hover:bg-cream hover:text-ink disabled:opacity-50"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={(event) => void saveDailyGoal(event)} className="mt-4 space-y-4">
              {/* Hızlı Seçimler */}
              <div>
                <p className="mb-2 text-xs font-bold text-surface-muted">
                  {isAr ? "اختيار سريع" : "Hızlı seçim"}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {DAILY_GOAL_PRESETS.map((preset) => {
                    const selected = parsedDraftGoal === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setDraftGoal(String(preset))}
                        className={`rounded-xl border px-3 py-2 text-sm font-extrabold transition-all ${
                          selected
                            ? "border-[#1D4E89] bg-[#1D4E89] text-white shadow-[0_2px_0_#0F2A4A]"
                            : "border-[#DFD5C3] bg-[#FAF6EE] text-ink hover:border-primary/50"
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Manuel Artır / Azalt ve Giriş */}
              <div>
                <label
                  htmlFor="lobby-daily-goal-input"
                  className="mb-1.5 block text-xs font-bold text-surface-muted"
                >
                  {isAr ? "أو أدخل عدداً مخصصاً" : "Veya özel sayı belirle"}
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setDraftGoal(String(Math.max(1, parsedDraftGoal - 5)))
                    }
                    aria-label={isAr ? "إنقاص 5" : "5 azalt"}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#DFD5C3] bg-[#FAF6EE] text-ink transition-colors hover:border-primary"
                  >
                    <Minus className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <input
                    id="lobby-daily-goal-input"
                    type="number"
                    min={1}
                    max={500}
                    inputMode="numeric"
                    value={draftGoal}
                    onChange={(event) => setDraftGoal(event.target.value)}
                    className="h-10 flex-1 rounded-xl border border-[#DFD5C3] bg-[#FFFDF9] px-3 text-center text-base font-black text-ink focus:border-primary focus:outline-none"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setDraftGoal(String(Math.min(500, parsedDraftGoal + 5)))
                    }
                    aria-label={isAr ? "زيادة 5" : "5 artır"}
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#DFD5C3] bg-[#FAF6EE] text-ink transition-colors hover:border-primary"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {goalError && (
                <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                  {goalError}
                </p>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  disabled={savingGoal}
                  onClick={() => setGoalModalOpen(false)}
                  className="flex-1 rounded-xl border border-[#DFD5C3] bg-[#FAF6EE] px-4 py-2.5 text-sm font-bold text-ink transition-colors hover:bg-cream disabled:opacity-50"
                >
                  {isAr ? "إلغاء" : "Vazgeç"}
                </button>
                <button
                  type="submit"
                  disabled={savingGoal}
                  className="flex-1 rounded-xl border-2 border-[#C88E26] bg-gradient-to-b from-[#F8DC95] via-[#EBB951] to-[#D99B2E] px-4 py-2.5 text-sm font-black text-[#0F2A4A] shadow-[0_3px_0_#9A6B1A] transition-all hover:brightness-105 active:translate-y-0.5 disabled:opacity-60"
                >
                  {savingGoal
                    ? isAr
                      ? "جار الحفظ..."
                      : "Kaydediliyor..."
                    : isAr
                      ? "حفظ"
                      : "Kaydet"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
