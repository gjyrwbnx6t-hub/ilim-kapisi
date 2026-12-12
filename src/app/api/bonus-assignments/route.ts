import { NextResponse } from "next/server";
import { getStudentBonusAssignments } from "@/lib/bonus-assignments-store";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getRequestAuth } from "@/lib/supabase/server";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      items: [],
      pendingCount: 0,
      approvedWithFeedbackCount: 0,
      schemaMissing: false,
      isAuthed: false,
    });
  }

  const { supabase, user } = await getRequestAuth();
  if (!supabase || !user) {
    return NextResponse.json({
      items: [],
      pendingCount: 0,
      approvedWithFeedbackCount: 0,
      schemaMissing: false,
      isAuthed: false,
    });
  }

  const data = await getStudentBonusAssignments(supabase, user.id);
  return NextResponse.json({
    ...data,
    isAuthed: true,
  });
}
