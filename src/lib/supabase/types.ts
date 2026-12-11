/**
 * Veritabanı satır tipleri. supabase/schema.sql ile aynı yapıda tutulmalı.
 */

export type UserRole = "student" | "teacher";

export type ActivityType = "vocab" | "mindmap" | "visit";

export interface Profile {
  id: string;
  full_name: string | null;
  role: UserRole;
  teacher_code: string | null;
  created_at: string;
}

export interface ActivityEvent {
  id: string;
  user_id: string;
  type: ActivityType;
  course_slug: string | null;
  unit_id: string | null;
  score: number | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export interface RearapcaWordProgressRow {
  user_id: string;
  word_id: string;
  course_slug: string;
  status: "learning" | "mastered";
  review_stage: number;
  next_review_at: string | null;
  first_learned_at: string | null;
  last_reviewed_at: string | null;
  correct_count: number;
  incorrect_count: number;
  updated_at: string;
}

export interface UserGamificationRow {
  user_id: string;
  total_xp: number;
  level: number;
  current_streak: number;
  longest_streak: number;
  last_active_date: string | null;
  freeze_used_week: string | null;
  last_freeze_date: string | null;
  backfilled_at: string | null;
  updated_at: string;
}

export interface XpLedgerRow {
  id: string;
  user_id: string;
  source: string;
  action: string;
  amount: number;
  dedupe_key: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export interface UserBadgeRow {
  user_id: string;
  badge_id: string;
  unlocked_at: string;
}

export interface StudyProgress {
  user_id: string;
  course_slug: string;
  module: string;
  last_week: number | null;
  percent: number | null;
  updated_at: string;
}

export interface TeacherPermission {
  id: string;
  student_id: string;
  teacher_id: string;
  allow_rearapca: boolean;
  allow_career: boolean;
  created_at: string;
  updated_at: string;
}

export interface TeacherPermissionView extends TeacherPermission {
  teacher_name: string | null;
  teacher_code: string | null;
  allow_usul_fiqh?: boolean;
  allow_usul_din?: boolean;
}

export interface TeacherDepartmentAccess {
  id: string;
  teacher_id: string;
  student_id: string;
  allow_usul_fiqh: boolean;
  allow_usul_din: boolean;
  created_at: string;
  updated_at: string;
}

export interface TeacherFeedback {
  id: string;
  teacher_id: string;
  student_id: string;
  message: string;
  created_at: string;
}

export interface TeacherFeedbackView extends TeacherFeedback {
  teacher_name: string | null;
}

export interface CareerCourseRisk {
  name: string;
  termLabel: string;
  percent: number;
  targetScore: number;
  status: "at_risk" | "failed";
}

export interface CareerTermSummary {
  label: string;
  courseCount: number;
  credits: number;
  gpa: number | null;
}

export interface CareerSnapshotSummary {
  universityCount: number;
  termCount: number;
  courseCount: number;
  gradedCourseCount: number;
  creditCount: number;
  gpa: number | null;
  latestTermLabel: string | null;
  atRiskCourses: CareerCourseRisk[];
  terms: CareerTermSummary[];
}

export interface CareerSnapshot {
  user_id: string;
  summary: CareerSnapshotSummary;
  updated_at: string;
}

export interface CareerRecordRow {
  user_id: string;
  data: Record<string, unknown>;
  updated_at: string;
}

export interface HabitRecordRow {
  user_id: string;
  data: Record<string, unknown>;
  updated_at: string;
}

/** İstemciden /api/activity'ye gönderilen olay yükü. */
export interface ActivityInput {
  type: ActivityType;
  courseSlug?: string;
  unitId?: string;
  score?: number;
  metadata?: Record<string, unknown>;
  localDate?: string;
  progress?: {
    module: string;
    lastWeek?: number;
    percent?: number;
  };
}
