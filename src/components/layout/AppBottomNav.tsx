import BottomGameNav from "@/components/layout/BottomGameNav";
import { fetchRearapcaDueCount } from "@/lib/home-lobby-data";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export default async function AppBottomNav() {
  let dueCount = 0;

  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      dueCount = await fetchRearapcaDueCount(supabase, user.id);
    }
  }

  return <BottomGameNav rearapcaDueCount={dueCount} />;
}
