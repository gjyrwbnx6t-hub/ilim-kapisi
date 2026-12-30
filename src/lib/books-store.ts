import fs from "node:fs";
import path from "node:path";
import { unstable_cache } from "next/cache";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { countBookArabicWords } from "@/lib/book-estimation";
import { MADRASA_LEVELS } from "@/data/madrasas";
import {
  parseAndValidateBookPayload,
  type BookDocument,
  type BookShelfSummary,
} from "@/lib/book-types";

export const LIBRARY_BOOKS_CACHE_TAG = "library-books";

const BOOKS_DIR = path.join(process.cwd(), "src", "content", "books");

function createPublicReadClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return null;
  return createSupabaseJsClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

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
 * Yalnızca yayınlanmış kitapların hafif raf özetlerini (paragraf/sözlük/test
 * gövdesi olmadan) sunucu önbelleğinde tutar; öğretmen kitap eklediğinde veya
 * sildiğinde `LIBRARY_BOOKS_CACHE_TAG` ile anında yenilenir.
 */
const readCachedPublishedShelfSummaries = unstable_cache(
  async (madrasaSlug: string): Promise<BookShelfSummary[]> => {
    const merged = new Map<string, BookShelfSummary>();
    for (const book of readCodeBooks()) {
      if (book.madrasaSlug === madrasaSlug) {
        merged.set(book.slug, toBookShelfSummary(book));
      }
    }

    if (isSupabaseConfigured()) {
      const publicClient = createPublicReadClient();
      if (publicClient) {
        try {
          const { data, error } = await publicClient
            .from("library_books")
            .select(
              "id,madrasa_slug,slug,title_ar,title_tr,author,summary_tr,summary_ar,cover_color,estimated_minutes,published,content",
            )
            .eq("madrasa_slug", madrasaSlug)
            .eq("published", true)
            .order("created_at", { ascending: true });

          if (!error && Array.isArray(data)) {
            for (const row of data as SupabaseBookRow[]) {
              const book = rowToBookDocument(row);
              if (book) {
                merged.set(book.slug, toBookShelfSummary(book));
              }
            }
          }
        } catch {
          // Yerleşik kitaplar gösterilmeye devam eder
        }
      }
    }

    return [...merged.values()];
  },
  ["library-shelf-summaries-v1"],
  { tags: [LIBRARY_BOOKS_CACHE_TAG], revalidate: 3600 },
);

/**
 * Tek bir yayınlanmış kitabı `(madrasa_slug, slug)` unique indeksi üzerinden
 * doğrudan tek satır olarak çeker ve sunucu önbelleğinde tutar.
 */
const readCachedPublishedBookBySlugs = unstable_cache(
  async (
    madrasaSlug: string,
    bookSlug: string,
  ): Promise<BookDocument | null> => {
    if (isSupabaseConfigured()) {
      const publicClient = createPublicReadClient();
      if (publicClient) {
        try {
          const { data, error } = await publicClient
            .from("library_books")
            .select(
              "id,madrasa_slug,slug,title_ar,title_tr,author,summary_tr,summary_ar,cover_color,estimated_minutes,published,content",
            )
            .eq("madrasa_slug", madrasaSlug)
            .eq("slug", bookSlug)
            .eq("published", true)
            .maybeSingle();

          if (!error && data) {
            const parsed = rowToBookDocument(data as SupabaseBookRow);
            if (parsed) return parsed;
          }
        } catch {
          // Yerleşik koda düş
        }
      }
    }

    return (
      readCodeBooks().find(
        (book) => book.madrasaSlug === madrasaSlug && book.slug === bookSlug,
      ) ?? null
    );
  },
  ["library-single-book-v1"],
  { tags: [LIBRARY_BOOKS_CACHE_TAG], revalidate: 3600 },
);

export interface PublishedBookShortcut {
  madrasaSlug: string;
  madrasaTitleTr: string;
  slug: string;
  titleTr: string;
  titleAr: string;
  coverColor: string;
}

