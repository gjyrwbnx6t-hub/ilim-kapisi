"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";

const TRANSITION_PREF_KEY = "ilim-kapisi-page-transition";
const MIN_CLOSE_HOLD_MS = 160;
const OPEN_DURATION_MS = 240;
const SAFETY_TIMEOUT_MS = 2200;

type TransitionPhase = "idle" | "closing" | "opening";

interface PageTransitionContextValue {
  transitionsEnabled: boolean;
  toggleTransitions: () => void;
}

const PageTransitionContext = createContext<PageTransitionContextValue | null>(
  null,
);

function readTransitionPref(): boolean {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(TRANSITION_PREF_KEY) !== "off";
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export default function PageTransitionProvider({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [transitionsEnabled, setTransitionsEnabled] = useState(true);
  const [phase, setPhase] = useState<TransitionPhase>("idle");

  const phaseRef = useRef<TransitionPhase>("idle");
  const currentPathnameRef = useRef(pathname);
  const minHoldDoneRef = useRef(false);
  const routeChangedRef = useRef(false);
  const minHoldTimerRef = useRef<number | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const safetyTimerRef = useRef<number | null>(null);

  const clearAllTimers = useCallback(() => {
    if (minHoldTimerRef.current !== null) {
      window.clearTimeout(minHoldTimerRef.current);
      minHoldTimerRef.current = null;
    }
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (safetyTimerRef.current !== null) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  }, []);

  const beginOpening = useCallback(() => {
    if (phaseRef.current !== "closing") return;
    if (safetyTimerRef.current !== null) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
    phaseRef.current = "opening";
    setPhase("opening");

    openTimerRef.current = window.setTimeout(() => {
      phaseRef.current = "idle";
      setPhase("idle");
      openTimerRef.current = null;
    }, OPEN_DURATION_MS);
  }, []);

  const startClosing = useCallback(() => {
    clearAllTimers();
    minHoldDoneRef.current = false;
    routeChangedRef.current = false;
    phaseRef.current = "closing";
    setPhase("closing");

    minHoldTimerRef.current = window.setTimeout(() => {
      minHoldDoneRef.current = true;
      minHoldTimerRef.current = null;
      if (routeChangedRef.current) {
        beginOpening();
      }
    }, MIN_CLOSE_HOLD_MS);

    safetyTimerRef.current = window.setTimeout(() => {
      safetyTimerRef.current = null;
      beginOpening();
    }, SAFETY_TIMEOUT_MS);
  }, [beginOpening, clearAllTimers]);

  useEffect(() => {
    setTransitionsEnabled(readTransitionPref());
  }, []);

  // Rota değiştiğinde perdeyi pürüzsüzce aç
  useEffect(() => {
    const previous = currentPathnameRef.current;
    currentPathnameRef.current = pathname;

    if (previous !== pathname && phaseRef.current === "closing") {
      routeChangedRef.current = true;
      if (minHoldDoneRef.current) {
        beginOpening();
      }
    }
  }, [pathname, beginOpening]);

  // Dahili link tıklamalarını yakala (tek tek her Link'i değiştirmeye gerek yok)
  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      if (!readTransitionPref() || prefersReducedMotion()) return;

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      const rawHref = anchor.getAttribute("href");
      if (
        !rawHref ||
        rawHref.startsWith("#") ||
        rawHref.startsWith("mailto:") ||
        rawHref.startsWith("tel:")
      ) {
        return;
      }

      let nextUrl: URL;
      try {
        nextUrl = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }

      if (nextUrl.origin !== window.location.origin) return;
      if (nextUrl.pathname === currentPathnameRef.current) return;

      startClosing();
    };

    document.addEventListener("click", handleClick, true);
    return () => {
      document.removeEventListener("click", handleClick, true);
    };
  }, [startClosing]);

  useEffect(() => {
    return () => {
      clearAllTimers();
    };
  }, [clearAllTimers]);

  const toggleTransitions = useCallback(() => {
    setTransitionsEnabled((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        window.localStorage.setItem(TRANSITION_PREF_KEY, next ? "on" : "off");
      }
      return next;
    });
  }, []);

  const value = useMemo<PageTransitionContextValue>(
    () => ({
      transitionsEnabled,
      toggleTransitions,
    }),
    [transitionsEnabled, toggleTransitions],
  );

  const isVisible = phase !== "idle";
  const isClosed = phase === "closing";

  return (
    <PageTransitionContext.Provider value={value}>
      {children}

      {/* İki yandan kapanıp açılan sisli/bulutlu oyun perdesi (z-35: alt 5'li barın hemen arkasında) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-[35] overflow-hidden transition-opacity ${
          isVisible ? "opacity-100" : "opacity-0"
        }`}
        style={{
          transitionDuration: isClosed ? "120ms" : `${OPEN_DURATION_MS}ms`,
        }}
      >
        {/* Yumuşak genel sis tülü */}
        <div
          className={`absolute inset-0 bg-[#FAF6EE]/35 backdrop-blur-[4px] transition-opacity ${
            isClosed ? "opacity-100" : "opacity-0"
          }`}
          style={{
            transitionDuration: isClosed ? "130ms" : `${OPEN_DURATION_MS}ms`,
          }}
        />

        {/* Sol Sisli Bulut Perdesi */}
        <div
          className="absolute inset-y-0 left-0 w-[56%] will-change-transform"
          style={{
            transform: isClosed ? "translate3d(0,0,0)" : "translate3d(-110%,0,0)",
            transition: isClosed
              ? "transform 150ms cubic-bezier(0.22, 1, 0.36, 1)"
              : `transform ${OPEN_DURATION_MS}ms cubic-bezier(0.4, 0, 0.2, 1)`,
          }}
        >
          <div className="relative h-full w-full bg-gradient-to-r from-[#0F2A4A] via-[#1D4E89] to-[#3B82C4]/95 shadow-[12px_0_40px_rgba(15,42,74,0.45)]">
            {/* Bulutlu yumuşak krem-sis sağ kenarı */}
            <div className="absolute -right-8 top-[-10%] h-[42%] w-24 rounded-full bg-[#FAF6EE]/85 blur-xl" />
            <div className="absolute -right-10 top-[26%] h-[46%] w-28 rounded-full bg-[#DCEBF8]/90 blur-xl" />
            <div className="absolute -right-8 bottom-[-8%] h-[42%] w-24 rounded-full bg-[#FAF6EE]/85 blur-xl" />
          </div>
        </div>

        {/* Sağ Sisli Bulut Perdesi */}
        <div
          className="absolute inset-y-0 right-0 w-[56%] will-change-transform"
          style={{
            transform: isClosed ? "translate3d(0,0,0)" : "translate3d(110%,0,0)",
            transition: isClosed
              ? "transform 150ms cubic-bezier(0.22, 1, 0.36, 1)"
              : `transform ${OPEN_DURATION_MS}ms cubic-bezier(0.4, 0, 0.2, 1)`,
          }}
        >
          <div className="relative h-full w-full bg-gradient-to-l from-[#0F2A4A] via-[#1D4E89] to-[#3B82C4]/95 shadow-[-12px_0_40px_rgba(15,42,74,0.45)]">
            {/* Bulutlu yumuşak krem-sis sol kenarı */}
            <div className="absolute -left-8 top-[-10%] h-[42%] w-24 rounded-full bg-[#FAF6EE]/85 blur-xl" />
            <div className="absolute -left-10 top-[26%] h-[46%] w-28 rounded-full bg-[#DCEBF8]/90 blur-xl" />
            <div className="absolute -left-8 bottom-[-8%] h-[42%] w-24 rounded-full bg-[#FAF6EE]/85 blur-xl" />
          </div>
        </div>

        {/* Merkezde Beliren İlim Kapısı Logosu */}
        <div className="absolute inset-0 flex items-center justify-center">
          <div
            className="flex flex-col items-center will-change-transform"
            style={{
              opacity: isClosed ? 1 : 0,
              transform: isClosed ? "scale(1)" : "scale(0.82)",
              transition: isClosed
                ? "opacity 140ms ease-out 40ms, transform 170ms cubic-bezier(0.22, 1, 0.36, 1) 20ms"
                : "opacity 150ms ease-in, transform 180ms ease-in",
            }}
          >
            <div className="relative flex h-20 w-20 items-center justify-center rounded-2xl border-2 border-[#F4CC76] bg-[#0F2A4A] p-1 shadow-[0_0_32px_rgba(244,204,118,0.45)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/icons/icon-192.png"
                alt=""
                width={72}
                height={72}
                className="h-full w-full rounded-xl object-cover"
              />
            </div>
          </div>
        </div>
      </div>
    </PageTransitionContext.Provider>
  );
}

export function usePageTransition() {
  const context = useContext(PageTransitionContext);
  if (!context) {
    return {
      transitionsEnabled: true,
      toggleTransitions: () => {},
    };
  }
  return context;
}
