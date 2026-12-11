import { cache } from "react";
import type { DepartmentId } from "@/data/departments";
import { createClient, getRequestAuth } from "@/lib/supabase/server";
import { isBootstrapTeacherEmail } from "@/lib/teacher-accounts";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type DepartmentAccessStatus =
  | "guest"
  | "student_no_teacher"
  | "student_linked"
  | "teacher";

export interface DepartmentAccessState {
  status: DepartmentAccessStatus;
  isAuthed: boolean;
  isTeacher: boolean;
  hasLinkedTeacher: boolean;
  allowUsulFiqh: boolean;
  allowUsulDin: boolean;
}

export const LOCKED_GUEST_DEPARTMENT_ACCESS: DepartmentAccessState = {
  status: "guest",
  isAuthed: false,
  isTeacher: false,
  hasLinkedTeacher: false,
  allowUsulFiqh: false,
  allowUsulDin: false,
};

export function canAccessDepartment(
  access: DepartmentAccessState,
  departmentId: DepartmentId,
): boolean {
  if (access.isTeacher) return true;
  if (departmentId === "usul-al-fiqh") return access.allowUsulFiqh;
  if (departmentId === "usul-al-din") return access.allowUsulDin;
  return false;
}

/**
 * Bir dersin bağlı olduğu bölümlere göre erişilebilir olup olmadığını hesaplar.
 * - `departments` boş olan dersler (Temel Arapça, 5.000 Kelime) her zaman açıktır.
 * - Bir veya iki bölüme bağlı dersler, bu bölümlerden en az biri açıksa erişilebilir.
 */
export function canAccessCourseDepartments(
  access: DepartmentAccessState,
  departments: DepartmentId[],
): boolean {
  if (departments.length === 0) return true;
  if (access.isTeacher) return true;
  return departments.some((departmentId) =>
    canAccessDepartment(access, departmentId),
  );
}

/**
 * Verilen oturum için Usûl-i Fıkıh ve Usûl-i Dîn erişim durumunu hesaplar.
 * Öğretmenler için her zaman açıktır; öğrenciler için hem aktif bir öğretmen
 * bağlantısı (`teacher_permissions`) hem de o öğretmenden gelen bölüm izni
 * (`teacher_department_access`) gerekir.
 */
export async function resolveDepartmentAccess(
  supabase: SupabaseServerClient,
  user: { id: string; email?: string | null },
  knownIsTeacher?: boolean,
): Promise<DepartmentAccessState> {
  let isTeacher = knownIsTeacher ?? false;

  if (knownIsTeacher === undefined) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    isTeacher =
      (profile as { role?: string } | null)?.role === "teacher" ||
      isBootstrapTeacherEmail(user.email);
  }

  if (isTeacher) {
    return {
      status: "teacher",
      isAuthed: true,
      isTeacher: true,
      hasLinkedTeacher: true,
      allowUsulFiqh: true,
      allowUsulDin: true,
    };
  }

  const [permissionsRes, accessRes] = await Promise.all([
    supabase
      .from("teacher_permissions")
      .select("teacher_id")
      .eq("student_id", user.id),
    supabase
      .from("teacher_department_access")
      .select("teacher_id,allow_usul_fiqh,allow_usul_din")
      .eq("student_id", user.id),
  ]);

  const linkedTeacherIds = new Set(
    ((permissionsRes.data ?? []) as Array<{ teacher_id: string }>).map(
      (row) => row.teacher_id,
    ),
  );

  if (linkedTeacherIds.size === 0) {
    return {
      status: "student_no_teacher",
      isAuthed: true,
      isTeacher: false,
      hasLinkedTeacher: false,
      allowUsulFiqh: false,
      allowUsulDin: false,
    };
  }

  let allowUsulFiqh = false;
  let allowUsulDin = false;

  if (!accessRes.error && Array.isArray(accessRes.data)) {
    for (const row of accessRes.data as Array<{
      teacher_id: string;
      allow_usul_fiqh: boolean;
      allow_usul_din: boolean;
    }>) {
      // Yalnızca hâlâ bağlı olunan öğretmenden gelen izin geçerlidir.
      if (!linkedTeacherIds.has(row.teacher_id)) continue;
      if (row.allow_usul_fiqh) allowUsulFiqh = true;
      if (row.allow_usul_din) allowUsulDin = true;
    }
  }

  return {
    status: "student_linked",
    isAuthed: true,
    isTeacher: false,
    hasLinkedTeacher: true,
    allowUsulFiqh,
    allowUsulDin,
  };
}

/**
 * Aynı sunucu render isteği boyunca (Header + Page + Lobby) tek sorguda
 * bölüm erişim durumunu paylaşır.
 */
export const getRequestDepartmentAccess = cache(
  async (): Promise<DepartmentAccessState> => {
    const { supabase, user } = await getRequestAuth();
    if (!supabase || !user) {
      return LOCKED_GUEST_DEPARTMENT_ACCESS;
    }
    return resolveDepartmentAccess(supabase, user);
  },
);
