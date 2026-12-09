"use client";

import { useMemo, useState } from "react";
import {
  Award,
  BookOpen,
  ClipboardCheck,
  Compass,
  Flame,
  Layers3,
  Lock,
  Map as MapIcon,
  RefreshCw,
  Snowflake,
  Sparkles,
  Target,
  Trophy,
} from "lucide-react";
import {
  BADGE_CATEGORY_LABELS,
  type BadgeCategory,
  type BadgeIconName,
  type BadgeTier,
} from "@/data/badges";
import { useSitePreferences } from "@/components/settings/SitePreferencesProvider";
import type { GamificationSummary } from "@/lib/gamification-types";

const TIER_STYLES: Record<
  BadgeTier,
  { ring: string; iconBg: string; labelTr: string; labelAr: string }
> = {
  starter: {
    ring: "border-primary/25 bg-primary-light",
    iconBg: "bg-primary text-white",
    labelTr: "Başlangıç",
    labelAr: "بداية",
  },
  bronze: {
    ring: "border-amber-200 bg-amber-50",
    iconBg: "bg-amber-600 text-white",
    labelTr: "Bronz",
    labelAr: "برونزي",
  },
  silver: {
    ring: "border-slate-300 bg-slate-100",
    iconBg: "bg-slate-600 text-white",
    labelTr: "Gümüş",
    labelAr: "فضي",
  },
  gold: {
    ring: "border-amber-300 bg-amber-50",
    iconBg: "bg-amber-500 text-ink",
    labelTr: "Altın",
    labelAr: "ذهبي",
  },
  emerald: {
    ring: "border-primary/40 bg-primary-light",
    iconBg: "bg-ink text-gold-light",
    labelTr: "Çini",
    labelAr: "لازوردي",
  },
  diamond: {
    ring: "border-sky-300 bg-sky-50",
    iconBg: "bg-sky-600 text-white",
    labelTr: "Elmas",
    labelAr: "ماسي",
  },
};

