"use client";

import { useState, useTransition } from "react";
import {
  Award,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Flame,
  Lock,
  LockOpen,
  MessageSquareText,
  Scale,
  Send,
  Sparkles,
} from "lucide-react";
import {
  sendTeacherFeedback,
  toggleStudentDepartmentAccess,
} from "@/app/panel/actions";
import type { DepartmentId } from "@/data/departments";
import RearapcaAnalyticsPanel from "@/components/rearapca/RearapcaAnalyticsPanel";
import type { UserReadingStatsSummary } from "@/lib/book-reading-store";
import type { GamificationCompactSummary } from "@/lib/gamification-types";
import type {
  CareerSnapshotSummary,
  TeacherFeedback,
  TeacherPermission,
} from "@/lib/supabase/types";
import { formatStudyDuration } from "@/lib/study-time";

type PanelTab = "rearapca" | "time" | "career";

const TABS: { id: PanelTab; label: string }[] = [
  { id: "rearapca", label: "Rearapça" },
  { id: "time", label: "Çalışma Süresi" },
  { id: "career", label: "Üniversite" },
];

export interface StudentPanelCardProps {
  student: {
    id: string;
    name: string;
    permission: TeacherPermission;
    departmentAccess: {
      allowUsulFiqh: boolean;
      allowUsulDin: boolean;
    };
    lastActivityLabel: string;
    scopes: string[];
    bestVocab: { title: string; score: number }[];
    studyProgress: { courseTitle: string; percent: number | null }[];
    moduleStudyTimes: { moduleLabel: string; totalSeconds: number }[];
    studyTimeByCourse: {
      moduleLabel: string;
      courseTitle: string;
      totalSeconds: number;
    }[];
    career: CareerSnapshotSummary | null;
    gamification?: GamificationCompactSummary | null;
    readingStats?: UserReadingStatsSummary | null;
    feedback: TeacherFeedback[];
  };
}

