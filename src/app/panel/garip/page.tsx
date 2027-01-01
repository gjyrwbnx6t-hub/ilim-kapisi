import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, BookMarked, Lock } from "lucide-react";
import Breadcrumb from "@/components/layout/Breadcrumb";
import SupabaseNotice from "@/components/auth/SupabaseNotice";
import GaribStudioClient from "@/components/panel/GaribStudioClient";
import { getGaribStudioData } from "@/lib/garib-store";
import { GARIB_PUBLIC_OPEN } from "@/lib/garib-types";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getRequestAuth } from "@/lib/supabase/server";
import { isBootstrapTeacherEmail } from "@/lib/teacher-accounts";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Garip Kart Stüdyosu — Öğretmen Paneli",
};

export default async function TeacherGaribStudioPage() {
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

  const { dbCards, starterCards, kelimatulKuranCount, schemaMissing } =
    await getGaribStudioData();

  return (
    <>
      <Breadcrumb
        items={[
          { label: "Ana Sayfa", href: "/" },
          { label: "Öğretmen Paneli", href: "/panel" },
          { label: "Garip Kart Stüdyosu" },
        ]}
      />

      <div className="mx-auto w-full max-w-5xl px-[5%] py-10">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-black text-primary">
                Garip Kart Stüdyosu
              </h1>
              {!GARIB_PUBLIC_OPEN && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  Öğrencilere kilitli
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-surface-muted">
              <em>el-Müfredât</em> ve <em>en-Nihâye</em> metinlerini güvenli
              parçalara böl, yapay zekâdan hem Arapça→Arapça hem Arapça→Türkçe
              kart JSON&apos;ı üret ve tek tıkla kütüphaneye ekle.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/garibul-kuran-vel-hadis"
              className="inline-flex items-center gap-1.5 rounded-xl border border-gold/40 bg-amber-50 px-4 py-2 text-sm font-bold text-amber-900 hover:bg-amber-100"
            >
              <BookMarked className="h-4 w-4" aria-hidden="true" />
              Garip Önizle
            </Link>
            <Link
              href="/panel"
              className="inline-flex items-center gap-1.5 rounded-xl border border-cream-border bg-white px-4 py-2 text-sm font-bold text-ink hover:border-primary"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Öğretmen Paneline Dön
            </Link>
          </div>
        </div>

        <GaribStudioClient
          dbCards={dbCards}
          starterCards={starterCards}
          kelimatulKuranCount={kelimatulKuranCount}
          schemaMissing={schemaMissing}
        />
      </div>
    </>
  );
}