function BadgeIcon({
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

function formatLedgerLabel(
  source: string,
  action: string,
  isAr: boolean,
): string {
  const key = `${source}:${action}`;
  const map: Record<string, { tr: string; ar: string }> = {
    "rearapca:first_learned": {
      tr: "Rearapça — Yeni kelime öğrenildi",
      ar: "Rearapça — تعلّم كلمة جديدة",
    },
    "rearapca:review_success": {
      tr: "Rearapça — Tekrar tamamlandı",
      ar: "Rearapça — إتمام مراجعة",
    },
    "rearapca:mastered": {
      tr: "Rearapça — Kalıcı ezber tamamlandı",
      ar: "Rearapça — إتقان كلمة",
    },
    "rearapca:daily_goal": {
      tr: "Rearapça — Günlük hedef bonusu",
      ar: "Rearapça — مكافأة الهدف اليومي",
    },
    "course_vocab:unit_test": {
      tr: "Ders Kelimeleri — Ünite testi",
      ar: "مفردات الدروس — اختبار وحدة",
    },
    "course_vocab:unit_test_high_score": {
      tr: "Ders Kelimeleri — Yüksek başarı testi",
      ar: "مفردات الدروس — اختبار بتفوق",
    },
    "mindmap:week_explored": {
      tr: "Zihin Şeması — Yeni hafta keşfi",
      ar: "الخريطة الذهنية — استكشاف أسبوع",
    },
    "streak:daily_streak": {
      tr: "Günlük çalışma serisi bonusu",
      ar: "مكافأة السلسلة اليومية",
    },
    "streak:daily_streak_bonus": {
      tr: "7+ gün seri bonusu",
      ar: "مكافأة سلسلة 7+ أيام",
    },
  };

  const match = map[key];
  if (match) return isAr ? match.ar : match.tr;
  return isAr ? "نشاط علمي" : "İlmi çalışma";
}

function formatShortDate(iso: string, isAr: boolean): string {
  return new Date(iso).toLocaleDateString(isAr ? "ar" : "tr-TR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(iso: string, isAr: boolean): string {
  return new Date(iso).toLocaleString(isAr ? "ar" : "tr-TR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

type FilterOption = "all" | BadgeCategory;

const FILTER_ORDER: FilterOption[] = [
  "all",
  "starter",
  "words",
  "mastery",
  "streak",
  "discipline",
];

export default function ProfileGamificationSection({
  summary,
}: {
  summary: GamificationSummary;
}) {
  const { language, direction } = useSitePreferences();
  const isAr = language === "ar";
  const [category, setCategory] = useState<FilterOption>("all");

  const filteredBadges = useMemo(() => {
    const list =
      category === "all"
        ? summary.badges
        : summary.badges.filter((badge) => badge.category === category);

    return [...list].sort((a, b) => {
      if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1;
      return b.progressPercent - a.progressPercent;
    });
  }, [category, summary.badges]);

  const nextBadge = useMemo(() => {
    return (
      [...summary.badges]
        .filter((badge) => !badge.unlocked)
        .sort((a, b) => b.progressPercent - a.progressPercent)[0] ?? null
    );
  }, [summary.badges]);

  if (!summary.enabled) {
    return (
      <section
        id="oyunlastirma"
        className="mb-6 rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-surface-muted shadow-sm"
      >
        <p className="font-semibold text-slate-800">
          XP, Seri ve Rozet sistemi hazır bekliyor.
        </p>
        <p className="mt-1">
          Etkinleştirmek için güncel{" "}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
            supabase/schema.sql
          </code>{" "}
          dosyasını Supabase SQL Editor&apos;da çalıştırın.
        </p>
      </section>
    );
  }

  return (
    <section
      id="oyunlastirma"
      dir={direction}
      className={`mb-6 space-y-6 ${isAr ? "font-arabic" : ""}`}
    >
      {/* Üst Özet Kartları: Seviye & XP · Çalışma Serisi · Rozet Özeti */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {/* Seviye ve XP */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-light px-3 py-1 text-xs font-bold text-primary">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {isAr ? `المستوى ${summary.level}` : `Seviye ${summary.level}`}
            </span>
            <span className="text-sm font-bold text-slate-900">
              {summary.totalXp.toLocaleString(isAr ? "ar" : "tr-TR")} XP
            </span>
          </div>

          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between text-xs text-surface-muted">
              <span>
                {summary.xpInCurrentLevel} / {summary.xpForNextLevel} XP
              </span>
              <span className="font-semibold text-primary">
                %{summary.progressPercent}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-primary transition-all duration-300"
                style={{ width: `${summary.progressPercent}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-surface-muted">
              {isAr
                ? `متبقي ${summary.xpForNextLevel - summary.xpInCurrentLevel} XP للمستوى ${summary.level + 1}`
                : `Seviye ${summary.level + 1} için ${summary.xpForNextLevel - summary.xpInCurrentLevel} XP kaldı`}
            </p>
          </div>
        </div>

        {/* Seri (Streak) + Haftalık 1 Freeze */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-surface-muted">
              <Flame className="h-4 w-4 text-amber-500" aria-hidden="true" />
              {isAr ? "سلسلة الدراسة" : "Çalışma Serisi"}
            </span>
            <span className="text-xs font-semibold text-surface-muted">
              {isAr
                ? `الأطول: ${summary.longestStreak} يوم`
                : `En uzun: ${summary.longestStreak} gün`}
            </span>
          </div>

          <p className="mt-3 text-3xl font-bold text-slate-900">
            {summary.effectiveStreak}{" "}
            <span className="text-sm font-semibold text-surface-muted">
              {isAr ? "يوم" : "gün"}
            </span>
          </p>

          <div className="mt-3">
            {summary.atRiskWithFreeze ? (
              <p className="inline-flex items-center gap-1.5 rounded-lg bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-700">
                <Snowflake className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {isAr
                  ? "ادرس اليوم لتفعيل الحماية الأسبوعية وحفظ سلسلتك"
                  : "Bugün çalışırsan haftalık koruma hakkınla serin devam eder"}
              </p>
            ) : summary.freezeAvailableThisWeek ? (
              <p className="inline-flex items-center gap-1.5 rounded-lg bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-700">
                <Snowflake className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {isAr
                  ? "حماية أسبوعية جاهزة (1/1)"
                  : "Bu hafta 1 seri koruma hakkı hazır"}
              </p>
            ) : (
              <p className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-surface-muted">
                <Snowflake className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {isAr
                  ? "استُخدمت حماية هذا الأسبوع"
                  : "Bu haftanın koruma hakkı kullanıldı"}
              </p>
            )}
          </div>
        </div>

        {/* Rozet Özeti */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-surface-muted">
              <Trophy className="h-4 w-4 text-primary" aria-hidden="true" />
              {isAr ? "الأوسمة" : "Rozetler"}
            </span>
            <span className="text-xs font-semibold text-primary">
              {summary.unlockedBadgeCount} / {summary.totalBadgeCount}
            </span>
          </div>

          <p className="mt-3 text-3xl font-bold text-slate-900">
            {summary.unlockedBadgeCount}{" "}
            <span className="text-sm font-semibold text-surface-muted">
              {isAr ? "وسام مفتوح" : "rozet kazanıldı"}
            </span>
          </p>

          {nextBadge ? (
            <p className="mt-3 truncate text-xs text-surface-muted">
              {isAr ? "الأقرب: " : "En yakın: "}
              <span className="font-semibold text-slate-700">
                {isAr ? nextBadge.titleAr : nextBadge.titleTr}
              </span>{" "}
              ({nextBadge.current}/{nextBadge.target})
            </p>
          ) : (
            <p className="mt-3 text-xs font-semibold text-primary">
              {isAr ? "أحسنت! فتحت جميع الأوسمة." : "Harika! Tüm rozetleri kazandın."}
            </p>
          )}
        </div>
      </div>

      {/* Rozet Vitrini */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-primary">
              {isAr ? "معرض الأوسمة" : "Rozet Vitrini"}
            </h2>
            <p className="mt-0.5 text-xs text-surface-muted">
              {isAr
                ? "الأوسمة المفتوحة وتقدّمك نحو الأوسمة القادمة"
                : "Kazanılan rozetlerin ve sıradaki hedeflere ilerlemen"}
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {FILTER_ORDER.map((item) => {
              const active = category === item;
              const label =
                item === "all"
                  ? isAr
                    ? "الكل"
                    : "Tümü"
                  : isAr
                    ? BADGE_CATEGORY_LABELS[item].ar
                    : BADGE_CATEGORY_LABELS[item].tr;

              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => setCategory(item)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-primary text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredBadges.map((badge) => {
            const tierStyle = TIER_STYLES[badge.tier];
            const title = isAr ? badge.titleAr : badge.titleTr;
            const description = isAr ? badge.descriptionAr : badge.descriptionTr;

            return (
              <article
                key={badge.id}
                className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                  badge.unlocked
                    ? tierStyle.ring
                    : "border-slate-200 bg-slate-50 opacity-80"
                }`}
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      badge.unlocked
                        ? tierStyle.iconBg
                        : "bg-slate-200 text-slate-500"
                    }`}
                  >
                    {badge.unlocked ? (
                      <BadgeIcon name={badge.icon} className="h-5 w-5" />
                    ) : (
                      <Lock className="h-4 w-4" aria-hidden="true" />
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="truncate text-sm font-bold text-slate-900">
                        {title}
                      </h3>
                      <span className="shrink-0 rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                        {isAr ? tierStyle.labelAr : tierStyle.labelTr}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-surface-muted">
                      {description}
                    </p>
                  </div>
                </div>

                <div className="mt-3 pt-2">
                  {badge.unlocked ? (
                    <p className="text-[11px] font-semibold text-primary">
                      {badge.unlockedAt
                        ? `${isAr ? "فُتح في" : "Kazanıldı"} · ${formatShortDate(badge.unlockedAt, isAr)}`
                        : isAr
                          ? "مفتوح"
                          : "Kazanıldı"}
                    </p>
                  ) : (
                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px] text-surface-muted">
                        <span>
                          {badge.current} / {badge.target}
                        </span>
                        <span>%{badge.progressPercent}</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${badge.progressPercent}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Son XP Hareketleri */}
      {summary.recentLedger.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-bold text-primary">
            {isAr ? "آخر نقاط الخبرة" : "Son XP Hareketleri"}
          </h2>
          <ul className="divide-y divide-slate-100">
            {summary.recentLedger.slice(0, 10).map((entry) => (
              <li
                key={entry.id}
                className="flex items-center justify-between gap-4 py-2.5 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-slate-800">
                    {formatLedgerLabel(entry.source, entry.action, isAr)}
                  </p>
                  <p className="text-xs text-surface-muted">
                    {formatDateTime(entry.createdAt, isAr)}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-primary-light px-2.5 py-1 text-xs font-bold text-primary">
                  +{entry.amount} XP
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
