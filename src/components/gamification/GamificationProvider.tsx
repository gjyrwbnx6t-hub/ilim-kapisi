"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Award, Flame, Snowflake, Sparkles, Trophy, X } from "lucide-react";
import { useSitePreferences } from "@/components/settings/SitePreferencesProvider";
import {
  GAMIFICATION_EVENT_NAME,
  GAMIFICATION_TOAST_PREF_KEY,
  type GamificationRewardDelta,
} from "@/lib/gamification-types";

interface LiveGamificationState {
  totalXp: number;
  level: number;
  streak: number;
}

interface ToastItem {
  id: number;
  delta: GamificationRewardDelta;
}

interface GamificationContextValue {
  liveState: LiveGamificationState | null;
  toastsEnabled: boolean;
  toggleToasts: () => void;
}

const GamificationContext = createContext<GamificationContextValue | null>(null);

function readToastPref(): boolean {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(GAMIFICATION_TOAST_PREF_KEY) !== "off";
}

export default function GamificationProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { language, direction } = useSitePreferences();
  const [liveState, setLiveState] = useState<LiveGamificationState | null>(null);
  const [toastsEnabled, setToastsEnabled] = useState(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    setToastsEnabled(readToastPref());
  }, []);

  const toggleToasts = useCallback(() => {
    setToastsEnabled((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        window.localStorage.setItem(
          GAMIFICATION_TOAST_PREF_KEY,
          next ? "on" : "off",
        );
      }
      return next;
    });
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((items) => items.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    const handleReward = (event: Event) => {
      const detail = (event as CustomEvent<GamificationRewardDelta>).detail;
      if (!detail) return;

      setLiveState({
        totalXp: detail.totalXp,
        level: detail.level,
        streak: detail.streak,
      });

      if (!readToastPref()) return;

      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((items) => [...items.slice(-2), { id, delta: detail }]);

      const hasMajorMilestone =
        detail.leveledUp ||
        detail.newlyUnlockedBadges.length > 0 ||
        detail.freezeUsed ||
        detail.dailyGoalAwarded;

      window.setTimeout(
        () => {
          setToasts((items) => items.filter((item) => item.id !== id));
        },
        hasMajorMilestone ? 4800 : 3200,
      );
    };

    window.addEventListener(GAMIFICATION_EVENT_NAME, handleReward);
    return () => {
      window.removeEventListener(GAMIFICATION_EVENT_NAME, handleReward);
    };
  }, []);

  const value = useMemo<GamificationContextValue>(
    () => ({
      liveState,
      toastsEnabled,
      toggleToasts,
    }),
    [liveState, toastsEnabled, toggleToasts],
  );

  const isAr = language === "ar";

  return (
    <GamificationContext.Provider value={value}>
      {children}

      {toasts.length > 0 && (
        <div
          dir={direction}
          aria-live="polite"
          className={`pointer-events-none fixed bottom-24 z-50 flex max-w-xs flex-col gap-2 ${
            direction === "rtl" ? "left-4" : "right-4"
          }`}
        >
          {toasts.map(({ id, delta }) => (
            <div
              key={id}
              className="pointer-events-auto rounded-2xl border border-primary/25 bg-white p-3.5 shadow-lg"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1.5">
                  {delta.xpAwarded > 0 && (
                    <p className="inline-flex items-center gap-1.5 text-sm font-bold text-primary">
                      <Sparkles className="h-4 w-4 text-amber-500" aria-hidden="true" />
                      <span>+{delta.xpAwarded} XP</span>
                      <span className="text-xs font-medium text-surface-muted">
                        · {isAr ? `المستوى ${delta.level}` : `Seviye ${delta.level}`}
                      </span>
                    </p>
                  )}

                  {delta.dailyGoalAwarded && (
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                      <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                      {isAr
                        ? "اكتمل الهدف اليومي!"
                        : "Günlük hedef tamamlandı!"}
                    </p>
                  )}

                  {delta.leveledUp && (
                    <p className="flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800">
                      <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                      {isAr
                        ? `ارتقيت إلى المستوى ${delta.level}!`
                        : `Seviye ${delta.level} oldun!`}
                    </p>
                  )}

                  {delta.freezeUsed && (
                    <p className="flex items-center gap-1.5 rounded-lg bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700">
                      <Snowflake className="h-3.5 w-3.5" aria-hidden="true" />
                      {isAr
                        ? "تم حفظ سلسلتك بالحماية الأسبوعية"
                        : "Haftalık koruma hakkıyla serin korundu"}
                    </p>
                  )}

                  {delta.newlyUnlockedBadges.map((badge) => (
                    <p
                      key={badge.id}
                      className="flex items-center gap-1.5 rounded-lg bg-primary-light px-2.5 py-1 text-xs font-bold text-primary"
                    >
                      <Award className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {isAr ? "وسام جديد: " : "Yeni rozet: "}
                        {isAr ? badge.titleAr : badge.titleTr}
                      </span>
                    </p>
                  ))}

                  {delta.streak > 0 && !delta.freezeUsed && delta.xpAwarded > 0 && (
                    <p className="flex items-center gap-1 text-[11px] text-surface-muted">
                      <Flame className="h-3 w-3 text-amber-500" aria-hidden="true" />
                      {isAr
                        ? `السلسلة الحالية: ${delta.streak} يوم`
                        : `Güncel seri: ${delta.streak} gün`}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => dismissToast(id)}
                  aria-label={isAr ? "إغلاق" : "Kapat"}
                  className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </GamificationContext.Provider>
  );
}

export function useGamification() {
  const context = useContext(GamificationContext);
  if (!context) {
    return {
      liveState: null,
      toastsEnabled: true,
      toggleToasts: () => {},
    };
  }
  return context;
}
