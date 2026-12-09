import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Her istekte yalnızca gerektiğinde Supabase oturum çerezini tazeler.
 *
 * - Supabase oturum çerezi (`sb-*`) yoksa ağ çağrısı yapmadan anında geçer.
 * - `getSession()` yerel çerezi okur (<1 ms); yalnızca access token süresi
 *   dolmuş veya dolmak üzereyse otomatik yenileme isteği atar.
 * - Asıl yetki ve oturum doğrulaması tüm korumalı sayfalarda ve API
 *   rotalarında `supabase.auth.getUser()` + Postgres RLS ile yapılır.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anon) {
    return supabaseResponse;
  }

  const hasAuthCookie = request.cookies
    .getAll()
    .some((cookie) => cookie.name.startsWith("sb-"));

  if (!hasAuthCookie) {
    return supabaseResponse;
  }

  const supabase = createServerClient(url, anon, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
      },
    },
  });

  await supabase.auth.getSession();

  return supabaseResponse;
}
