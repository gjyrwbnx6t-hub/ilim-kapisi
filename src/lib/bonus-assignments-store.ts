import type { createClient } from "@/lib/supabase/server";
import {
  getFillIrabExpectedAnswer,
  type BonusAssignmentContent,
  type BonusAssignmentRecord,
  type BonusAssignmentType,
  type BonusFillIrabContent,
  type BonusQuizContent,
  type BonusSubmissionAnswers,
  type BonusSubmissionStatus,
  type BonusTargetMode,
  type StudentBonusAssignmentItem,
  type StudentBonusSubmission,
  type TeacherBonusSubmission,
} from "@/lib/bonus-assignments-types";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

interface AssignmentDbRow {
  id: string;
  teacher_id: string;
  title: string;
  assignment_type: BonusAssignmentType;
  description: string | null;
  content: BonusAssignmentContent;
  target_mode: BonusTargetMode;
  target_student_ids: string[] | null;
  max_xp: number;
  starts_at: string;
  expires_at: string | null;
  is_active: boolean;
  created_at: string;
}

interface StudentSubmissionDbRow {
  id: string;
  assignment_id: string;
  answers: BonusSubmissionAnswers;
  status: BonusSubmissionStatus;
  teacher_feedback: string | null;
  teacher_correction: string | null;
  xp_awarded: number;
  reviewed_by: string | null;
  reviewed_at: string | null;
  updated_at: string;
}

interface TeacherSubmissionDbRow extends StudentSubmissionDbRow {
  student_id: string;
  auto_score: number | null;
  teacher_score: number | null;
  created_at: string;
}

function isMissingBonusTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const msg = error.message ?? "";
  return (
    error.code === "42P01" ||
    msg.includes("bonus_assignments") ||
    msg.includes("bonus_assignment_submissions") ||
    msg.includes("schema cache")
  );
}

function mapAssignmentRow(row: AssignmentDbRow): BonusAssignmentRecord {
  return {
    id: row.id,
    teacherId: row.teacher_id,
    title: row.title,
    assignmentType: row.assignment_type,
    description: row.description ?? null,
    content: (row.content ?? {}) as BonusAssignmentContent,
    targetMode: row.target_mode === "selected" ? "selected" : "all",
    targetStudentIds: Array.isArray(row.target_student_ids)
      ? row.target_student_ids
      : [],
    maxXp: typeof row.max_xp === "number" ? row.max_xp : 50,
    startsAt: row.starts_at,
    expiresAt: row.expires_at ?? null,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
  };
}

/**
 * Öğrenci için aktif ve gönderilmiş bonus ödevleri döner.
 * ÖNEMLİ: Sorguda `teacher_score` ve `auto_score` kesinlikle seçilmez!
 */
export async function getStudentBonusAssignments(
  supabase: SupabaseServerClient,
  userId: string,
): Promise<{
  items: StudentBonusAssignmentItem[];
  pendingCount: number;
  approvedWithFeedbackCount: number;
  schemaMissing: boolean;
}> {
  const [assignmentsRes, submissionsRes] = await Promise.all([
    supabase
      .from("bonus_assignments")
      .select(
        "id,teacher_id,title,assignment_type,description,content,target_mode,target_student_ids,max_xp,starts_at,expires_at,is_active,created_at",
      )
      .order("created_at", { ascending: false })
      .limit(60),
    supabase
      .from("bonus_assignment_submissions")
      .select(
        "id,assignment_id,answers,status,teacher_feedback,teacher_correction,xp_awarded,reviewed_by,reviewed_at,updated_at",
      )
      .eq("student_id", userId)
      .limit(100),
  ]);

  if (
    isMissingBonusTableError(assignmentsRes.error) ||
    isMissingBonusTableError(submissionsRes.error)
  ) {
    return {
      items: [],
      pendingCount: 0,
      approvedWithFeedbackCount: 0,
      schemaMissing: true,
    };
  }

  const subByAssignment = new Map<string, StudentBonusSubmission>();
  for (const row of (submissionsRes.data ?? []) as StudentSubmissionDbRow[]) {
    const isApproved = row.status === "approved";
    subByAssignment.set(row.assignment_id, {
      id: row.id,
      assignmentId: row.assignment_id,
      answers: (row.answers ?? {}) as BonusSubmissionAnswers,
      status: isApproved ? "approved" : "submitted",
      autoGraded: isApproved && !row.reviewed_by,
      teacherFeedback: row.teacher_feedback ?? null,
      teacherCorrection: row.teacher_correction ?? null,
      xpAwarded: typeof row.xp_awarded === "number" ? row.xp_awarded : 0,
      reviewedAt: row.reviewed_at ?? null,
      updatedAt: row.updated_at,
    });
  }

  const nowMs = Date.now();
  const items: StudentBonusAssignmentItem[] = [];

  for (const rawRow of (assignmentsRes.data ?? []) as AssignmentDbRow[]) {
    const assignment = mapAssignmentRow(rawRow);
    const submission = subByAssignment.get(assignment.id) ?? null;

    // Öğretmen kendi ana sayfasında da önizleyebilir; normal öğrenci için hedef & süre kontrolü
    const isTargeted =
      assignment.targetMode === "all" ||
      assignment.targetStudentIds.includes(userId);
    const notExpired =
      !assignment.expiresAt || new Date(assignment.expiresAt).getTime() >= nowMs;
    const isOpenNow = assignment.isActive && isTargeted && notExpired;

    if (!isOpenNow && !submission) continue;

    // Onaylanmamış ödevlerde doğru cevapları/model tercümeyi öğrenciye sızdırma
    let sanitizedAssignment = assignment;
    const isApproved = submission?.status === "approved";
    if (!isApproved) {
      if (
        assignment.assignmentType === "translation" &&
        assignment.content &&
        "modelTranslation" in assignment.content
      ) {
        sanitizedAssignment = {
          ...assignment,
          content: {
            ...assignment.content,
            modelTranslation: undefined,
          },
        };
      } else if (assignment.assignmentType === "quiz") {
        const qc = assignment.content as BonusQuizContent;
        sanitizedAssignment = {
          ...assignment,
          content: {
            questions: (qc.questions ?? []).map((q) => ({
              id: q.id,
              question: q.question,
              options: q.options,
              correctIndex: -1,
            })),
          } satisfies BonusQuizContent,
        };
      } else if (assignment.assignmentType === "fill_irab") {
        const fc = assignment.content as BonusFillIrabContent;
        const items = fc.items ?? [];
        const hasAutoKey = items.some((it) =>
          Boolean(getFillIrabExpectedAnswer(it)),
        );
        sanitizedAssignment = {
          ...assignment,
          content: {
            passageAr: fc.passageAr,
            ...(fc.instruction ? { instruction: fc.instruction } : {}),
            autoCheckEnabled: hasAutoKey,
            items: items.map((it) => ({
              id: it.id,
              prompt: it.prompt,
            })),
          } satisfies BonusFillIrabContent,
        };
      }
    }

    items.push({ assignment: sanitizedAssignment, submission });
  }

  const pendingCount = items.filter((item) => !item.submission).length;
  const approvedWithFeedbackCount = items.filter(
    (item) =>
      item.submission?.status === "approved" &&
      Boolean(
        item.submission.teacherFeedback || item.submission.teacherCorrection,
      ),
  ).length;

  return {
    items,
    pendingCount,
    approvedWithFeedbackCount,
    schemaMissing: false,
  };
}

