import BottomGameNav from "@/components/layout/BottomGameNav";
import { GARIB_PUBLIC_OPEN } from "@/lib/garib-types";
import { getRequestRearapcaDueCount } from "@/lib/home-lobby-data";
import { getRequestAuth } from "@/lib/supabase/server";
import { isBootstrapTeacherEmail } from "@/lib/teacher-accounts";

export default async function AppBottomNav() {
  const [dueCount, { supabase, user }] = await Promise.all([
    getRequestRearapcaDueCount(),
    getRequestAuth(),
  ]);

  let isTeacher = false;
  if (supabase && user) {
    if (isBootstrapTeacherEmail(user.email)) {
      isTeacher = true;
    } else {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();
      isTeacher = (profile as { role?: string } | null)?.role === "teacher";
    }
  }

  return (
    <BottomGameNav
      rearapcaDueCount={dueCount}
      garibLocked={!GARIB_PUBLIC_OPEN && !isTeacher}
    />
  );
}
