import Link from "next/link";
import NavLinks from "@/components/layout/NavLinks";
import {
  LOCKED_GUEST_DEPARTMENT_ACCESS,
  resolveDepartmentAccess,
  type DepartmentAccessState,
} from "@/lib/department-access";
import { fetchGamificationCompactSummary } from "@/lib/gamification-store";
import type { GamificationCompactSummary } from "@/lib/gamification-types";
import { getRequestAuth } from "@/lib/supabase/server";
import { isBootstrapTeacherEmail } from "@/lib/teacher-accounts";

/**
 * Üst çubuk. Oturum durumunu sunucuda okur; giriş varsa "Profilim/Çıkış",
 * öğretmense "Panel" linkini gösterir. Supabase kurulu değilse yalnızca
 * "Giriş" gösterilir (tıklanınca kurulum notu görünür).
 */
export default async function Header() {
  let isAuthed = false;
  let isTeacher = false;
  let initialGamification: GamificationCompactSummary | null = null;
  let departmentAccess: DepartmentAccessState = LOCKED_GUEST_DEPARTMENT_ACCESS;

  const { supabase, user } = await getRequestAuth();

  if (supabase && user) {
    isAuthed = true;
    const [{ data: profile }, compactGamification] = await Promise.all([
      supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single(),
      fetchGamificationCompactSummary(supabase, user.id, { canWrite: true }),
    ]);
    isTeacher = (profile as { role?: string } | null)?.role === "teacher";
    initialGamification = compactGamification;

    if (!isTeacher && isBootstrapTeacherEmail(user.email)) {
      const { data: syncedProfile } = await supabase.rpc(
        "sync_current_user_profile",
      );
      const syncedRow = Array.isArray(syncedProfile)
        ? syncedProfile[0]
        : syncedProfile;
      isTeacher =
        (syncedRow as { role?: string } | null)?.role === "teacher";
    }

    departmentAccess = await resolveDepartmentAccess(supabase, user, isTeacher);
  }

  return (
    <header className="flex items-center justify-between bg-ink px-[5%] py-4 text-white shadow-md">
      <Link
        href="/"
        className="text-xl font-bold tracking-wide text-gold transition-colors hover:text-gold-light"
      >
        İlim Kapısı
      </Link>

      <NavLinks
        isAuthed={isAuthed}
        isTeacher={isTeacher}
        initialGamification={initialGamification}
        departmentAccess={departmentAccess}
      />
    </header>
  );
}

export function HeaderFallback() {
  return (
    <header className="flex items-center justify-between bg-ink px-[5%] py-4 text-white shadow-md">
      <Link
        href="/"
        className="text-xl font-bold tracking-wide text-gold transition-colors hover:text-gold-light"
      >
        İlim Kapısı
      </Link>
      <div className="h-7 w-24 rounded-lg bg-white/10" aria-hidden="true" />
    </header>
  );
}
