import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BookMarked, BookOpen, KeyRound, Sparkles } from "lucide-react";
import Breadcrumb from "@/components/layout/Breadcrumb";
import StudentPanelList from "@/components/panel/StudentPanelList";
import SupabaseNotice from "@/components/auth/SupabaseNotice";
import {
  fetchReadingStatsMapForStudents,
  type UserReadingStatsSummary,
} from "@/lib/book-reading-store";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getRequestAuth } from "@/lib/supabase/server";
import { getCourseBySlug } from "@/data/courses";
import type {
  ActivityEvent,
  CareerSnapshot,
  CareerSnapshotSummary,
  Profile,
  StudyProgress,
  TeacherDepartmentAccess,
  TeacherFeedback,
  TeacherPermission,
} from "@/lib/supabase/types";
import {
  aggregateStudyTimeByModule,
  aggregateStudyTimeTotalsByModuleLabel,
} from "@/lib/study-time";
import { fetchAllActivityEvents } from "@/lib/rearapca-progress-store";
import { fetchGamificationCompactMap } from "@/lib/gamification-store";
import type { GamificationCompactSummary } from "@/lib/gamification-types";
import { fetchAllPages } from "@/lib/supabase/paginate.mjs";

export const metadata: Metadata = { title: "Öğretmen Paneli" };

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("tr-TR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function courseTitle(slug: string | null): string {
  if (!slug) return "—";
  if (slug === "rearapca") return "Rearapça";
  return getCourseBySlug(slug)?.titleAr ?? slug;
}

function scopeLabels(permission: TeacherPermission) {
  const labels: string[] = [];
  if (permission.allow_rearapca) labels.push("Rearapça");
  if (permission.allow_career) labels.push("Kariyer");
  return labels;
}

function groupByStudent<T extends { student_id: string }>(rows: T[]) {
  const grouped = new Map<string, T[]>();
  for (const row of rows) {
    grouped.set(row.student_id, [...(grouped.get(row.student_id) ?? []), row]);
  }
  return grouped;
}

function buildBestVocab(events: ActivityEvent[]) {
  const bestVocab = new Map<string, { title: string; score: number }>();
  for (const event of events) {
    if (event.type !== "vocab" || typeof event.score !== "number") continue;
    const key = `${event.course_slug}:${event.unit_id}`;
    const title = `${courseTitle(event.course_slug)} — ${
      (event.metadata?.unitTitle as string) ?? event.unit_id ?? ""
    }`;
    const prev = bestVocab.get(key);
    if (!prev || event.score > prev.score) {
      bestVocab.set(key, { title, score: event.score });
    }
  }
  return [...bestVocab.values()].sort((a, b) => b.score - a.score);
}

interface StudentPanelData {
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
  gamification: GamificationCompactSummary | null;
  readingStats: UserReadingStatsSummary | null;
  feedback: TeacherFeedback[];
}

