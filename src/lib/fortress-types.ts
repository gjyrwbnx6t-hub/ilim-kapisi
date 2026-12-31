export type FortressWallId = "farz" | "vacip" | "sunnet" | "edep";

export type FortressFrequency = "daily" | "weekly" | "monthly";

export interface FortressTower {
  id: string;
  wall: FortressWallId;
  title: string;
  frequency: FortressFrequency;
  targetCount: number;
  note?: string;
  createdAt: string;
}

export interface FortressStore {
  version: 1;
  towers: FortressTower[];
  /** completions[towerId][periodKey] = count completed in that period */
  completions: Record<string, Record<string, number>>;
  updatedAt: string;
}

export interface FortressWallConfig {
  id: FortressWallId;
  order: 1 | 2 | 3 | 4;
  nameTr: string;
  nameAr: string;
  shortTr: string;
  shortAr: string;
  gateNameTr: string;
  gateNameAr: string;
  descTr: string;
  descAr: string;
  accentHex: string;
  glowHex: string;
  friezeHex: string;
  towerImage: string;
  baseRadius: number;
  /** 3D vertical extrusion height (px in world space) */
  wallHeight: number;
  /** 3D gatehouse rendered width/height (px in world space) */
  gateSize: number;
  /** Organic wave harmonics for historic medieval rampart silhouette */
  harmonics: ReadonlyArray<{ freq: number; amp: number; phase: number }>;
  focusScale: number;
}

export const FORTRESS_STORAGE_KEY = "ilim-kapisi-iman-kalesi-v1";
export const FORTRESS_WORLD_SIZE = 1520;
export const FORTRESS_CENTER = 760;

export const FORTRESS_TERRAIN_IMAGE = "/fortress/fortress-terrain.webp";
export const IMAN_CITADEL_IMAGE = "/fortress/iman-kalesi.webp";
export const FORTRESS_GATE_IMAGE = "/fortress/kale-kapisi.webp";
export const ENEMY_TENT_IMAGE = "/fortress/ordugah-cadir.webp";
export const ENEMY_PAVILION_IMAGE = "/fortress/ordugah-otag.webp";
export const ENEMY_CAMPFIRE_IMAGE = "/fortress/kamp-atesi.webp";

export const FORTRESS_WALLS: readonly FortressWallConfig[] = [
  {
    id: "farz",
    order: 1,
    nameTr: "Farzlar Suru",
    nameAr: "سور الفرائض",
    shortTr: "Farzlar",
    shortAr: "الفرائض",
    gateNameTr: "Farz Kapısı",
    gateNameAr: "باب الفرائض",
    descTr: "İmanı doğrudan kuşatan en iç, en kalın kale suru.",
    descAr: "السور الداخلي الأساسي المحيط بالقلب والإيمان.",
    accentHex: "#1D4E89",
    glowHex: "#F4CC76",
    friezeHex: "#1D4E89",
    towerImage: "/fortress/kule-farz.webp",
    baseRadius: 190,
    wallHeight: 22,
    gateSize: 80,
    harmonics: [
      { freq: 2, amp: 5, phase: 0.35 },
      { freq: 3, amp: 3.5, phase: 1.2 },
    ],
    focusScale: 1.95,
  },
  {
    id: "vacip",
    order: 2,
    nameTr: "Vacipler Suru",
    nameAr: "سور الواجبات",
    shortTr: "Vacipler",
    shortAr: "الواجبات",
    gateNameTr: "Vacip Kapısı",
    gateNameAr: "باب الواجبات",
    descTr: "Farzları tahkim eden ikinci taş savunma hattı.",
    descAr: "خط الدفاع الثاني الذي يثبّت الفرائض.",
    accentHex: "#274E78",
    glowHex: "#E8BA56",
    friezeHex: "#25476B",
    towerImage: "/fortress/kule-vacip.webp",
    baseRadius: 300,
    wallHeight: 20,
    gateSize: 84,
    harmonics: [
      { freq: 2, amp: 7, phase: 1.9 },
      { freq: 3, amp: 5, phase: 0.25 },
      { freq: 5, amp: 2.5, phase: 0.9 },
    ],
    focusScale: 1.4,
  },
  {
    id: "sunnet",
    order: 3,
    nameTr: "Sünnetler Suru",
    nameAr: "سور السنن",
    shortTr: "Sünnetler",
    shortAr: "السنن",
    gateNameTr: "Sünnet Kapısı",
    gateNameAr: "باب السنن",
    descTr: "Nebevi nur ile kaleyi güzelleştiren üçüncü sur.",
    descAr: "السور الثالث الذي يزيّن القلعة بالهدي النبوي.",
    accentHex: "#1F6B5C",
    glowHex: "#5AD0B5",
    friezeHex: "#1F6B5C",
    towerImage: "/fortress/kule-sunnet.webp",
    baseRadius: 412,
    wallHeight: 19,
    gateSize: 88,
    harmonics: [
      { freq: 2, amp: 8, phase: 0.8 },
      { freq: 3, amp: 6, phase: 2.6 },
      { freq: 5, amp: 3, phase: 1.7 },
    ],
    focusScale: 1.08,
  },
  {
    id: "edep",
    order: 4,
    nameTr: "Edepler Suru",
    nameAr: "سور الآداب",
    shortTr: "Edepler",
    shortAr: "الآداب",
    gateNameTr: "Edep Kapısı",
    gateNameAr: "باب الآداب",
    descTr: "Şeytani ordugâha karşı en dışta nöbet tutan edep suru.",
    descAr: "السور الخارجي للآداب أمام معسكر العدو.",
    accentHex: "#9C5B2A",
    glowHex: "#EDA960",
    friezeHex: "#8F5329",
    towerImage: "/fortress/kule-edep.webp",
    baseRadius: 526,
    wallHeight: 21,
    gateSize: 96,
    harmonics: [
      { freq: 2, amp: 9, phase: 2.5 },
      { freq: 3, amp: 6.5, phase: 1.1 },
      { freq: 4, amp: 3.5, phase: 0.5 },
    ],
    focusScale: 0.88,
  },
] as const;

