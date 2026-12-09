"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * Ana sayfada (`/`) tam ekran oyun lobisi kendi üst barını kullandığı için
 * klasik üst menüyü gizler; tüm iç sayfalarda göstermeye devam eder.
 */
export function RouteHeaderShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/") return null;
  return <>{children}</>;
}

/**
 * İç sayfalarda sabit alt 5'li navigasyon barının içeriği örtmemesi için
 * alt boşluk ekler; ana sayfa oyun lobisi kendi tam ekran yüksekliğini yönetir.
 */
export function RouteMainShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isHome = pathname === "/";

  return (
    <main className={`flex flex-1 flex-col ${isHome ? "" : "pb-24"}`}>
      {children}
    </main>
  );
}