const readCachedAllPublishedBookShortcuts = unstable_cache(
  async (): Promise<PublishedBookShortcut[]> => {
    const madrasaTitleMap = new Map(
      MADRASA_LEVELS.map((m) => [m.slug, m.shortNameTr]),
    );
    const merged = new Map<string, PublishedBookShortcut>();

    for (const book of readCodeBooks()) {
      const key = `${book.madrasaSlug}:${book.slug}`;
      merged.set(key, {
        madrasaSlug: book.madrasaSlug,
        madrasaTitleTr: madrasaTitleMap.get(book.madrasaSlug) ?? book.madrasaSlug,
        slug: book.slug,
        titleTr: book.titleTr,
        titleAr: book.titleAr,
        coverColor: book.coverColor,
      });
    }

    if (isSupabaseConfigured()) {
      const publicClient = createPublicReadClient();
      if (publicClient) {
        try {
          const { data, error } = await publicClient
            .from("library_books")
            .select("madrasa_slug,slug,title_tr,title_ar,cover_color")
            .eq("published", true)
            .order("created_at", { ascending: true })
            .limit(300);

          if (!error && Array.isArray(data)) {
            for (const row of data as Array<{
              madrasa_slug: string;
              slug: string;
              title_tr: string;
              title_ar: string;
              cover_color: string | null;
            }>) {
              const key = `${row.madrasa_slug}:${row.slug}`;
              merged.set(key, {
                madrasaSlug: row.madrasa_slug,
                madrasaTitleTr:
                  madrasaTitleMap.get(row.madrasa_slug) ?? row.madrasa_slug,
                slug: row.slug,
                titleTr: row.title_tr,
                titleAr: row.title_ar,
                coverColor: row.cover_color || "#1D4E89",
              });
            }
          }
        } catch {
          // Yerleşik kitaplar dönmeye devam eder
        }
      }
    }

    return [...merged.values()];
  },
  ["library-all-book-shortcuts-v1"],
  { tags: [LIBRARY_BOOKS_CACHE_TAG], revalidate: 3600 },
);

export async function getAllPublishedBookShortcuts(): Promise<
  PublishedBookShortcut[]
> {
  const cached = await readCachedAllPublishedBookShortcuts();
  const madrasaTitleMap = new Map(
    MADRASA_LEVELS.map((m) => [m.slug, m.shortNameTr]),
  );
  const merged = new Map<string, PublishedBookShortcut>();
  for (const book of readCodeBooks()) {
    const key = `${book.madrasaSlug}:${book.slug}`;
    merged.set(key, {
      madrasaSlug: book.madrasaSlug,
      madrasaTitleTr: madrasaTitleMap.get(book.madrasaSlug) ?? book.madrasaSlug,
      slug: book.slug,
      titleTr: book.titleTr,
      titleAr: book.titleAr,
      coverColor: book.coverColor,
    });
  }
  for (const item of cached) {
    merged.set(`${item.madrasaSlug}:${item.slug}`, item);
  }
  return [...merged.values()];
}

export async function getBookShelfSummariesByMadrasa(
  madrasaSlug: string,
): Promise<BookShelfSummary[]> {
  const cached = await readCachedPublishedShelfSummaries(madrasaSlug);
  const merged = new Map<string, BookShelfSummary>();
  for (const book of readCodeBooks()) {
    if (book.madrasaSlug === madrasaSlug) {
      merged.set(book.slug, toBookShelfSummary(book));
    }
  }
  for (const item of cached) {
    merged.set(item.slug, item);
  }
  return [...merged.values()];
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
  const published = await readCachedPublishedBookBySlugs(madrasaSlug, bookSlug);
  if (published) return published;

  const codeMatch = readCodeBooks().find(
    (book) => book.madrasaSlug === madrasaSlug && book.slug === bookSlug,
  );
  if (codeMatch) return codeMatch;

  // Öğretmen taslak (published = false) bir kitabı önizliyorsa oturumlu sorguyla kontrol et
  if (!isSupabaseConfigured()) return null;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("library_books")
      .select(
        "id,madrasa_slug,slug,title_ar,title_tr,author,summary_tr,summary_ar,cover_color,estimated_minutes,published,content",
      )
      .eq("madrasa_slug", madrasaSlug)
      .eq("slug", bookSlug)
      .maybeSingle();

    if (error || !data) return null;
    return rowToBookDocument(data as SupabaseBookRow);
  } catch {
    return null;
  }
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
