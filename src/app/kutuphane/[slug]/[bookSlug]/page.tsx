import type { Metadata } from "next";
import { notFound } from "next/navigation";
import BookReaderClient from "@/components/reader/BookReaderClient";
import { getMadrasaBySlug } from "@/data/madrasas";
import { getBookBySlugs } from "@/lib/books-store";
import { buildPreResolvedBookDictionary } from "@/lib/book-word-dictionary";
import {
  fetchUserBookAnnotations,
  fetchUserPersonalWords,
  fetchUserSingleBookProgress,
} from "@/lib/book-reading-store";
import { getRequestAuth } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface BookReaderPageProps {
  params: Promise<{ slug: string; bookSlug: string }>;
  searchParams: Promise<{ chapter?: string }>;
}

export async function generateMetadata({
  params,
}: BookReaderPageProps): Promise<Metadata> {
  const { slug, bookSlug } = await params;
  const madrasa = getMadrasaBySlug(slug);
  if (!madrasa) return { title: "Kitap Bulunamadı" };

  const book = await getBookBySlugs(madrasa.slug, bookSlug);
  if (!book) return { title: "Kitap Bulunamadı" };

  return {
    title: `${book.titleTr} — ${madrasa.shortNameTr}`,
    description: book.summaryTr,
  };
}

export default async function BookReaderPage({
  params,
  searchParams,
}: BookReaderPageProps) {
  const { slug, bookSlug } = await params;
  const { chapter } = await searchParams;

  const madrasa = getMadrasaBySlug(slug);
  if (!madrasa) notFound();

  const book = await getBookBySlugs(madrasa.slug, bookSlug);
  if (!book) notFound();

  // Sunucu belleğinden yalnızca bu kitapta geçen kelimeleri <1ms'de ön-çözümle
  const dictionary = buildPreResolvedBookDictionary(book);

  const { supabase, user } = await getRequestAuth();
  const [initialProgress, initialAnnotations, personalWords] =
    supabase && user
      ? await Promise.all([
          fetchUserSingleBookProgress(supabase, user.id, madrasa.slug, book.slug),
          fetchUserBookAnnotations(supabase, user.id, madrasa.slug, book.slug),
          fetchUserPersonalWords(supabase, user.id),
        ])
      : [null, [], []];

  const parsedChapter = chapter ? Number.parseInt(chapter, 10) : -1;
  const initialChapterIndex = Number.isFinite(parsedChapter) ? parsedChapter : -1;

  return (
    <BookReaderClient
      madrasa={madrasa}
      book={book}
      dictionary={dictionary}
      isAuthed={Boolean(user)}
      initialChapterIndex={initialChapterIndex}
      initialProgress={initialProgress}
      initialAnnotations={initialAnnotations}
      initialPersonalWordKeys={personalWords.map((w) => w.wordKey)}
    />
  );
}
