import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Breadcrumb from "@/components/layout/Breadcrumb";
import LibraryBookshelfView from "@/components/library/LibraryBookshelfView";
import { MADRASA_LEVELS, getMadrasaBySlug } from "@/data/madrasas";
import { getBooksByMadrasa, toBookShelfSummary } from "@/lib/books-store";
import {
  fetchStudentReadingPaceProfile,
  fetchUserMadrasaProgressMap,
} from "@/lib/book-reading-store";
import { getRequestAuth } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface MadrasaLibraryPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: MadrasaLibraryPageProps): Promise<Metadata> {
  const { slug } = await params;
  const madrasa = getMadrasaBySlug(slug);

  if (!madrasa) {
    return { title: "Kütüphane Bulunamadı" };
  }

  return {
    title: `${madrasa.nameTr} Kütüphanesi (Seviye ${madrasa.level}/7)`,
    description: `${madrasa.readingLevelTr} — ${madrasa.descriptionTr}`,
  };
}

export default async function MadrasaLibraryPage({
  params,
}: MadrasaLibraryPageProps) {
  const { slug } = await params;
  const madrasa = getMadrasaBySlug(slug);

  if (!madrasa) {
    notFound();
  }

  const [books, { supabase, user }] = await Promise.all([
    getBooksByMadrasa(madrasa.slug),
    getRequestAuth(),
  ]);

  const [serverProgressBySlug, studentPaceProfile] =
    supabase && user
      ? await Promise.all([
          fetchUserMadrasaProgressMap(supabase, user.id, madrasa.slug),
          fetchStudentReadingPaceProfile(supabase, user.id),
        ])
      : [{}, null];

  return (
    <div className="flex flex-1 flex-col">
      <Breadcrumb
        items={[
          { label: "Ana Sayfa", href: "/" },
          { label: "Kütüphane", href: `/kutuphane/${MADRASA_LEVELS[0].slug}` },
          { label: `${madrasa.level}. ${madrasa.shortNameTr}` },
        ]}
      />
      <LibraryBookshelfView
        madrasa={madrasa}
        books={books.map(toBookShelfSummary)}
        serverProgressBySlug={serverProgressBySlug}
        studentPaceProfile={studentPaceProfile}
      />
    </div>
  );
}