export const FORTRESS_WALL_MAP: Record<FortressWallId, FortressWallConfig> = {
  farz: FORTRESS_WALLS[0],
  vacip: FORTRESS_WALLS[1],
  sunnet: FORTRESS_WALLS[2],
  edep: FORTRESS_WALLS[3],
};

export const FREQUENCY_META: Record<
  FortressFrequency,
  {
    labelTr: string;
    labelAr: string;
    shortTr: string;
    shortAr: string;
    maxTarget: number;
  }
> = {
  daily: {
    labelTr: "Günlük",
    labelAr: "يومي",
    shortTr: "Gün",
    shortAr: "يومي",
    maxTarget: 10,
  },
  weekly: {
    labelTr: "Haftalık",
    labelAr: "أسبوعي",
    shortTr: "Hafta",
    shortAr: "أسبوعي",
    maxTarget: 7,
  },
  monthly: {
    labelTr: "Aylık",
    labelAr: "شهري",
    shortTr: "Ay",
    shortAr: "شهري",
    maxTarget: 31,
  },
};

export interface EnemyCampProp {
  id: string;
  kind: "pavilion" | "tent" | "campfire";
  x: number;
  y: number;
  size: number;
  flip?: boolean;
  fireDelaySec?: number;
}

/**
 * Hand-composed besieging dark encampment ("Şeytani Ordugâh") surrounding the
 * dark scorched perimeter outside the 4th wall (r = 605..705), keeping the
 * cobblestone southern road cleanly flanked by war tents & campfires.
 */