function formatGpa(value: number | null | undefined) {
  if (typeof value !== "number") return "—";
  return value.toLocaleString("tr-TR", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  });
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("tr-TR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function StudentPanelCard({ student }: StudentPanelCardProps) {
  const [expanded, setExpanded] = useState(false);
  const defaultTab: PanelTab = student.permission.allow_rearapca
    ? "rearapca"
    : student.permission.allow_career
      ? "career"
      : "time";
  const [tab, setTab] = useState<PanelTab>(defaultTab);
  const [allowUsulFiqh, setAllowUsulFiqh] = useState(
    student.departmentAccess.allowUsulFiqh,
  );
  const [allowUsulDin, setAllowUsulDin] = useState(
    student.departmentAccess.allowUsulDin,
  );
  const [accessError, setAccessError] = useState<string | null>(null);
  const [pendingDept, setPendingDept] = useState<DepartmentId | null>(null);
  const [isTogglingAccess, startToggleAccess] = useTransition();

  const handleToggleDepartment = (department: DepartmentId) => {
    const nextValue =
      department === "usul-al-fiqh" ? !allowUsulFiqh : !allowUsulDin;
    setAccessError(null);
    setPendingDept(department);

    startToggleAccess(async () => {
      const result = await toggleStudentDepartmentAccess({
        studentId: student.id,
        department,
        enabled: nextValue,
      });

      setPendingDept(null);
      if (!result.ok) {
        setAccessError(result.error ?? "İzin güncellenemedi.");
        return;
      }

      if (typeof result.allowUsulFiqh === "boolean") {
        setAllowUsulFiqh(result.allowUsulFiqh);
      }
      if (typeof result.allowUsulDin === "boolean") {
        setAllowUsulDin(result.allowUsulDin);
      }
    });
  };

  const career = student.career;
  const atRiskCourses = career?.atRiskCourses ?? [];
  const totalStudySeconds = student.moduleStudyTimes.reduce(
    (sum, entry) => sum + entry.totalSeconds,
    0,
  );

  const initial = (student.name.trim()[0] ?? "?").toLocaleUpperCase("tr-TR");

  return (
    <article className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow">
      {/* Kompakt Öğrenci Satırı (İsim + Son Aktivite + En Sağda Aç/Kapat Butonu) */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5 sm:py-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-light text-sm font-black text-primary"
          >
            {initial}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-base font-bold text-slate-900 sm:text-lg">
                {student.name}
              </h2>
              <div className="hidden flex-wrap gap-1.5 sm:flex">
                {student.scopes.map((scope) => (
                  <span
                    key={scope}
                    className="rounded-full bg-primary-light px-2.5 py-0.5 text-[11px] font-bold text-primary"
                  >
                    {scope}
                  </span>
                ))}
              </div>
            </div>
            <p className="truncate text-xs text-surface-muted">
              Son aktivite: {student.lastActivityLabel}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          aria-label={
            expanded
              ? `${student.name} detaylarını kapat`
              : `${student.name} detaylarını aç`
          }
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors sm:px-3.5 ${
            expanded
              ? "border-primary bg-primary text-white hover:bg-primary-dark"
              : "border-cream-border bg-surface text-ink hover:border-primary/60 hover:bg-primary-light/50"
          }`}
        >
          <span>{expanded ? "Kapat" : "Detay"}</span>
          {expanded ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Geniş Detay Ekranı (Sadece butonla açıldığında görünür) */}
      {expanded && (
        <div className="border-t border-slate-200 px-4 pb-5 pt-4 sm:px-5">
          <div className="mb-3 flex flex-wrap gap-1.5 sm:hidden">
            {student.scopes.map((scope) => (
              <span
                key={scope}
                className="rounded-full bg-primary-light px-2.5 py-0.5 text-[11px] font-bold text-primary"
              >
                {scope}
              </span>
            ))}
          </div>

          {/* Bölüm Erişim İzinleri: Usûl-i Fıkıh & Usûl-i Dîn */}
          <div className="rounded-xl border border-cream-border bg-surface p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-ink">
              Bölüm Erişim İzinleri
            </p>
            <p className="text-xs text-surface-muted">
              Açtığınız bölümler bu öğrencinin ana sayfasında anında kilitten çıkar.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isTogglingAccess && pendingDept === "usul-al-fiqh"}
              onClick={() => handleToggleDepartment("usul-al-fiqh")}
              aria-pressed={allowUsulFiqh}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition-all disabled:opacity-60 ${
                allowUsulFiqh
                  ? "border-primary bg-primary text-white shadow-sm hover:bg-primary-dark"
                  : "border-cream-border bg-white text-ink hover:border-primary/60"
              }`}
            >
              <Scale className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Usûl-i Fıkıh</span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                  allowUsulFiqh
                    ? "bg-white/20 text-white"
                    : "bg-cream text-surface-muted"
                }`}
              >
                {allowUsulFiqh ? (
                  <>
                    <LockOpen className="h-3 w-3" aria-hidden="true" />
                    Açık
                  </>
                ) : (
                  <>
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    Kilitli
                  </>
                )}
              </span>
            </button>

            <button
              type="button"
              disabled={isTogglingAccess && pendingDept === "usul-al-din"}
              onClick={() => handleToggleDepartment("usul-al-din")}
              aria-pressed={allowUsulDin}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition-all disabled:opacity-60 ${
                allowUsulDin
                  ? "border-primary bg-primary text-white shadow-sm hover:bg-primary-dark"
                  : "border-cream-border bg-white text-ink hover:border-primary/60"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Usûl-i Dîn</span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-extrabold ${
                  allowUsulDin
                    ? "bg-white/20 text-white"
                    : "bg-cream text-surface-muted"
                }`}
              >
                {allowUsulDin ? (
                  <>
                    <LockOpen className="h-3 w-3" aria-hidden="true" />
                    Açık
                  </>
                ) : (
                  <>
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    Kilitli
                  </>
                )}
              </span>
            </button>
          </div>
        </div>

        {accessError && (
          <p className="mt-2.5 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">
            {accessError}
          </p>
        )}
      </div>

      <div className="mt-5 flex flex-wrap gap-1 rounded-full bg-cream p-1">
        {TABS.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => setTab(option.id)}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
              tab === option.id
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="mt-5">
        {tab === "rearapca" && (
          <div className="space-y-5">
            {!student.permission.allow_rearapca ? (
              <p className="rounded-lg bg-slate-50 px-4 py-8 text-center text-sm text-surface-muted">
                Öğrenci Rearapça iznini kapattı.
              </p>
            ) : (
              <>
                {student.gamification && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-surface p-3.5">
                      <p className="flex items-center gap-1 text-xs font-semibold text-surface-muted">
                        <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                        Seviye
                      </p>
                      <p className="mt-1 text-lg font-bold text-slate-900">
                        Seviye {student.gamification.level}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-surface p-3.5">
                      <p className="text-xs font-semibold text-surface-muted">
                        Toplam XP
                      </p>
                      <p className="mt-1 text-lg font-bold text-primary">
                        {student.gamification.totalXp.toLocaleString("tr-TR")} XP
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-surface p-3.5">
                      <p className="flex items-center gap-1 text-xs font-semibold text-surface-muted">
                        <Flame className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                        Çalışma Serisi
                      </p>
                      <p className="mt-1 text-lg font-bold text-slate-900">
                        {student.gamification.effectiveStreak} gün{" "}
                        <span className="text-xs font-medium text-surface-muted">
                          (en uzun {student.gamification.longestStreak})
                        </span>
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-surface p-3.5">
                      <p className="flex items-center gap-1 text-xs font-semibold text-surface-muted">
                        <Award className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                        Rozetler
                      </p>
                      <p className="mt-1 text-lg font-bold text-slate-900">
                        {student.gamification.unlockedBadgeCount} /{" "}
                        {student.gamification.totalBadgeCount}
                      </p>
                    </div>
                  </div>
                )}

                {student.readingStats && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-surface p-3.5">
                      <p className="text-xs font-semibold text-surface-muted">
                        Okunan Kitap
                      </p>
                      <p className="mt-1 text-lg font-bold text-primary">
                        {student.readingStats.completedBooksCount}{" "}
                        <span className="text-xs font-medium text-surface-muted">
                          ({student.readingStats.startedBooksCount} başlanan)
                        </span>
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-surface p-3.5">
                      <p className="text-xs font-semibold text-surface-muted">
                        Okunan Bölüm
                      </p>
                      <p className="mt-1 text-lg font-bold text-slate-900">
                        {student.readingStats.completedChaptersCount}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-surface p-3.5">
                      <p className="text-xs font-semibold text-surface-muted">
                        Okuma Süresi
                      </p>
                      <p className="mt-1 text-lg font-bold text-slate-900">
                        {student.readingStats.totalReadingSeconds > 0
                          ? formatStudyDuration(
                              student.readingStats.totalReadingSeconds,
                            )
                          : "0 dk"}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-surface p-3.5">
                      <p className="text-xs font-semibold text-surface-muted">
                        Bana Özel Kelime
                      </p>
                      <p className="mt-1 text-lg font-bold text-slate-900">
                        {student.readingStats.personalWordsCount}
                      </p>
                    </div>
                  </div>
                )}

                <RearapcaAnalyticsPanel studentId={student.id} />

                <div className="grid gap-5 lg:grid-cols-2">
                  <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h3 className="text-lg font-bold text-primary">Kelime Skorları</h3>
                    {student.bestVocab.length === 0 ? (
                      <p className="mt-3 text-sm text-surface-muted">
                        Henüz kelime çalışması yok.
                      </p>
                    ) : (
                      <ul className="mt-4 flex flex-col gap-2">
                        {student.bestVocab.map((entry, index) => (
                          <li
                            key={`${entry.title}-${index}`}
                            className="flex items-center justify-between gap-3 rounded-lg bg-surface px-3 py-2 text-sm"
                          >
                            <span className="truncate text-slate-700">
                              {entry.title}
                            </span>
                            <span className="shrink-0 font-bold text-primary">
                              {entry.score}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>

                  <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <h3 className="text-lg font-bold text-primary">
                      Zihin Şeması İlerlemesi
                    </h3>
                    {student.studyProgress.length === 0 ? (
                      <p className="mt-3 text-sm text-surface-muted">
                        Henüz zihin şeması ilerlemesi yok.
                      </p>
                    ) : (
                      <ul className="mt-4 flex flex-col gap-3">
                        {student.studyProgress.map((entry, index) => (
                          <li key={`${entry.courseTitle}-${index}`}>
                            <div className="mb-1 flex items-center justify-between text-sm">
                              <span className="truncate text-slate-700">
                                {entry.courseTitle}
                              </span>
                              <span className="shrink-0 text-surface-muted">
                                {entry.percent ?? 0}%
                              </span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-primary"
                                style={{ width: `${entry.percent ?? 0}%` }}
                              />
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </div>
              </>
            )}
          </div>
        )}

        {tab === "time" && (
          <div className="space-y-5">
            {!student.permission.allow_rearapca ? (
              <p className="rounded-lg bg-slate-50 px-4 py-8 text-center text-sm text-surface-muted">
                Çalışma süresi verileri Rearapça izniyle paylaşılır.
              </p>
            ) : (
              <>
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-lg font-bold text-primary">
                      Modül Bazında Süre
                    </h3>
                    {totalStudySeconds > 0 && (
                      <span className="rounded-lg bg-primary-light px-3 py-1.5 text-sm font-bold text-primary">
                        Toplam {formatStudyDuration(totalStudySeconds)}
                      </span>
                    )}
                  </div>
                  {student.moduleStudyTimes.length === 0 ? (
                    <p className="mt-4 text-sm text-surface-muted">
                      Henüz kayıtlı çalışma süresi yok.
                    </p>
                  ) : (
                    <ul className="mt-4 divide-y divide-slate-100">
                      {student.moduleStudyTimes.map((entry) => {
                        const share =
                          totalStudySeconds > 0
                            ? Math.round(
                                (entry.totalSeconds / totalStudySeconds) * 100,
                              )
                            : 0;
                        return (
                          <li
                            key={entry.moduleLabel}
                            className="py-3 text-sm"
                          >
                            <div className="flex items-center justify-between gap-4">
                              <p className="font-semibold text-slate-800">
                                {entry.moduleLabel}
                              </p>
                              <span className="shrink-0 rounded-lg bg-primary-light px-3 py-1.5 font-bold text-primary">
                                {formatStudyDuration(entry.totalSeconds)}
                              </span>
                            </div>
                            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-primary"
                                style={{ width: `${share}%` }}
                              />
                            </div>
                            <p className="mt-1 text-xs text-surface-muted">
                              Toplam sürenin %{share}&apos;i
                            </p>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h3 className="text-lg font-bold text-primary">
                    Ders ve Aktivite Detayı
                  </h3>
                  {student.studyTimeByCourse.length === 0 ? (
                    <p className="mt-4 text-sm text-surface-muted">
                      Ders bazında süre kaydı yok.
                    </p>
                  ) : (
                    <ul className="mt-4 divide-y divide-slate-100">
                      {student.studyTimeByCourse.map((entry) => (
                        <li
                          key={`${entry.moduleLabel}-${entry.courseTitle}`}
                          className="flex items-center justify-between gap-4 py-3 text-sm"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800">
                              {entry.moduleLabel}
                            </p>
                            <p className="truncate text-xs text-surface-muted">
                              {entry.courseTitle}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-lg bg-slate-100 px-3 py-1.5 font-bold text-slate-700">
                            {formatStudyDuration(entry.totalSeconds)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </>
            )}
          </div>
        )}

        {tab === "career" && (
          <div className="space-y-5">
            {!student.permission.allow_career ? (
              <p className="rounded-lg bg-slate-50 px-4 py-8 text-center text-sm text-surface-muted">
                Öğrenci kariyer iznini kapattı.
              </p>
            ) : !career ? (
              <p className="rounded-lg bg-slate-50 px-4 py-8 text-center text-sm text-surface-muted">
                Henüz kariyer verisi paylaşılmamış.
              </p>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-lg bg-slate-50 px-4 py-3">
                    <p className="text-xs font-bold text-surface-muted">GPA</p>
                    <p className="mt-1 text-2xl font-bold text-primary">
                      {formatGpa(career.gpa)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 px-4 py-3">
                    <p className="text-xs font-bold text-surface-muted">Üniversite</p>
                    <p className="mt-1 text-2xl font-bold text-slate-900">
                      {career.universityCount}
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 px-4 py-3">
                    <p className="text-xs font-bold text-surface-muted">Dönem</p>
                    <p className="mt-1 text-2xl font-bold text-slate-900">
                      {career.termCount}
                    </p>
                  </div>
                  <div className="rounded-lg bg-slate-50 px-4 py-3">
                    <p className="text-xs font-bold text-surface-muted">Ders / Kredi</p>
                    <p className="mt-1 text-2xl font-bold text-slate-900">
                      {career.courseCount} / {career.creditCount}
                    </p>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-slate-200 px-4 py-3">
                    <p className="text-xs font-bold text-surface-muted">
                      Notlandırılan Ders
                    </p>
                    <p className="mt-1 text-xl font-bold text-slate-900">
                      {career.gradedCourseCount}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 px-4 py-3 sm:col-span-2">
                    <p className="text-xs font-bold text-surface-muted">
                      Son Dönem
                    </p>
                    <p className="mt-1 text-sm font-bold text-slate-900">
                      {career.latestTermLabel ?? "—"}
                    </p>
                  </div>
                </div>

                {career.terms.length > 0 && (
                  <section className="rounded-2xl border border-slate-200 p-5 shadow-sm">
                    <h3 className="text-lg font-bold text-primary">Dönem Özeti</h3>
                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full min-w-[480px] text-left text-sm">
                        <thead>
                          <tr className="text-xs uppercase tracking-wide text-slate-400">
                            <th className="pb-2 font-semibold">Dönem</th>
                            <th className="pb-2 font-semibold">Ders</th>
                            <th className="pb-2 font-semibold">Kredi</th>
                            <th className="pb-2 font-semibold">GPA</th>
                          </tr>
                        </thead>
                        <tbody>
                          {career.terms.map((term) => (
                            <tr
                              key={term.label}
                              className="border-t border-slate-100"
                            >
                              <td className="py-2.5 font-semibold text-slate-800">
                                {term.label}
                              </td>
                              <td className="py-2.5 text-slate-700">
                                {term.courseCount}
                              </td>
                              <td className="py-2.5 text-slate-700">
                                {term.credits}
                              </td>
                              <td className="py-2.5 font-bold text-primary">
                                {formatGpa(term.gpa)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}

                {atRiskCourses.length > 0 && (
                  <section className="rounded-2xl border border-amber-200 bg-amber-50/40 p-5">
                    <h3 className="text-lg font-bold text-amber-900">
                      Riskteki Dersler
                    </h3>
                    <ul className="mt-4 grid gap-2 md:grid-cols-2">
                      {atRiskCourses.map((course) => (
                        <li
                          key={`${course.termLabel}-${course.name}`}
                          className="rounded-lg bg-white px-3 py-3 text-sm text-amber-900 shadow-sm"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-bold">{course.name}</span>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${
                                course.status === "failed"
                                  ? "bg-red-100 text-red-700"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {course.status === "failed" ? "Kaldı" : "Risk"}
                            </span>
                          </div>
                          <span className="mt-1 block text-xs text-amber-800/80">
                            {course.termLabel} · %{Math.round(course.percent)} /
                            hedef %{course.targetScore}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </>
            )}
          </div>
        )}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_0.9fr]">
        <form action={sendTeacherFeedback} className="rounded-lg bg-slate-50 p-4">
          <input type="hidden" name="student_id" value={student.id} />
          <label
            htmlFor={`message-${student.id}`}
            className="flex items-center gap-2 text-sm font-bold text-slate-800"
          >
            <MessageSquareText className="h-4 w-4 text-primary" aria-hidden="true" />
            Geri Bildirim
          </label>
          <textarea
            id={`message-${student.id}`}
            name="message"
            rows={3}
            maxLength={1000}
            className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition-colors focus:border-primary"
          />
          <button
            type="submit"
            className="mt-3 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-dark"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            Gönder
          </button>
        </form>

        <div className="rounded-lg border border-slate-200 p-4">
          <h3 className="text-sm font-bold text-slate-900">Son Geri Bildirimler</h3>
          {student.feedback.length === 0 ? (
            <p className="mt-3 text-sm text-surface-muted">Henüz geri bildirim yok.</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {student.feedback.slice(0, 2).map((item) => (
                <li
                  key={item.id}
                  className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700"
                >
                  <p>{item.message}</p>
                  <p className="mt-1 text-xs text-surface-muted">
                    {formatDate(item.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
        </div>
      )}
    </article>
  );
}
