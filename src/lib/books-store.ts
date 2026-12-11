import fs from "node:fs";
import path from "node:path";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { countBookArabicWords } from "@/lib/book-estimation";
import {
  parseAndValidateBookPayload,
  type BookDocument,
  type BookShelfSummary,
} from "@/lib/book-types";

const BOOKS_DIR = path.join(process.cwd(), "src", "content", "books");

interface CachedCodeBooks {
  mtimeSignature: string;
  books: BookDocument[];
}

let codeBooksCache: CachedCodeBooks | null = null;

function readCodeBooks(): BookDocument[] {
  if (!fs.existsSync(BOOKS_DIR)) return [];

  const files = fs
    .readdirSync(BOOKS_DIR)
    .filter((file) => file.endsWith(".json"))
    .sort();

  const signature = files
    .map((file) => {
      const stat = fs.statSync(path.join(BOOKS_DIR, file));
      return `${file}:${stat.mtimeMs}`;
    })
    .join("|");

  if (codeBooksCache && codeBooksCache.mtimeSignature === signature) {
    return codeBooksCache.books;
  }

  const books: BookDocument[] = [];
  for (const file of files) {
    try {
      const raw = JSON.parse(
        fs.readFileSync(path.join(BOOKS_DIR, file), "utf8"),
      ) as unknown;
      const { book } = parseAndValidateBookPayload(raw, { source: "code" });
      if (book && book.published) {
        books.push(book);
      }
    } catch {
      // Bozuk JSON dosyası siteyi düşürmez
    }
  }

  codeBooksCache = { mtimeSignature: signature, books };
  return books;
}

interface SupabaseBookRow {
  id: string;
  madrasa_slug: string;
  slug: string;
  title_ar: string;
  title_tr: string;
  author: string | null;
  summary_tr: string | null;
  summary_ar: string | null;
  cover_color: string;
  estimated_minutes: number;
  published: boolean;
  content: Record<string, unknown> | null;
}

function rowToBookDocument(row: SupabaseBookRow): BookDocument | null {
  const payload = {
    ...(row.content ?? {}),
    id: row.id,
    slug: row.slug,
    madrasaSlug: row.madrasa_slug,
    titleAr: row.title_ar,
    titleTr: row.title_tr,
    author: row.author ?? undefined,
    summaryTr: row.summary_tr ?? undefined,
    summaryAr: row.summary_ar ?? undefined,
    coverColor: row.cover_color,
    estimatedMinutes: row.estimated_minutes,
    published: row.published,
  };

  const { book } = parseAndValidateBookPayload(payload, {
    id: row.id,
    madrasaSlug: row.madrasa_slug,
    source: "supabase",
  });
  return book;
}

async function readSupabaseBooks(options?: {
  madrasaSlug?: string;
  includeUnpublished?: boolean;
}): Promise<{ books: BookDocument[]; schemaMissing: boolean }> {
  if (!isSupabaseConfigured()) {
    return { books: [], schemaMissing: false };
  }

  try {
    const supabase = await createClient();
    let query = supabase
      .from("library_books")
      .select(
        "id,madrasa_slug,slug,title_ar,title_tr,author,summary_tr,summary_ar,cover_color,estimated_minutes,published,content",
      )
      .order("created_at", { ascending: true });

    if (options?.madrasaSlug) {
      query = query.eq("madrasa_slug", options.madrasaSlug);
    }
    if (!options?.includeUnpublished) {
      query = query.eq("published", true);
    }

    const { data, error } = await query;
    if (error) {
      const schemaMissing =
        error.code === "42P01" ||
        error.message.includes("library_books") ||
        error.message.includes("schema cache");
      return { books: [], schemaMissing };
    }

    const books = ((data ?? []) as SupabaseBookRow[])
      .map(rowToBookDocument)
      .filter((item): item is BookDocument => Boolean(item));

    return { books, schemaMissing: false };
  } catch {
    return { books: [], schemaMissing: false };
  }
}

export function toBookShelfSummary(book: BookDocument): BookShelfSummary {
  return {
    id: book.id,
    slug: book.slug,
    madrasaSlug: book.madrasaSlug,
    titleAr: book.titleAr,
    titleTr: book.titleTr,
    author: book.author,
    summaryTr: book.summaryTr,
    summaryAr: book.summaryAr,
    coverColor: book.coverColor,
    estimatedMinutes: book.estimatedMinutes,
    wordCount: countBookArabicWords(book.chapters),
    chapterCount: book.chapters.length,
    chapters: book.chapters.map((ch) => ({
      id: ch.id,
      titleAr: ch.titleAr,
      titleTr: ch.titleTr,
    })),
    quizCount: book.quiz.length,
    flashcardCount: book.flashcards.length,
    source: book.source,
  };
}

/**
 * Belirli bir medrese için hibrit kitap listesini döner.
 * Aynı slug hem kodda hem Supabase'te varsa Supabase kaydı öne geçer.
 */
export async function getBooksByMadrasa(
  madrasaSlug: string,
): Promise<BookDocument[]> {
  const codeBooks = readCodeBooks().filter(
    (book) => book.madrasaSlug === madrasaSlug,
  );
  const { books: dbBooks } = await readSupabaseBooks({ madrasaSlug });

  const merged = new Map<string, BookDocument>();
  for (const book of codeBooks) {
    merged.set(book.slug, book);
  }
  for (const book of dbBooks) {
    merged.set(book.slug, book);
  }

  return [...merged.values()];
}

export async function getBookBySlugs(
  madrasaSlug: string,
  bookSlug: string,
): Promise<BookDocument | null> {
  const books = await getBooksByMadrasa(madrasaSlug);
  return books.find((book) => book.slug === bookSlug) ?? null;
}

export async function getAllStudioBooks(): Promise<{
  dbBooks: BookDocument[];
  codeBooks: BookDocument[];
  schemaMissing: boolean;
}> {
  const codeBooks = readCodeBooks();
  const { books: dbBooks, schemaMissing } = await readSupabaseBooks({
    includeUnpublished: true,
  });
  return { dbBooks, codeBooks, schemaMissing };
}
