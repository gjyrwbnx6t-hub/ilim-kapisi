import { QURAN_TOTAL_PAGES } from "@/lib/ezber-types";

export interface QuranSurahPageInfo {
  number: number;
  nameTr: string;
  startPage: number;
  endPage: number;
  bgHex: string;
  borderHex: string;
  dotHex: string;
}

/**
 * Sitenin İznik Mavisi & Sıcak Parşömen kimliğine tam uyumlu 6'lı ağırbaşlı palet.
 * Pembe/mor/gökkuşağı tonları olmadan, soğuk ↔ sıcak dönüşümüyle ardışık her iki
 * sureyi ve yarı yarıya bölünen sayfaları net biçimde ayırır.
 */
const SURAH_PALETTE: ReadonlyArray<{
  bg: string;
  border: string;
  dot: string;
}> = [
  { bg: "#DFECF7", border: "#8EB4D4", dot: "#1D4E89" }, // 0: İznik Mavisi
  { bg: "#F6EDD8", border: "#CFB88F", dot: "#9A6B1A" }, // 1: Sıcak Parşömen
  { bg: "#E0EEE4", border: "#91BA9E", dot: "#2A6B47" }, // 2: Adaçayı Yeşili
  { bg: "#F2E2CE", border: "#C9A57C", dot: "#8A5626" }, // 3: Kum / Toprak
  { bg: "#E2E8F0", border: "#95A8BF", dot: "#364F6B" }, // 4: Çelik Arduvaz
  { bg: "#EBEEE0", border: "#B2BC90", dot: "#5B6B30" }, // 5: Zeytin Kremi
];

/**
 * Standart 604 sayfalık Medine Mushafı (Kral Fahd / Arap usulü) sure başlangıç ve bitiş sayfaları.
 * [sureNo, TürkçeAd, başlangıçSayfası, bitişSayfası]
 */
const RAW_MEDINA_SURAHS: ReadonlyArray<readonly [number, string, number, number]> = [
  [1, "Fâtiha", 1, 1],
  [2, "Bakara", 2, 49],
  [3, "Âl-i İmrân", 50, 76],
  [4, "Nisâ", 77, 106],
  [5, "Mâide", 106, 127],
  [6, "En'âm", 128, 150],
  [7, "A'râf", 151, 176],
  [8, "Enfâl", 177, 186],
  [9, "Tevbe", 187, 207],
  [10, "Yûnus", 208, 221],
  [11, "Hûd", 221, 235],
  [12, "Yûsuf", 235, 248],
  [13, "Ra'd", 249, 255],
  [14, "İbrâhim", 255, 261],
  [15, "Hicr", 262, 267],
  [16, "Nahl", 267, 281],
  [17, "İsrâ", 282, 293],
  [18, "Kehf", 293, 304],
  [19, "Meryem", 305, 312],
  [20, "Tâhâ", 312, 321],
  [21, "Enbiyâ", 322, 331],
  [22, "Hac", 332, 341],
  [23, "Mü'minûn", 342, 349],
  [24, "Nûr", 350, 359],
  [25, "Furkân", 360, 366],
  [26, "Şuarâ", 367, 376],
  [27, "Neml", 377, 385],
  [28, "Kasas", 385, 396],
  [29, "Ankebût", 396, 404],
  [30, "Rûm", 404, 410],
  [31, "Lokmân", 411, 414],
  [32, "Secde", 415, 417],
  [33, "Ahzâb", 418, 427],
  [34, "Sebe'", 428, 434],
  [35, "Fâtır", 434, 440],
  [36, "Yâsîn", 440, 445],
  [37, "Sâffât", 446, 452],
  [38, "Sâd", 453, 458],
  [39, "Zümer", 458, 467],
  [40, "Mü'min (Gâfir)", 467, 476],
  [41, "Fussilet", 477, 482],
  [42, "Şûrâ", 483, 489],
  [43, "Zuhruf", 489, 495],
  [44, "Duhân", 496, 498],
  [45, "Câsiye", 499, 502],
  [46, "Ahkâf", 502, 506],
  [47, "Muhammed", 507, 510],
  [48, "Fetih", 511, 515],
  [49, "Hucurât", 515, 517],
  [50, "Kâf", 518, 520],
  [51, "Zâriyât", 520, 522],
  [52, "Tûr", 523, 525],
  [53, "Necm", 526, 528],
  [54, "Kamer", 528, 531],
  [55, "Rahmân", 531, 534],
  [56, "Vâkıa", 534, 537],
  [57, "Hadîd", 537, 541],
  [58, "Mücâdele", 542, 545],
  [59, "Haşr", 545, 548],
  [60, "Mümtehine", 549, 551],
  [61, "Saf", 551, 552],
  [62, "Cum'a", 553, 554],
  [63, "Münâfikûn", 554, 555],
  [64, "Tegâbün", 556, 557],
  [65, "Talâk", 558, 559],
  [66, "Tahrîm", 560, 561],
  [67, "Mülk", 562, 564],
  [68, "Kalem", 564, 566],
  [69, "Hâkka", 566, 568],
  [70, "Meâric", 568, 570],
  [71, "Nûh", 570, 571],
  [72, "Cin", 572, 573],
  [73, "Müzzemmil", 574, 575],
  [74, "Müddessir", 575, 577],
  [75, "Kıyâme", 577, 578],
  [76, "İnsân", 578, 580],
  [77, "Mürselât", 580, 581],
  [78, "Nebe'", 582, 583],
  [79, "Nâziât", 583, 584],
  [80, "Abese", 585, 585],
  [81, "Tekvîr", 586, 586],
  [82, "İnfitâr", 587, 587],
  [83, "Mutaffifîn", 587, 589],
  [84, "İnşikâk", 589, 590],
  [85, "Burûc", 590, 590],
  [86, "Târık", 591, 591],
  [87, "A'lâ", 591, 592],
  [88, "Gâşiye", 592, 592],
  [89, "Fecr", 593, 594],
  [90, "Beled", 594, 594],
  [91, "Şems", 595, 595],
  [92, "Leyl", 595, 596],
  [93, "Duhâ", 596, 596],
  [94, "İnşirâh", 596, 596],
  [95, "Tîn", 597, 597],
  [96, "Alak", 597, 597],
  [97, "Kadir", 598, 598],
  [98, "Beyyine", 598, 599],
  [99, "Zilzâl", 599, 599],
  [100, "Âdiyât", 599, 600],
  [101, "Kâria", 600, 600],
  [102, "Tekâsür", 600, 600],
  [103, "Asr", 601, 601],
  [104, "Hümeze", 601, 601],
  [105, "Fîl", 601, 601],
  [106, "Kureyş", 602, 602],
  [107, "Mâûn", 602, 602],
  [108, "Kevser", 602, 602],
  [109, "Kâfirûn", 603, 603],
  [110, "Nasr", 603, 603],
  [111, "Tebbet", 603, 603],
  [112, "İhlâs", 604, 604],
  [113, "Felak", 604, 604],
  [114, "Nâs", 604, 604],
];

