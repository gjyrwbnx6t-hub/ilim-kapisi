"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  Check,
  Compass,
  Flame,
  ListChecks,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useSitePreferences } from "@/components/settings/SitePreferencesProvider";
import { useUserRecordSync } from "@/lib/user-record-sync";
import {
  ENEMY_CAMPFIRE_IMAGE,
  ENEMY_CAMP_PROPS,
  ENEMY_PAVILION_IMAGE,
  ENEMY_TENT_IMAGE,
  FORTRESS_CENTER,
  FORTRESS_GATE_IMAGE,
  FORTRESS_STORAGE_KEY,
  FORTRESS_TERRAIN_IMAGE,
  FORTRESS_WALLS,
  FORTRESS_WALL_MAP,
  FORTRESS_WORLD_SIZE,
  FREQUENCY_META,
  IMAN_CITADEL_IMAGE,
  buildEnemyBarricades,
  buildWall3DGeometry,
  clampTowerTarget,
  computeTowerStreak,
  createStarterFortressStore,
  getPeriodKey,
  getTowerCurrentCount,
  getTowerPositionsOnWall,
  isEmptyFortressStore,
  isTowerCompleted,
  normalizeFortressStore,
  type FortressFrequency,
  type FortressStore,
  type FortressTower,
  type FortressWallId,
} from "@/lib/fortress-types";

const DEFAULT_STORE = createStarterFortressStore("2026-01-01T00:00:00.000Z");

function parseFortressStore(raw: string | null): FortressStore {
  if (!raw) return createStarterFortressStore();
  try {
    return normalizeFortressStore(JSON.parse(raw));
  } catch {
    return createStarterFortressStore();
  }
}

interface CameraState {
  tx: number;
  ty: number;
  scale: number;
}

interface TowerFormState {
  id: string | null;
  wall: FortressWallId;
  title: string;
  frequency: FortressFrequency;
  targetCount: number;
  note: string;
}

const TAP_MOVE_LIMIT_PX = 9;
const LONG_PRESS_MS = 420;

const FREQUENCY_QUICK_TARGETS: Record<FortressFrequency, readonly number[]> = {
  daily: [1, 2, 3, 5],
  weekly: [1, 2, 3, 5],
  monthly: [1, 3, 4, 10],
};