export const ENEMY_CAMP_PROPS: readonly EnemyCampProp[] = [
  // 4 Warlord Command Pavilions (NW, NE, SW, SE flanks)
  { id: "pav-nw", kind: "pavilion", x: 256, y: 274, size: 112 },
  { id: "pav-ne", kind: "pavilion", x: 1264, y: 266, size: 114, flip: true },
  { id: "pav-sw", kind: "pavilion", x: 272, y: 1246, size: 110 },
  { id: "pav-se", kind: "pavilion", x: 1248, y: 1254, size: 112, flip: true },

  // 8 Besieging War Tents around N, W, E, S approaches
  { id: "tent-n1", kind: "tent", x: 560, y: 128, size: 88 },
  { id: "tent-n2", kind: "tent", x: 966, y: 132, size: 90, flip: true },
  { id: "tent-w1", kind: "tent", x: 128, y: 568, size: 86 },
  { id: "tent-w2", kind: "tent", x: 136, y: 952, size: 88, flip: true },
  { id: "tent-e1", kind: "tent", x: 1390, y: 574, size: 88, flip: true },
  { id: "tent-e2", kind: "tent", x: 1384, y: 958, size: 86 },
  { id: "tent-s1", kind: "tent", x: 556, y: 1396, size: 86 },
  { id: "tent-s2", kind: "tent", x: 968, y: 1394, size: 88, flip: true },

  // 8 Flickering Siege Campfires nestled beside the dark tents
  { id: "fire-nw", kind: "campfire", x: 356, y: 314, size: 54, fireDelaySec: 0 },
  { id: "fire-n", kind: "campfire", x: 758, y: 136, size: 56, fireDelaySec: 0.45 },
  { id: "fire-ne", kind: "campfire", x: 1160, y: 312, size: 54, fireDelaySec: 0.9 },
  { id: "fire-w", kind: "campfire", x: 146, y: 762, size: 56, fireDelaySec: 1.3 },
  { id: "fire-e", kind: "campfire", x: 1374, y: 768, size: 54, fireDelaySec: 0.25 },
  { id: "fire-sw", kind: "campfire", x: 382, y: 1272, size: 54, fireDelaySec: 0.7 },
  { id: "fire-s1", kind: "campfire", x: 646, y: 1408, size: 50, fireDelaySec: 1.1 },
  { id: "fire-se", kind: "campfire", x: 1138, y: 1274, size: 54, fireDelaySec: 1.55 },
];

export interface EnemyBarricadeArc {
  id: string;
  stakes: Array<{ x: number; y: number; h: number }>;
}

/** Generates short arcs of sharpened dark siege stakes along the outer frontline facing the 4th wall. */
export function buildEnemyBarricades(): EnemyBarricadeArc[] {
  const clusters = [
    { id: "bar-nw", centerAngle: -Math.PI * 0.76, radius: 598, count: 6, span: 0.14 },
    { id: "bar-ne", centerAngle: -Math.PI * 0.24, radius: 598, count: 6, span: 0.14 },
    { id: "bar-w", centerAngle: Math.PI, radius: 604, count: 5, span: 0.11 },
    { id: "bar-e", centerAngle: 0, radius: 604, count: 5, span: 0.11 },
    { id: "bar-sw", centerAngle: Math.PI * 0.72, radius: 600, count: 6, span: 0.13 },
    { id: "bar-se", centerAngle: Math.PI * 0.28, radius: 600, count: 6, span: 0.13 },
  ];

  return clusters.map((c) => {
    const stakes: Array<{ x: number; y: number; h: number }> = [];
    for (let i = 0; i < c.count; i++) {
      const t = c.count === 1 ? 0 : i / (c.count - 1) - 0.5;
      const theta = c.centerAngle + t * c.span;
      const jitter = ((i % 2 === 0 ? 1 : -1) * 3);
      const r = c.radius + jitter;
      stakes.push({
        x: FORTRESS_CENTER + r * Math.cos(theta),
        y: FORTRESS_CENTER + r * Math.sin(theta),
        h: 15 + (i % 3) * 2.5,
      });
    }
    return { id: c.id, stakes };
  });
}

const VALID_WALLS = new Set<FortressWallId>(["farz", "vacip", "sunnet", "edep"]);
const VALID_FREQS = new Set<FortressFrequency>(["daily", "weekly", "monthly"]);

/** Evaluates a point (x, y) on an organic closed wall contour at polar angle theta (radians). */
export function getWallPoint(
  wallId: FortressWallId,
  theta: number,
): { x: number; y: number } {
  const wall = FORTRESS_WALL_MAP[wallId];
  let r = wall.baseRadius;
  for (const h of wall.harmonics) {
    r += h.amp * Math.sin(h.freq * theta + h.phase);
  }
  return {
    x: FORTRESS_CENTER + r * Math.cos(theta),
    y: FORTRESS_CENTER + r * Math.sin(theta),
  };
}

/** Angular half-opening around 6 o'clock (PI/2) so each wall connects cleanly to its 3D Gatehouse. */
export function getWallGateHalfAngle(wallId: FortressWallId): number {
  const wall = FORTRESS_WALL_MAP[wallId];
  const halfGapPx = wall.gateSize * 0.34;
  return Math.asin(Math.min(0.32, halfGapPx / wall.baseRadius));
}

