import type { Metadata } from "next";
import RearapcaApp from "@/components/rearapca/RearapcaApp";
import { courses } from "@/data/courses";
import { buildRearapcaDomainCatalog } from "@/lib/rearapca-catalog";
import { getVocabularySummary, type VocabularySummary } from "@/lib/content";
import { fetchUserPersonalWords } from "@/lib/book-reading-store";
import { PERSONAL_COURSE_SLUG } from "@/lib/rearapca-personal-words";
import type { RearapcaDomainGroup } from "@/lib/rearapca-types";
import { getRequestAuth } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Rearapça",
  description: "Arapça kelime öğrenme ve tekrar uygulaması.",
};

export default async function RearapcaPage() {
  const summaryBySlug = new Map<string, VocabularySummary>(
    courses.map((course) => [
      course.contentSlug,
      getVocabularySummary(course.contentSlug),
    ]),
  );

  const domainGroups = buildRearapcaDomainCatalog(summaryBySlug);
  let readyCount = courses.filter((course) =>
    summaryBySlug.get(course.contentSlug)?.hasVocabulary,
  ).length;

  const { supabase, user } = await getRequestAuth();
  const personalWords =
    supabase && user ? await fetchUserPersonalWords(supabase, user.id) : [];

  const personalGroup: RearapcaDomainGroup = {
    domainId: "personal",
    labelTr: "Bana Özel",
    labelAr: "كلماتي الخاصة",
    items: [
      {
        course: {
          id: PERSONAL_COURSE_SLUG,
          slug: PERSONAL_COURSE_SLUG,
          titleTr: "Bana Özel (Kitaplardan Eklenenler)",
          titleAr: "كلماتي الخاصة",
          departments: [],
          domain: "personal",
          aliases: ["bana ozel", "kitap kelimeleri", "özel kelimeler"],
          keywords: ["bana özel", "kitap", "okuma"],
          status: personalWords.length > 0 ? "ready" : "empty",
          contentSlug: PERSONAL_COURSE_SLUG,
        },
        summary: {
          hasVocabulary: personalWords.length > 0,
          unitCount: personalWords.length > 0 ? 1 : 0,
          wordCount: personalWords.length,
          frontDir: "rtl",
        },
      },
    ],
  };

  if (personalWords.length > 0) {
    readyCount += 1;
  }

  return (
    <RearapcaApp
      domainGroups={[personalGroup, ...domainGroups]}
      readyCount={readyCount}
    />
  );
}
