import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import AppBottomNav from "@/components/layout/AppBottomNav";
import BottomGameNav from "@/components/layout/BottomGameNav";
import Header, { HeaderFallback } from "@/components/layout/Header";
import PageTransitionProvider from "@/components/layout/PageTransitionProvider";
import {
  RouteHeaderShell,
  RouteMainShell,
} from "@/components/layout/RouteShells";
import GamificationProvider from "@/components/gamification/GamificationProvider";
import SitePreferencesProvider from "@/components/settings/SitePreferencesProvider";
import { GARIB_PUBLIC_OPEN } from "@/lib/garib-types";
import "./globals.css";

export const metadata: Metadata = {
  applicationName: "İlim Kapısı",
  title: {
    default: "İlim Kapısı | Çalışma Portalı",
    template: "%s | İlim Kapısı",
  },
  description:
    "Üniversite derslerini düzenli takip etmek, kaynakları tek bir yerde toplamak ve Arapça pratiğini geliştirmek için ortak çalışma alanı.",
  appleWebApp: {
    capable: true,
    title: "İlim Kapısı",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#0F2A4A",
};

const preferenceScript = `
(() => {
  try {
    const language = localStorage.getItem("ilim-kapisi-language") === "ar" ? "ar" : "tr";
    const theme = localStorage.getItem("ilim-kapisi-theme") === "dark" ? "dark" : "light";
    const root = document.documentElement;
    root.lang = language;
    root.dataset.siteLanguage = language;
    root.classList.toggle("theme-dark", theme === "dark");
    root.style.colorScheme = theme;
  } catch (_) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr" suppressHydrationWarning>
      <body className="flex min-h-screen flex-col" suppressHydrationWarning>
        <script dangerouslySetInnerHTML={{ __html: preferenceScript }} />
        <SitePreferencesProvider>
          <PageTransitionProvider>
            <GamificationProvider>
              <RouteHeaderShell>
                <Suspense fallback={<HeaderFallback />}>
                  <Header />
                </Suspense>
              </RouteHeaderShell>
              <RouteMainShell>{children}</RouteMainShell>
              <Suspense
                fallback={
                  <BottomGameNav
                    rearapcaDueCount={0}
                    garibLocked={!GARIB_PUBLIC_OPEN}
                  />
                }
              >
                <AppBottomNav />
              </Suspense>
            </GamificationProvider>
          </PageTransitionProvider>
        </SitePreferencesProvider>
      </body>
    </html>
  );
}
