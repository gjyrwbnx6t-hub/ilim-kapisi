import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  BADGE_RULES,
  XP_REWARDS,
  applyActivityDateToStreak,
  computeBackfillFromHistory,
  evaluateBadges,
  getCourseVocabXpAward,
  getEffectiveStreakView,
  getIsoWeekKey,
  getLevelProgress,
  getMindmapXpAward,
  getRearapcaXpAward,
  getStreakXpAward,
  xpRequiredForNextLevel,
} from "../src/lib/gamification.mjs";

describe("İlim Kapısı oyunlaştırma motoru", () => {
  it("sade seviye eğrisini ve eşiklerini doğru hesaplar", () => {
    assert.equal(xpRequiredForNextLevel(1), 100);
    assert.equal(xpRequiredForNextLevel(2), 160);
    assert.equal(xpRequiredForNextLevel(3), 240);

    assert.deepEqual(getLevelProgress(0), {
      level: 1,
      totalXp: 0,
      xpInCurrentLevel: 0,
      xpForNextLevel: 100,
      progressPercent: 0,
    });

    assert.equal(getLevelProgress(99).level, 1);
    assert.equal(getLevelProgress(100).level, 2);
    assert.equal(getLevelProgress(100).xpInCurrentLevel, 0);
    assert.equal(getLevelProgress(259).level, 2);
    assert.equal(getLevelProgress(260).level, 3);
    assert.equal(getLevelProgress(500).level, 4);
  });

  it("ardışık günlerde seriyi artırır ve aynı günde tekrar artırmaz", () => {
    let state = {
      currentStreak: 0,
      longestStreak: 0,
      lastActiveDate: null,
      freezeUsedWeek: null,
      lastFreezeDate: null,
    };

    const day1 = applyActivityDateToStreak(state, "2026-12-07");
    assert.equal(day1.currentStreak, 1);
    assert.equal(day1.incremented, true);
    assert.equal(day1.freezeUsed, false);

    const sameDay = applyActivityDateToStreak(day1, "2026-12-07");
    assert.equal(sameDay.currentStreak, 1);
    assert.equal(sameDay.incremented, false);

    const day2 = applyActivityDateToStreak(sameDay, "2026-12-08");
    assert.equal(day2.currentStreak, 2);
    assert.equal(day2.longestStreak, 2);
    assert.equal(day2.incremented, true);
  });

  it("haftada 1 ücretsiz otomatik freeze uygular, aynı haftada ikinci boşlukta seriyi sıfırlar", () => {
    // 2026-12-07 Pazartesi (2026-W50)
    const mon = applyActivityDateToStreak(
      {
        currentStreak: 4,
        longestStreak: 4,
        lastActiveDate: "2026-12-06",
        freezeUsedWeek: null,
        lastFreezeDate: null,
      },
      "2026-12-07",
    );
    assert.equal(mon.currentStreak, 5);

    // Salı (12-08) kaçırıldı, Çarşamba (12-09) çalışıldı -> haftalık freeze devreye girer!
    const wed = applyActivityDateToStreak(mon, "2026-12-09");
    assert.equal(wed.currentStreak, 6);
    assert.equal(wed.freezeUsed, true);
    assert.equal(wed.missedDate, "2026-12-08");
    assert.equal(wed.freezeUsedWeek, getIsoWeekKey("2026-12-09"));

    // Perşembe (12-10) kaçırıldı, Cuma (12-11) çalışıldı -> aynı hafta freeze tükendiği için sıfırlanır!
    const fri = applyActivityDateToStreak(wed, "2026-12-11");
    assert.equal(fri.currentStreak, 1);
    assert.equal(fri.longestStreak, 6);
    assert.equal(fri.freezeUsed, false);

    // Yeni ISO haftası (Pazartesi 2026-12-14 -> 2026-W51): 12-12, 12-13, 12-14 çalışıp 12-15 kaçırınca yeni freeze çalışır
    let nextWeek = applyActivityDateToStreak(fri, "2026-12-12");
    nextWeek = applyActivityDateToStreak(nextWeek, "2026-12-13");
    nextWeek = applyActivityDateToStreak(nextWeek, "2026-12-14");
    assert.equal(nextWeek.currentStreak, 4);

    const wedNextWeek = applyActivityDateToStreak(nextWeek, "2026-12-16");
    assert.equal(wedNextWeek.currentStreak, 5);
    assert.equal(wedNextWeek.freezeUsed, true);
    assert.equal(wedNextWeek.freezeUsedWeek, getIsoWeekKey("2026-12-16"));
  });

  it("2 gün üst üste boşlukta freeze hakkı olsa bile seri sıfırlanır", () => {
    const res = applyActivityDateToStreak(
      {
        currentStreak: 10,
        longestStreak: 10,
        lastActiveDate: "2026-12-07",
        freezeUsedWeek: null,
        lastFreezeDate: null,
      },
      "2026-12-10",
    );
    assert.equal(res.currentStreak, 1);
    assert.equal(res.longestStreak, 10);
    assert.equal(res.freezeUsed, false);
  });

  it("getEffectiveStreakView 1 gün boşlukta freeze uyarısını doğru gösterir", () => {
    const view = getEffectiveStreakView(
      {
        currentStreak: 5,
        longestStreak: 8,
        lastActiveDate: "2026-12-07",
        freezeUsedWeek: null,
        lastFreezeDate: null,
      },
      "2026-12-09",
    );
    assert.equal(view.effectiveStreak, 5);
    assert.equal(view.atRiskWithFreeze, true);
    assert.equal(view.freezeAvailableThisWeek, true);

    const expired = getEffectiveStreakView(
      {
        currentStreak: 5,
        longestStreak: 8,
        lastActiveDate: "2026-12-07",
        freezeUsedWeek: getIsoWeekKey("2026-12-09"),
        lastFreezeDate: "2026-12-08",
      },
      "2026-12-09",
    );
    assert.equal(expired.effectiveStreak, 0);
    assert.equal(expired.atRiskWithFreeze, false);
  });

  it("anti-farming XP kurallarını doğru uygular (already_known = 0 XP, tekil dedupeKey)", () => {
    assert.equal(
      getRearapcaXpAward({ action: "already_known", wordId: "w1" }),
      null,
    );
    assert.equal(
      getRearapcaXpAward({ action: "incorrect", wordId: "w1" }),
      null,
    );
    assert.equal(
      getRearapcaXpAward({ action: "first_learned", wordId: "w1" })?.amount,
      XP_REWARDS.REARAPCA_FIRST_LEARNED,
    );
    assert.equal(
      getRearapcaXpAward({ action: "review_success", wordId: "w1", reviewStage: 2 })
        ?.amount,
      XP_REWARDS.REARAPCA_REVIEW_EARLY,
    );
    assert.equal(
      getRearapcaXpAward({ action: "review_success", wordId: "w1", reviewStage: 4 })
        ?.amount,
      XP_REWARDS.REARAPCA_REVIEW_ADVANCED,
    );
    assert.equal(
      getRearapcaXpAward({ action: "mastered", wordId: "w1" })?.amount,
      XP_REWARDS.REARAPCA_MASTERED,
    );

    // Ders kelime testi: 5 kelimelik ünitede 40 puan = %80 -> 15 + 5 = 20 XP
    assert.equal(
      getCourseVocabXpAward({
        courseSlug: "hadith-sciences",
        unitId: "u1",
        score: 40,
        wordCount: 5,
        dateKey: "2026-12-09",
      })?.amount,
      20,
    );
    // 5 kelimelik ünitede 30 puan = %60 -> 15 XP
    assert.equal(
      getCourseVocabXpAward({
        courseSlug: "hadith-sciences",
        unitId: "u1",
        score: 30,
        wordCount: 5,
        dateKey: "2026-12-09",
      })?.amount,
      15,
    );

    assert.deepEqual(
      getMindmapXpAward({
        courseSlug: "hukm-shari-dalalat",
        unitId: "week-1",
      }),
      {
        source: "mindmap",
        action: "week_explored",
        amount: 10,
        dedupeKey: "mindmap:hukm-shari-dalalat:week-1",
      },
    );

    assert.equal(
      getStreakXpAward({ currentStreak: 3, dateKey: "2026-12-09" }).amount,
      10,
    );
    assert.equal(
      getStreakXpAward({ currentStreak: 7, dateKey: "2026-12-09" }).amount,
      20,
    );
  });

  it("rozet kataloğu ile kural tanımları birebir örtüşür ve kilitleri doğru değerlendirir", () => {
    const badgesSource = fs.readFileSync("src/data/badges.ts", "utf-8");
    for (const rule of BADGE_RULES) {
      assert.ok(
        badgesSource.includes(`id: "${rule.id}"`),
        `badges.ts içinde '${rule.id}' eksik`,
      );
    }

    const evaluated = evaluateBadges({
      learnedWords: 25,
      masteredWords: 10,
      totalReviews: 12,
      longestStreak: 7,
      dailyGoalsCompleted: 1,
      completedPacks: 1,
      mindmapWeeks: 2,
      courseVocabTests: 1,
      activeModulesCount: 3,
    });
    const unlockedIds = new Set(
      evaluated.filter((badge) => badge.unlocked).map((badge) => badge.id),
    );

    for (const expected of [
      "first_word",
      "first_review",
      "first_mindmap",
      "first_course_vocab",
      "words_25",
      "mastered_10",
      "streak_3",
      "streak_7",
      "daily_goal_1",
      "pack_completed",
      "versatile_scholar",
    ]) {
      assert.equal(unlockedIds.has(expected), true, `${expected} açılmalıydı`);
    }
    assert.equal(unlockedIds.has("words_100"), false);
  });

  it("geçmiş çalışmalardan (backfill) XP, seri ve rozetleri tekil olarak hesaplar", () => {
    const events = [
      {
        type: "vocab",
        course_slug: "hadith-sciences",
        metadata: { source: "rearapca", action: "first_learned", wordId: "w1", reviewStage: 0 },
        created_at: "2026-12-07T09:00:00.000Z",
      },
      // Yinelenen first_learned olayı çift XP vermemeli
      {
        type: "vocab",
        course_slug: "hadith-sciences",
        metadata: { source: "rearapca", action: "first_learned", wordId: "w1", reviewStage: 0 },
        created_at: "2026-12-07T09:05:00.000Z",
      },
      {
        type: "vocab",
        course_slug: "hadith-sciences",
        metadata: { source: "rearapca", action: "already_known", wordId: "w2", reviewStage: 6 },
        created_at: "2026-12-07T09:10:00.000Z",
      },
      {
        type: "vocab",
        course_slug: "hadith-sciences",
        unit_id: "u1",
        score: 50,
        metadata: { wordCount: 5 },
        created_at: "2026-12-08T10:00:00.000Z",
      },
      {
        type: "mindmap",
        course_slug: "hukm-shari-dalalat",
        unit_id: "w1",
        metadata: { weekIndex: 0 },
        created_at: "2026-12-09T11:00:00.000Z",
      },
    ];

    const snapshots = [
      {
        word_id: "w1",
        status: "learning",
        review_stage: 0,
        first_learned_at: "2026-12-07T09:00:00.000Z",
        last_reviewed_at: "2026-12-07T09:00:00.000Z",
        correct_count: 1,
      },
      {
        word_id: "w2",
        status: "mastered",
        review_stage: 6,
        first_learned_at: null,
        last_reviewed_at: "2026-12-07T09:10:00.000Z",
        correct_count: 0,
      },
    ];

    const result = computeBackfillFromHistory({
      events,
      snapshots,
      dailyGoal: 1,
      completedPacks: 0,
    });

    // 10 (w1) + 0 (already_known w2) + 30 (daily_goal 12-07) + 20 (course_vocab 12-08) + 10 (mindmap 12-09) + 30 (3 gün seri: 10+10+10) = 100 XP -> Seviye 2
    assert.equal(result.totalXp, 100);
    assert.equal(result.level, 2);
    assert.equal(result.streakState.currentStreak, 3);
    assert.equal(result.streakState.longestStreak, 3);
    assert.ok(result.unlockedBadgeIds.includes("first_word"));
    assert.ok(result.unlockedBadgeIds.includes("first_course_vocab"));
    assert.ok(result.unlockedBadgeIds.includes("first_mindmap"));
    assert.ok(result.unlockedBadgeIds.includes("streak_3"));
    assert.ok(result.unlockedBadgeIds.includes("daily_goal_1"));
    assert.ok(result.unlockedBadgeIds.includes("versatile_scholar"));
  });

  it("supabase/schema.sql oyunlaştırma tablolarını, tekillik kısıtını ve RLS politikalarını içerir", () => {
    const schema = fs.readFileSync("supabase/schema.sql", "utf-8");
    assert.match(schema, /create table if not exists public\.user_gamification/);
    assert.match(schema, /create table if not exists public\.xp_ledger/);
    assert.match(schema, /xp_ledger_user_dedupe_key unique \(user_id, dedupe_key\)/);
    assert.match(schema, /create table if not exists public\.user_badges/);
    assert.match(schema, /create or replace function public\.get_my_total_xp/);
    assert.match(schema, /user_gamification_select_own_or_teacher/);
    assert.match(schema, /xp_ledger_select_own_or_teacher/);
    assert.match(schema, /user_badges_select_own_or_teacher/);
  });
});