function createTowerId(wall: FortressWallId): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${wall}-${Date.now().toString(36)}-${rand}`;
}

export default function ImanFortressClient() {
  const { language, direction, theme } = useSitePreferences();
  const isAr = language === "ar";
  const isDark = theme === "dark";

  const { store, setStore, hasLoaded } = useUserRecordSync<FortressStore>({
    storageKey: FORTRESS_STORAGE_KEY,
    apiPath: "/api/harita/record",
    defaultStore: DEFAULT_STORE,
    parse: parseFortressStore,
    isEmpty: isEmptyFortressStore,
    debounceMs: 700,
  });

  // Live date refresh across midnight
  const [nowDate, setNowDate] = useState<Date>(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => {
      const next = new Date();
      setNowDate((prev) =>
        prev.getDate() !== next.getDate() || prev.getMonth() !== next.getMonth()
          ? next
          : prev,
      );
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Precomputed 3D extruded stone walls & outer enemy stake barricades
  const wall3DGeometries = useMemo(
    () => FORTRESS_WALLS.map((w) => buildWall3DGeometry(w.id)),
    [],
  );
  const enemyBarricades = useMemo(() => buildEnemyBarricades(), []);

  // Group towers per wall with exact organic coordinates clearing the South 3D Gatehouse
  const wallSummaries = useMemo(() => {
    return FORTRESS_WALLS.map((wall) => {
      const towers = store.towers.filter((t) => t.wall === wall.id);
      const positions = getTowerPositionsOnWall(wall.id, towers.length);
      let completedCount = 0;

      const positioned = towers.map((tower, idx) => {
        const count = getTowerCurrentCount(tower, store.completions, nowDate);
        const done = count >= Math.max(1, tower.targetCount);
        if (done) completedCount++;
        const pos = positions[idx] ?? {
          x: FORTRESS_CENTER,
          y: FORTRESS_CENTER - wall.baseRadius,
          theta: -Math.PI / 2,
        };
        return { tower, count, done, x: pos.x, y: pos.y };
      });

      const total = towers.length;
      const percent = total > 0 ? Math.round((completedCount / total) * 100) : 0;
      const isFullyDefended = total > 0 && completedCount === total;

      return {
        wall,
        towers: positioned,
        completedCount,
        total,
        percent,
        isFullyDefended,
      };
    });
  }, [store.towers, store.completions, nowDate]);

  const totalStats = useMemo(() => {
    const total = store.towers.length;
    const completed = store.towers.filter((t) =>
      isTowerCompleted(t, store.completions, nowDate),
    ).length;
    const defendedWalls = wallSummaries.filter((w) => w.isFullyDefended).length;
    const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, defendedWalls, percent };
  }, [store.towers, store.completions, nowDate, wallSummaries]);

  // Camera & Viewport (Pan & Zoom)
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState({ width: 0, height: 0 });
  const [camera, setCamera] = useState<CameraState>({
    tx: 0,
    ty: 0,
    scale: 0.52,
  });
  const cameraRef = useRef<CameraState>(camera);
  cameraRef.current = camera;

  const [isDragging, setIsDragging] = useState(false);
  const [animateCamera, setAnimateCamera] = useState(false);
  const [focusedWall, setFocusedWall] = useState<FortressWallId | "all">("all");
  const hasFittedRef = useRef(false);

  // Brief ignite pulse & floating notification
  const [recentlyLitId, setRecentlyLitId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Modals
  const [inspectTowerId, setInspectTowerId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [formState, setFormState] = useState<TowerFormState | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);

  const inspectedTower = useMemo(
    () => store.towers.find((t) => t.id === inspectTowerId) ?? null,
    [store.towers, inspectTowerId],
  );

  // Fit scale so all 4 walls + outer siege camp frame beautifully on load
  const getFitScale = useCallback((w: number, h: number) => {
    if (w <= 0 || h <= 0) return 0.52;
    const minSide = Math.min(w, h);
    return Math.max(0.24, Math.min(1.05, (minSide / FORTRESS_WORLD_SIZE) * 0.98));
  }, []);

  const clampCamera = useCallback(
    (next: CameraState, vw: number, vh: number): CameraState => {
      const fit = getFitScale(vw, vh);
      const minScale = Math.max(0.22, fit * 0.8);
      const maxScale = Math.max(2.4, fit * 4.5);
      const scale = Math.max(minScale, Math.min(maxScale, next.scale));

      const maxOffset = 680 * scale;
      const baseTx = vw / 2 - FORTRESS_CENTER * scale;
      const baseTy = vh / 2 - FORTRESS_CENTER * scale;
      const tx = Math.max(baseTx - maxOffset, Math.min(baseTx + maxOffset, next.tx));
      const ty = Math.max(baseTy - maxOffset, Math.min(baseTy + maxOffset, next.ty));
      return { tx, ty, scale };
    },
    [getFitScale],
  );

  const centerWorldAtScale = useCallback(
    (scale: number, smooth = true) => {
      const vw = viewportRef.current?.clientWidth ?? viewportSize.width;
      const vh = viewportRef.current?.clientHeight ?? viewportSize.height;
      if (vw <= 0 || vh <= 0) return;

      const next = clampCamera(
        {
          tx: vw / 2 - FORTRESS_CENTER * scale,
          ty: vh / 2 - FORTRESS_CENTER * scale,
          scale,
        },
        vw,
        vh,
      );
      setAnimateCamera(smooth);
      setCamera(next);
    },
    [clampCamera, viewportSize.height, viewportSize.width],
  );

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const handleMeasure = () => {
      const vw = el.clientWidth;
      const vh = el.clientHeight;
      if (vw <= 0 || vh <= 0) return;
      setViewportSize({ width: vw, height: vh });

      if (!hasFittedRef.current) {
        hasFittedRef.current = true;
        const fit = getFitScale(vw, vh);
        setAnimateCamera(false);
        setCamera({
          tx: vw / 2 - FORTRESS_CENTER * fit,
          ty: vh / 2 - FORTRESS_CENTER * fit,
          scale: fit,
        });
      } else {
        setCamera((prev) => clampCamera(prev, vw, vh));
      }
    };

    handleMeasure();
    const ro = new ResizeObserver(handleMeasure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [clampCamera, getFitScale]);

  const zoomAroundPoint = useCallback(
    (factor: number, clientX: number, clientY: number, smooth = false) => {
      const el = viewportRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;

      setAnimateCamera(smooth);
      setCamera((prev) => {
        const fit = getFitScale(rect.width, rect.height);
        const minScale = Math.max(0.22, fit * 0.8);
        const maxScale = Math.max(2.4, fit * 4.5);
        const targetScale = Math.max(
          minScale,
          Math.min(maxScale, prev.scale * factor),
        );
        const wx = (px - prev.tx) / prev.scale;
        const wy = (py - prev.ty) / prev.scale;
        return clampCamera(
          {
            tx: px - wx * targetScale,
            ty: py - wy * targetScale,
            scale: targetScale,
          },
          rect.width,
          rect.height,
        );
      });
    },
    [clampCamera, getFitScale],
  );

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const zoomFactor = e.deltaY < 0 ? 1.12 : 0.89;
      zoomAroundPoint(zoomFactor, e.clientX, e.clientY, false);
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAroundPoint]);

  // Pointer pan + two-finger pinch zoom
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const panStartRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origTx: number;
    origTy: number;
    moved: boolean;
  } | null>(null);
  const pinchStartRef = useRef<{
    dist: number;
    midX: number;
    midY: number;
    origCamera: CameraState;
  } | null>(null);

  const longPressTimerRef = useRef<number | null>(null);
  const towerGestureRef = useRef<{
    towerId: string;
    pointerId: number;
    startX: number;
    startY: number;
    moved: boolean;
    longPressed: boolean;
  } | null>(null);

  const clearLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearLongPressTimer, [clearLongPressTimer]);

  const updateTowerCount = useCallback(
    (tower: FortressTower, nextCount: number) => {
      const periodKey = getPeriodKey(tower.frequency, nowDate);
      const clamped = Math.max(0, Math.min(99, Math.round(nextCount)));
      const wasDone = isTowerCompleted(tower, store.completions, nowDate);
      const target = Math.max(1, tower.targetCount);
      const nowDone = clamped >= target;

      setStore((prev) => {
        const nextComp = { ...prev.completions };
        const bucket = { ...(nextComp[tower.id] ?? {}) };
        if (clamped <= 0) {
          delete bucket[periodKey];
        } else {
          bucket[periodKey] = clamped;
        }
        if (Object.keys(bucket).length === 0) {
          delete nextComp[tower.id];
        } else {
          nextComp[tower.id] = bucket;
        }
        return {
          ...prev,
          completions: nextComp,
          updatedAt: new Date().toISOString(),
        };
      });

      if (nowDone && !wasDone) {
        setRecentlyLitId(tower.id);
        window.setTimeout(() => {
          setRecentlyLitId((cur) => (cur === tower.id ? null : cur));
        }, 480);
        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
          try {
            navigator.vibrate(14);
          } catch {
            // ignore
          }
        }
        showToast(
          isAr
            ? `أُضيء برج "${tower.title}"`
            : `"${tower.title}" kulesi aydınlandı`,
        );
      } else if (clamped > 0 && !nowDone) {
        showToast(`${tower.title}: ${clamped}/${target}`);
      } else if (clamped === 0 && wasDone) {
        showToast(
          isAr
            ? `تم إلغاء تحديد "${tower.title}"`
            : `"${tower.title}" bekleme durumuna alındı`,
        );
      }
    },
    [isAr, nowDate, setStore, showToast, store.completions],
  );

  const handleTowerSingleTap = useCallback(
    (tower: FortressTower) => {
      const current = getTowerCurrentCount(tower, store.completions, nowDate);
      const target = Math.max(1, tower.targetCount);
      const next = current < target ? current + 1 : 0;
      updateTowerCount(tower, next);
    },
    [nowDate, store.completions, updateTowerCount],
  );

  const handleCanvasPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button === 2) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setAnimateCamera(false);

    if (pointersRef.current.size === 1) {
      panStartRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origTx: cameraRef.current.tx,
        origTy: cameraRef.current.ty,
        moved: false,
      };
      pinchStartRef.current = null;
    } else if (pointersRef.current.size === 2) {
      clearLongPressTimer();
      if (towerGestureRef.current) {
        towerGestureRef.current.moved = true;
      }
      panStartRef.current = null;
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      const rect = viewportRef.current?.getBoundingClientRect();
      const midX = (pts[0].x + pts[1].x) / 2 - (rect?.left ?? 0);
      const midY = (pts[0].y + pts[1].y) / 2 - (rect?.top ?? 0);
      pinchStartRef.current = {
        dist,
        midX,
        midY,
        origCamera: { ...cameraRef.current },
      };
      setIsDragging(true);
    }
  };

  const handleCanvasPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const el = viewportRef.current;
    if (!el) return;

    if (
      towerGestureRef.current &&
      towerGestureRef.current.pointerId === e.pointerId &&
      !towerGestureRef.current.moved
    ) {
      const distMoved = Math.hypot(
        e.clientX - towerGestureRef.current.startX,
        e.clientY - towerGestureRef.current.startY,
      );
      if (distMoved > TAP_MOVE_LIMIT_PX) {
        towerGestureRef.current.moved = true;
        clearLongPressTimer();
      }
    }

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const curDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
      const rect = el.getBoundingClientRect();
      const curMidX = (pts[0].x + pts[1].x) / 2 - rect.left;
      const curMidY = (pts[0].y + pts[1].y) / 2 - rect.top;

      const { dist, midX, midY, origCamera } = pinchStartRef.current;
      const factor = curDist / dist;
      const fit = getFitScale(rect.width, rect.height);
      const minScale = Math.max(0.22, fit * 0.8);
      const maxScale = Math.max(2.4, fit * 4.5);
      const nextScale = Math.max(
        minScale,
        Math.min(maxScale, origCamera.scale * factor),
      );

      const wx = (midX - origCamera.tx) / origCamera.scale;
      const wy = (midY - origCamera.ty) / origCamera.scale;
      setCamera(
        clampCamera(
          {
            tx: curMidX - wx * nextScale,
            ty: curMidY - wy * nextScale,
            scale: nextScale,
          },
          rect.width,
          rect.height,
        ),
      );
      return;
    }

    if (
      pointersRef.current.size === 1 &&
      panStartRef.current &&
      panStartRef.current.pointerId === e.pointerId
    ) {
      const dx = e.clientX - panStartRef.current.startX;
      const dy = e.clientY - panStartRef.current.startY;
      if (!panStartRef.current.moved && Math.hypot(dx, dy) > TAP_MOVE_LIMIT_PX) {
        panStartRef.current.moved = true;
        setIsDragging(true);
      }
      if (panStartRef.current.moved) {
        setCamera(
          clampCamera(
            {
              tx: panStartRef.current.origTx + dx,
              ty: panStartRef.current.origTy + dy,
              scale: cameraRef.current.scale,
            },
            el.clientWidth,
            el.clientHeight,
          ),
        );
      }
    }
  };

  const handleCanvasPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);

    if (
      towerGestureRef.current &&
      towerGestureRef.current.pointerId === e.pointerId
    ) {
      const g = towerGestureRef.current;
      clearLongPressTimer();
      towerGestureRef.current = null;

      if (!g.moved && !g.longPressed && e.type === "pointerup") {
        const tower = store.towers.find((t) => t.id === g.towerId);
        if (tower) handleTowerSingleTap(tower);
      }
    }

    if (pointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    if (pointersRef.current.size === 0) {
      panStartRef.current = null;
      setIsDragging(false);
    } else if (pointersRef.current.size === 1) {
      const [remainingId, pt] = Array.from(pointersRef.current.entries())[0];
      panStartRef.current = {
        pointerId: remainingId,
        startX: pt.x,
        startY: pt.y,
        origTx: cameraRef.current.tx,
        origTy: cameraRef.current.ty,
        moved: true,
      };
    }
  };

  const handleTowerPointerDown = (
    e: ReactPointerEvent<HTMLButtonElement>,
    tower: FortressTower,
  ) => {
    if (e.button === 2) return;
    if (pointersRef.current.size >= 1) return;

    clearLongPressTimer();
    towerGestureRef.current = {
      towerId: tower.id,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
      longPressed: false,
    };

    longPressTimerRef.current = window.setTimeout(() => {
      if (
        towerGestureRef.current &&
        towerGestureRef.current.towerId === tower.id &&
        !towerGestureRef.current.moved
      ) {
        towerGestureRef.current.longPressed = true;
        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
          try {
            navigator.vibrate(20);
          } catch {
            // ignore
          }
        }
        setConfirmDeleteId(null);
        setInspectTowerId(tower.id);
      }
    }, LONG_PRESS_MS);
  };

  const handleTowerContextMenu = (
    e: ReactMouseEvent<HTMLButtonElement>,
    tower: FortressTower,
  ) => {
    e.preventDefault();
    clearLongPressTimer();
    towerGestureRef.current = null;
    setConfirmDeleteId(null);
    setInspectTowerId(tower.id);
  };

  const handleFocusWall = (target: FortressWallId | "all") => {
    setFocusedWall(target);
    const vw = viewportRef.current?.clientWidth ?? viewportSize.width;
    const vh = viewportRef.current?.clientHeight ?? viewportSize.height;
    const fit = getFitScale(vw, vh);

    if (target === "all") {
      centerWorldAtScale(fit, true);
      return;
    }

    const wall = FORTRESS_WALL_MAP[target];
    const desiredDiameter = (wall.baseRadius + 86) * 2;
    const ideal = Math.min(vw, vh) / desiredDiameter;
    centerWorldAtScale(Math.max(fit * 0.96, ideal), true);
  };

  const handleZoomButton = (factor: number) => {
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    zoomAroundPoint(
      factor,
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
      true,
    );
  };

  const openAddModal = (defaultWall?: FortressWallId) => {
    setInspectTowerId(null);
    setConfirmDeleteId(null);
    setFormState({
      id: null,
      wall: defaultWall ?? (focusedWall === "all" ? "farz" : focusedWall),
      title: "",
      frequency: "daily",
      targetCount: 1,
      note: "",
    });
  };

  const openEditModal = (tower: FortressTower) => {
    setInspectTowerId(null);
    setConfirmDeleteId(null);
    setFormState({
      id: tower.id,
      wall: tower.wall,
      title: tower.title,
      frequency: tower.frequency,
      targetCount: tower.targetCount,
      note: tower.note ?? "",
    });
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!formState) return;
    const title = formState.title.trim().slice(0, 60);
    if (!title) return;

    const note = formState.note.trim().slice(0, 160);
    const targetCount = clampTowerTarget(formState.frequency, formState.targetCount);
    const nowIso = new Date().toISOString();

    if (formState.id) {
      const editId = formState.id;
      setStore((prev) => ({
        ...prev,
        towers: prev.towers.map((t) =>
          t.id === editId
            ? {
                ...t,
                wall: formState.wall,
                title,
                frequency: formState.frequency,
                targetCount,
                note: note || undefined,
              }
            : t,
        ),
        updatedAt: nowIso,
      }));
      showToast(isAr ? "تم تحديث البرج" : `"${title}" kulesi güncellendi`);
    } else {
      const newTower: FortressTower = {
        id: createTowerId(formState.wall),
        wall: formState.wall,
        title,
        frequency: formState.frequency,
        targetCount,
        ...(note ? { note } : {}),
        createdAt: nowIso,
      };
      setStore((prev) => ({
        ...prev,
        towers: [...prev.towers, newTower],
        updatedAt: nowIso,
      }));
      showToast(
        isAr
          ? `أُضيف برج "${title}" إلى ${FORTRESS_WALL_MAP[formState.wall].shortAr}`
          : `"${title}" kulesi ${FORTRESS_WALL_MAP[formState.wall].shortTr} suruna dikildi`,
      );
    }

    setFormState(null);
  };

  const handleDeleteTower = (tower: FortressTower) => {
    setStore((prev) => {
      const nextComp = { ...prev.completions };
      delete nextComp[tower.id];
      return {
        ...prev,
        towers: prev.towers.filter((t) => t.id !== tower.id),
        completions: nextComp,
        updatedAt: new Date().toISOString(),
      };
    });
    setInspectTowerId(null);
    setConfirmDeleteId(null);
    showToast(isAr ? "تم حذف البرج" : `"${tower.title}" kulesi kaldırıldı`);
  };

  const handleRestoreStarterTowers = () => {
    const fresh = createStarterFortressStore();
    setStore((prev) => ({
      ...prev,
      towers: fresh.towers,
      updatedAt: new Date().toISOString(),
    }));
    showToast(
      isAr ? "تمت استعادة الأبراج الأساسية" : "Örnek başlangıç kuleleri yüklendi",
    );
  };

  // Siege darkness subtly softens as fortress defense strengthens
  const siegeFireIntensity = 0.65 + (1 - totalStats.percent / 100) * 0.35;

  return (
    <div
      dir={direction}
      className={`relative flex flex-1 flex-col ${isAr ? "font-arabic" : ""}`}
    >
      {/* Üst Kontrol ve 4 Sur Hızlı Odak Şeridi */}
      <div className="mx-auto w-full max-w-6xl px-3 pb-2 pt-2.5 sm:px-5 sm:pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSummaryOpen(true)}
              className="lobby-card group inline-flex items-center gap-2 rounded-2xl border border-[#DFCEAE] bg-[#FFFDF9] px-3 py-1.5 text-start shadow-sm transition-all hover:border-[#E5A93C]"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2E6DB0] via-[#1D4E89] to-[#0F2A4A] text-[#F4CC76] shadow-sm">
                <Shield className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h1 className="text-sm font-black leading-tight text-ink sm:text-base">
                  {isAr ? "قلعة الإيمان" : "İman Kalesi"}
                </h1>
                <p className="text-[11px] font-bold text-surface-muted">
                  {isAr
                    ? `التحصين ${totalStats.percent}% · ${totalStats.completed}/${totalStats.total} برج`
                    : `Savunma %${totalStats.percent} · ${totalStats.completed}/${totalStats.total} kule`}
                </p>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setSummaryOpen(true)}
              className="lobby-card inline-flex items-center gap-1.5 rounded-xl border border-[#DFCEAE] bg-[#FFFDF9] px-3 py-2 text-xs font-extrabold text-ink shadow-sm transition-colors hover:border-primary/40"
            >
              <ListChecks className="h-4 w-4 text-primary" aria-hidden="true" />
              <span className="hidden sm:inline">
                {isAr ? "تقرير الأسوار" : "Sur Raporu"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => openAddModal()}
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#C88E26] bg-gradient-to-b from-[#F7DB9C] via-[#EFC264] to-[#DDA136] px-3.5 py-1.5 text-xs font-black text-[#0F2A4A] shadow-[0_3px_0_#9A6B1A] transition-all hover:brightness-105 active:translate-y-0.5 active:shadow-[0_1px_0_#9A6B1A] sm:py-2"
            >
              <Plus className="h-4 w-4" strokeWidth={2.6} aria-hidden="true" />
              <span>{isAr ? "أضف برجًا" : "Kule Ekle"}</span>
            </button>
          </div>
        </div>

        {/* 4 Sur Hızlı Odak Hapları */}
        <div className="no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => handleFocusWall("all")}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold transition-all ${
              focusedWall === "all"
                ? "border-[#1D4E89] bg-[#1D4E89] text-[#FAF6EE] shadow-sm"
                : "lobby-card border-[#DFCEAE] bg-[#FFFDF9] text-ink hover:border-primary/50"
            }`}
          >
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isAr ? "الكل" : "Tümü"}</span>
          </button>

          {wallSummaries.map(({ wall, completedCount, total, isFullyDefended }) => {
            const active = focusedWall === wall.id;
            return (
              <button
                key={wall.id}
                type="button"
                onClick={() => handleFocusWall(wall.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold transition-all ${
                  active
                    ? "border-transparent text-white shadow-sm"
                    : "lobby-card border-[#DFCEAE] bg-[#FFFDF9] text-ink hover:border-primary/50"
                }`}
                style={active ? { backgroundColor: wall.accentHex } : undefined}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{
                    backgroundColor: active
                      ? "#F4CC76"
                      : isFullyDefended
                        ? "#E5A93C"
                        : wall.accentHex,
                  }}
                />
                <span>{isAr ? wall.shortAr : wall.shortTr}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-black ${
                    active
                      ? "bg-white/20 text-white"
                      : isFullyDefended
                        ? "bg-[#E5A93C]/20 text-[#9A6B1A]"
                        : "bg-black/5 text-surface-muted"
                  }`}
                >
                  {completedCount}/{total}
                </span>
                {isFullyDefended && (
                  <ShieldCheck
                    className={`h-3.5 w-3.5 ${active ? "text-[#F7DB9C]" : "text-[#C88E26]"}`}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ============================================================
          3D YEŞİL ÇİMEN + 3D TAŞ SURLAR + KAPILAR + ŞEYTANÎ ORDUGÂH HARİTASI
         ============================================================ */}
      <div className="mx-auto flex w-full max-w-6xl flex-1 px-2 pb-2 sm:px-5 sm:pb-4">
        <div
          ref={viewportRef}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerEnd}
          onPointerCancel={handleCanvasPointerEnd}
          onContextMenu={(e) => e.preventDefault()}
          className={`fortress-map-surface relative min-h-[520px] w-full flex-1 select-none overflow-hidden rounded-[26px] border-2 border-[#C8B088] shadow-[0_18px_44px_rgba(12,18,14,0.34)] touch-none ${
            isDragging ? "cursor-grabbing" : "cursor-grab"
          }`}
          style={{ height: "calc(100dvh - 14.5rem)" }}
        >
          {/* DÖNÜŞTÜRÜLEN 1520×1520 3D OYUN DÜNYASI */}
          <div
            className={`absolute left-0 top-0 will-change-transform ${
              animateCamera ? "transition-transform duration-300 ease-out" : ""
            }`}
            style={{
              width: FORTRESS_WORLD_SIZE,
              height: FORTRESS_WORLD_SIZE,
              transformOrigin: "0 0",
              transform: `translate3d(${camera.tx}px, ${camera.ty}px, 0) scale(${camera.scale})`,
            }}
          >
            {/* 1. ZEMİN KATMANI: Yeşil Çimen Çayır + Taş Avlu + Güney Taş Yolu + Dış Kavruk Kuşatma Toprağı */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={FORTRESS_TERRAIN_IMAGE}
              alt=""
              width={1400}
              height={1400}
              draggable={false}
              aria-hidden="true"
              className="pointer-events-none absolute left-[60px] top-[60px] h-[1400px] w-[1400px] select-none object-cover"
              style={{
                filter: isDark ? "brightness(0.84) contrast(1.06)" : "none",
              }}
            />

            {/* 2. SVG 3D TAŞ SURLAR + MAZGALLAR + KUŞATMA KAZIKLARI + CANLI KALKAN PARLAMASI */}
            <svg
              viewBox={`0 0 ${FORTRESS_WORLD_SIZE} ${FORTRESS_WORLD_SIZE}`}
              width={FORTRESS_WORLD_SIZE}
              height={FORTRESS_WORLD_SIZE}
              className="pointer-events-none absolute inset-0 z-10 overflow-visible"
              aria-hidden="true"
            >
              <defs>
                <radialGradient id="fortress-sanctuary-nur" cx="50%" cy="50%" r="50%">
                  <stop
                    offset="0%"
                    stopColor="#FFF0B8"
                    stopOpacity={0.22 + (totalStats.percent / 100) * 0.34}
                  />
                  <stop
                    offset="55%"
                    stopColor="#E5A93C"
                    stopOpacity={0.07 + (totalStats.percent / 100) * 0.14}
                  />
                  <stop offset="100%" stopColor="#E5A93C" stopOpacity="0" />
                </radialGradient>

                <filter id="wall-shadow-blur" x="-10%" y="-10%" width="120%" height="120%">
                  <feGaussianBlur stdDeviation="4.5" />
                </filter>

                <filter id="wall-shield-glow" x="-15%" y="-15%" width="130%" height="130%">
                  <feGaussianBlur stdDeviation="5.5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Merkez İman Kalesi Nur Halesi */}
              <circle
                cx={FORTRESS_CENTER}
                cy={FORTRESS_CENTER}
                r={136 + totalStats.percent * 0.55}
                fill="url(#fortress-sanctuary-nur)"
              />

              {/* Dışarıdaki Şeytani Ordugâh'ın Sivri Kuşatma Kazıkları (4. surun karşısında) */}
              <g opacity={0.92}>
                {enemyBarricades.map((arc) => (
                  <g key={arc.id}>
                    {arc.stakes.map((s, idx) => (
                      <g key={idx}>
                        {/* Kazık zemin gölgesi */}
                        <ellipse
                          cx={s.x + 3}
                          cy={s.y + 4}
                          rx="6"
                          ry="3"
                          fill="rgba(0,0,0,0.45)"
                        />
                        {/* Sivri koyu ahşap kuşatma kazığı */}
                        <polygon
                          points={`${s.x - 4},${s.y + 2} ${s.x + 4},${s.y + 2} ${s.x + 2.5},${s.y - s.h + 5} ${s.x},${s.y - s.h} ${s.x - 2.5},${s.y - s.h + 5}`}
                          fill="#422C22"
                          stroke="#1C120E"
                          strokeWidth="1.2"
                        />
                        {/* Metal kazık ucu */}
                        <polygon
                          points={`${s.x - 2},${s.y - s.h + 5} ${s.x + 2},${s.y - s.h + 5} ${s.x},${s.y - s.h}`}
                          fill="#7A7675"
                        />
                      </g>
                    ))}
                  </g>
                ))}
              </g>

              {/* 4 ADET 3 BOYUTLU EXTRUDED TAŞ SUR (Dıştan içe: Edepler → Sünnetler → Vacipler → Farzlar) */}
              {[...wall3DGeometries].reverse().map((geo) => {
                const { wall, parapetPath, shadowPath, masonryQuads, merlons } = geo;
                const summary = wallSummaries.find((w) => w.wall.id === wall.id);
                const percent = summary?.percent ?? 0;
                const full = summary?.isFullyDefended ?? false;
                const isDimmed = focusedWall !== "all" && focusedWall !== wall.id;

                return (
                  <g
                    key={wall.id}
                    opacity={isDimmed ? 0.36 : 1}
                    style={{ transition: "opacity 280ms ease" }}
                  >
                    {/* A. Yeşil çimen üzerine düşen derin 3D duvar gölgesi */}
                    <path
                      d={shadowPath}
                      fill="none"
                      stroke="rgba(16, 30, 12, 0.52)"
                      strokeWidth="20"
                      strokeLinecap="round"
                      filter="url(#wall-shadow-blur)"
                    />

                    {/* B. 3D Dikey Kesme Taş Duvar Yüzeyi (Yönlü ışık + harç çizgileri + çini şerit) */}
                    <g>
                      {masonryQuads.map((q, idx) => (
                        <g key={idx}>
                          <polygon
                            points={q.points}
                            fill={q.fill}
                            stroke="#6A5B47"
                            strokeWidth="0.9"
                            strokeLinejoin="round"
                          />
                          {/* Yatay taş sırası derzi */}
                          <path
                            d={q.midLine}
                            fill="none"
                            stroke="rgba(74, 59, 41, 0.45)"
                            strokeWidth="0.85"
                          />
                          {/* Sura özel İznik/Zümrüt/Sedir çini şeridi */}
                          <path
                            d={q.friezeLine}
                            fill="none"
                            stroke={wall.friezeHex}
                            strokeWidth="2.8"
                            strokeOpacity={full ? 0.96 : 0.78}
                          />
                        </g>
                      ))}
                    </g>

                    {/* C. Üst Taş Yürüyüş Yolu (Parapet Tabanı + Aydınlık Taş Kenar) */}
                    <path
                      d={parapetPath}
                      fill="none"
                      stroke="#6F5F4B"
                      strokeWidth="15"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d={parapetPath}
                      fill="none"
                      stroke="#E5D9C3"
                      strokeWidth="11"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d={parapetPath}
                      fill="none"
                      stroke="#F6EFE0"
                      strokeWidth="4.2"
                      strokeOpacity="0.65"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />

                    {/* D. 3D Taş Mazgallar (Crenellations / Merlons) */}
                    <g>
                      {merlons.map((m, idx) => (
                        <g key={idx}>
                          <polygon
                            points={m.points}
                            fill={m.frontFill}
                            stroke="#6E5E49"
                            strokeWidth="0.85"
                          />
                          <polygon
                            points={m.topPoints}
                            fill="#F3EBD8"
                            stroke="#8B7A62"
                            strokeWidth="0.7"
                          />
                        </g>
                      ))}
                    </g>

                    {/* E. Canlı Savunma Kalkanı Işığı (Tamamlanan kule yüzdesince surda parlar) */}
                    {percent > 0 && (
                      <path
                        d={parapetPath}
                        fill="none"
                        pathLength={100}
                        stroke={full ? "#FFD45E" : wall.glowHex}
                        strokeWidth={full ? 6 : 4.2}
                        strokeLinecap="round"
                        strokeDasharray={`${percent} 100`}
                        filter="url(#wall-shield-glow)"
                        className={full ? "fortress-wall-shield-glow" : undefined}
                      />
                    )}
                  </g>
                );
              })}
            </svg>

            {/* 3. DERİNLİK SIRALI (Y-SORTED) 3D NESNELER KATMANI:
                   Şeytani Ordugâh Çadırları + Canlı Kamp Ateşleri + 4 Giriş Kapısı + İman Kalesi + Kuleler */}
            <div className="pointer-events-none absolute inset-0 z-20">
              {/* 3A. DIŞARIDAKİ ŞEYTANÎ ORDUGÂH: Çadırlar, Otağlar ve Canlı Kamp Ateşleri */}
              {ENEMY_CAMP_PROPS.map((prop) => {
                if (prop.kind === "campfire") {
                  const delay = `${prop.fireDelaySec ?? 0}s`;
                  return (
                    <div
                      key={prop.id}
                      aria-hidden="true"
                      style={{
                        left: prop.x,
                        top: prop.y,
                        width: prop.size,
                        height: prop.size,
                        transform: "translate(-50%, -62%)",
                        zIndex: Math.round(prop.y),
                      }}
                      className="pointer-events-none absolute flex items-center justify-center"
                    >
                      {/* Yere yayılan sıcak turuncu-kızıl ateş ışığı */}
                      <span
                        className="fortress-fire-flicker absolute left-1/2 top-[58%] h-[135px] w-[135px] rounded-full"
                        style={{
                          animationDelay: delay,
                          opacity: siegeFireIntensity,
                          background:
                            "radial-gradient(circle, rgba(255,118,32,0.58) 0%, rgba(214,52,20,0.28) 42%, rgba(120,18,12,0.06) 68%, transparent 78%)",
                        }}
                      />

                      {/* Yükselen kor kıvılcımları */}
                      <span
                        className="fortress-ember-spark absolute left-[44%] top-[24%] h-1.5 w-1.5 rounded-full bg-[#FFD26A] shadow-[0_0_6px_#FF7A1A]"
                        style={
                          {
                            animationDelay: delay,
                            "--ember-dx": "-7px",
                          } as CSSProperties
                        }
                      />
                      <span
                        className="fortress-ember-spark absolute left-[56%] top-[28%] h-1 w-1 rounded-full bg-[#FF9E3D] shadow-[0_0_5px_#FF5714]"
                        style={
                          {
                            animationDelay: `${(prop.fireDelaySec ?? 0) + 0.7}s`,
                            "--ember-dx": "9px",
                          } as CSSProperties
                        }
                      />
                      <span
                        className="fortress-ember-spark absolute left-[50%] top-[20%] h-1 w-1 rounded-full bg-[#FFE28A]"
                        style={
                          {
                            animationDelay: `${(prop.fireDelaySec ?? 0) + 1.35}s`,
                            "--ember-dx": "2px",
                          } as CSSProperties
                        }
                      />

                      {/* 3D Kamp Ateşi Görseli */}
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={ENEMY_CAMPFIRE_IMAGE}
                        alt=""
                        width={640}
                        height={640}
                        draggable={false}
                        className="relative z-10 h-full w-full select-none object-contain drop-shadow-[0_4px_10px_rgba(255,95,20,0.55)]"
                      />
                    </div>
                  );
                }

                const imgSrc =
                  prop.kind === "pavilion"
                    ? ENEMY_PAVILION_IMAGE
                    : ENEMY_TENT_IMAGE;

                return (
                  <div
                    key={prop.id}
                    aria-hidden="true"
                    style={{
                      left: prop.x,
                      top: prop.y,
                      width: prop.size,
                      height: prop.size,
                      transform: "translate(-50%, -66%)",
                      zIndex: Math.round(prop.y),
                    }}
                    className="pointer-events-none absolute flex items-center justify-center"
                  >
                    {/* Zemin gölgesi */}
                    <span
                      className="absolute bottom-1 left-1/2 h-5 w-[78%] -translate-x-1/2 rounded-full bg-black/55 blur-[4px]"
                    />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imgSrc}
                      alt=""
                      width={640}
                      height={640}
                      draggable={false}
                      style={prop.flip ? { transform: "scaleX(-1)" } : undefined}
                      className="fortress-prop-shadow relative z-10 h-full w-full select-none object-contain"
                    />
                  </div>
                );
              })}

              {/* Dış Ordugâh Atmosfer Tabelası (Güney kuşatma hattında) */}
              <div
                aria-hidden="true"
                style={{
                  left: FORTRESS_CENTER,
                  top: 1474,
                  transform: "translate(-50%, -50%)",
                  zIndex: 1480,
                }}
                className="pointer-events-none absolute inline-flex items-center gap-1.5 rounded-full border border-[#8E352B]/70 bg-[#1B1210]/90 px-3.5 py-1 text-[11px] font-black tracking-wider text-[#F2B694] shadow-lg"
              >
                <Flame className="h-3.5 w-3.5 text-[#FF7A2F]" aria-hidden="true" />
                <span>{isAr ? "معسكر الشيطان والنفس" : "Şeytani Ordugâh"}</span>
              </div>

              {/* 3B. 4 ADET 3D KALE GİRİŞ KAPISI (Güney Taş Yolu Üzerinde) */}
              {wall3DGeometries.map(({ wall, gatePos }) => {
                const summary = wallSummaries.find((w) => w.wall.id === wall.id);
                const full = summary?.isFullyDefended ?? false;
                const isDimmed = focusedWall !== "all" && focusedWall !== wall.id;

                return (
                  <button
                    key={`gate-${wall.id}`}
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() =>
                      handleFocusWall(focusedWall === wall.id ? "all" : wall.id)
                    }
                    title={isAr ? wall.gateNameAr : wall.gateNameTr}
                    aria-label={`${isAr ? wall.gateNameAr : wall.gateNameTr} (${summary?.completedCount ?? 0}/${summary?.total ?? 0})`}
                    style={{
                      left: gatePos.x,
                      top: gatePos.y + 8,
                      transform: "translate(-50%, -62%)",
                      zIndex: Math.round(gatePos.y + 12),
                      opacity: isDimmed ? 0.42 : 1,
                    }}
                    className="pointer-events-auto group absolute flex flex-col items-center transition-opacity duration-200 focus:outline-none"
                  >
                    <div
                      className="relative flex items-center justify-center transition-transform duration-200 group-hover:scale-105"
                      style={{ width: wall.gateSize, height: wall.gateSize }}
                    >
                      {full && (
                        <span
                          aria-hidden="true"
                          className="fortress-beacon-glow pointer-events-none absolute left-1/2 top-[44%] h-[78%] w-[90%] rounded-full"
                          style={{
                            background:
                              "radial-gradient(circle, rgba(255,222,120,0.62) 0%, rgba(229,169,60,0.16) 55%, transparent 76%)",
                          }}
                        />
                      )}
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute bottom-1 left-1/2 h-4 w-[82%] -translate-x-1/2 rounded-full bg-black/40 blur-[3px]"
                      />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={FORTRESS_GATE_IMAGE}
                        alt={isAr ? wall.gateNameAr : wall.gateNameTr}
                        width={640}
                        height={640}
                        draggable={false}
                        className={`relative z-10 h-full w-full select-none object-contain ${
                          full ? "fortress-tower-lit-img" : "fortress-prop-shadow"
                        }`}
                      />
                    </div>

                    {/* Kapı Altı Sur İsim & Doluluk Şeridi */}
                    <span
                      className={`-mt-2 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-black tracking-wide shadow-md ${
                        full
                          ? "border-[#FFF2C6] bg-gradient-to-r from-[#F4CC76] to-[#D49322] text-[#0F2A4A]"
                          : "border-[#E5C98E]/80 bg-[#0F2A4A]/92 text-[#FAF6EE]"
                      }`}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{
                          backgroundColor: full ? "#0F2A4A" : wall.glowHex,
                        }}
                      />
                      <span>{isAr ? wall.shortAr : wall.shortTr}</span>
                      <span className="opacity-85">
                        {summary?.completedCount ?? 0}/{summary?.total ?? 0}
                      </span>
                    </span>
                  </button>
                );
              })}

              {/* 3C. MERKEZ — İMAN KALESİ (Taş Meydanın Tam Ortasında) */}
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => setSummaryOpen(true)}
                aria-label={
                  isAr ? "قلعة الإيمان — عرض التقرير" : "İman Kalesi — Savunma Raporu"
                }
                style={{
                  left: FORTRESS_CENTER,
                  top: FORTRESS_CENTER,
                  transform: "translate(-50%, -56%)",
                  zIndex: FORTRESS_CENTER,
                }}
                className="pointer-events-auto group absolute flex flex-col items-center focus:outline-none"
              >
                <div className="relative flex h-[182px] w-[182px] items-center justify-center">
                  {totalStats.percent > 0 && (
                    <span
                      aria-hidden="true"
                      className="fortress-beacon-glow pointer-events-none absolute left-1/2 top-[44%] h-[156px] w-[156px] rounded-full"
                      style={{
                        background: `radial-gradient(circle, rgba(255,232,150,${(0.22 + (totalStats.percent / 100) * 0.44).toFixed(2)}) 0%, rgba(229,169,60,0.12) 55%, transparent 76%)`,
                      }}
                    />
                  )}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-3 left-1/2 h-8 w-[76%] -translate-x-1/2 rounded-full bg-black/40 blur-[4px]"
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={IMAN_CITADEL_IMAGE}
                    alt={isAr ? "قلعة الإيمان" : "İman Kalesi"}
                    width={640}
                    height={640}
                    draggable={false}
                    className={`relative z-10 h-full w-full select-none object-contain transition-transform duration-300 group-hover:scale-[1.04] ${
                      totalStats.percent >= 40
                        ? "fortress-tower-lit-img"
                        : "fortress-prop-shadow"
                    }`}
                  />
                </div>

                <span className="-mt-3 inline-flex items-center gap-1.5 rounded-full border-2 border-[#E5A93C] bg-gradient-to-b from-[#1E4F8A] to-[#0F2A4A] px-3.5 py-0.5 text-xs font-black tracking-wide text-[#FAF6EE] shadow-lg">
                  <Sparkles className="h-3 w-3 text-[#F4CC76]" aria-hidden="true" />
                  <span>{isAr ? "الإيمان" : "İMAN"}</span>
                  <span className="text-[#F4CC76]">%{totalStats.percent}</span>
                </span>
              </button>

              {/* 3D. 4 SUR ÜZERİNDEKİ DİNAMİK 3D GÖREV KULELERİ */}
              {wallSummaries.map(({ wall, towers }) => {
                const isDimmed = focusedWall !== "all" && focusedWall !== wall.id;
                const towerBoxSize =
                  towers.length > 11 ? 66 : towers.length > 8 ? 76 : 86;

                return towers.map(({ tower, count, done, x, y }) => {
                  const target = Math.max(1, tower.targetCount);
                  const partial = !done && count > 0;
                  const justLit = recentlyLitId === tower.id;

                  return (
                    <button
                      key={tower.id}
                      type="button"
                      onPointerDown={(e) => handleTowerPointerDown(e, tower)}
                      onContextMenu={(e) => handleTowerContextMenu(e, tower)}
                      aria-label={`${tower.title} — ${
                        done
                          ? isAr
                            ? "مكتمل"
                            : "Tamamlandı"
                          : `${count}/${target}`
                      }`}
                      title={`${tower.title} (${
                        isAr
                          ? FREQUENCY_META[tower.frequency].labelAr
                          : FREQUENCY_META[tower.frequency].labelTr
                      })`}
                      style={{
                        left: x,
                        top: y,
                        transform: "translate(-50%, -68%)",
                        zIndex: Math.round(y + 18),
                        opacity: isDimmed ? 0.34 : 1,
                      }}
                      className={`group absolute flex flex-col items-center focus:outline-none ${
                        isDimmed ? "pointer-events-none" : "pointer-events-auto"
                      }`}
                    >
                      <div
                        className={`relative flex items-center justify-center transition-transform duration-200 group-hover:-translate-y-1 group-hover:scale-105 ${
                          justLit ? "fortress-tower-ignite" : ""
                        }`}
                        style={{ width: towerBoxSize, height: towerBoxSize }}
                      >
                        {/* Yanan kulenin tepesindeki altın meşale/nur halesi */}
                        {done && (
                          <span
                            aria-hidden="true"
                            className="fortress-beacon-glow pointer-events-none absolute left-1/2 top-[22%] h-16 w-16 rounded-full"
                            style={{
                              background:
                                "radial-gradient(circle, rgba(255,238,168,0.95) 0%, rgba(229,169,60,0.48) 46%, transparent 76%)",
                            }}
                          />
                        )}

                        {/* Kısmi ilerleme sıcak parıltısı */}
                        {partial && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute bottom-1 left-1/2 h-10 w-12 -translate-x-1/2 rounded-full bg-[#E5A93C]/45 blur-md"
                          />
                        )}

                        {/* Zemin/sur temas gölgesi */}
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute bottom-1 left-1/2 h-4 w-[72%] -translate-x-1/2 rounded-full bg-black/45 blur-[2.5px]"
                        />

                        {/* 3D Şeffaf Minyatür Kule */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={wall.towerImage}
                          alt={tower.title}
                          width={640}
                          height={640}
                          draggable={false}
                          className={`relative z-10 h-full w-full select-none object-contain transition-all duration-300 ${
                            done
                              ? "fortress-tower-lit-img"
                              : "fortress-tower-idle-img"
                          }`}
                        />

                        {/* Sağ üst durum rozeti */}
                        {done ? (
                          <span className="absolute right-0.5 top-0.5 z-20 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#FFF8E3] bg-gradient-to-b from-[#F4CC76] to-[#C88E26] text-[#0F2A4A] shadow-md">
                            <Check
                              className="h-3 w-3"
                              strokeWidth={3.2}
                              aria-hidden="true"
                            />
                          </span>
                        ) : target > 1 ? (
                          <span className="absolute -right-1 top-0.5 z-20 rounded-full border border-[#E5C98E] bg-[#0F2A4A]/95 px-1.5 py-0.5 text-[9px] font-black leading-none text-[#F7DB9C] shadow-sm">
                            {count}/{target}
                          </span>
                        ) : null}
                      </div>

                      {/* Kule alt isim plakası (yeşil çimen üzerinde yüksek okunurluk) */}
                      <span
                        className={`-mt-1 max-w-[122px] truncate rounded-lg border px-2 py-0.5 text-[11px] font-extrabold leading-tight shadow-md transition-colors ${
                          done
                            ? "border-[#F4CC76] bg-[#0F2A4A]/95 text-[#FFF6DC]"
                            : "border-[#D8C6A3]/90 bg-[#142018]/85 text-[#F6F1E5]"
                        }`}
                      >
                        {tower.title}
                      </span>

                      {tower.frequency !== "daily" && (
                        <span
                          className={`mt-0.5 rounded-full px-1.5 py-[1px] text-[9px] font-black uppercase tracking-wide shadow-sm ${
                            done
                              ? "bg-[#E5A93C] text-[#0F2A4A]"
                              : "bg-[#1A291F]/88 text-[#DCE6D5]"
                          }`}
                        >
                          {isAr
                            ? FREQUENCY_META[tower.frequency].shortAr
                            : FREQUENCY_META[tower.frequency].shortTr}
                          {target > 1 ? ` · ${count}/${target}` : ""}
                        </span>
                      )}
                    </button>
                  );
                });
              })}
            </div>
          </div>

          {/* SOL ALT KULLANIM İPUCU */}
          <div className="pointer-events-none absolute bottom-3 start-3 z-30 hidden sm:block">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E5C98E]/40 bg-[#0F2034]/82 px-3 py-1 text-[11px] font-bold text-[#F5EFE4] shadow-md backdrop-blur-sm">
              <span>
                {isAr
                  ? "نقرة سريعة: إتمام · ضغطة مطوّلة أو زر أيمن: تعديل"
                  : "Tek tık: Tamamla · Uzun bas / sağ tık: Düzenle"}
              </span>
            </span>
          </div>

          {/* SAĞ ALT ZOOM VE ORTALA KONTROLLERİ */}
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="lobby-card absolute bottom-3 end-3 z-30 flex flex-col gap-1 rounded-2xl border border-[#DFCEAE] bg-[#FFFDF9]/94 p-1 shadow-lg backdrop-blur-sm"
          >
            <button
              type="button"
              onClick={() => handleZoomButton(1.24)}
              aria-label={isAr ? "تكبير" : "Yakınlaştır"}
              title={isAr ? "تكبير" : "Yakınlaştır"}
              className="flex h-8 w-8 items-center justify-center rounded-xl text-ink transition-colors hover:bg-primary/10 hover:text-primary"
            >
              <ZoomIn className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => handleZoomButton(0.8)}
              aria-label={isAr ? "تصغير" : "Uzaklaştır"}
              title={isAr ? "تصغير" : "Uzaklaştır"}
              className="flex h-8 w-8 items-center justify-center rounded-xl text-ink transition-colors hover:bg-primary/10 hover:text-primary"
            >
              <ZoomOut className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="mx-1 h-px bg-[#DFCEAE]/70" />
            <button
              type="button"
              onClick={() => handleFocusWall("all")}
              aria-label={isAr ? "توسيط الخريطة" : "Haritayı Ortala"}
              title={isAr ? "توسيط الخريطة" : "Haritayı Ortala"}
              className="flex h-8 w-8 items-center justify-center rounded-xl text-ink transition-colors hover:bg-primary/10 hover:text-primary"
            >
              <Compass className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* BİLDİRİM TOAST */}
          {toastMsg && (
            <div className="pointer-events-none absolute inset-x-0 top-3 z-30 flex justify-center px-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#E5A93C] bg-[#0F2A4A]/95 px-4 py-1.5 text-xs font-extrabold text-[#FFF6DC] shadow-lg">
                <Sparkles className="h-3.5 w-3.5 text-[#F4CC76]" aria-hidden="true" />
                <span>{toastMsg}</span>
              </div>
            </div>
          )}

          {!hasLoaded && (
            <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-black/15 backdrop-blur-[1px]">
              <span className="rounded-full bg-[#0F2A4A] px-4 py-1.5 text-xs font-extrabold text-[#FAF6EE]">
                {isAr ? "جاري تحضير الخريطة..." : "Harita hazırlanıyor..."}
              </span>
            </div>
          )}
        </div>
      </div>

      <p className="px-4 pb-1 text-center text-[11px] font-semibold text-surface-muted sm:hidden">
        {isAr
          ? "نقرة على البرج: إتمام · ضغطة مطوّلة: تعديل وحذف · إصبعان: تكبير"
          : "Kuleye tek tık: Yaptım · Uzun bas: Düzenle · İki parmak: Yakınlaştır"}
      </p>

      {/* ============================================================
          MODAL 1: UZUN BASMA / SAĞ TIK — KULE YÖNETİM KARTI
         ============================================================ */}
      {inspectedTower &&
        (() => {
          const wall = FORTRESS_WALL_MAP[inspectedTower.wall];
          const count = getTowerCurrentCount(inspectedTower, store.completions, nowDate);
          const target = Math.max(1, inspectedTower.targetCount);
          const done = count >= target;
          const streak = computeTowerStreak(inspectedTower, store.completions, nowDate);
          const freqMeta = FREQUENCY_META[inspectedTower.frequency];

          return (
            <div
              onClick={() => {
                setInspectTowerId(null);
                setConfirmDeleteId(null);
              }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2A4A]/55 px-4 backdrop-blur-[2px]"
            >
              <div
                role="dialog"
                aria-modal="true"
                onClick={(e) => e.stopPropagation()}
                className="fortress-modal-surface lobby-card w-full max-w-sm overflow-hidden rounded-3xl border-2 border-[#E5A93C] bg-[#FAF6EE] text-ink shadow-2xl"
              >
                <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-[#0F2A4A] via-[#1B4980] to-[#0F2A4A] px-4 py-3 text-white">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/10 p-1">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={wall.towerImage}
                        alt={inspectedTower.title}
                        className="h-full w-full object-contain"
                      />
                    </div>
                    <div className="min-w-0">
                      <h2 className="truncate text-sm font-black">
                        {inspectedTower.title}
                      </h2>
                      <p className="text-[11px] font-bold text-[#F4CC76]">
                        {isAr ? wall.nameAr : wall.nameTr} ·{" "}
                        {isAr ? freqMeta.labelAr : freqMeta.labelTr}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectTowerId(null)}
                    aria-label="Kapat"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <div className="space-y-4 p-4">
                  {inspectedTower.note && (
                    <p className="fortress-modal-box rounded-2xl border border-[#DFCEAE] bg-[#FFFDF9] px-3 py-2 text-xs leading-relaxed text-surface-muted">
                      {inspectedTower.note}
                    </p>
                  )}

                  <div className="fortress-modal-box flex items-center justify-between rounded-2xl border border-[#DFCEAE] bg-[#FFFDF9] px-3.5 py-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-surface-muted">
                        {isAr ? "تقدّم الفترة" : "Bu Dönem"}
                      </p>
                      <p className="mt-0.5 text-lg font-black text-ink">
                        {count} / {target}{" "}
                        <span className="text-xs font-bold text-surface-muted">
                          {done
                            ? isAr
                              ? "مكتمل"
                              : "Tamamlandı"
                            : isAr
                              ? "قيد الانتظار"
                              : "Bekliyor"}
                        </span>
                      </p>
                    </div>

                    {streak > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF2E1] px-2.5 py-1 text-xs font-black text-[#9A6B1A]">
                        <Flame className="h-3.5 w-3.5 text-[#E5A93C]" aria-hidden="true" />
                        <span>
                          {streak} {isAr ? freqMeta.shortAr : freqMeta.shortTr}
                        </span>
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      disabled={count <= 0}
                      onClick={() => updateTowerCount(inspectedTower, count - 1)}
                      className="fortress-modal-box flex items-center justify-center gap-1 rounded-xl border border-[#DFCEAE] bg-[#FFFDF9] py-2 text-xs font-extrabold text-ink transition-colors hover:border-primary/40 disabled:opacity-40"
                    >
                      <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>-1</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => updateTowerCount(inspectedTower, count + 1)}
                      className="flex items-center justify-center gap-1 rounded-xl border-2 border-[#C88E26] bg-gradient-to-b from-[#F7DB9C] to-[#E5A93C] py-2 text-xs font-black text-[#0F2A4A] shadow-sm transition-all hover:brightness-105"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>+1</span>
                    </button>

                    <button
                      type="button"
                      disabled={count <= 0}
                      onClick={() => updateTowerCount(inspectedTower, 0)}
                      className="fortress-modal-box flex items-center justify-center gap-1 rounded-xl border border-[#DFCEAE] bg-[#FFFDF9] py-2 text-xs font-extrabold text-surface-muted transition-colors hover:text-ink disabled:opacity-40"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isAr ? "تصفير" : "Sıfırla"}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2 border-t border-[#DFCEAE]/70 pt-3">
                    <button
                      type="button"
                      onClick={() => openEditModal(inspectedTower)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#1D4E89] bg-[#1D4E89] px-3 py-2 text-xs font-extrabold text-[#FAF6EE] transition-colors hover:bg-[#163B68]"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{isAr ? "تعديل البرج" : "Düzenle"}</span>
                    </button>

                    {confirmDeleteId === inspectedTower.id ? (
                      <button
                        type="button"
                        onClick={() => handleDeleteTower(inspectedTower)}
                        className="inline-flex items-center justify-center gap-1 rounded-xl bg-red-600 px-3 py-2 text-xs font-black text-white shadow-sm hover:bg-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isAr ? "تأكيد الحذف" : "Eminim, Sil"}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(inspectedTower.id)}
                        className="inline-flex items-center justify-center gap-1 rounded-xl border border-red-300/80 bg-red-50/70 px-3 py-2 text-xs font-extrabold text-red-700 transition-colors hover:bg-red-100"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isAr ? "حذف" : "Sil"}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

      {/* ============================================================
          MODAL 2: MANUEL KULE EKLE / DÜZENLE FORMU
         ============================================================ */}
      {formState && (
        <div
          onClick={() => setFormState(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2A4A]/55 px-4 py-6 backdrop-blur-[2px]"
        >
          <form
            role="dialog"
            aria-modal="true"
            onSubmit={handleFormSubmit}
            onClick={(e) => e.stopPropagation()}
            className="fortress-modal-surface lobby-card flex max-h-[86dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border-2 border-[#E5A93C] bg-[#FAF6EE] text-ink shadow-2xl"
          >
            <div className="flex items-center justify-between bg-gradient-to-r from-[#0F2A4A] via-[#1B4980] to-[#0F2A4A] px-5 py-3.5 text-white">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-[#F4CC76]" aria-hidden="true" />
                <h2 className="text-sm font-black sm:text-base">
                  {formState.id
                    ? isAr
                      ? "تعديل البرج"
                      : "Kuleyi Düzenle"
                    : isAr
                      ? "بناء برج جديد"
                      : "Yeni Kule Dik"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setFormState(null)}
                aria-label="Kapat"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto p-5">
              <div>
                <label
                  htmlFor="fortress-tower-title"
                  className="mb-1.5 block text-xs font-extrabold text-ink"
                >
                  {isAr ? "اسم المهمة / البرج" : "Kule / Görev Adı"}
                </label>
                <input
                  id="fortress-tower-title"
                  type="text"
                  required
                  maxLength={60}
                  autoFocus
                  value={formState.title}
                  onChange={(e) =>
                    setFormState((s) => (s ? { ...s, title: e.target.value } : s))
                  }
                  placeholder={
                    isAr
                      ? "مثال: صلاة الضحى، ورد القرآن..."
                      : "Örn: Teheccüd Namazı, Günlük Evrâd, Tefsir..."
                  }
                  className="w-full rounded-xl border-2 border-[#DFCEAE] bg-[#FFFDF9] px-3.5 py-2.5 text-sm font-bold text-ink placeholder:font-normal placeholder:text-surface-muted/70 focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-extrabold text-ink">
                  {isAr ? "اختر السور" : "Hangi Surda Yer Alsın?"}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {FORTRESS_WALLS.map((wall) => {
                    const selected = formState.wall === wall.id;
                    return (
                      <button
                        key={wall.id}
                        type="button"
                        onClick={() =>
                          setFormState((s) => (s ? { ...s, wall: wall.id } : s))
                        }
                        className={`flex items-center gap-2.5 rounded-2xl border-2 p-2 text-start transition-all ${
                          selected
                            ? isDark
                              ? "border-[#E5A93C] bg-[#1E3B63] shadow-sm"
                              : "border-[#E5A93C] bg-[#FFF8E6] shadow-sm"
                            : "fortress-modal-box border-[#DFCEAE] bg-[#FFFDF9] hover:border-primary/40"
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={wall.towerImage}
                          alt={wall.shortTr}
                          className="h-10 w-10 shrink-0 object-contain"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-black text-ink">
                            {isAr ? wall.shortAr : wall.shortTr}
                          </p>
                          <p className="text-[10px] font-semibold text-surface-muted">
                            {wall.order}. {isAr ? "سور" : "Sur"}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-extrabold text-ink">
                  {isAr ? "تكرار المهمة" : "Tekrar Sıklığı"}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(["daily", "weekly", "monthly"] as const).map((freq) => {
                    const active = formState.frequency === freq;
                    const meta = FREQUENCY_META[freq];
                    return (
                      <button
                        key={freq}
                        type="button"
                        onClick={() =>
                          setFormState((s) =>
                            s
                              ? {
                                  ...s,
                                  frequency: freq,
                                  targetCount: clampTowerTarget(
                                    freq,
                                    s.targetCount,
                                  ),
                                }
                              : s,
                          )
                        }
                        className={`rounded-xl border-2 py-2 text-xs font-black transition-all ${
                          active
                            ? "border-[#1D4E89] bg-[#1D4E89] text-[#FAF6EE] shadow-sm"
                            : "fortress-modal-box border-[#DFCEAE] bg-[#FFFDF9] text-ink hover:border-primary/40"
                        }`}
                      >
                        {isAr ? meta.labelAr : meta.labelTr}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-extrabold text-ink">
                    {formState.frequency === "daily"
                      ? isAr
                        ? "الهدف اليومي (كم مرة؟)"
                        : "Günde Kaç Kez?"
                      : formState.frequency === "weekly"
                        ? isAr
                          ? "الهدف الأسبوعي (كم مرة؟)"
                          : "Haftada Kaç Kez?"
                        : isAr
                          ? "الهدف الشهري (كم مرة؟)"
                          : "Ayda Kaç Kez?"}
                  </span>
                  <span className="text-[11px] font-bold text-surface-muted">
                    1 – {FREQUENCY_META[formState.frequency].maxTarget}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setFormState((s) =>
                        s
                          ? {
                              ...s,
                              targetCount: clampTowerTarget(
                                s.frequency,
                                s.targetCount - 1,
                              ),
                            }
                          : s,
                      )
                    }
                    className="fortress-modal-box flex h-9 w-9 items-center justify-center rounded-xl border border-[#DFCEAE] bg-[#FFFDF9] text-ink hover:border-primary/50"
                  >
                    <Minus className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <span className="min-w-[44px] text-center text-base font-black text-ink">
                    {formState.targetCount}
                  </span>

                  <button
                    type="button"
                    onClick={() =>
                      setFormState((s) =>
                        s
                          ? {
                              ...s,
                              targetCount: clampTowerTarget(
                                s.frequency,
                                s.targetCount + 1,
                              ),
                            }
                          : s,
                      )
                    }
                    className="fortress-modal-box flex h-9 w-9 items-center justify-center rounded-xl border border-[#DFCEAE] bg-[#FFFDF9] text-ink hover:border-primary/50"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <div className="ms-auto flex items-center gap-1">
                    {FREQUENCY_QUICK_TARGETS[formState.frequency].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          setFormState((s) =>
                            s ? { ...s, targetCount: preset } : s,
                          )
                        }
                        className={`rounded-lg border px-2 py-1 text-[11px] font-black transition-colors ${
                          formState.targetCount === preset
                            ? "border-[#C88E26] bg-[#F7DB9C] text-[#0F2A4A]"
                            : "fortress-modal-box border-[#DFCEAE] bg-[#FFFDF9] text-surface-muted hover:text-ink"
                        }`}
                      >
                        {preset}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="fortress-tower-note"
                  className="mb-1.5 block text-xs font-extrabold text-ink"
                >
                  {isAr ? "ملاحظة قصيرة (اختياري)" : "Kısa Not (İsteğe bağlı)"}
                </label>
                <input
                  id="fortress-tower-note"
                  type="text"
                  maxLength={160}
                  value={formState.note}
                  onChange={(e) =>
                    setFormState((s) => (s ? { ...s, note: e.target.value } : s))
                  }
                  placeholder={
                    isAr
                      ? "تذكير بسيط أو تفصيل..."
                      : "Örn: Yatmadan 10 dakika önce..."
                  }
                  className="w-full rounded-xl border border-[#DFCEAE] bg-[#FFFDF9] px-3.5 py-2 text-xs font-semibold text-ink placeholder:font-normal placeholder:text-surface-muted/70 focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div className="fortress-modal-footer flex items-center justify-end gap-2 border-t border-[#DFCEAE] bg-[#F5EFE2]/70 px-5 py-3">
              <button
                type="button"
                onClick={() => setFormState(null)}
                className="fortress-modal-box rounded-xl border border-[#DFCEAE] bg-[#FFFDF9] px-4 py-2 text-xs font-extrabold text-surface-muted hover:text-ink"
              >
                {isAr ? "إلغاء" : "Vazgeç"}
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#C88E26] bg-gradient-to-b from-[#F7DB9C] via-[#EFC264] to-[#DDA136] px-5 py-2 text-xs font-black text-[#0F2A4A] shadow-[0_2px_0_#9A6B1A] hover:brightness-105"
              >
                <Check className="h-3.5 w-3.5" strokeWidth={2.8} aria-hidden="true" />
                <span>
                  {formState.id
                    ? isAr
                      ? "حفظ التعديلات"
                      : "Kaydet"
                    : isAr
                      ? "بناء البرج"
                      : "Kuleyi Dik"}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ============================================================
          MODAL 3: İMAN KALESİ SAVUNMA RAPORU
         ============================================================ */}
      {summaryOpen && (
        <div
          onClick={() => setSummaryOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F2A4A]/55 px-4 py-6 backdrop-blur-[2px]"
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="fortress-modal-surface lobby-card flex max-h-[84dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border-2 border-[#E5A93C] bg-[#FAF6EE] text-ink shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-[#0F2A4A] via-[#1B4980] to-[#0F2A4A] px-5 py-4 text-white">
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={IMAN_CITADEL_IMAGE}
                  alt={isAr ? "قلعة الإيمان" : "İman Kalesi"}
                  className="h-12 w-12 shrink-0 object-contain"
                />
                <div>
                  <h2 className="text-base font-black">
                    {isAr ? "تقرير تحصين قلعة الإيمان" : "İman Kalesi Savunma Raporu"}
                  </h2>
                  <p className="text-xs font-bold text-[#F4CC76]">
                    {isAr
                      ? `الإجمالي ${totalStats.percent}% · ${totalStats.defendedWalls}/4 أسوار مكتملة`
                      : `Toplam Savunma %${totalStats.percent} · ${totalStats.defendedWalls}/4 sur tam kalkan`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSummaryOpen(false)}
                aria-label="Kapat"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3 overflow-y-auto p-4">
              {wallSummaries.map(
                ({ wall, towers, completedCount, total, percent, isFullyDefended }) => (
                  <div
                    key={wall.id}
                    className="fortress-modal-box rounded-2xl border border-[#DFCEAE] bg-[#FFFDF9] p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={wall.towerImage}
                          alt={wall.shortTr}
                          className="h-8 w-8 shrink-0 object-contain"
                        />
                        <div>
                          <h3 className="text-xs font-black text-ink sm:text-sm">
                            {wall.order}. {isAr ? wall.nameAr : wall.nameTr}
                          </h3>
                          <p className="text-[10px] font-semibold text-surface-muted">
                            {isAr ? wall.descAr : wall.descTr}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-black ${
                            isFullyDefended
                              ? "bg-[#E5A93C] text-[#0F2A4A]"
                              : "bg-black/5 text-ink"
                          }`}
                        >
                          {completedCount}/{total}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSummaryOpen(false);
                            openAddModal(wall.id);
                          }}
                          title={isAr ? "أضف برجًا لهذا السور" : "Bu sura kule ekle"}
                          className="flex h-6 w-6 items-center justify-center rounded-full border border-[#DFCEAE] text-ink hover:border-primary hover:text-primary"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-black/10">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${percent}%`,
                          backgroundColor: isFullyDefended
                            ? "#E5A93C"
                            : wall.accentHex,
                        }}
                      />
                    </div>

                    {towers.length > 0 ? (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {towers.map(({ tower, count, done }) => {
                          const target = Math.max(1, tower.targetCount);
                          return (
                            <div
                              key={tower.id}
                              className={`inline-flex items-center gap-1 rounded-xl border text-[11px] font-bold transition-all ${
                                done
                                  ? "border-[#E5A93C] bg-[#FFF6DC] text-[#0F2A4A]"
                                  : isDark
                                    ? "border-[#2B4F7A] bg-[#0F223B] text-[#E8EEF5]"
                                    : "border-[#DFCEAE] bg-[#FAF6EE] text-ink"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => handleTowerSingleTap(tower)}
                                className="inline-flex items-center gap-1.5 py-1 pe-1.5 ps-2"
                              >
                                <span
                                  className={`flex h-4 w-4 items-center justify-center rounded-full border ${
                                    done
                                      ? "border-[#C88E26] bg-[#E5A93C] text-[#0F2A4A]"
                                      : "border-[#C8B28E] bg-white"
                                  }`}
                                >
                                  {done && (
                                    <Check className="h-2.5 w-2.5" strokeWidth={3} />
                                  )}
                                </span>
                                <span>{tower.title}</span>
                                {target > 1 && (
                                  <span className="text-[10px] opacity-75">
                                    ({count}/{target})
                                  </span>
                                )}
                                {tower.frequency !== "daily" && (
                                  <span className="rounded bg-black/5 px-1 text-[9px] font-extrabold opacity-75">
                                    {isAr
                                      ? FREQUENCY_META[tower.frequency].shortAr
                                      : FREQUENCY_META[tower.frequency].shortTr}
                                  </span>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSummaryOpen(false);
                                  openEditModal(tower);
                                }}
                                aria-label={`${tower.title} düzenle`}
                                className="pe-2 ps-0.5 text-surface-muted hover:text-primary"
                              >
                                <Pencil className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="mt-2 text-[11px] italic text-surface-muted">
                        {isAr
                          ? "لا توجد أبراج في هذا السور بعد."
                          : "Bu surda henüz kule yok."}
                      </p>
                    )}
                  </div>
                ),
              )}

              {store.towers.length === 0 && (
                <div className="fortress-modal-box rounded-2xl border border-dashed border-[#C8A96E] bg-[#FFFDF9] p-4 text-center">
                  <p className="text-xs font-bold text-surface-muted">
                    {isAr ? "كل الأسوار فارغة حاليًا." : "Şu an tüm surlar boş."}
                  </p>
                  <button
                    type="button"
                    onClick={handleRestoreStarterTowers}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-[#1D4E89] px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-[#163B68]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {isAr
                        ? "تحميل الأبراج الأساسية"
                        : "Örnek Başlangıç Kulelerini Yükle"}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