export const MEDINA_SURAHS: QuranSurahPageInfo[] = RAW_MEDINA_SURAHS.map(
  ([number, nameTr, startPage, endPage]) => {
    const tone = SURAH_PALETTE[(number - 1) % SURAH_PALETTE.length];
    return {
      number,
      nameTr,
      startPage,
      endPage,
      bgHex: tone.bg,
      borderHex: tone.border,
      dotHex: tone.dot,
    };
  },
);

export interface PageSurahVisual {
  surahs: QuranSurahPageInfo[];
  /** Tek sureyse düz renk, 2 sureyse %50-%50 yarı yarıya, 3 sureyse 3 eşit şerit */
  background: string;
  borderColor: string;
  labelTr: string;
}

const PAGE_SURAH_VISUALS: Record<number, PageSurahVisual> = (() => {
  const byPage: Record<number, QuranSurahPageInfo[]> = {};
  for (let p = 1; p <= QURAN_TOTAL_PAGES; p++) {
    byPage[p] = [];
  }

  for (const surah of MEDINA_SURAHS) {
    for (
      let p = Math.max(1, surah.startPage);
      p <= Math.min(QURAN_TOTAL_PAGES, surah.endPage);
      p++
    ) {
      byPage[p].push(surah);
    }
  }

  const visuals: Record<number, PageSurahVisual> = {};
  for (let p = 1; p <= QURAN_TOTAL_PAGES; p++) {
    const list = byPage[p];
    if (list.length <= 1) {
      const only = list[0] ?? MEDINA_SURAHS[0];
      visuals[p] = {
        surahs: list.length ? list : [only],
        background: only.bgHex,
        borderColor: only.borderHex,
        labelTr: only.nameTr,
      };
    } else if (list.length === 2) {
      const [first, second] = list;
      visuals[p] = {
        surahs: list,
        background: `linear-gradient(90deg, ${first.bgHex} 0% 50%, ${second.bgHex} 50% 100%)`,
        borderColor: second.borderHex,
        labelTr: `${first.nameTr} / ${second.nameTr}`,
      };
    } else {
      // 3 kısa sure aynı sayfada (Amme Cüzü: ör. 604 İhlâs · Felak · Nâs)
      const step = 100 / list.length;
      const stops = list
        .map(
          (item, idx) =>
            `${item.bgHex} ${(idx * step).toFixed(2)}% ${((idx + 1) * step).toFixed(2)}%`,
        )
        .join(", ");
      visuals[p] = {
        surahs: list,
        background: `linear-gradient(90deg, ${stops})`,
        borderColor: list[list.length - 1].borderHex,
        labelTr: list.map((s) => s.nameTr).join(" · "),
      };
    }
  }

  return visuals;
})();

export function getPageSurahVisual(pageNum: number): PageSurahVisual {
  return PAGE_SURAH_VISUALS[pageNum] ?? PAGE_SURAH_VISUALS[1];
}