export default async function PanelPage() {
  if (!isSupabaseConfigured()) {
    return (
      <div className="flex flex-1 items-center justify-center bg-surface px-4 py-16">
        <SupabaseNotice />
      </div>
    );
  }

  const { supabase, user } = await getRequestAuth();

  if (!supabase || !user) redirect("/ogretmen/giris");

  const { data: myProfile } = await supabase
    .from("profiles")
    .select("role,teacher_code")
    .eq("id", user.id)
    .single();

  if ((myProfile as { role?: string } | null)?.role !== "teacher") {
    redirect("/profil");
  }

  const { data: permissionsData } = await supabase
    .from("teacher_permissions")
    .select("*")
    .eq("teacher_id", user.id)
    .order("updated_at", { ascending: false });

  const permissions = (permissionsData ?? []) as TeacherPermission[];
  const permittedStudentIds = permissions.map(
    (permission) => permission.student_id,
  );

  const [
    { data: profilesData },
    { data: eventsData },
    { data: progressData },
    { data: careerData },
    { data: feedbackData },
    gamificationByStudent,
    departmentAccessRes,
    readingStatsByStudent,
  ] =
    permittedStudentIds.length === 0
      ? [
          { data: [] as Profile[] },
          { data: [] as ActivityEvent[] },
          { data: [] as StudyProgress[] },
          { data: [] as CareerSnapshot[] },
          { data: [] as TeacherFeedback[] },
          new Map<string, GamificationCompactSummary>(),
          { data: [] as TeacherDepartmentAccess[], error: null },
          new Map<string, UserReadingStatsSummary>(),
        ]
      : await Promise.all([
          fetchAllPages<Profile>((from, to) =>
            supabase
              .from("profiles")
              .select("*")
              .in("id", permittedStudentIds)
              .order("id", { ascending: true })
              .range(from, to),
          ),
          fetchAllActivityEvents(supabase, {
            userIds: permittedStudentIds,
            ascending: false,
          }),
          fetchAllPages<StudyProgress>((from, to) =>
            supabase
              .from("study_progress")
              .select("*")
              .in("user_id", permittedStudentIds)
              .order("user_id", { ascending: true })
              .order("course_slug", { ascending: true })
              .order("module", { ascending: true })
              .range(from, to),
          ),
          fetchAllPages<CareerSnapshot>((from, to) =>
            supabase
              .from("career_snapshots")
              .select("*")
              .in("user_id", permittedStudentIds)
              .order("user_id", { ascending: true })
              .range(from, to),
          ),
          supabase
            .from("teacher_feedback")
            .select("*")
            .eq("teacher_id", user.id)
            .order("created_at", { ascending: false })
            .limit(100),
          fetchGamificationCompactMap(supabase, permittedStudentIds),
          supabase
            .from("teacher_department_access")
            .select("*")
            .eq("teacher_id", user.id),
          fetchReadingStatsMapForStudents(supabase, permittedStudentIds),
        ]);

  const departmentAccessMissingSchema = Boolean(
    departmentAccessRes.error &&
      (departmentAccessRes.error.code === "42P01" ||
        departmentAccessRes.error.message.includes("teacher_department_access") ||
        departmentAccessRes.error.message.includes("schema cache")),
  );
  const departmentAccessRows = (
    departmentAccessRes.error ? [] : (departmentAccessRes.data ?? [])
  ) as TeacherDepartmentAccess[];
  const departmentAccessByStudent = new Map(
    departmentAccessRows.map((row) => [row.student_id, row]),
  );

  const profiles = (profilesData ?? []) as Profile[];
  const events = (eventsData ?? []) as ActivityEvent[];
  const progress = (progressData ?? []) as StudyProgress[];
  const careers = (careerData ?? []) as CareerSnapshot[];
  const feedback = (feedbackData ?? []) as TeacherFeedback[];

  const permissionByStudent = new Map(
    permissions.map((permission) => [permission.student_id, permission]),
  );
  const careerByStudent = new Map(
    careers.map((snapshot) => [snapshot.user_id, snapshot.summary]),
  );
  const feedbackByStudent = groupByStudent(feedback);

  const students: StudentPanelData[] = profiles
    .filter(
      (profile) =>
        profile.role === "student" && permissionByStudent.has(profile.id),
    )
    .map((student) => {
      const permission = permissionByStudent.get(student.id)!;
      const ownEvents = events.filter((event) => event.user_id === student.id);
      const ownProgress = progress.filter((item) => item.user_id === student.id);
      const moduleStudyTimes = aggregateStudyTimeTotalsByModuleLabel(
        ownEvents,
        courseTitle,
      );
      const studyTimeByCourse = aggregateStudyTimeByModule(
        ownEvents,
        courseTitle,
      ).map((entry) => ({
        moduleLabel: entry.moduleLabel,
        courseTitle: entry.courseTitle,
        totalSeconds: entry.totalSeconds,
      }));

      const deptAccess = departmentAccessByStudent.get(student.id);

      return {
        id: student.id,
        name: student.full_name || "(isimsiz)",
        permission,
        departmentAccess: {
          allowUsulFiqh: Boolean(deptAccess?.allow_usul_fiqh),
          allowUsulDin: Boolean(deptAccess?.allow_usul_din),
        },
        lastActivityLabel: ownEvents[0]?.created_at
          ? formatDate(ownEvents[0].created_at)
          : "—",
        scopes: scopeLabels(permission),
        bestVocab: buildBestVocab(ownEvents),
        studyProgress: ownProgress.map((item) => ({
          courseTitle: courseTitle(item.course_slug),
          percent: item.percent,
        })),
        moduleStudyTimes,
        studyTimeByCourse,
        career: careerByStudent.get(student.id) ?? null,
        gamification: permission.allow_rearapca
          ? (gamificationByStudent.get(student.id) ?? null)
          : null,
        readingStats: permission.allow_rearapca
          ? (readingStatsByStudent.get(student.id) ?? null)
          : null,
        feedback: feedbackByStudent.get(student.id) ?? [],
      };
    });

  students.sort((a, b) => {
    if (a.lastActivityLabel === "—") return 1;
    if (b.lastActivityLabel === "—") return -1;
    return a.lastActivityLabel < b.lastActivityLabel ? 1 : -1;
  });

  const teacherCode =
    (myProfile as { teacher_code?: string | null } | null)?.teacher_code ?? null;

  return (
    <>
      <Breadcrumb
        items={[
          { label: "Ana Sayfa", href: "/" },
          { label: "Öğretmen Paneli" },
        ]}
      />

      <div className="mx-auto w-full max-w-6xl px-[5%] py-12">
        <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-primary">Öğretmen Paneli</h1>
            <p className="mt-1 text-sm text-surface-muted">
              {students.length} izinli öğrenci · {events.length} görünür aktivite
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 text-sm font-bold text-primary">
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              {teacherCode || "Kod yok"}
            </span>
            <Link
              href="/panel/kitaplar"
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-dark"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              Kitap Stüdyosu
            </Link>
            <Link
              href="/panel/garip"
              className="inline-flex items-center gap-2 rounded-lg border border-gold/50 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900 transition-colors hover:bg-amber-100"
            >
              <BookMarked className="h-4 w-4" aria-hidden="true" />
              Garip Kart Stüdyosu
            </Link>
            <Link
              href="/panel/odevler"
              className="inline-flex items-center gap-2 rounded-lg border border-amber-400 bg-gradient-to-b from-[#F9E2AA] to-[#E5A93C] px-4 py-2 text-sm font-bold text-ink shadow-xs transition-all hover:brightness-105"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Ödev Stüdyosu
            </Link>
            <Link
              href="/ayarlar"
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-50"
            >
              Ayarlar
            </Link>
          </div>
        </div>

        {departmentAccessMissingSchema && (
          <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900">
            Bölüm kilit izinlerini (Usûl-i Fıkıh / Usûl-i Dîn) yönetebilmek için
            Supabase SQL Editor’da <code>teacher_department_access</code>{" "}
            tablosunu oluşturmanız gerekir.
          </div>
        )}

        {students.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white p-12 text-center text-surface-muted shadow-sm">
            Henüz size izin veren öğrenci yok.
          </div>
        ) : (
          <StudentPanelList students={students} />
        )}
      </div>
    </>
  );
}