export interface Wall3DMasonryQuad {
  points: string;
  fill: string;
  friezeLine: string;
  midLine: string;
}

export interface Wall3DMerlon {
  points: string;
  topPoints: string;
  frontFill: string;
}

export interface Wall3DGeometry {
  wall: FortressWallConfig;
  /** Open path (with South gate gap) for parapet top & glowing shield progress */
  parapetPath: string;
  /** Lower ground shadow base path */
  shadowPath: string;
  /** Extruded 3D vertical limestone brick quads with directional lighting */
  masonryQuads: Wall3DMasonryQuad[];
  /** 3D stone battlements (merlons) marching along the parapet */
  merlons: Wall3DMerlon[];
  /** Exact South 6 o'clock anchor for the 3D Gatehouse */
  gatePos: { x: number; y: number };
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): string {
  const c = Math.max(0, Math.min(1, t));
  const r = Math.round(a[0] + (b[0] - a[0]) * c);
  const g = Math.round(a[1] + (b[1] - a[1]) * c);
  const bl = Math.round(a[2] + (b[2] - a[2]) * c);
  return `rgb(${r},${g},${bl})`;
}

/**
 * Generates full 3D extruded stone rampart geometry (sun-shaded limestone brick
 * faces, colored ceramic frieze, crenellated merlons, and ground shadow) with a
 * clean gate opening at 6 o'clock for the 3D Gatehouse.
 */
