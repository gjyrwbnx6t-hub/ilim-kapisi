import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Sparkles } from "lucide-react";
import Breadcrumb from "@/components/layout/Breadcrumb";
import SupabaseNotice from "@/components/auth/SupabaseNotice";
import BonusAssignmentsStudioClient from "@/components/panel/BonusAssignmentsStudioClient";
import { getTeacherBonusStudioData } from "@/lib/bonus-assignments-store";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getRequestAuth } from "@/lib/supabase/server";
import { isBootstrapTeacherEmail } from "@/lib/teacher-accounts";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ödev Stüdyosu — Öğretmen Paneli",
};

export default async function TeacherBonusAssignmentsPage() {
  if (!isSupabaseConfigured()) {
    return (
      <div className="flex flex-1 items-center justify-center bg-surface px-4 py-16">
        <SupabaseNotice />
      </div>
    );
  }

  const { supabase, user } = await getRequestAuth();
  if (!supabase || !user) redirect("/ogretmen/giris");

  const { data: myProfile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  const isTeacher =
    (myProfile as { role?: string } | null)?.role === "teacher" ||
    isBootstrapTeacherEmail(user.email);

  if (!isTeacher) {
    redirect("/profil");
  }

  const { assignments, submissions, students, schemaMissing } =
    await getTeacherBonusStudioData(supabase, user.id);

  return (
    <>
      <Breadcrumb
        items={[
          { label: "Ana Sayfa", href: "/" },
          { label: "Öğretmen Paneli", href: "/panel" },
          { label: "Ödev Stüdyosu" },
        ]}
      />

      <div className="mx-auto w-full max-w-5xl px-[5%] py-10">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </span>
              <h1 className="text-2xl font-black text-primary">
                Bonus Ödev Stüdyosu
              </h1>
            </div>
            <p className="mt-1.5 text-sm text-surface-muted">
              5 farklı türde günlük bonus ödev oluştur, gelen cevapları 100
              üzerinden notlayıp düzeltmelerini paylaş; öğrenci puanı görmeden
              geri bildiriminle birlikte orantılı XP kazansın.
            </p>
          </div>
          <Link
            href="/panel"
            className="inline-flex items-center gap-1.5 rounded-xl border border-cream-border bg-white px-4 py-2 text-sm font-bold text-ink hover:border-primary"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Öğretmen Paneline Dön
          </Link>
        </div>

        <BonusAssignmentsStudioClient
          assignments={assignments}
          submissions={submissions}
          students={students}
          schemaMissing={schemaMissing}
        />
      </div>
    </>
  );
}
