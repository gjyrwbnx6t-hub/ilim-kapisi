import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import Breadcrumb from "@/components/layout/Breadcrumb";
import SupabaseNotice from "@/components/auth/SupabaseNotice";
import BookStudioClient from "@/components/panel/BookStudioClient";
import { getAllStudioBooks } from "@/lib/books-store";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getRequestAuth } from "@/lib/supabase/server";
import { isBootstrapTeacherEmail } from "@/lib/teacher-accounts";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Kitap Stüdyosu — Öğretmen Paneli",
};

export default async function TeacherBookStudioPage() {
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

  const { dbBooks, codeBooks, schemaMissing } = await getAllStudioBooks();

  return (
    <>
      <Breadcrumb
        items={[
          { label: "Ana Sayfa", href: "/" },
          { label: "Öğretmen Paneli", href: "/panel" },
          { label: "Kitap Stüdyosu" },
        ]}
      />

      <div className="mx-auto w-full max-w-5xl px-[5%] py-10">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black text-primary">Kitap Stüdyosu</h1>
            <p className="mt-1 text-sm text-surface-muted">
              7 medrese kütüphanesine formla veya tek tıkla JSON yapıştırarak
              yeni kitaplar ekle ve yönet.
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

        <BookStudioClient
          dbBooks={dbBooks}
          codeBooks={codeBooks}
          schemaMissing={schemaMissing}
        />
      </div>
    </>
  );
}
