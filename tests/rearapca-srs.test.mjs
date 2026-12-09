import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  advanceSuccessfulReview,
  buildSessionQueue,
  createAlreadyKnownProgress,
  createInitialProgress,
  isAnswerCorrect,
  recordIncorrectReview,
  requeueWord,
} from "../src/lib/rearapca-srs.mjs";
import { resolveRearapcaSwipeOutcome } from "../src/lib/rearapca-swipe.mjs";
import {
  fetchAllPages,
  isMissingTableError,
  SUPABASE_PAGE_SIZE,
} from "../src/lib/supabase/paginate.mjs";

const baseNow = new Date("2026-07-13T00:00:00.000Z");
const userId = "00000000-0000-0000-0000-000000000001";

const pool = [
  { key: "course:u1:alpha", front: "alpha" },
  { key: "course:u1:beta", front: "beta" },
  { key: "course:u1:gamma", front: "gamma" },
  { key: "course:u1:delta", front: "delta" },
  { key: "course:u1:epsilon", front: "epsilon" },
];

function progress(word_id, overrides = {}) {
  return {
    id: `id:${word_id}`,
    user_id: userId,
    word_id,
    status: "learning",
    review_stage: 0,
    next_review_at: "2026-07-13T00:00:00.000Z",
    first_learned_at: "2026-07-12T00:00:00.000Z",
    last_reviewed_at: "2026-07-12T00:00:00.000Z",
    correct_count: 1,
    incorrect_count: 0,
    ...overrides,
  };
}

