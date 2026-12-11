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
  Lock,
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
  UserPlus,
  X,
} from "lucide-react";
import type { BadgeIconName, BadgeTier } from "@/data/badges";
import type { DepartmentId } from "@/data/departments";
import { getCourseBySlug } from "@/data/courses";
import { useGamification } from "@/components/gamification/GamificationProvider";
import MadrasaVerticalCarousel from "@/components/home/MadrasaVerticalCarousel";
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
  const [lockedModalDept, setLockedModalDept] = useState<DepartmentId | null>(
    null,
  );

  const canAccessUsulFiqh = data.departmentAccess.allowUsulFiqh;
  const canAccessUsulDin = data.departmentAccess.allowUsulDin;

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

  useEffect(() => {
    if (!lockedModalDept) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setLockedModalDept(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lockedModalDept]);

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
      <div className="relative z-10 mx-auto flex w-full max-w-2xl flex-1 flex-col justify-between gap-2 px-3 pb-[calc(5.25rem+env(safe-area-inset-bottom))] pt-2 sm:gap-4 sm:px-5 sm:pb-24 sm:pt-5">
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
            <span className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#E5A93C] bg-gradient-to-b from-[#2B66A8] via-[#1D4E89] to-[#0F2A4A] text-sm font-black text-white shadow-[0_3px_0_#0F2A4A] transition-transform group-hover:scale-105 sm:h-11 sm:w-10 sm:text-base">
              {level}
            </span>

            <div className="-ms-2.5 flex flex-1 flex-col justify-center overflow-hidden rounded-e-full border-2 border-[#C8D7E8] bg-[#FFFDF9] py-1 pe-2.5 ps-3.5 shadow-sm sm:py-1.5 sm:pe-3 sm:ps-4">
              <div className="relative h-4 w-full overflow-hidden rounded-full bg-[#163B68] sm:h-5">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#4F97D8] via-[#3B82C4] to-[#2463A6] transition-all duration-300"
                  style={{ width: `${Math.max(12, data.progressPercent)}%` }}
                />
                <span className="absolute inset-0 flex items-center justify-center text-[10px] font-extrabold tracking-tight text-white drop-shadow-[0_1px_1px_rgba(15,42,74,0.65)] sm:text-[11px]">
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
                className="lobby-card inline-flex items-center gap-1 rounded-full border border-[#DFD5C3] bg-[#FFFDF9] px-2.5 py-1 text-[11px] font-extrabold text-ink shadow-sm transition-colors hover:border-primary/50 sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-xs"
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
                className="lobby-card inline-flex items-center gap-1 rounded-full border border-[#DFD5C3] bg-[#FFFDF9] px-2.5 py-1 text-[11px] font-extrabold text-ink shadow-sm transition-colors hover:border-[#E5A93C] sm:px-3 sm:py-1.5 sm:text-xs"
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
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#C88E26] bg-gradient-to-b from-[#F7D996] via-[#EFC05B] to-[#DDA136] px-3 py-1.5 text-xs font-black text-[#0F2A4A] shadow-[0_3px_0_#9A6B1A] transition-transform hover:brightness-105 active:translate-y-0.5 sm:px-3.5 sm:py-2"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              {isAr ? "تسجيل الدخول" : "Giriş Yap"}
            </Link>
          )}
        </header>

        {/* ============================================================
            2. ÜST PROFİL + ROZET VİTRİNİ & SAĞ KONTROLLER
           ============================================================ */}
        <section className="grid grid-cols-12 items-start gap-2 sm:gap-3">
          {/* Sol Blok: Rozet Vitrini + İsim Soyisim Plakası */}
          <div className="col-span-7 flex flex-col gap-1.5 sm:col-span-8 sm:gap-2">
            {/* Rozet Vitrini (Parşömen Kart + Bal Altını Şerit Başlık) */}
            <Link
              href={data.isAuthed ? "/profil#oyunlastirma" : "/giris"}
              className="lobby-card group relative overflow-hidden rounded-2xl border-2 border-[#DFCEAE] bg-[#FBF6EA] px-2.5 pb-2 pt-1.5 shadow-sm transition-all hover:border-[#C8A96E] sm:px-3 sm:pb-3 sm:pt-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-b-xl rounded-t-md border border-[#C88E26]/60 bg-gradient-to-b from-[#F7DB9C] to-[#E5A93C] px-2.5 py-0.5 text-[10px] font-black text-[#0F2A4A] shadow-sm sm:px-3 sm:text-[11px]">
                  {isAr ? "معرض الأوسمة" : "Rozet Vitrini"}
                </span>
                <span className="rounded-full border border-[#DFCEAE] bg-[#FFFDF9] px-1.5 py-0.5 text-[10px] font-extrabold text-[#5B6B7C] sm:px-2">
                  {data.unlockedBadgeCount}/{data.totalBadgeCount}
                </span>
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-1.5 sm:mt-2.5 sm:justify-start sm:gap-2.5">
                {data.featuredBadges.length > 0 ? (
                  data.featuredBadges.slice(0, 4).map((badge) => (
                    <span
                      key={badge.id}
                      title={isAr ? badge.titleAr : badge.titleTr}
                      className={`flex h-8 w-8 items-center justify-center rounded-full border-2 bg-gradient-to-b shadow-sm transition-transform group-hover:scale-105 sm:h-10 sm:w-10 ${BADGE_MEDALLION_STYLE[badge.tier]}`}
                    >
                      <LobbyBadgeIcon name={badge.icon} className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    </span>
                  ))
                ) : (
                  <div className="flex items-center gap-2 py-0.5 sm:py-1">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-[#DFCEAE] bg-[#F1E9DA] text-[#1D4E89] sm:h-9 sm:w-9">
                      <Award className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="text-[11px] font-bold leading-snug text-[#5B6B7C] sm:text-xs">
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
              className="lobby-card flex items-center justify-between gap-1.5 rounded-2xl border-2 border-[#1D4E89] bg-[#FFFDF9] px-2.5 py-1.5 shadow-[0_3px_0_#0F2A4A] transition-transform hover:brightness-[0.99] active:translate-y-0.5 sm:gap-2 sm:px-3.5 sm:py-2.5"
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-black text-ink sm:text-sm">
                  {data.isAuthed
                    ? data.fullName || (isAr ? "طالب العلم" : "İlim Talebesi")
                    : isAr
                      ? "زائر"
                      : "Misafir Öğrenci"}
                </p>
                <p className="truncate text-[10px] font-semibold text-surface-muted sm:text-[11px]">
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

              <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#FAF2E1] px-2 py-0.5 text-xs font-black text-[#9A6B1A] sm:px-2.5 sm:py-1 sm:text-sm">
                <Trophy
                  className="h-3.5 w-3.5 text-[#D99B2B] sm:h-4 sm:w-4"
                  aria-hidden="true"
                />
                <span>{data.totalLearnedWords}</span>
              </span>
            </Link>
          </div>

          {/* Sağ Blok: İznik Mavisi 3D Butonlar (Profilim & Ayarlar) + Bal Altını Günlük Hedef */}
          <div className="col-span-5 flex flex-col gap-1.5 sm:col-span-4 sm:gap-2">
            <div className="flex items-center gap-1 sm:gap-1.5">
              <Link
                href={data.isAuthed ? "/profil" : "/giris"}
                title={isAr ? "ملفي" : "Profilim"}
                className="flex flex-1 flex-col items-center justify-center rounded-2xl border-2 border-[#5D95CE]/70 bg-gradient-to-b from-[#2F70B5] via-[#1D4E89] to-[#163B68] px-1 py-1.5 text-white shadow-[0_3px_0_#0F2A4A,inset_0_1px_0_rgba(255,255,255,0.3)] transition-all hover:brightness-110 active:translate-y-0.5 active:shadow-[0_2px_0_#0F2A4A] sm:px-2 sm:py-2.5 sm:shadow-[0_4px_0_#0F2A4A,inset_0_1px_0_rgba(255,255,255,0.3)]"
              >
                <User className="h-4 w-4 text-[#FAF6EE] sm:h-5 sm:w-5" aria-hidden="true" />
                <span className="mt-0.5 text-[9px] font-extrabold leading-none sm:mt-1 sm:text-[10px]">
                  {isAr ? "ملفي" : "Profilim"}
                </span>
              </Link>

              <Link
                href="/ayarlar"
                title={isAr ? "الإعدادات" : "Ayarlar"}
                className="flex flex-1 flex-col items-center justify-center rounded-2xl border-2 border-[#5D95CE]/70 bg-gradient-to-b from-[#2F70B5] via-[#1D4E89] to-[#163B68] px-1 py-1.5 text-white shadow-[0_3px_0_#0F2A4A,inset_0_1px_0_rgba(255,255,255,0.3)] transition-all hover:brightness-110 active:translate-y-0.5 active:shadow-[0_2px_0_#0F2A4A] sm:px-2 sm:py-2.5 sm:shadow-[0_4px_0_#0F2A4A,inset_0_1px_0_rgba(255,255,255,0.3)]"
              >
                <Settings
                  className="h-4 w-4 text-[#FAF6EE] sm:h-5 sm:w-5"
                  aria-hidden="true"
                />
                <span className="mt-0.5 text-[9px] font-extrabold leading-none sm:mt-1 sm:text-[10px]">
                  {isAr ? "الإعدادات" : "Ayarlar"}
                </span>
              </Link>

              {data.isTeacher && (
                <Link
                  href="/panel"
                  title={isAr ? "لوحة التحكم" : "Öğretmen Paneli"}
                  className="flex flex-1 flex-col items-center justify-center rounded-2xl border-2 border-[#C88E26] bg-gradient-to-b from-[#F7DB9C] via-[#EFC264] to-[#DDA136] px-1 py-1.5 text-[#0F2A4A] shadow-[0_3px_0_#9A6B1A] transition-all hover:brightness-105 active:translate-y-0.5 sm:flex-none sm:px-2 sm:py-2.5 sm:shadow-[0_4px_0_#9A6B1A]"
                >
                  <GraduationCap className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
                  <span className="mt-0.5 text-[9px] font-black leading-none sm:mt-1 sm:text-[10px]">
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
              className="group relative w-full overflow-hidden rounded-2xl border-2 border-[#C88E26] bg-gradient-to-b from-[#F9E2AA] via-[#EFC264] to-[#DEA33B] px-2.5 py-2 text-start text-[#0F2A4A] shadow-[0_3px_0_#9A6B1A,inset_0_1px_0_rgba(255,255,255,0.5)] transition-all hover:brightness-105 active:translate-y-0.5 active:shadow-[0_2px_0_#9A6B1A] sm:px-3 sm:py-2.5 sm:shadow-[0_4px_0_#9A6B1A,inset_0_1px_0_rgba(255,255,255,0.5)]"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[9px] font-black uppercase tracking-wider text-[#5F3F08] sm:text-[10px]">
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

              <div className="mt-0.5 flex items-baseline gap-1 sm:mt-1">
                <span className="text-sm font-black leading-none text-[#0F2A4A] sm:text-base">
                  {data.learnedToday}/{dailyGoal}
                </span>
                <span className="text-[10px] font-bold text-[#3B2A0C] sm:text-[11px]">
                  {dailyGoalDone
                    ? isAr
                      ? "مكتمل!"
                      : "tamam!"
                    : isAr
                      ? "كلمة"
                      : "kelime"}
                </span>
              </div>

              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#8D6217]/30 sm:mt-2 sm:h-2">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#2D70B5] to-[#1D4E89] transition-all duration-300"
                  style={{ width: `${Math.max(8, dailyGoalPercent)}%` }}
                />
              </div>
            </button>
          </div>
        </section>

        {/* ============================================================
            3. MERKEZ 7 MİNYATÜR MEDRESE KARUSELİ (Dikey Kaydırma)
           ============================================================ */}
        <MadrasaVerticalCarousel />

        {/* ============================================================
            4. ALT AKSİYON ALANI: 4'LÜ FAVORİ YUVASI + 3'LÜ ÇİNİ & ALTIN DOCK
           ============================================================ */}
        <section className="space-y-2 sm:space-y-3">
          {/* 4'lü Favori Dersler & Görevler Tepsisi */}
          <div className="lobby-tray rounded-2xl border border-[#DFD5C3] bg-[#F1E9DA]/90 p-2 shadow-inner sm:p-3">
            <div className="mb-1.5 flex items-center justify-between px-1 sm:mb-2">
              <span className="text-[11px] font-extrabold text-ink sm:text-xs">
                {isAr ? "الدروس المفضلة والمهام" : "Favori Dersler & Görevler"}
              </span>
              <span className="text-[10px] font-bold text-surface-muted sm:text-[11px]">
                {favoriteCourses.length}/4
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
              {slots.map((slot) => {
                if (slot.kind === "course") {
                  return (
                    <Link
                      key={slot.slug}
                      href={`/courses/${slot.slug}`}
                      className="lobby-card group relative flex flex-col items-center justify-center rounded-xl border border-[#DDD3BF] bg-[#FFFDF9] px-1 py-1.5 text-center shadow-[0_2px_0_#DDD3BF] transition-all hover:border-primary/60 hover:-translate-y-0.5 sm:px-1.5 sm:py-2.5"
                    >
                      <Star
                        className="absolute right-1 top-1 h-3 w-3 fill-[#E5A93C] text-[#C88E26] sm:right-1.5 sm:top-1.5 sm:h-3.5 sm:w-3.5"
                        aria-hidden="true"
                      />
                      <BookOpen
                        className="h-4 w-4 text-[#1D4E89] sm:h-5 sm:w-5"
                        aria-hidden="true"
                      />
                      <span className="mt-1 line-clamp-2 min-h-[22px] text-[9px] font-extrabold leading-tight text-ink sm:mt-1.5 sm:min-h-[26px] sm:text-[11px]">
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
                      className="group flex flex-col items-center justify-center rounded-xl border-2 border-[#7FAEDB] bg-[#EAF2FA] px-1 py-1.5 text-center shadow-[0_2px_0_#B8D2EC] transition-all hover:-translate-y-0.5 sm:px-1.5 sm:py-2.5"
                    >
                      <Target
                        className="h-4 w-4 text-[#1D4E89] sm:h-5 sm:w-5"
                        aria-hidden="true"
                      />
                      <span className="mt-1 min-h-[22px] text-[9px] font-black leading-tight text-[#0F2A4A] sm:mt-1.5 sm:min-h-[26px] sm:text-[11px]">
                        {isAr ? `${slot.count} مراجعة` : `${slot.count} Tekrar`}
                      </span>
                    </Link>
                  );
                }

                const addFavHref = canAccessUsulFiqh
                  ? "/departments/usul-al-fiqh"
                  : canAccessUsulDin
                    ? "/departments/usul-al-din"
                    : null;

                if (!addFavHref) {
                  return (
                    <button
                      key={`empty-${slot.index}`}
                      type="button"
                      onClick={() => setLockedModalDept("usul-al-fiqh")}
                      className="group flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#C7B99F] bg-[#FAF6EE]/70 px-1 py-1.5 text-center transition-colors hover:border-primary/60 hover:bg-[#FFFDF9] sm:px-1.5 sm:py-2.5"
                    >
                      <Lock
                        className="h-3.5 w-3.5 text-[#8A7D66] transition-colors group-hover:text-primary sm:h-4 sm:w-4"
                        aria-hidden="true"
                      />
                      <span className="mt-1 text-[9px] font-bold leading-tight text-[#786D5A] group-hover:text-ink sm:mt-1.5 sm:text-[10px]">
                        {isAr ? "أضف درساً" : "Favori Ekle"}
                      </span>
                    </button>
                  );
                }

                return (
                  <Link
                    key={`empty-${slot.index}`}
                    href={addFavHref}
                    className="group flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#C7B99F] bg-[#FAF6EE]/70 px-1 py-1.5 text-center transition-colors hover:border-primary/60 hover:bg-[#FFFDF9] sm:px-1.5 sm:py-2.5"
                  >
                    <Plus
                      className="h-4 w-4 text-[#8A7D66] transition-colors group-hover:text-primary sm:h-5 sm:w-5"
                      aria-hidden="true"
                    />
                    <span className="mt-1 text-[9px] font-bold leading-tight text-[#786D5A] group-hover:text-ink sm:mt-1.5 sm:text-[10px]">
                      {isAr ? "أضف درساً" : "Favori Ekle"}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* 3'lü Ana Aksiyon Dock: Usûl-i Fıkıh · [Çalışmaya Başla] · Usûl-i Dîn */}
          <div className="rounded-[20px] border-2 border-[#4B82BD] bg-gradient-to-b from-[#255D9B] via-[#1D4E89] to-[#143761] p-1.5 shadow-[0_5px_0_#0F2A4A,0_10px_20px_rgba(15,42,74,0.2)] sm:rounded-[22px] sm:p-2 sm:shadow-[0_6px_0_#0F2A4A,0_12px_24px_rgba(15,42,74,0.2)]">
            <div className="grid grid-cols-[1fr_1.45fr_1fr] items-stretch gap-1.5 sm:grid-cols-[1fr_1.48fr_1fr] sm:gap-2">
              {/* Sol: Usûl-i Fıkıh */}
              {canAccessUsulFiqh ? (
                <Link
                  href="/departments/usul-al-fiqh"
                  className="group flex flex-col items-center justify-center rounded-2xl border-2 border-[#639AD4]/60 bg-gradient-to-b from-[#2E6DB0] via-[#1D4E89] to-[#153A66] px-1.5 py-2 text-center text-white shadow-[0_3px_0_#0D2440,inset_0_2px_0_rgba(255,255,255,0.22)] transition-all hover:brightness-110 active:translate-y-0.5 active:shadow-[0_2px_0_#0D2440] sm:px-2 sm:py-3 sm:shadow-[0_4px_0_#0D2440,inset_0_2px_0_rgba(255,255,255,0.22)]"
                >
                  <Scale
                    className="h-4 w-4 text-[#FAF6EE] sm:h-5 sm:w-5"
                    aria-hidden="true"
                  />
                  <span className="mt-1 text-[11px] font-extrabold leading-tight sm:mt-1.5 sm:text-sm">
                    {isAr ? "أصول الفقه" : "Usûl-i Fıkıh"}
                  </span>
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => setLockedModalDept("usul-al-fiqh")}
                  aria-haspopup="dialog"
                  title={
                    isAr
                      ? "مقفل — يتطلب موافقة المعلم"
                      : "Kilitli — Öğretmen izni gerekir"
                  }
                  className="group relative flex flex-col items-center justify-center rounded-2xl border-2 border-[#5A7B9E]/55 bg-gradient-to-b from-[#274A73] via-[#1B3759] to-[#122640] px-1.5 py-2 text-center text-white/80 shadow-[0_3px_0_#0B1B30,inset_0_1px_0_rgba(255,255,255,0.14)] transition-all hover:brightness-110 active:translate-y-0.5 active:shadow-[0_2px_0_#0B1B30] sm:px-2 sm:py-3 sm:shadow-[0_4px_0_#0B1B30,inset_0_1px_0_rgba(255,255,255,0.14)]"
                >
                  <span className="absolute end-1 top-1 flex h-4 w-4 items-center justify-center rounded-full border border-[#E5A93C]/70 bg-[#0F2A4A]/95 text-[#F4CC76] shadow-sm sm:end-1.5 sm:top-1.5 sm:h-5 sm:w-5">
                    <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                  </span>
                  <Scale
                    className="h-4 w-4 text-[#FAF6EE]/70 sm:h-5 sm:w-5"
                    aria-hidden="true"
                  />
                  <span className="mt-1 text-[11px] font-extrabold leading-tight sm:text-sm">
                    {isAr ? "أصول الفقه" : "Usûl-i Fıkıh"}
                  </span>
                  <span className="mt-0.5 text-[8px] font-bold uppercase tracking-wider text-[#F4CC76]/90 sm:text-[9px]">
                    {isAr ? "مقفل" : "Kilitli"}
                  </span>
                </button>
              )}

              {/* Orta: Çalışmaya Başla (Yumuşak Bal Altını) */}
              <Link
                href="/rearapca"
                className="group relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-[#FCE7B2] bg-gradient-to-b from-[#F8DC95] via-[#EBB951] to-[#D99B2E] px-2 py-2 text-center text-[#0F2A4A] shadow-[0_4px_0_#9A6B1A,inset_0_2px_0_rgba(255,255,255,0.55)] transition-all hover:brightness-105 active:translate-y-[3px] active:shadow-[0_2px_0_#9A6B1A] sm:px-3 sm:py-3 sm:shadow-[0_5px_0_#9A6B1A,inset_0_2px_0_rgba(255,255,255,0.55)]"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-3 top-1 h-2 rounded-full bg-white/40 blur-[1px]"
                />
                <span className="relative text-sm font-black tracking-tight sm:text-lg">
                  {isAr ? "ابدأ الدراسة" : "Çalışmaya Başla"}
                </span>
                <span className="relative mt-0.5 text-[10px] font-bold text-[#4C3409] sm:text-[11px]">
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
              {canAccessUsulDin ? (
                <Link
                  href="/departments/usul-al-din"
                  className="group flex flex-col items-center justify-center rounded-2xl border-2 border-[#639AD4]/60 bg-gradient-to-b from-[#2E6DB0] via-[#1D4E89] to-[#153A66] px-1.5 py-2 text-center text-white shadow-[0_3px_0_#0D2440,inset_0_2px_0_rgba(255,255,255,0.22)] transition-all hover:brightness-110 active:translate-y-0.5 active:shadow-[0_2px_0_#0D2440] sm:px-2 sm:py-3 sm:shadow-[0_4px_0_#0D2440,inset_0_2px_0_rgba(255,255,255,0.22)]"
                >
                  <BookOpen
                    className="h-4 w-4 text-[#FAF6EE] sm:h-5 sm:w-5"
                    aria-hidden="true"
                  />
                  <span className="mt-1 text-[11px] font-extrabold leading-tight sm:mt-1.5 sm:text-sm">
                    {isAr ? "أصول الدين" : "Usûl-i Dîn"}
                  </span>
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => setLockedModalDept("usul-al-din")}
                  aria-haspopup="dialog"
                  title={
                    isAr
                      ? "مقفل — يتطلب موافقة المعلم"
                      : "Kilitli — Öğretmen izni gerekir"
                  }
                  className="group relative flex flex-col items-center justify-center rounded-2xl border-2 border-[#5A7B9E]/55 bg-gradient-to-b from-[#274A73] via-[#1B3759] to-[#122640] px-1.5 py-2 text-center text-white/80 shadow-[0_3px_0_#0B1B30,inset_0_1px_0_rgba(255,255,255,0.14)] transition-all hover:brightness-110 active:translate-y-0.5 active:shadow-[0_2px_0_#0B1B30] sm:px-2 sm:py-3 sm:shadow-[0_4px_0_#0B1B30,inset_0_1px_0_rgba(255,255,255,0.14)]"
                >
                  <span className="absolute end-1 top-1 flex h-4 w-4 items-center justify-center rounded-full border border-[#E5A93C]/70 bg-[#0F2A4A]/95 text-[#F4CC76] shadow-sm sm:end-1.5 sm:top-1.5 sm:h-5 sm:w-5">
                    <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                  </span>
                  <BookOpen
                    className="h-4 w-4 text-[#FAF6EE]/70 sm:h-5 sm:w-5"
                    aria-hidden="true"
                  />
                  <span className="mt-1 text-[11px] font-extrabold leading-tight sm:text-sm">
                    {isAr ? "أصول الدين" : "Usûl-i Dîn"}
                  </span>
                  <span className="mt-0.5 text-[8px] font-bold uppercase tracking-wider text-[#F4CC76]/90 sm:text-[9px]">
                    {isAr ? "مقفل" : "Kilitli"}
                  </span>
                </button>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Kilitli Bölüm (Usûl-i Fıkıh / Usûl-i Dîn) Bilgilendirme Modalı */}
      {lockedModalDept && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2A4A]/55 px-4 backdrop-blur-[2px]"
          onClick={() => setLockedModalDept(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="locked-dept-modal-title"
            onClick={(event) => event.stopPropagation()}
            className="lobby-card w-full max-w-sm rounded-2xl border-2 border-[#DFCEAE] bg-[#FFFDF9] p-5 text-ink shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#C88E26] bg-gradient-to-b from-[#2E6DB0] to-[#163B68] text-[#F4CC76] shadow-sm">
                  <Lock className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2
                    id="locked-dept-modal-title"
                    className="text-base font-black text-ink"
                  >
                    {lockedModalDept === "usul-al-fiqh"
                      ? isAr
                        ? "أصول الفقه مقفل"
                        : "Usûl-i Fıkıh Kilitli"
                      : isAr
                        ? "أصول الدين مقفل"
                        : "Usûl-i Dîn Kilitli"}
                  </h2>
                  <p className="text-xs font-medium text-surface-muted">
                    {isAr
                      ? "يُفتح بموافقة المعلم"
                      : "Öğretmen onayı ile açılır"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setLockedModalDept(null)}
                aria-label={isAr ? "إغلاق" : "Kapat"}
                className="rounded-lg p-1.5 text-surface-muted transition-colors hover:bg-cream hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-3.5 text-xs leading-relaxed text-surface-muted">
              {!data.isAuthed
                ? isAr
                  ? "لفتح هذا القسم، سجّل كطالب ثم ارتبط بمعلمك عبر رمزه من الإعدادات، ليقوم المعلم بفتح القسم لك."
                  : "Bu bölümü açmak için önce öğrenci hesabı oluşturun, ardından Ayarlar’dan bir öğretmene bağlanın. Öğretmeniniz izin verdiğinde kilit otomatik olarak kalkar."
                : !data.departmentAccess.hasLinkedTeacher
                  ? isAr
                    ? "أنت مسجّل الآن، لكنك غير مرتبط بمعلم بعد. أدخل رمز معلمك من صفحة الإعدادات ليرى حسابك ويفتح لك هذا القسم."
                    : "Hesabınız hazır ancak henüz bir öğretmene bağlı değilsiniz. Ayarlar → Öğretmen İzinleri bölümünden öğretmen kodunu girerek öğrencisi olun."
                  : isAr
                    ? "ارتباطك بالمعلم فعّال، وبانتظار أن يفتح لك المعلم هذا القسم من لوحة المعلم."
                    : "Öğretmen bağlantınız aktif; ancak öğretmeniniz bu bölüm için henüz erişim izni açmadı. Öğretmeniniz kendi panelinden onay verdiğinde erişiminiz anında açılır."}
            </p>

            {/* 3 Adımlı Kilit Açma Durumu */}
            <ol className="mt-4 space-y-2 text-xs">
              <li className="flex items-center gap-2 rounded-xl border border-cream-border bg-surface px-3 py-2">
                <CheckCircle2
                  className={`h-4 w-4 shrink-0 ${
                    data.isAuthed ? "text-primary" : "text-surface-muted/40"
                  }`}
                  aria-hidden="true"
                />
                <span
                  className={
                    data.isAuthed
                      ? "font-bold text-ink"
                      : "font-medium text-surface-muted"
                  }
                >
                  {isAr ? "١. التسجيل كطالب" : "1. Öğrenci hesabı ile giriş yap"}
                </span>
              </li>
              <li className="flex items-center gap-2 rounded-xl border border-cream-border bg-surface px-3 py-2">
                <CheckCircle2
                  className={`h-4 w-4 shrink-0 ${
                    data.departmentAccess.hasLinkedTeacher
                      ? "text-primary"
                      : "text-surface-muted/40"
                  }`}
                  aria-hidden="true"
                />
                <span
                  className={
                    data.departmentAccess.hasLinkedTeacher
                      ? "font-bold text-ink"
                      : "font-medium text-surface-muted"
                  }
                >
                  {isAr
                    ? "٢. الارتباط بمعلم عبر الرمز"
                    : "2. Öğretmen koduyla öğretmene bağlan"}
                </span>
              </li>
              <li className="flex items-center gap-2 rounded-xl border border-cream-border bg-surface px-3 py-2">
                <Lock
                  className="h-4 w-4 shrink-0 text-[#C88E26]"
                  aria-hidden="true"
                />
                <span className="font-medium text-surface-muted">
                  {isAr
                    ? "٣. تفعيل القسم من لوحة المعلم"
                    : "3. Öğretmen panelinden bölüm izninin açılması"}
                </span>
              </li>
            </ol>

            <div className="mt-4 flex flex-wrap gap-2">
              {!data.isAuthed ? (
                <>
                  <Link
                    href="/kayit"
                    onClick={() => setLockedModalDept(null)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-[#C88E26] bg-gradient-to-b from-[#F8DC95] to-[#DDA136] px-3 py-2.5 text-xs font-black text-[#0F2A4A] shadow-[0_3px_0_#9A6B1A] transition-all hover:brightness-105"
                  >
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    {isAr ? "إنشاء حساب" : "Kayıt Ol"}
                  </Link>
                  <Link
                    href="/giris"
                    onClick={() => setLockedModalDept(null)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2.5 text-xs font-extrabold text-white transition-colors hover:bg-primary-dark"
                  >
                    <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                    {isAr ? "تسجيل الدخول" : "Giriş Yap"}
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    href="/ayarlar"
                    onClick={() => setLockedModalDept(null)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2.5 text-xs font-extrabold text-white transition-colors hover:bg-primary-dark"
                  >
                    <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                    {!data.departmentAccess.hasLinkedTeacher
                      ? isAr
                        ? "ربط معلم الآن"
                        : "Öğretmen Kodu Gir"
                      : isAr
                        ? "عرض الإعدادات"
                        : "Ayarları Gör"}
                  </Link>
                  <button
                    type="button"
                    onClick={() => setLockedModalDept(null)}
                    className="rounded-xl border border-cream-border px-4 py-2.5 text-xs font-bold text-surface-muted transition-colors hover:bg-cream hover:text-ink"
                  >
                    {isAr ? "حسناً" : "Tamam"}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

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
