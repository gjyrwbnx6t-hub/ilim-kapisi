"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookMarked,
  BookOpenCheck,
  Compass,
  Layers3,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { isBookReaderRoute } from "@/components/layout/RouteShells";
import { useSitePreferences } from "@/components/settings/SitePreferencesProvider";

interface BottomGameNavProps {
  rearapcaDueCount?: number;
  garibLocked?: boolean;
}

const TABS = [
  {
    href: "/garibul-kuran-vel-hadis",
    labelTr: "Garip",
    labelAr: "غريب",
    icon: BookMarked,
    isCenter: false,
    hasDueBadge: false,
  },
  {
    href: "/rearapca",
    labelTr: "Rearapça",
    labelAr: "Rearapça",
    icon: Layers3,
    isCenter: false,
    hasDueBadge: true,
  },
  {
    href: "/",
    labelTr: "Ana Sayfa",
    labelAr: "الرئيسية",
    icon: Compass,
    isCenter: true,
    hasDueBadge: false,
  },
  {
    href: "/ezber-takip",
    labelTr: "Ezber Takip",
    labelAr: "متابعة الحفظ",
    icon: BookOpenCheck,
    isCenter: false,
    hasDueBadge: false,
  },
  {
    href: "/rutin",
    labelTr: "Rutin",
    labelAr: "الروتين",
    icon: ShieldCheck,
    isCenter: false,
    hasDueBadge: false,
  },
] as const;

export default function BottomGameNav({
  rearapcaDueCount = 0,
  garibLocked = false,
}: BottomGameNavProps) {
  const pathname = usePathname();
  const { language, direction } = useSitePreferences();
  const isAr = language === "ar";
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  if (isBookReaderRoute(pathname)) {
    return null;
  }

  const effectivePath = pendingHref ?? pathname;

  return (
    <nav
      dir={direction}
      aria-label={isAr ? "التنقل السفلي" : "Alt navigasyon"}
      className={`fixed inset-x-0 bottom-0 z-40 border-t-2 border-[#234A78] bg-[#0F2A4A] shadow-[0_-6px_22px_rgba(15,42,74,0.24)] ${
        isAr ? "font-arabic" : ""
      }`}
    >
      <div className="mx-auto grid max-w-2xl grid-cols-5 items-end gap-1 px-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] pt-1.5 sm:px-3">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isLocked =
            tab.href === "/garibul-kuran-vel-hadis" && garibLocked;
          const active =
            !isLocked &&
            (tab.href === "/"
              ? effectivePath === "/"
              : effectivePath.startsWith(tab.href));
          const label = isAr ? tab.labelAr : tab.labelTr;

          if (isLocked) {
            return (
              <div
                key={tab.href}
                aria-disabled="true"
                title={isAr ? "قريباً — قيد الإعداد" : "Kilitli — Hazırlanıyor"}
                className="relative flex cursor-not-allowed select-none flex-col items-center justify-center rounded-2xl px-1 py-1.5 text-[#8BA6C4]/75 opacity-75"
              >
                <span className="relative flex items-center justify-center">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  <span className="absolute -right-2 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full border border-[#E5A93C]/80 bg-[#0F2A4A] text-[#F4CC76] shadow-sm">
                    <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                  </span>
                </span>
                <span className="mt-1 truncate text-[10px] font-bold tracking-tight sm:text-[11px]">
                  {label}
                </span>
              </div>
            );
          }

          return (
            <Link
              key={tab.href}
              href={tab.href}
              prefetch
              onClick={() => {
                if (tab.href !== pathname) {
                  setPendingHref(tab.href);
                }
              }}
              className={`group relative flex flex-col items-center justify-center rounded-2xl px-1 py-1.5 transition-all duration-150 ${
                active
                  ? tab.isCenter
                    ? "-mt-3.5 rounded-b-xl border-x border-t-2 border-[#6EA4DC]/70 bg-gradient-to-b from-[#2A66A8] via-[#1D4E89] to-[#163B68] py-2 text-[#F4CC76] shadow-[0_-2px_14px_rgba(59,130,196,0.32)]"
                    : "-mt-2 border border-[#5C93CE]/60 bg-gradient-to-b from-[#245C9B] to-[#163B68] py-2 text-[#F4CC76] shadow-sm"
                  : "text-[#BDD1E6] hover:bg-white/5 hover:text-white"
              }`}
            >
              <span className="relative flex items-center justify-center">
                <Icon
                  className={`transition-transform duration-150 group-active:scale-90 ${
                    tab.isCenter && active ? "h-6 w-6" : "h-5 w-5"
                  }`}
                  aria-hidden="true"
                />

                {tab.hasDueBadge && rearapcaDueCount > 0 && (
                  <span className="absolute -right-2.5 -top-2 flex h-4 min-w-[16px] items-center justify-center rounded-full border border-[#FAF6EE] bg-[#D94848] px-1 text-[10px] font-extrabold leading-none text-white shadow-sm">
                    {rearapcaDueCount > 99 ? "99+" : rearapcaDueCount}
                  </span>
                )}
              </span>

              <span
                className={`mt-1 max-w-full truncate text-[9.5px] font-bold tracking-tight sm:text-[11px] ${
                  active ? "text-[#FAF6EE]" : "text-[#BDD1E6]"
                }`}
              >
                {label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
