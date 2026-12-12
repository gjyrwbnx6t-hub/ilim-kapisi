import { NextResponse, type NextRequest } from "next/server";
import {
  calculateBonusXpFromScore,
  computeFillIrabAutoScore,
  computeQuizAutoScore,
  isAutoGradableAssignment,
  type BonusAssignmentContent,
  type BonusAssignmentType,
  type BonusFillIrabContent,
  type BonusQuizContent,
  type BonusSubmissionAnswers,
  type StudentBonusSubmission,
} from "@/lib/bonus-assignments-types";
import { awardGamificationForBonusAssignment } from "@/lib/gamification-store";
import type { GamificationRewardDelta } from "@/lib/gamification-types";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase yapılandırılmamış." },
      { status: 503 },
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Ödev göndermek için giriş yapmalısınız." },
      { status: 401 },
    );
  }

  let body: { assignmentId?: unknown; answers?: unknown; localDate?: unknown };
  try {
    body = (await request.json()) as {
      assignmentId?: unknown;
      answers?: unknown;
      localDate?: unknown;
    };
  } catch {
    return NextResponse.json({ error: "Geçersiz istek biçimi." }, { status: 400 });
  }

  const assignmentId =
    typeof body.assignmentId === "string" ? body.assignmentId.trim() : "";
  if (!assignmentId) {
    return NextResponse.json({ error: "Ödev kimliği eksik." }, { status: 400 });
  }

  const localDate =
    typeof body.localDate === "string" ? body.localDate.trim() : undefined;

  const answers = (
    body.answers && typeof body.answers === "object" ? body.answers : {}
  ) as BonusSubmissionAnswers;

  const { data: assignment, error: asgError } = await supabase
    .from("bonus_assignments")
    .select("id,title,assignment_type,content,max_xp,is_active,expires_at")
    .eq("id", assignmentId)
    .single();

  if (asgError || !assignment) {
    return NextResponse.json(
      { error: "Ödev bulunamadı veya süresi doldu." },
      { status: 404 },
    );
  }

  if (!assignment.is_active) {
    return NextResponse.json(
      { error: "Bu ödev artık kapalı." },
      { status: 400 },
    );
  }

  if (
    assignment.expires_at &&
    new Date(assignment.expires_at).getTime() < Date.now()
  ) {
    return NextResponse.json(
      { error: "Bu ödevin süresi dolmuş." },
      { status: 400 },
    );
  }

  // Zaten onaylanmışsa (otomatik veya öğretmen tarafından) tekrar üzerine yazma
  const { data: existingSub } = await supabase
    .from("bonus_assignment_submissions")
    .select("id,status")
    .eq("assignment_id", assignmentId)
    .eq("student_id", user.id)
    .maybeSingle();

  if (existingSub?.status === "approved") {
    return NextResponse.json(
      { error: "Bu ödev zaten değerlendirildi ve tamamlandı." },
      { status: 409 },
    );
  }

  const assignmentType = assignment.assignment_type as BonusAssignmentType;
  const assignmentContent = (assignment.content ?? {}) as BonusAssignmentContent;
  const maxXp = typeof assignment.max_xp === "number" ? assignment.max_xp : 50;

  // Testlerde ve cevap anahtarlı boşluk doldurmalarda ANINDA otomatik kontrol + XP
  const canAutoGrade = isAutoGradableAssignment(
    assignmentType,
    assignmentContent,
  );

  let autoScore: number | null = null;
  let autoCorrect = 0;
  let autoTotal = 0;
  let immediateXp = 0;

  if (canAutoGrade) {
    if (assignmentType === "quiz") {
      const quizContent = assignmentContent as BonusQuizContent;
      const result = computeQuizAutoScore(
        quizContent.questions ?? [],
        answers.selectedOptions,
      );
      autoScore = result.score;
      autoCorrect = result.correct;
      autoTotal = result.total;
      immediateXp = calculateBonusXpFromScore(maxXp, result.score);
    } else if (assignmentType === "fill_irab") {
      const fillContent = assignmentContent as BonusFillIrabContent;
      const result = computeFillIrabAutoScore(fillContent, answers.itemAnswers);
      autoScore = result.score;
      autoCorrect = result.correct;
      autoTotal = result.total;
      immediateXp = calculateBonusXpFromScore(maxXp, result.score);
    }
  }

  const selectCols =
    "id,assignment_id,answers,status,teacher_feedback,teacher_correction,xp_awarded,reviewed_by,reviewed_at,updated_at";
  const nowIso = new Date().toISOString();

  type SavedSubmissionRow = {
    id: string;
    assignment_id: string;
    answers: BonusSubmissionAnswers;
    status: string;
    teacher_feedback: string | null;
    teacher_correction: string | null;
    xp_awarded: number;
    reviewed_by: string | null;
    reviewed_at: string | null;
    updated_at: string;
  };

  let savedRow: SavedSubmissionRow | null = null;
  let saveError: { message?: string } | null = null;
  let effectivelyAutoGraded = false;

  if (canAutoGrade) {
    if (!existingSub) {
      // Yeni gönderim: INSERT RLS (student_id = auth.uid()) doğrudan onaylı kayıt ekler
      const insertRes = await supabase
        .from("bonus_assignment_submissions")
        .insert({
          assignment_id: assignmentId,
          student_id: user.id,
          answers,
          auto_score: autoScore,
          status: "approved",
          xp_awarded: immediateXp,
          reviewed_by: null,
          reviewed_at: nowIso,
        })
        .select(selectCols)
        .single();
      savedRow = insertRes.data as SavedSubmissionRow | null;
      saveError = insertRes.error;
      effectivelyAutoGraded = Boolean(savedRow && savedRow.status === "approved");
    } else {
      // Önceden gönderilmiş (submitted) eski bir satır varsa güncellemeyi dene
      const updateRes = await supabase
        .from("bonus_assignment_submissions")
        .update({
          answers,
          auto_score: autoScore,
          status: "approved",
          xp_awarded: immediateXp,
          reviewed_by: null,
          reviewed_at: nowIso,
        })
        .eq("id", existingSub.id)
        .select(selectCols)
        .single();

      if (!updateRes.error && updateRes.data) {
        savedRow = updateRes.data as SavedSubmissionRow;
        effectivelyAutoGraded = savedRow.status === "approved";
      } else {
        // Eski RLS politikası status değişikliğine izin vermediyse submitted olarak kaydet
        const fallbackRes = await supabase
          .from("bonus_assignment_submissions")
          .update({
            answers,
            auto_score: autoScore,
            status: "submitted",
          })
          .eq("id", existingSub.id)
          .select(selectCols)
          .single();
        savedRow = fallbackRes.data as SavedSubmissionRow | null;
        saveError = fallbackRes.error;
        effectivelyAutoGraded = false;
      }
    }
  } else {
    // Tercüme, okuma & özet, pratik görev veya cevap anahtarsız i'rab -> Öğretmen kontrolüne düşer
    const upsertRes = await supabase
      .from("bonus_assignment_submissions")
      .upsert(
        {
          assignment_id: assignmentId,
          student_id: user.id,
          answers,
          auto_score: autoScore,
          status: "submitted",
        },
        { onConflict: "assignment_id,student_id" },
      )
      .select(selectCols)
      .single();
    savedRow = upsertRes.data as SavedSubmissionRow | null;
    saveError = upsertRes.error;
    effectivelyAutoGraded = false;
  }

  if (saveError || !savedRow) {
    return NextResponse.json(
      {
        error: saveError?.message ?? "Ödev kaydedilemedi.",
      },
      { status: 500 },
    );
  }

  let gamification: GamificationRewardDelta | null = null;
  if (effectivelyAutoGraded && immediateXp > 0) {
    try {
      gamification = await awardGamificationForBonusAssignment(supabase, {
        userId: user.id,
        assignmentId,
        title: String(assignment.title ?? "Bonus Ödev"),
        assignmentType,
        xpAmount: immediateXp,
        localDate,
      });
    } catch {
      // XP defteri yazılamasa bile gönderim sonucu dönmeye devam eder
    }
  }

  const isApproved = savedRow.status === "approved";
  const submission: StudentBonusSubmission = {
    id: savedRow.id,
    assignmentId: savedRow.assignment_id,
    answers: (savedRow.answers ?? {}) as BonusSubmissionAnswers,
    status: isApproved ? "approved" : "submitted",
    autoGraded: isApproved && !savedRow.reviewed_by,
    teacherFeedback: savedRow.teacher_feedback ?? null,
    teacherCorrection: savedRow.teacher_correction ?? null,
    xpAwarded: typeof savedRow.xp_awarded === "number" ? savedRow.xp_awarded : 0,
    reviewedAt: savedRow.reviewed_at ?? null,
    updatedAt: savedRow.updated_at,
  };

  return NextResponse.json({
    ok: true,
    submission,
    // Otomatik onaylandığında doğru cevap anahtarını ve açıklamaları hemen öğrenciye aç
    ...(effectivelyAutoGraded ? { assignmentContent } : {}),
    autoResult: effectivelyAutoGraded
      ? {
          autoGraded: true,
          correct: autoCorrect,
          total: autoTotal,
          xpAwarded: submission.xpAwarded,
        }
      : { autoGraded: false },
    ...(gamification ? { gamification } : {}),
  });
}
