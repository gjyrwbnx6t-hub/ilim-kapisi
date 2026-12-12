"use server";

import { revalidatePath } from "next/cache";
import {
  calculateBonusXpFromScore,
  type BonusAssignmentContent,
  type BonusAssignmentType,
  type BonusTargetMode,
} from "@/lib/bonus-assignments-types";
import { createClient } from "@/lib/supabase/server";
import { isBootstrapTeacherEmail } from "@/lib/teacher-accounts";

async function requireTeacher() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Oturum bulunamadı.", supabase, user: null };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  const isTeacher =
    (profile as { role?: string } | null)?.role === "teacher" ||
    isBootstrapTeacherEmail(user.email);

  if (!isTeacher) {
    return {
      error: "Ödev Stüdyosu yalnızca öğretmen hesapları içindir.",
      supabase,
      user: null,
    };
  }

  return { error: null, supabase, user };
}

export interface CreateBonusAssignmentInput {
  title: string;
  assignmentType: BonusAssignmentType;
  description?: string;
  content: BonusAssignmentContent;
  targetMode: BonusTargetMode;
  targetStudentIds: string[];
  maxXp: number;
  expiresAt: string | null;
}

export async function createBonusAssignmentAction(
  input: CreateBonusAssignmentInput,
): Promise<{ ok: boolean; id?: string; error?: string }> {
  const { error: authError, supabase, user } = await requireTeacher();
  if (authError || !user) return { ok: false, error: authError ?? "Yetkisiz." };

  const title = input.title.trim();
  if (!title) {
    return { ok: false, error: "Ödev başlığı zorunludur." };
  }

  const maxXp = Math.max(0, Math.min(500, Math.round(Number(input.maxXp) || 50)));
  const targetMode: BonusTargetMode =
    input.targetMode === "selected" ? "selected" : "all";
  const targetStudentIds =
    targetMode === "selected"
      ? [...new Set(input.targetStudentIds.filter(Boolean))]
      : [];

  if (targetMode === "selected" && targetStudentIds.length === 0) {
    return {
      ok: false,
      error: "Seçili öğrenciler modu için en az bir öğrenci seçmelisiniz.",
    };
  }

  const { data, error } = await supabase
    .from("bonus_assignments")
    .insert({
      teacher_id: user.id,
      title,
      assignment_type: input.assignmentType,
      description: input.description?.trim() || null,
      content: input.content,
      target_mode: targetMode,
      target_student_ids: targetStudentIds,
      max_xp: maxXp,
      expires_at: input.expiresAt || null,
      is_active: true,
    })
    .select("id")
    .single();

  if (error) {
    const missing =
      error.code === "42P01" ||
      error.message.includes("bonus_assignments") ||
      error.message.includes("schema cache");
    return {
      ok: false,
      error: missing
        ? "Supabase'te bonus_assignments tablosu henüz oluşturulmamış. supabase/migrations/20261212_bonus_assignments.sql dosyasını Supabase SQL Editor'da çalıştırın."
        : `Ödev oluşturulamadı: ${error.message}`,
    };
  }

  revalidatePath("/panel/odevler");
  revalidatePath("/panel");
  revalidatePath("/");

  return { ok: true, id: data?.id };
}

export async function toggleBonusAssignmentActiveAction(
  id: string,
  nextActive: boolean,
): Promise<{ ok: boolean; error?: string }> {
  const { error: authError, supabase, user } = await requireTeacher();
  if (authError || !user) return { ok: false, error: authError ?? "Yetkisiz." };

  const { error } = await supabase
    .from("bonus_assignments")
    .update({ is_active: nextActive })
    .eq("id", id);

  if (error) {
    return { ok: false, error: `Durum güncellenemedi: ${error.message}` };
  }

  revalidatePath("/panel/odevler");
  revalidatePath("/");
  return { ok: true };
}

export async function deleteBonusAssignmentAction(
  id: string,
): Promise<{ ok: boolean; error?: string }> {
  const { error: authError, supabase, user } = await requireTeacher();
  if (authError || !user) return { ok: false, error: authError ?? "Yetkisiz." };

  const { error } = await supabase
    .from("bonus_assignments")
    .delete()
    .eq("id", id);

  if (error) {
    return { ok: false, error: `Ödev silinemedi: ${error.message}` };
  }

  revalidatePath("/panel/odevler");
  revalidatePath("/panel");
  revalidatePath("/");
  return { ok: true };
}

export async function approveBonusSubmissionAction(input: {
  submissionId: string;
  score: number;
  feedback: string;
  correction: string;
  maxXpFallback: number;
}): Promise<{ ok: boolean; xpAwarded?: number; error?: string }> {
  const { error: authError, supabase, user } = await requireTeacher();
  if (authError || !user) return { ok: false, error: authError ?? "Yetkisiz." };

  const safeScore = Math.max(0, Math.min(100, Math.round(Number(input.score) || 0)));

  // Öncelikle atomik SECURITY DEFINER RPC ile onayla ve XP ver
  const { data: rpcData, error: rpcError } = await supabase.rpc(
    "approve_bonus_assignment_submission",
    {
      p_submission_id: input.submissionId,
      p_score: safeScore,
      p_feedback: input.feedback.trim() || null,
      p_correction: input.correction.trim() || null,
    },
  );

  if (!rpcError) {
    const row = Array.isArray(rpcData) ? rpcData[0] : rpcData;
    const xpAwarded =
      typeof (row as { xp_awarded?: number } | null)?.xp_awarded === "number"
        ? (row as { xp_awarded: number }).xp_awarded
        : calculateBonusXpFromScore(input.maxXpFallback, safeScore);

    revalidatePath("/panel/odevler");
    revalidatePath("/panel");
    revalidatePath("/");
    revalidatePath("/profil");

    return { ok: true, xpAwarded };
  }

  // RPC henüz kurulmamışsa doğrudan submission tablosunu güncelle
  const computedXp = calculateBonusXpFromScore(input.maxXpFallback, safeScore);
  const { error: fallbackError } = await supabase
    .from("bonus_assignment_submissions")
    .update({
      status: "approved",
      teacher_score: safeScore,
      teacher_feedback: input.feedback.trim() || null,
      teacher_correction: input.correction.trim() || null,
      xp_awarded: computedXp,
      reviewed_by: user.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", input.submissionId);

  if (fallbackError) {
    return {
      ok: false,
      error: `Onaylama başarısız: ${fallbackError.message}`,
    };
  }

  revalidatePath("/panel/odevler");
  revalidatePath("/panel");
  revalidatePath("/");
  return { ok: true, xpAwarded: computedXp };
}
