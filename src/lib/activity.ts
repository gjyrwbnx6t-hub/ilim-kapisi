import type { ActivityInput } from "@/lib/supabase/types";
import {
  dispatchGamificationReward,
  getLocalDateKey,
  type GamificationRewardDelta,
} from "@/lib/gamification-types";

/**
 * İstemci tarafından aktivite olayı gönderir. "Ateşle-unut" mantığıyla
 * çalışır: başarısızlık site akışını bozmaz (giriş yoksa sunucu 204 döner).
 * Sunucu XP / rozet özeti döndürürse global oyunlaştırma olayını yayınlar.
 */
export function logActivity(input: ActivityInput): void {
  try {
    const payload: ActivityInput = {
      ...input,
      localDate: input.localDate ?? getLocalDateKey(),
    };

    void fetch("/api/activity", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true,
    })
      .then(async (response) => {
        if (!response.ok || response.status === 204) return;
        const data = (await response.json()) as {
          gamification?: GamificationRewardDelta | null;
        };
        dispatchGamificationReward(data.gamification);
      })
      .catch(() => {});
  } catch {
    // yok say
  }
}
