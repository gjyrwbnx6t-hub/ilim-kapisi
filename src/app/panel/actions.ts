"use server";

import { revalidatePath } from "next/cache";
import type { DepartmentId } from "@/data/departments";
import { createClient } from "@/lib/supabase/server";
import { isBootstrapTeacherEmail } from "@/lib/teacher-accounts";

export async function sendTeacherFeedback(formData: FormData) {
  const studentId = String(formData.get("student_id") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();

  if (!studentId || !message) return;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  const isTeacher =
    (profile as { role?: string } | null)?.role === "teacher" ||
    isBootstrapTeacherEmail(user.email);

  if (!isTeacher) return;

  await supabase.from("teacher_feedback").insert({
    teacher_id: user.id,
    student_id: studentId,
    message: message.slice(0, 1000),
  });

  revalidatePath("/panel");
  revalidatePath("/ayarlar");
}

export interface ToggleDepartmentAccessResult {
  ok: boolean;
  allowUsulFiqh?: boolean;
  allowUsulDin?: boolean;
  error?: string;
}

export async function toggleStudentDepartmentAccess(input: {
  studentId: string;
  department: DepartmentId;
  enabled: boolean;
}): Promise<ToggleDepartmentAccessResult> {
  const studentId = input.studentId.trim();
  if (
    !studentId ||
    (input.department !== "usul-al-fiqh" && input.department !== "usul-al-din")
  ) {
    return { ok: false, error: "Geçersiz öğrenci veya bölüm bilgisi." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Oturum bulunamadı." };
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
    return { ok: false, error: "Bu işlem yalnızca öğretmen hesapları içindir." };
  }

  // Öğrencinin gerçekten bu öğretmene bağlı olduğunu doğrula
  const { data: linkRow } = await supabase
    .from("teacher_permissions")
    .select("id")
    .eq("teacher_id", user.id)
    .eq("student_id", studentId)
    .maybeSingle();

  if (!linkRow) {
    return {
      ok: false,
      error: "Bu öğrenci henüz sizin öğretmen kodunuzla bağlı değil.",
    };
  }

  const { data: existingRow, error: readError } = await supabase
    .from("teacher_department_access")
    .select("allow_usul_fiqh,allow_usul_din")
    .eq("teacher_id", user.id)
    .eq("student_id", studentId)
    .maybeSingle();

  if (readError) {
    const missingTable =
      readError.code === "42P01" ||
      readError.message.includes("teacher_department_access") ||
      readError.message.includes("schema cache");
    return {
      ok: false,
      error: missingTable
        ? "Supabase'te teacher_department_access tablosu henüz oluşturulmamış. SQL güncellemesini çalıştırın."
        : `Erişim izni okunamadı: ${readError.message}`,
    };
  }

  const currentFiqh = Boolean(
    (existingRow as { allow_usul_fiqh?: boolean } | null)?.allow_usul_fiqh,
  );
  const currentDin = Boolean(
    (existingRow as { allow_usul_din?: boolean } | null)?.allow_usul_din,
  );

  const nextFiqh =
    input.department === "usul-al-fiqh" ? input.enabled : currentFiqh;
  const nextDin =
    input.department === "usul-al-din" ? input.enabled : currentDin;

  const { error: upsertError } = await supabase
    .from("teacher_department_access")
    .upsert(
      {
        teacher_id: user.id,
        student_id: studentId,
        allow_usul_fiqh: nextFiqh,
        allow_usul_din: nextDin,
      },
      { onConflict: "teacher_id,student_id" },
    );

  if (upsertError) {
    return {
      ok: false,
      error: `Bölüm izni kaydedilemedi: ${upsertError.message}`,
    };
  }

  revalidatePath("/panel");
  revalidatePath("/ayarlar");
  revalidatePath("/");
  revalidatePath("/departments/usul-al-fiqh");
  revalidatePath("/departments/usul-al-din");

  return {
    ok: true,
    allowUsulFiqh: nextFiqh,
    allowUsulDin: nextDin,
  };
}
