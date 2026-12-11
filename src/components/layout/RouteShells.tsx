"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export function isBookReaderRoute(pathname: string): boolean {
  return /^\/kutuphane\/[^/]+\/[^/]+/.test(pathname);
}

/**
 * Ana sayfada (`/`) tam ekran oyun lobisi kendi üst barını kullandığı için ve
 * kitap okuma ekranında (`/kutuphane/[slug]/[bookSlug]`) tam odak modu olduğu
 * için klasik üst menüyü gizler; diğer tüm iç sayfalarda göstermeye devam eder.
 */
export function RouteHeaderShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/" || isBookReaderRoute(pathname)) return null;
  return <>{children}</>;
}

/**
 * İç sayfalarda sabit alt 5'li navigasyon barının içeriği örtmemesi için
 * alt boşluk ekler; ana sayfa oyun lobisi ve kitap okuma ekranı kendi tam
 * ekran yüksekliğini yönetir.
 */
export function RouteMainShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isFullScreen = pathname === "/" || isBookReaderRoute(pathname);

  return (
    <main className={`flex flex-1 flex-col ${isFullScreen ? "" : "pb-24"}`}>
      {children}
    </main>
  );
}
