import { cache } from "react";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { isSupabaseConfigured } from "@/lib/supabase/config";

/**
 * Sunucu (server component / route handler / server action) tarafında
 * kullanılacak Supabase istemcisi. Oturum çerezlerini Next.js cookie
 * deposundan okur/yazar.
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Server component içinden çağrıldığında set() hata verebilir;
            // oturum yenileme middleware tarafından yapıldığı için güvenle
            // yok sayılır.
          }
        },
      },
    },
  );
}

/**
 * Aynı sunucu render isteği içinde (Header, AppBottomNav, Page) oturum
 * bilgisini `React.cache()` ile tek bir `getUser()` çağrısında paylaşır.
 */
export const getRequestAuth = cache(async () => {
  if (!isSupabaseConfigured()) {
    return { supabase: null, user: null };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return { supabase, user };
});
