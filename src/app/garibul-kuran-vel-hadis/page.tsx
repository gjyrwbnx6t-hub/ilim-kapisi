import type { Metadata } from "next";
import Link from "next/link";
import { Lock } from "lucide-react";
import GaribulKuranHadisApp from "@/components/garibul-kuran-hadis/GaribulKuranHadisApp";
import { KELIMATUL_KURAN_CARD_COUNT } from "@/data/kelimatulKuran";
import { getGaribSourcesWithCards } from "@/lib/garib-store";
import {
  GARIB_PUBLIC_OPEN,
  type GaribCardProgressRecord,
} from "@/lib/garib-types";
import { getRequestAuth } from "@/lib/supabase/server";
import { isBootstrapTeacherEmail } from "@/lib/teacher-accounts";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Garibü'l Kur'an ve'l Hadis",
  description:
    "Kelimâtü'l-Kur'ân, el-Müfredât ve en-Nihâye kaynaklı garîb kelime kartları — Arapça-Arapça ve Arapça-Türkçe aralıklı tekrar alanı.",
};

export default async function GaribulKuranHadisPage() {
  const { supabase, user } = await getRequestAuth();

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

  // Öğrenciler için sekme henüz hazırlık aşamasında kilitlidir
  if (!GARIB_PUBLIC_OPEN && !isTeacher) {
    return (
      <div className="flex flex-1 items-center justify-center bg-surface px-4 py-16">
        <div className="w-full max-w-md rounded-3xl border-2 border-cream-border bg-white p-8 text-center shadow-sm">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#C88E26]/60 bg-gradient-to-b from-[#2E6DB0] to-[#163B68] text-[#F4CC76] shadow-sm">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </span>
          <h1 className="mt-4 text-xl font-black text-ink">
            Garibü&apos;l Kur&apos;an ve&apos;l Hadis
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-surface-muted">
            Bu bölüm şu anda hazırlanıyor. <em>el-Müfredât</em> ve{" "}
            <em>en-Nihâye</em> kartları tamamlandığında tüm öğrenciler için
            açılacaktır.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-dark"
          >
            Ana Sayfaya Dön
          </Link>
        </div>
      </div>
    );
  }

  const [sources, initialProgressRows] = await Promise.all([
    getGaribSourcesWithCards({ includeKelimatulKuranCode: false }),
    supabase && user
      ? supabase
          .from("garib_word_progress")
          .select("*")
          .eq("user_id", user.id)
          .limit(5000)
          .then(({ data, error }) =>
            error || !Array.isArray(data)
              ? []
              : (
                  data as Array<{
                    card_id: string;
                    status: "learning" | "reviewing" | "mastered" | "already_known";
                    review_stage: number;
                    next_review_at: string | null;
                    first_learned_at: string | null;
                    last_reviewed_at: string | null;
                    correct_count: number;
                    incorrect_count: number;
                  }>
                ).map(
                  (row): GaribCardProgressRecord => ({
                    cardId: row.card_id,
                    status: row.status,
                    reviewStage: row.review_stage ?? 0,
                    nextReviewAt: row.next_review_at ?? null,
                    firstLearnedAt: row.first_learned_at ?? null,
                    lastReviewedAt: row.last_reviewed_at ?? null,
                    correctCount: row.correct_count ?? 0,
                    incorrectCount: row.incorrect_count ?? 0,
                  }),
                ),
          )
      : Promise.resolve([] as GaribCardProgressRecord[]),
  ]);

  const totalCardCount =
    sources.reduce((sum, source) => sum + source.cards.length, 0) +
    KELIMATUL_KURAN_CARD_COUNT;

  return (
    <GaribulKuranHadisApp
      sources={sources}
      totalCardCount={totalCardCount}
      initialProgress={initialProgressRows}
      isTeacher={isTeacher}
    />
  );
}
