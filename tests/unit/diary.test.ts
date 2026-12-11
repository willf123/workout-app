import { describe, expect, it } from "vitest";
import { addDays, dayLabel, diaryHref, DIARY_DAYS_BACK, isDiaryDate, isIsoDate } from "@/lib/meals/dates";
import {
  defaultFavoriteName,
  FAVORITE_NAME_MAX,
  readSnapshot,
  toSnapshot,
} from "@/lib/meals/favorites";
import { saveMealSchema, updateMealSchema } from "@/lib/meals/schema";
import { isMealType } from "@/lib/meals/time";
import { budget, dayProgress, exerciseCredit, isEatbackPct, progress, sumItems } from "@/lib/nutrition/totals";

const item = (kcal: number, p = 0, c = 0, f = 0) => ({ kcal, protein_g: p, carbs_g: c, fat_g: f });

describe("dates", () => {
  it("accepts only real YYYY-MM-DD dates", () => {
    expect(isIsoDate("2026-12-09")).toBe(true);
    expect(isIsoDate("2028-02-29")).toBe(true);
    expect(isIsoDate("2026-02-29")).toBe(false);
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(isIsoDate("2026-1-01")).toBe(false);
    expect(isIsoDate("2026-12-09T00:00")).toBe(false);
    expect(isIsoDate("../etc")).toBe(false);
  });

  it("adds days across month, year and DST boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2026-03-08", 1)).toBe("2026-03-09"); // US DST starts
    expect(addDays("2026-11-01", 1)).toBe("2026-11-02"); // US DST ends
  });

  it("limits the diary to the past year up to today", () => {
    const today = "2026-12-09";
    expect(isDiaryDate(today, today)).toBe(true);
    expect(isDiaryDate("2026-12-10", today)).toBe(false);
    expect(isDiaryDate(addDays(today, -DIARY_DAYS_BACK), today)).toBe(true);
    expect(isDiaryDate(addDays(today, -DIARY_DAYS_BACK - 1), today)).toBe(false);
    expect(isDiaryDate("nope", today)).toBe(false);
  });

  it("labels days relative to today", () => {
    const today = "2026-12-09";
    expect(dayLabel(today, today)).toBe("Today");
    expect(dayLabel("2026-12-08", today)).toBe("Yesterday");
    expect(dayLabel("2026-12-07", today)).toBe("Mon, Dec 7");
    expect(dayLabel("2025-12-31", today)).toBe("Wed, Dec 31, 2025");
  });

  it("links today to /diary and other days to /diary/date", () => {
    expect(diaryHref("2026-12-09", "2026-12-09")).toBe("/diary");
    expect(diaryHref("2026-12-01", "2026-12-09")).toBe("/diary/2026-12-01");
  });
});

describe("totals", () => {
  it("sums items, rounding kcal to whole numbers and macros to 0.1", () => {
    expect(sumItems([item(100.4, 10.04, 1, 2), item(50.4, 0.03, 0.5, 0)])).toEqual({
      kcal: 151,
      protein_g: 10.1,
      carbs_g: 1.5,
      fat_g: 2,
    });
    expect(sumItems([])).toEqual({ kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 });
  });

  it("reports remaining and caps the bar at full when over", () => {
    expect(progress(1500, 2000)).toEqual({ eaten: 1500, target: 2000, remaining: 500, fraction: 0.75, over: false });
    expect(progress(2500, 2000)).toMatchObject({ remaining: -500, fraction: 1, over: true });
  });

  it("has no remaining or bar without a target", () => {
    expect(progress(800, null)).toEqual({ eaten: 800, target: null, remaining: null, fraction: 0, over: false });
    expect(progress(800, 0)).toMatchObject({ target: null, fraction: 0 });
  });

  it("builds progress for every macro", () => {
    const p = dayProgress(sumItems([item(500, 30, 50, 20)]), {
      kcal: 2000,
      protein_g: 150,
      carbs_g: null,
      fat_g: 40,
    });
    expect(p.kcal.remaining).toBe(1500);
    expect(p.protein_g.remaining).toBe(120);
    expect(p.carbs_g.target).toBeNull();
    expect(p.fat_g.fraction).toBe(0.5);
  });
});