export function buildWall3DGeometry(wallId: FortressWallId): Wall3DGeometry {
  const wall = FORTRESS_WALL_MAP[wallId];
  const halfGap = getWallGateHalfAngle(wallId);
  const startTheta = Math.PI / 2 + halfGap;
  const endTheta = Math.PI / 2 + Math.PI * 2 - halfGap;
  const arcAngle = endTheta - startTheta;

  // Choose segment count so each 3D brick panel is ~17px wide (crisp stone rhythm)
  const approxArcLen = wall.baseRadius * arcAngle;
  const segCount = Math.max(48, Math.round(approxArcLen / 17));
  const H = wall.wallHeight;

  const pts: Array<{ x: number; y: number; theta: number }> = [];
  for (let i = 0; i <= segCount; i++) {
    const theta = startTheta + (i / segCount) * arcAngle;
    const p = getWallPoint(wallId, theta);
    pts.push({ x: p.x, y: p.y, theta });
  }

  const parapetCmds: string[] = [];
  const shadowCmds: string[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const cmd = i === 0 ? "M" : "L";
    parapetCmds.push(`${cmd} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
    shadowCmds.push(
      `${cmd} ${(p.x + 6).toFixed(1)} ${(p.y + H + 5).toFixed(1)}`,
    );
  }

  // Sun from top-left (-0.62, -0.78) for realistic 3D stone shading
  const lightX = -0.62;
  const lightY = -0.78;
  const shadowStone: [number, number, number] = [132, 118, 95];
  const litStone: [number, number, number] = [221, 206, 178];
  const merlonDark: [number, number, number] = [154, 139, 113];
  const merlonLit: [number, number, number] = [234, 222, 198];

  const masonryQuads: Wall3DMasonryQuad[] = [];
  const merlons: Wall3DMerlon[] = [];

  for (let i = 0; i < segCount; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const len = Math.hypot(dx, dy) || 1;
    // Outward normal for clockwise traversal around center
    const nx = dy / len;
    const ny = -dx / len;
    const shadeT = (nx * lightX + ny * lightY + 1) * 0.5;

    const fill = mixRgb(shadowStone, litStone, shadeT);
    const points = `${p0.x.toFixed(1)},${p0.y.toFixed(1)} ${p1.x.toFixed(1)},${p1.y.toFixed(1)} ${p1.x.toFixed(1)},${(p1.y + H).toFixed(1)} ${p0.x.toFixed(1)},${(p0.y + H).toFixed(1)}`;
    const friezeY0 = p0.y + 5.2;
    const friezeY1 = p1.y + 5.2;
    const midY0 = p0.y + H * 0.56;
    const midY1 = p1.y + H * 0.56;

    masonryQuads.push({
      points,
      fill,
      friezeLine: `M ${p0.x.toFixed(1)} ${friezeY0.toFixed(1)} L ${p1.x.toFixed(1)} ${friezeY1.toFixed(1)}`,
      midLine: `M ${p0.x.toFixed(1)} ${midY0.toFixed(1)} L ${p1.x.toFixed(1)} ${midY1.toFixed(1)}`,
    });

    // Place a 3D battlement merlon block on alternating segments (skipping right at gate ends)
    if (i > 0 && i < segCount - 1 && i % 2 === 0) {
      const mInset = 0.14;
      const mx0 = p0.x + dx * mInset;
      const my0 = p0.y + dy * mInset;
      const mx1 = p1.x - dx * mInset;
      const my1 = p1.y - dy * mInset;
      const mH = 5.5;
      const mThick = 4.2;
      const ox = nx * mThick;
      const oy = ny * mThick;

      const frontPts = `${mx0.toFixed(1)},${(my0 - mH).toFixed(1)} ${mx1.toFixed(1)},${(my1 - mH).toFixed(1)} ${mx1.toFixed(1)},${my1.toFixed(1)} ${mx0.toFixed(1)},${my0.toFixed(1)}`;
      const topPts = `${mx0.toFixed(1)},${(my0 - mH).toFixed(1)} ${mx1.toFixed(1)},${(my1 - mH).toFixed(1)} ${(mx1 - ox).toFixed(1)},${(my1 - oy - mH).toFixed(1)} ${(mx0 - ox).toFixed(1)},${(my0 - oy - mH).toFixed(1)}`;

      merlons.push({
        points: frontPts,
        topPoints: topPts,
        frontFill: mixRgb(merlonDark, merlonLit, shadeT),
      });
    }
  }

  return {
    wall,
    parapetPath: parapetCmds.join(" "),
    shadowPath: shadowCmds.join(" "),
    masonryQuads,
    merlons,
    gatePos: getWallPoint(wallId, Math.PI / 2),
  };
}

/**
 * Computes evenly spaced tower coordinates along a wall's open arc-length,
 * automatically respecting the South 6 o'clock Gatehouse clearance so no tower
 * ever collides with a 3D Gatehouse.
 */
export function getTowerPositionsOnWall(
  wallId: FortressWallId,
  count: number,
): Array<{ x: number; y: number; theta: number }> {
  if (count <= 0) return [];

  const wall = FORTRESS_WALL_MAP[wallId];
  // Extra margin beside the gatehouse so towers never crowd the twin gate turrets
  const gateClearanceAngle = Math.asin(
    Math.min(0.45, (wall.gateSize * 0.62) / wall.baseRadius),
  );
  const startTheta = Math.PI / 2 + gateClearanceAngle;
  const endTheta = Math.PI / 2 + Math.PI * 2 - gateClearanceAngle;
  const usableAngle = endTheta - startTheta;

  const N = 320;
  const thetas: number[] = [];
  const cumLen: number[] = [0];

  let prev = getWallPoint(wallId, startTheta);
  thetas.push(startTheta);

  for (let i = 1; i <= N; i++) {
    const theta = startTheta + (i / N) * usableAngle;
    const pt = getWallPoint(wallId, theta);
    const seg = Math.hypot(pt.x - prev.x, pt.y - prev.y);
    cumLen.push(cumLen[i - 1] + seg);
    thetas.push(theta);
    prev = pt;
  }

  const totalLen = cumLen[N];
  const results: Array<{ x: number; y: number; theta: number }> = [];

  for (let idx = 0; idx < count; idx++) {
    const frac = count === 1 ? 0.5 : (idx + 0.5) / count;
    const targetDist = frac * totalLen;

    let lo = 0;
    let hi = N;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cumLen[mid] < targetDist) lo = mid + 1;
      else hi = mid;
    }
    const i1 = Math.max(1, lo);
    const i0 = i1 - 1;
    const span = cumLen[i1] - cumLen[i0] || 1;
    const t = Math.max(0, Math.min(1, (targetDist - cumLen[i0]) / span));
    const theta = thetas[i0] + (thetas[i1] - thetas[i0]) * t;
    const pt = getWallPoint(wallId, theta);
    results.push({ x: pt.x, y: pt.y, theta });
  }

  return results;
}

/** Local YYYY-MM-DD key */
export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Local ISO-8601 week key YYYY-Www (Monday–Sunday) */
export function getLocalWeekKey(date = new Date()): string {
  const tmp = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayNum = (tmp.getDay() + 6) % 7;
  tmp.setDate(tmp.getDate() - dayNum + 3);
  const firstThursday = new Date(tmp.getFullYear(), 0, 4);
  const firstDayNum = (firstThursday.getDay() + 6) % 7;
  firstThursday.setDate(firstThursday.getDate() - firstDayNum + 3);
  const weekNo =
    1 + Math.round((tmp.getTime() - firstThursday.getTime()) / (7 * 86_400_000));
  return `${tmp.getFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

/** Local YYYY-MM key */
export function getLocalMonthKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function getPeriodKey(
  frequency: FortressFrequency,
  date = new Date(),
): string {
  if (frequency === "daily") return getLocalDateKey(date);
  if (frequency === "weekly") return getLocalWeekKey(date);
  return getLocalMonthKey(date);
}

export function computeTowerStreak(
  tower: FortressTower,
  completions: Record<string, Record<string, number>>,
  now = new Date(),
): number {
  const history = completions[tower.id];
  if (!history) return 0;

  const target = Math.max(1, tower.targetCount);
  const stepBack = (base: Date, offset: number): Date => {
    if (tower.frequency === "daily") {
      return new Date(base.getFullYear(), base.getMonth(), base.getDate() - offset);
    }
    if (tower.frequency === "weekly") {
      return new Date(base.getFullYear(), base.getMonth(), base.getDate() - offset * 7);
    }
    return new Date(base.getFullYear(), base.getMonth() - offset, 1);
  };

  const currentDone = (history[getPeriodKey(tower.frequency, now)] ?? 0) >= target;
  let streak = 0;
  let offset = currentDone ? 0 : 1;

  while (offset < 365) {
    const key = getPeriodKey(tower.frequency, stepBack(now, offset));
    if ((history[key] ?? 0) >= target) {
      streak++;
      offset++;
    } else {
      break;
    }
  }
  return streak;
}

export function getTowerCurrentCount(
  tower: FortressTower,
  completions: Record<string, Record<string, number>>,
  now = new Date(),
): number {
  const key = getPeriodKey(tower.frequency, now);
  return Math.max(0, completions[tower.id]?.[key] ?? 0);
}

export function isTowerCompleted(
  tower: FortressTower,
  completions: Record<string, Record<string, number>>,
  now = new Date(),
): boolean {
  return getTowerCurrentCount(tower, completions, now) >= Math.max(1, tower.targetCount);
}

export function clampTowerTarget(
  frequency: FortressFrequency,
  value: number,
): number {
  const max = FREQUENCY_META[frequency].maxTarget;
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(max, Math.round(value)));
}

export function createStarterFortressStore(nowIso = new Date().toISOString()): FortressStore {
  const mk = (
    id: string,
    wall: FortressWallId,
    title: string,
    frequency: FortressFrequency,
    targetCount = 1,
    note?: string,
  ): FortressTower => ({
    id,
    wall,
    title,
    frequency,
    targetCount,
    ...(note ? { note } : {}),
    createdAt: nowIso,
  });

  return {
    version: 1,
    towers: [
      mk("farz-sabah", "farz", "Sabah Namazı", "daily", 1),
      mk("farz-ogle", "farz", "Öğle Namazı", "daily", 1),
      mk("farz-ikindi", "farz", "İkindi Namazı", "daily", 1),
      mk("farz-aksam", "farz", "Akşam Namazı", "daily", 1),
      mk("farz-yatsi", "farz", "Yatsı Namazı", "daily", 1),

      mk("vacip-vitir", "vacip", "Vitir Namazı", "daily", 1),
      mk("vacip-ilim", "vacip", "İlim / Ders Vazifesi", "daily", 1, "Günlük temel ders ve mütalaa"),

      mk("sunnet-duha", "sunnet", "Duha Namazı", "daily", 1),
      mk("sunnet-kuran", "sunnet", "Kur'ân Okuma", "daily", 1),
      mk("sunnet-cuma", "sunnet", "Cuma Sünnetleri", "weekly", 1, "Kehf suresi, salavat, gusül"),
      mk("sunnet-oruc", "sunnet", "Pzt–Prş Orucu", "weekly", 2, "Haftada 2 gün nafile oruç"),

      mk("edep-zikir", "edep", "Sabah–Akşam Zikirleri", "daily", 1),
      mk("edep-muhasebe", "edep", "Abdest & Muhasebe", "daily", 1, "Yatmadan önce abdest ve gün sonu muhasebesi"),
      mk("edep-sila", "edep", "Sıla-i Rahim", "monthly", 1, "Aile ve büyükleri arama / ziyaret"),
    ],
    completions: {},
    updatedAt: nowIso,
  };
}

export function isEmptyFortressStore(store: FortressStore): boolean {
  const hasAnyCompletion = Object.values(store.completions).some((bucket) =>
    Object.values(bucket).some((n) => n > 0),
  );
  if (hasAnyCompletion) return false;
  const starterIds = new Set(createStarterFortressStore().towers.map((t) => t.id));
  if (store.towers.length === starterIds.size && store.towers.every((t) => starterIds.has(t.id))) {
    return true;
  }
  return store.towers.length === 0;
}

export function normalizeFortressStore(raw: unknown): FortressStore {
  const fallbackIso = new Date().toISOString();
  if (!raw || typeof raw !== "object") {
    return createStarterFortressStore(fallbackIso);
  }

  const obj = raw as Record<string, unknown>;
  const rawTowers = Array.isArray(obj.towers) ? obj.towers : null;

  if (!rawTowers) {
    return createStarterFortressStore(fallbackIso);
  }

  const seenIds = new Set<string>();
  const towers: FortressTower[] = [];

  for (const item of rawTowers) {
    if (!item || typeof item !== "object") continue;
    const t = item as Record<string, unknown>;
    const id = typeof t.id === "string" && t.id.trim().length > 0 ? t.id.trim().slice(0, 64) : "";
    const wall = typeof t.wall === "string" && VALID_WALLS.has(t.wall as FortressWallId)
      ? (t.wall as FortressWallId)
      : null;
    const title = typeof t.title === "string" ? t.title.trim().slice(0, 60) : "";
    const frequency = typeof t.frequency === "string" && VALID_FREQS.has(t.frequency as FortressFrequency)
      ? (t.frequency as FortressFrequency)
      : "daily";

    if (!id || !wall || !title || seenIds.has(id)) continue;
    seenIds.add(id);

    const targetCount = clampTowerTarget(
      frequency,
      typeof t.targetCount === "number" ? t.targetCount : 1,
    );
    const note = typeof t.note === "string" && t.note.trim().length > 0
      ? t.note.trim().slice(0, 160)
      : undefined;
    const createdAt = typeof t.createdAt === "string" && t.createdAt.trim().length > 0
      ? t.createdAt
      : fallbackIso;

    towers.push({
      id,
      wall,
      title,
      frequency,
      targetCount,
      ...(note ? { note } : {}),
      createdAt,
    });

    if (towers.length >= 80) break;
  }

  const completions: Record<string, Record<string, number>> = {};
  if (obj.completions && typeof obj.completions === "object") {
    const rawComp = obj.completions as Record<string, unknown>;
    for (const [towerId, bucket] of Object.entries(rawComp)) {
      if (!seenIds.has(towerId) || !bucket || typeof bucket !== "object") continue;
      const entries = Object.entries(bucket as Record<string, unknown>)
        .filter(([k, v]) => /^\d{4}-(\d{2}(-\d{2})?|W\d{2})$/.test(k) && typeof v === "number" && v > 0)
        .sort(([a], [b]) => b.localeCompare(a))
        .slice(0, 180);

      if (entries.length > 0) {
        const cleanBucket: Record<string, number> = {};
        for (const [k, v] of entries) {
          cleanBucket[k] = Math.min(99, Math.round(v as number));
        }
        completions[towerId] = cleanBucket;
      }
    }
  }

  const updatedAt = typeof obj.updatedAt === "string" && obj.updatedAt.trim().length > 0
    ? obj.updatedAt
    : fallbackIso;

  return {
    version: 1,
    towers,
    completions,
    updatedAt,
  };
}
