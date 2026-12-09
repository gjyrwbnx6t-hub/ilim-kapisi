import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const GROUPS = [
  "arabic-5000-0001-1000",
  "arabic-5000-1001-2000",
  "arabic-5000-2001-3000",
  "arabic-5000-3001-4000",
  "arabic-5000-4001-5000",
];

function readGroup(slug) {
  return JSON.parse(
    fs.readFileSync(`content/vocabulary/${slug}.json`, "utf8"),
  );
}

describe("Rearapça 5.000 kelime arşivi", () => {
  it("beş grupta tam 5.000 kelime içerir", () => {
    const sets = GROUPS.map(readGroup);
    assert.equal(sets.length, 5);

    for (const [index, set] of sets.entries()) {
      assert.equal(set.contentSlug, GROUPS[index]);
      assert.equal(set.frontDir, "rtl");
      assert.equal(set.units.length, 10);
      assert.equal(
        set.units.reduce((sum, unit) => sum + unit.words.length, 0),
        1_000,
      );
      assert.equal(set.units.every((unit) => unit.words.length === 100), true);
    }
  });

  it("kalıcı kimlikleri benzersiz, kelime yüzleri doludur", () => {
    const words = GROUPS.flatMap((slug) =>
      readGroup(slug).units.flatMap((unit) => unit.words),
    );
    const ids = new Set(words.map((word) => word.id));
    const pairs = new Set(words.map((word) => `${word.front}\u0000${word.back}`));

    assert.equal(words.length, 5_000);
    assert.equal(ids.size, 5_000);
    assert.equal(pairs.size, 5_000);
    assert.equal(
      words.every(
        (word) =>
          typeof word.id === "string" &&
          word.id.length > 0 &&
          typeof word.front === "string" &&
          word.front.trim().length > 0 &&
          typeof word.back === "string" &&
          word.back.trim().length > 0,
      ),
      true,
    );
  });
});