describe("favorites", () => {
  it("names a favorite after its items", () => {
    expect(defaultFavoriteName([{ name: "Oatmeal" }])).toBe("Oatmeal");
    expect(defaultFavoriteName([{ name: "Eggs" }, { name: "Toast" }])).toBe("Eggs & Toast");
    expect(defaultFavoriteName([{ name: "Eggs" }, { name: "Toast" }, { name: "Coffee" }])).toBe(
      "Eggs, Toast & Coffee",
    );
    expect(defaultFavoriteName([{ name: "A" }, { name: "B" }, { name: "C" }, { name: "D" }, { name: "E" }])).toBe(
      "A, B + 3 more",
    );
    expect(defaultFavoriteName([{ name: "  " }])).toBe("My meal");
  });

  it("keeps the default name within the limit", () => {
    const name = defaultFavoriteName([{ name: "x".repeat(200) }]);
    expect(name.length).toBe(FAVORITE_NAME_MAX);
    expect(name.endsWith("…")).toBe(true);
  });

  it("snapshots items without confidence and reads them back", () => {
    const snap = toSnapshot([
      { name: "Banana", quantity_text: null, kcal: 105, protein_g: 1.3, carbs_g: 27, fat_g: 0.4 },
    ]);
    expect(snap).toEqual([{ name: "Banana", quantity_text: "", kcal: 105, protein_g: 1.3, carbs_g: 27, fat_g: 0.4 }]);
    expect(readSnapshot(snap)).toEqual(snap);
  });

  it("rejects malformed snapshots", () => {
    expect(readSnapshot([])).toBeNull();
    expect(readSnapshot({ name: "x" })).toBeNull();
    expect(readSnapshot([{ name: "x", quantity_text: "", kcal: 9999, protein_g: 0, carbs_g: 0, fat_g: 0 }])).toBeNull();
  });
});

describe("meal schemas", () => {
  const good = { name: "Toast", quantity_text: "1 slice", kcal: 80, protein_g: 3, carbs_g: 14, fat_g: 1, ai_confidence: null };

  it("takes an optional past date when saving", () => {
    const base = { meal_type: "lunch", source: "manual", items: [good] };
    expect(saveMealSchema.safeParse(base).success).toBe(true);
    expect(saveMealSchema.parse({ ...base, local_date: "2026-12-01" }).local_date).toBe("2026-12-01");
  });

  it("validates edits like saves", () => {
    expect(updateMealSchema.safeParse({ meal_type: "dinner", items: [good] }).success).toBe(true);
    expect(updateMealSchema.safeParse({ meal_type: "dinner", items: [] }).success).toBe(false);
    expect(updateMealSchema.safeParse({ meal_type: "brunch", items: [good] }).success).toBe(false);
  });

  it("recognizes meal types", () => {
    expect(isMealType("snack")).toBe(true);
    expect(isMealType("brunch")).toBe(false);
    expect(isMealType(undefined)).toBe(false);
  });
});

describe("exercise in the budget", () => {
  it("counts 0, 50 or 100% of exercise calories", () => {
    expect(exerciseCredit(314, 0)).toBe(0);
    expect(exerciseCredit(314, 50)).toBe(157);
    expect(exerciseCredit(315, 50)).toBe(158);
    expect(exerciseCredit(314, 100)).toBe(314);
    expect(exerciseCredit(0, 100)).toBe(0);
    expect(exerciseCredit(-5, 100)).toBe(0);
  });

  it("Goal − Food + Exercise = Remaining, for each eat-back setting", () => {
    for (const [pct, remaining] of [
      [0, 900],
      [50, 1100],
      [100, 1300],
    ] as const) {
      expect(budget(2000, 1100, exerciseCredit(400, pct)).remaining).toBe(remaining);
    }
    expect(budget(2000, 2500, 100)).toEqual({ goal: 2000, food: 2500, exercise: 100, remaining: -400 });
  });

  it("raises the calorie target, not the macros", () => {
    const p = dayProgress(sumItems([item(1800, 100)]), { kcal: 2000, protein_g: 150, carbs_g: null, fat_g: null }, 200);
    expect(p.kcal.target).toBe(2200);
    expect(p.kcal.remaining).toBe(400);
    expect(p.protein_g.target).toBe(150);
    expect(dayProgress(sumItems([]), { kcal: null, protein_g: null, carbs_g: null, fat_g: null }, 300).kcal.target).toBeNull();
  });

  it("knows the allowed settings", () => {
    expect(isEatbackPct(50)).toBe(true);
    expect(isEatbackPct(75)).toBe(false);
    expect(isEatbackPct("50")).toBe(false);
  });
});