export async function getTeacherBonusStudioData(
  supabase: SupabaseServerClient,
  teacherId: string,
): Promise<{
  assignments: BonusAssignmentRecord[];
  submissions: TeacherBonusSubmission[];
  students: Array<{ id: string; fullName: string }>;
  schemaMissing: boolean;
}> {
  const [assignmentsRes, submissionsRes, permsRes] = await Promise.all([
    supabase
      .from("bonus_assignments")
      .select(
        "id,teacher_id,title,assignment_type,description,content,target_mode,target_student_ids,max_xp,starts_at,expires_at,is_active,created_at",
      )
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("bonus_assignment_submissions")
      .select(
        "id,assignment_id,student_id,answers,auto_score,status,teacher_score,teacher_feedback,teacher_correction,xp_awarded,reviewed_by,reviewed_at,created_at,updated_at",
      )
      .order("updated_at", { ascending: false })
      .limit(200),
    supabase
      .from("teacher_permissions")
      .select("student_id")
      .eq("teacher_id", teacherId)
      .limit(300),
  ]);

  if (
    isMissingBonusTableError(assignmentsRes.error) ||
    isMissingBonusTableError(submissionsRes.error)
  ) {
    return {
      assignments: [],
      submissions: [],
      students: [],
      schemaMissing: true,
    };
  }

  const assignments = ((assignmentsRes.data ?? []) as AssignmentDbRow[]).map(
    mapAssignmentRow,
  );
  const assignmentById = new Map(assignments.map((a) => [a.id, a]));

  const rawSubs = (submissionsRes.data ?? []) as TeacherSubmissionDbRow[];
  const permittedIds = ((permsRes.data ?? []) as Array<{ student_id: string }>).map(
    (r) => r.student_id,
  );
  const allProfileIds = [
    ...new Set([...permittedIds, ...rawSubs.map((s) => s.student_id)]),
  ];

  const nameById = new Map<string, string>();
  if (allProfileIds.length > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id,full_name")
      .in("id", allProfileIds);
    for (const p of (profiles ?? []) as Array<{
      id: string;
      full_name: string | null;
    }>) {
      nameById.set(p.id, p.full_name?.trim() || "İsimsiz Öğrenci");
    }
  }

  const students = [...new Set(permittedIds)]
    .map((id) => ({
      id,
      fullName: nameById.get(id) ?? "Öğrenci",
    }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName, "tr-TR"));

  const submissions: TeacherBonusSubmission[] = [];
  for (const row of rawSubs) {
    const asg = assignmentById.get(row.assignment_id);
    if (!asg) continue;
    submissions.push({
      id: row.id,
      assignmentId: row.assignment_id,
      assignmentTitle: asg.title,
      assignmentType: asg.assignmentType,
      assignmentContent: asg.content,
      assignmentMaxXp: asg.maxXp,
      studentId: row.student_id,
      studentName: nameById.get(row.student_id) ?? "Öğrenci",
      answers: (row.answers ?? {}) as BonusSubmissionAnswers,
      autoScore: typeof row.auto_score === "number" ? row.auto_score : null,
      status: row.status === "approved" ? "approved" : "submitted",
      autoGraded: row.status === "approved" && !row.reviewed_by,
      teacherScore:
        typeof row.teacher_score === "number" ? row.teacher_score : null,
      teacherFeedback: row.teacher_feedback ?? null,
      teacherCorrection: row.teacher_correction ?? null,
      xpAwarded: typeof row.xp_awarded === "number" ? row.xp_awarded : 0,
      reviewedAt: row.reviewed_at ?? null,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    });
  }

  // Önce onay bekleyenler, sonra en son güncellenenler
  submissions.sort((a, b) => {
    if (a.status !== b.status) return a.status === "submitted" ? -1 : 1;
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  return {
    assignments,
    submissions,
    students,
    schemaMissing: false,
  };
}
