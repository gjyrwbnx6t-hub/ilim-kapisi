import { courses } from "@/data/courses";
import { getVocabulary } from "@/lib/content";
import {
  buildLearnWordPool,
  type LearnWordEntry,
  type RearapcaReadySet,
} from "@/lib/rearapca-learn";

let cachedFullPool: LearnWordEntry[] | null = null;
let cachedWordById: Map<string, LearnWordEntry> | null = null;

function ensureFullPoolCache(): {
  pool: LearnWordEntry[];
  byId: Map<string, LearnWordEntry>;
} {
  if (!cachedFullPool || !cachedWordById) {
    const sets = getRearapcaReadySets();
    cachedFullPool = buildLearnWordPool(sets);
    cachedWordById = new Map(
      cachedFullPool.map((word) => [word.key, word]),
    );
  }
  return { pool: cachedFullPool, byId: cachedWordById };
}

export function getRearapcaReadySets(courseSlugs?: string[]): RearapcaReadySet[] {
  const selected = courseSlugs?.length ? new Set(courseSlugs) : null;

  return courses
    .map((course) => {
      if (selected && !selected.has(course.slug)) return null;
      const set = getVocabulary(course.contentSlug);
      if (!set) return null;
      return {
        courseSlug: course.slug,
        courseTitleAr: course.titleAr,
        titleTr: set.titleTr,
        frontDir: set.frontDir ?? "rtl",
        units: set.units,
      };
    })
    .filter((set): set is RearapcaReadySet => Boolean(set));
}

export function getRearapcaWordPool(courseSlugs?: string[]): LearnWordEntry[] {
  if (!courseSlugs?.length) {
    return ensureFullPoolCache().pool;
  }
  const selected = new Set(courseSlugs);
  return ensureFullPoolCache().pool.filter((word) =>
    selected.has(word.courseSlug),
  );
}

export function getRearapcaWordById(wordId: string): LearnWordEntry | undefined {
  return ensureFullPoolCache().byId.get(wordId);
}