describe("Rearapça spaced repetition", () => {
  it("ilk kez öğrenilen kelime 30 dakika sonrasına planlanır", () => {
    const result = createInitialProgress(baseNow);
    assert.equal(result.review_stage, 0);
    assert.equal(result.status, "learning");
    assert.equal(result.next_review_at, "2026-07-13T00:30:00.000Z");
    assert.equal(result.firstLearned, true);
  });

  it("ilk başarılı tekrar 1 gün sonrasına planlanır", () => {
    const result = advanceSuccessfulReview(progress("course:u1:alpha"), baseNow);
    assert.equal(result.review_stage, 1);
    assert.equal(result.next_review_at, "2026-07-14T00:00:00.000Z");
  });

  it("sonraki aşamalar 3, 7, 21 ve 60 gün ilerler", () => {
    const expected = [
      [1, 2, "2026-07-16T00:00:00.000Z"],
      [2, 3, "2026-07-20T00:00:00.000Z"],
      [3, 4, "2026-08-03T00:00:00.000Z"],
      [4, 5, "2026-09-11T00:00:00.000Z"],
    ];

    for (const [fromStage, toStage, nextReview] of expected) {
      const result = advanceSuccessfulReview(
        progress("course:u1:alpha", { review_stage: fromStage }),
        baseNow,
      );
      assert.equal(result.review_stage, toStage);
      assert.equal(result.next_review_at, nextReview);
    }
  });

  it("altıncı tekrar tamamlanınca kelime mastered olur", () => {
    const result = advanceSuccessfulReview(
      progress("course:u1:alpha", { review_stage: 5 }),
      baseNow,
    );
    assert.equal(result.review_stage, 6);
    assert.equal(result.status, "mastered");
    assert.equal(result.next_review_at, null);
    assert.equal(result.mastered, true);
  });

  it("yanlış cevap aşamayı ilerletmez", () => {
    const current = progress("course:u1:alpha", { review_stage: 3 });
    const result = recordIncorrectReview(current, baseNow);
    assert.equal(result.review_stage, 3);
    assert.equal(result.next_review_at, current.next_review_at);
    assert.equal(result.incorrect_count_delta, 1);
  });

  it("yanlış cevaplanan kelime aynı oturumda birkaç kart sonra tekrar gösterilir", () => {
    const result = requeueWord(pool, pool[0], 3);
    assert.deepEqual(
      result.map((word) => word.key),
      ["course:u1:beta", "course:u1:gamma", "course:u1:delta", "course:u1:alpha", "course:u1:epsilon"],
    );
  });

  it("henüz zamanı gelmemiş kelime tekrar listesine girmez", () => {
    const queue = buildSessionQueue({
      pool,
      progresses: [
        progress("course:u1:alpha", {
          next_review_at: "2026-07-13T01:00:00.000Z",
        }),
      ],
      mode: "review",
      now: baseNow,
      dailyGoal: 15,
    });
    assert.equal(queue.length, 0);
  });

  it("zamanı gelmiş kelime tekrar listesine girer", () => {
    const queue = buildSessionQueue({
      pool,
      progresses: [progress("course:u1:alpha")],
      mode: "review",
      now: baseNow,
      dailyGoal: 15,
    });
    assert.equal(queue.length, 1);
    assert.equal(queue[0].key, "course:u1:alpha");
  });

  it("mastered kelime normal tekrar listesine girmez", () => {
    const queue = buildSessionQueue({
      pool,
      progresses: [
        progress("course:u1:alpha", {
          status: "mastered",
          review_stage: 6,
          next_review_at: null,
        }),
      ],
      mode: "review",
      now: baseNow,
      dailyGoal: 15,
    });
    assert.equal(queue.length, 0);
  });

  it("önceden bilinen kelime yeni kelime kuyruğuna girmez", () => {
    const result = createAlreadyKnownProgress(baseNow);
    assert.equal(result.status, "mastered");
    assert.equal(result.review_stage, 6);
    assert.equal(result.first_learned_at, null);
    assert.equal(result.skipped, true);

    const queue = buildSessionQueue({
      pool,
      progresses: [
        progress("course:u1:alpha", {
          status: "mastered",
          review_stage: 6,
          next_review_at: null,
          first_learned_at: null,
        }),
      ],
      mode: "new",
      now: baseNow,
      dailyGoal: 15,
    });
    assert.equal(queue.some((word) => word.key === "course:u1:alpha"), false);
  });

  it("öğrenmeye başlanan kelime tanıtım yerine öğrenme kuyruğunda kalır", () => {
    const queue = buildSessionQueue({
      pool,
      progresses: [
        progress("course:u1:alpha", {
          first_learned_at: null,
          next_review_at: null,
        }),
      ],
      mode: "new",
      now: baseNow,
      dailyGoal: 15,
    });

    assert.equal(queue[0].key, "course:u1:alpha");
    assert.equal(queue[0].sessionKind, "new");
    assert.equal(queue[0].progress.first_learned_at, null);
    assert.equal(queue[1].key, "course:u1:beta");
    assert.equal(queue[1].progress, null);
  });

  it("birden fazla anlamdan yalnızca biri yazıldığında cevap doğru kabul edilir", () => {
    assert.equal(isAnswerCorrect("mükâfat", "جزاء (ödül / mükâfat / karşılık)"), true);
    assert.equal(isAnswerCorrect(" ödül! ", "جزاء (ödül / mükâfat / karşılık)"), true);
  });

  it("API artık eksik vocabulary_progress tablosuna bağımlı değildir", () => {
    const sessionRoute = fs.readFileSync(
      "src/app/api/rearapca/session/route.ts",
      "utf-8",
    );
    const reviewRoute = fs.readFileSync(
      "src/app/api/rearapca/review/route.ts",
      "utf-8",
    );
    assert.equal(sessionRoute.includes("vocabulary_progress"), false);
    assert.equal(reviewRoute.includes("vocabulary_progress"), false);
  });

  it("Rearapça ilerlemesi rearapca_word_progress ve activity_events RLS politikalarıyla okunur", () => {
    const schema = fs.readFileSync("supabase/schema.sql", "utf-8");
    const store = fs.readFileSync(
      "src/lib/rearapca-progress-store.ts",
      "utf-8",
    );
    assert.match(schema, /create table if not exists public\.rearapca_word_progress/);
    assert.match(schema, /primary key \(user_id, word_id\)/);
    assert.match(schema, /rearapca_word_progress_select_own_or_teacher/);
    assert.match(schema, /activity_select_own_or_teacher/);
    assert.match(schema, /for insert with check \(user_id = auth\.uid\(\)\)/);
    assert.match(store, /\.eq\("user_id", userId\)/);
  });

  it("Rearapça rotaları, profil ve öğretmen panelinde 5000/10000 satır kesme limiti yoktur", () => {
    const files = [
      "src/app/api/rearapca/session/route.ts",
      "src/app/api/rearapca/review/route.ts",
      "src/app/api/rearapca/browse/route.ts",
      "src/app/api/rearapca/course-progress/route.ts",
      "src/app/api/rearapca/analytics/route.ts",
      "src/app/panel/page.tsx",
      "src/app/profil/page.tsx",
    ];
    for (const file of files) {
      const content = fs.readFileSync(file, "utf-8");
      assert.equal(
        /\.limit\((5000|10000)\)/.test(content),
        false,
        `${file} hâlâ sabit 5000/10000 satır limiti içeriyor`,
      );
    }
  });

  it("fetchAllPages 5000 satırdan fazla veriyi PostgREST dilimleriyle eksiksiz çeker", async () => {
    const total = 5342;
    const rows = Array.from({ length: total }, (_, index) => ({ id: index + 1 }));
    const calls = [];

    const result = await fetchAllPages(async (from, to) => {
      calls.push([from, to]);
      return { data: rows.slice(from, to + 1), error: null };
    });

    assert.equal(result.error, null);
    assert.equal(result.data.length, total);
    assert.equal(result.data[0].id, 1);
    assert.equal(result.data[total - 1].id, total);
    assert.deepEqual(calls, [
      [0, SUPABASE_PAGE_SIZE - 1],
      [1000, 1999],
      [2000, 2999],
      [3000, 3999],
      [4000, 4999],
      [5000, 5999],
    ]);
  });

  it("fetchAllPages sayfa katı kadar satırda tüm veriyi döner ve hata halinde durur", async () => {
    const exactRows = Array.from({ length: 2000 }, (_, index) => ({ id: index }));
    const exactResult = await fetchAllPages(async (from, to) => ({
      data: exactRows.slice(from, to + 1),
      error: null,
    }));
    assert.equal(exactResult.error, null);
    assert.equal(exactResult.data.length, 2000);

    let attempts = 0;
    const errorResult = await fetchAllPages(async (from, to) => {
      attempts += 1;
      if (from === 1000) {
        return { data: null, error: { code: "500", message: "db error" } };
      }
      return { data: exactRows.slice(from, to + 1), error: null };
    });
    assert.equal(attempts, 2);
    assert.equal(errorResult.data.length, 0);
    assert.equal(errorResult.error?.message, "db error");
  });

  it("isMissingTableError eksik tablo hatasını yetki/RLS hatalarından ayırır", () => {
    assert.equal(
      isMissingTableError(
        {
          code: "PGRST205",
          message:
            "Could not find the table 'public.rearapca_word_progress' in the schema cache",
        },
        "rearapca_word_progress",
      ),
      true,
    );
    assert.equal(
      isMissingTableError(
        {
          code: "42P01",
          message: 'relation "public.rearapca_word_progress" does not exist',
        },
        "rearapca_word_progress",
      ),
      true,
    );
    assert.equal(
      isMissingTableError(
        { code: "42501", message: "permission denied for table rearapca_word_progress" },
        "rearapca_word_progress",
      ),
      false,
    );
    assert.equal(
      isMissingTableError(
        { code: "42P01", message: 'relation "public.other_table" does not exist' },
        "rearapca_word_progress",
      ),
      false,
    );
    assert.equal(isMissingTableError(null, "rearapca_word_progress"), false);
  });

  it("günlük yeni kelime sayısı tekrar cevaplarında artacak yeni kelime kuyruğuna dönmez", () => {
    const queue = buildSessionQueue({
      pool,
      progresses: [progress("course:u1:alpha")],
      mode: "new",
      now: baseNow,
      dailyGoal: 15,
    });
    assert.equal(queue.some((word) => word.key === "course:u1:alpha"), false);
  });

  it("sayfa yenilendiğinde persist edilmiş zamanı gelen ilerleme tekrar kuyruğuna girer", () => {
    const queue = buildSessionQueue({
      pool,
      progresses: [progress("course:u1:alpha")],
      mode: "review",
      now: baseNow,
      dailyGoal: 15,
    });
    assert.equal(queue[0].key, "course:u1:alpha");
  });

  it("yeni kelime kartı açıldıktan sonra da kaydırma karar butonlarını çalıştırır", () => {
    assert.deepEqual(
      resolveRearapcaSwipeOutcome({
        direction: "left",
        sessionKind: "new",
        isInLearningPhase: false,
      }),
      { kind: "submit", action: "already_known" },
    );
    assert.deepEqual(
      resolveRearapcaSwipeOutcome({
        direction: "right",
        sessionKind: "new",
        isInLearningPhase: false,
      }),
      { kind: "defer" },
    );
  });

  it("öğrenme ve tekrar kartlarında kaydırma yönleri doğru kararı üretir", () => {
    assert.deepEqual(
      resolveRearapcaSwipeOutcome({
        direction: "left",
        sessionKind: "new",
        isInLearningPhase: true,
      }),
      { kind: "submit", action: "know" },
    );
    assert.deepEqual(
      resolveRearapcaSwipeOutcome({
        direction: "right",
        sessionKind: "review",
      }),
      { kind: "submit", action: "unknown" },
    );
    assert.deepEqual(
      resolveRearapcaSwipeOutcome({
        direction: "left",
        invertSwipe: true,
        sessionKind: "review",
      }),
      { kind: "submit", action: "unknown" },
    );
  });
});
