import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getRearapcaWordPool } from "@/lib/rearapca-data";
import {
  PERSONAL_COURSE_SLUG,
  fetchPersonalLearnWordEntries,
} from "@/lib/rearapca-personal-words";
import { fetchRearapcaProgressSnapshots } from "@/lib/rearapca-progress-store";
import {
  buildBrowseWordList,
  type BrowseWordStatus,
} from "@/lib/rearapca-browse-flashcards";

const VALID_STATUSES = new Set<BrowseWordStatus>([
  "new",
  "learning",
  "due",
  "mastered",
  "already_known",
]);

interface BrowseRequestBody {
  courseSlugs?: string[];
  statusFilters?: BrowseWordStatus[];
}

function parseStatusFilters(value: unknown): BrowseWordStatus[] {
  if (!Array.isArray(value)) return ["due"];
  const filters = value.filter(
    (item): item is BrowseWordStatus =>
      typeof item === "string" && VALID_STATUSES.has(item as BrowseWordStatus),
  );
  return filters.length > 0 ? filters : ["due"];
}

export async function POST(request: NextRequest) {
  let body: BrowseRequestBody;
  try {
    body = (await request.json()) as BrowseRequestBody;
  } catch {
    body = {};
  }

  const now = new Date();
  const basePool = getRearapcaWordPool(body.courseSlugs);
  const statusFilters = parseStatusFilters(body.statusFilters);
  const includesPersonal =
    !body.courseSlugs?.length ||
    body.courseSlugs.includes(PERSONAL_COURSE_SLUG);

  if (!isSupabaseConfigured()) {
    const words = buildBrowseWordList({
      pool: basePool,
      progresses: [],
      filters: statusFilters,
      now,
    });
    return NextResponse.json({ words });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const words = buildBrowseWordList({
      pool: basePool,
      progresses: [],
      filters: statusFilters,
      now,
    });
    return NextResponse.json({ words });
  }

  const personalPool = includesPersonal
    ? await fetchPersonalLearnWordEntries(supabase, user.id)
    : [];
  const pool = [...personalPool, ...basePool];
  const wordIds = new Set(pool.map((word) => word.key));

  if (pool.length === 0) {
    return NextResponse.json({ words: [] });
  }

  const { snapshots, error } = await fetchRearapcaProgressSnapshots(
    supabase,
    user.id,
    { courseSlugs: body.courseSlugs },
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const progresses = snapshots.filter((progress) =>
    wordIds.has(progress.word_id),
  );

  const words = buildBrowseWordList({
    pool,
    progresses,
    filters: statusFilters,
    now,
  });

  return NextResponse.json({ words });
}
