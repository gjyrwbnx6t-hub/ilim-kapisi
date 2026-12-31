export type QuranStarTier = "none" | "bronze" | "silver" | "gold" | "amethyst";

export interface QuranTallyState {
  /** Toplam ezber / tekrar sayısı */
  count: number;
  /** Kutucuk içindeki aktif çentik sayısı (0..4) */
  tally: number;
  /** Kazanılan toplam 5'lik yıldız sayısı (floor(count / 5)) */
  totalStars: number;
  /** Mevcut rütbe rengi */
  tier: QuranStarTier;
  /** Kutunun üst çizgisinde soldan sağa gösterilecek yıldız sayısı (0..3) */
  starCount: 0 | 1 | 2 | 3;
}

export interface QuranTierMeta {
  id: QuranStarTier;
  labelTr: string;
  rangeLabel: string;
  /** SVG yıldız üst vurgu rengi */
  starLight: string;
  /** SVG yıldız orta gövde rengi */
  starMid: string;
  /** SVG yıldız alt derinlik rengi */
  starDark: string;
  /** SVG yıldız kenar kontur rengi */
  starStroke: string;
  /** Kutucuk gövde + kenarlık sınıfları */
  cellClass: string;
  /** Kutucuk içindeki çentik çizgi rengi */
  tallyStroke: string;
  /** İlerleme çubuğu segment rengi */
  barClass: string;
  /** Özet rozet nokta rengi */
  dotClass: string;
}

export const QURAN_TIER_META: Record<QuranStarTier, QuranTierMeta> = {
  none: {
    id: "none",
    labelTr: "İlk Tur (1–4)",
    rangeLabel: "1–4 tekrar",
    starLight: "#D7C9B2",
    starMid: "#BFA988",
    starDark: "#967F5E",
    starStroke: "#6E5B41",
    cellClass:
      "border-[#C9B387] bg-[#FBF4E6] hover:border-[#1D4E89]/70 hover:bg-[#F6ECDA]",
    tallyStroke: "#163B68",
    barClass: "bg-[#6096C8]",
    dotClass: "bg-[#6096C8]",
  },
  bronze: {
    id: "bronze",
    labelTr: "Bronz",
    rangeLabel: "5–19 tekrar",
    starLight: "#DE8E66",
    starMid: "#A64B24",
    starDark: "#63240B",
    starStroke: "#3B1304",
    cellClass:
      "border-[#B66A43]/85 bg-[#FBF0E8] hover:border-[#8C3E1C] hover:bg-[#F7E3D4]",
    tallyStroke: "#6E2C0E",
    barClass: "bg-[#A64B24]",
    dotClass: "bg-[#A64B24]",
  },
  silver: {
    id: "silver",
    labelTr: "Gümüş",
    rangeLabel: "20–34 tekrar",
    starLight: "#F8FAFC",
    starMid: "#B8C4D4",
    starDark: "#64748B",
    starStroke: "#334155",
    cellClass:
      "border-[#94A3B8]/85 bg-[#F4F7FB] hover:border-[#475569] hover:bg-[#E9EFF7]",
    tallyStroke: "#334155",
    barClass: "bg-[#94A3B8]",
    dotClass: "bg-[#94A3B8]",
  },
  gold: {
    id: "gold",
    labelTr: "Altın",
    rangeLabel: "35–49 tekrar",
    starLight: "#FFFCA8",
    starMid: "#FFD41A",
    starDark: "#E09B00",
    starStroke: "#8C5A00",
    cellClass:
      "border-[#F0B800] bg-[#FFFCE6] hover:border-[#C78F00] hover:bg-[#FFF5BF]",
    tallyStroke: "#8A5B00",
    barClass: "bg-[#F5BE00]",
    dotClass: "bg-[#F5BE00]",
  },
  amethyst: {
    id: "amethyst",
    labelTr: "Gri-Mor",
    rangeLabel: "50+ tekrar",
    starLight: "#D8DEE9",
    starMid: "#967BB6",
    starDark: "#5B3A82",
    starStroke: "#35214D",
    cellClass:
      "border-[#8E76AD]/85 bg-[#F5F1FA] hover:border-[#5B3A82] hover:bg-[#ECE4F5]",
    tallyStroke: "#482D68",
    barClass: "bg-[#8063A3]",
    dotClass: "bg-[#8063A3]",
  },
};

export const EMPTY_CELL_CLASS =
  "border-[#DDD1BC] bg-[#F7F0E4] hover:border-[#1D4E89]/60 hover:bg-[#EFE5D4]";

const TIER_ORDER: readonly Exclude<QuranStarTier, "none">[] = [
  "bronze",
  "silver",
  "gold",
  "amethyst",
];

/**
 * Sayfanın toplam çentik/tekrar sayısından (N) kutu içi çentik (0..4),
 * yıldız kademesi ve üst kenardaki yıldız adedini (0..3) hesaplar.
 *
 * - 1..4: 0 yıldız, 1..4 çentik
 * - 5, 10, 15: 1..3 Bronz yıldız
 * - 20, 25, 30: 1..3 Gümüş yıldız
 * - 35, 40, 45: 1..3 Altın yıldız
 * - 50, 55, 60+: 1..3 Gri-Mor yıldız (60+ zirvede 3 Gri-Mor sabit, çentik ve sayaç artmaya devam eder)
 */
export function getQuranTallyState(rawCount: number): QuranTallyState {
  const count = Math.max(0, Math.floor(Number.isFinite(rawCount) ? rawCount : 0));
  const totalStars = Math.floor(count / 5);
  const tally = count % 5;

  if (totalStars === 0) {
    return {
      count,
      tally,
      totalStars: 0,
      tier: "none",
      starCount: 0,
    };
  }

  // 12+ yıldız (60+ tekrar) -> zirve rütbe: 3 Gri-Mor yıldız sabit kalır
  if (totalStars >= 12) {
    return {
      count,
      tally,
      totalStars,
      tier: "amethyst",
      starCount: 3,
    };
  }

  const tierIndex = Math.floor((totalStars - 1) / 3);
  const starCount = (((totalStars - 1) % 3) + 1) as 1 | 2 | 3;

  return {
    count,
    tally,
    totalStars,
    tier: TIER_ORDER[tierIndex] ?? "amethyst",
    starCount,
  };
}

/**
 * Ekran okuyucu ve fare ipucu (tooltip) için okunabilir özet metin üretir.
 */
export function formatQuranTallySummary(
  pageNum: number,
  state: QuranTallyState,
): string {
  if (state.count === 0) {
    return `${pageNum}. Sayfa — Boş (0 tekrar)`;
  }

  const parts: string[] = [];
  if (state.starCount > 0) {
    parts.push(`${state.starCount} ${QURAN_TIER_META[state.tier].labelTr} ★`);
  }
  if (state.tally > 0) {
    parts.push(`${state.tally} çentik`);
  }

  return `${pageNum}. Sayfa · ${state.count} tekrar (${parts.join(" + ")})`;
}
