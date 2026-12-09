export const SUPABASE_PAGE_SIZE = 1000;
export const DEFAULT_MAX_PAGES = 200;

/**
 * @typedef {{ code?: string; message: string }} SupabaseErrorLike
 */

/**
 * PostgREST varsayılan 1.000 satır sınırını aşmadan tüm sayfaları deterministik
 * olarak çeker. Çağırıcı sorguda kararlı bir `.order(...)` (tercihen son
 * sütun olarak birincil anahtar / `id`) tanımlamalıdır.
 *
 * @template T
 * @param {(from: number, to: number) => PromiseLike<{ data: T[] | null; error: SupabaseErrorLike | null }>} fetchPage
 * @param {{ pageSize?: number; maxPages?: number }} [options]
 * @returns {Promise<{ data: T[]; error: SupabaseErrorLike | null }>}
 */
export async function fetchAllPages(
  fetchPage,
  { pageSize = SUPABASE_PAGE_SIZE, maxPages = DEFAULT_MAX_PAGES } = {},
) {
  /** @type {T[]} */
  const all = [];
  let from = 0;

  for (let page = 0; page < maxPages; page += 1) {
    const to = from + pageSize - 1;
    const { data, error } = await fetchPage(from, to);

    if (error) {
      return { data: [], error };
    }

    const rows = Array.isArray(data) ? data : [];
    all.push(...rows);

    if (rows.length < pageSize) {
      break;
    }

    from += rows.length;
  }

  return { data: all, error: null };
}

/**
 * Verilen hata nesnesinin belirtilen tablonun henüz oluşturulmamış (veya
 * PostgREST şema önbelleğinde bulunmamış) olmasından kaynaklanıp
 * kaynaklanmadığını ayırt eder. Yetki/RLS veya ağ hataları false döner.
 *
 * @param {SupabaseErrorLike | null | undefined} error
 * @param {string} tableName
 * @returns {boolean}
 */
export function isMissingTableError(error, tableName) {
  if (!error) return false;
  const code = typeof error.code === "string" ? error.code : "";
  const message =
    typeof error.message === "string" ? error.message.toLowerCase() : "";
  const target = tableName.toLowerCase();

  if (code === "42P01" || code === "PGRST205") {
    return !message || message.includes(target);
  }

  return (
    message.includes(target) &&
    (message.includes("does not exist") ||
      message.includes("schema cache") ||
      message.includes("could not find"))
  );
}
