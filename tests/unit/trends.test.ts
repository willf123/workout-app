import { describe, expect, it } from "vitest";
import {
  dailyTotals,
  dateRange,
  kcalStats,
  niceTicks,
  macroSplit,
  targetSplit,
  weeklyTotals,
  weekStart,
  wholeShares,
} from "@/lib/trends/aggregate";

const item = (kcal: number, protein_g: number, carbs_g: number, fat_g: number) => ({ kcal, protein_g, carbs_g, fat_g });

describe("dateRange", () => {
  it("lists the days ending today, oldest first, across a month end", () => {
    expect(dateRange("2026-12-02", 4)).toEqual(["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02"]);
  });
});

describe("dailyTotals and kcalStats", () => {
  const dates = dateRange("2026-12-14", 7);
  const days = dailyTotals(dates, [
    { local_date: "2026-12-14", items: [item(400, 30, 40, 10), item(300.4, 20, 30, 10)] },
    { local_date: "2026-12-14", items: [item(100, 5, 10, 4)] },
    { local_date: "2026-12-10", items: [item(1800, 120, 200, 60)] },
    { local_date: "2026-12-01", items: [item(999, 1, 1, 1)] }, // outside the range
    { local_date: "2026-12-12", items: [] }, // a meal with no items counts as nothing
  ]);

  it("sums each day and leaves days without food as gaps", () => {
    expect(days).toHaveLength(7);
    expect(days.at(-1)).toEqual({ date: "2026-12-14", kcal: 800, protein_g: 55, carbs_g: 80, fat_g: 24 });
    expect(days.find((d) => d.date === "2026-12-10")?.kcal).toBe(1800);
    expect(days.find((d) => d.date === "2026-12-12")?.kcal).toBeNull();
    expect(days.filter((d) => d.kcal === null)).toHaveLength(5);
  });

  it("averages over logged days only", () => {
    expect(kcalStats(days)).toEqual({ average: 1300, loggedDays: 2, days: 7 });
    expect(kcalStats(dailyTotals(dates, []))).toEqual({ average: null, loggedDays: 0, days: 7 });
  });
});

describe("wholeShares", () => {
  it("adds up to exactly 100", () => {
    expect(wholeShares([1, 1, 1])).toEqual([34, 33, 33]);
    expect(wholeShares([30, 40, 30])).toEqual([30, 40, 30]);
    const s = wholeShares([123.4, 456.7, 89.1]);
    expect(s.reduce((a, b) => a + b, 0)).toBe(100);
  });

  it("is all zero when there's nothing", () => {
    expect(wholeShares([0, 0, 0])).toEqual([0, 0, 0]);
  });
});

describe("macroSplit", () => {
  it("weights grams by calories: 4 / 4 / 9", () => {
    const days = dailyTotals(["2026-12-13", "2026-12-14"], [
      { local_date: "2026-12-13", items: [item(1000, 100, 100, 20)] },
      { local_date: "2026-12-14", items: [item(1000, 100, 100, 20)] },
    ]);
    // 400 + 400 + 180 kcal = 980: 40.8% / 40.8% / 18.4%, so 41 / 41 / 18.
    expect(macroSplit(days)).toEqual({
      grams: { protein_g: 100, carbs_g: 100, fat_g: 20 },
      shares: { protein_g: 41, carbs_g: 41, fat_g: 18 },
    });
  });

  it("ignores days with nothing logged, and is null without any", () => {
    const days = dailyTotals(["2026-12-13", "2026-12-14"], [
      { local_date: "2026-12-14", items: [item(500, 50, 25, 10)] },
    ]);
    expect(macroSplit(days)?.grams).toEqual({ protein_g: 50, carbs_g: 25, fat_g: 10 });
    expect(macroSplit(dailyTotals(["2026-12-14"], []))).toBeNull();
  });
});

describe("targetSplit", () => {
  it("turns gram targets into calorie shares", () => {
    expect(targetSplit({ protein_g: 123, carbs_g: 174, fat_g: 56 })).toEqual({ protein_g: 29, carbs_g: 41, fat_g: 30 });
  });

  it("is null when a target is missing", () => {
    expect(targetSplit({ protein_g: 123, carbs_g: null, fat_g: 56 })).toBeNull();
  });
});

describe("weeks", () => {
  it("start on Monday", () => {
    expect(weekStart("2026-12-14")).toBe("2026-12-14"); // a Monday
    expect(weekStart("2026-12-20")).toBe("2026-12-14"); // Sunday
    expect(weekStart("2026-12-16")).toBe("2026-12-14");
    expect(weekStart("2026-01-01")).toBe("2025-12-29"); // across a year end
  });

  it("sum tonnage, cardio minutes and workouts per week, oldest first", () => {
    const weeks = weeklyTotals("2026-12-16", 3, [
      { localDate: "2026-12-15", tonnageKg: 3000.4, cardioMin: null },
      { localDate: "2026-12-14", tonnageKg: 0, cardioMin: 32 },
      { localDate: "2026-12-13", tonnageKg: 2500, cardioMin: null }, // the week before
      { localDate: "2026-12-12", tonnageKg: 0, cardioMin: 20.6 },
      { localDate: "2026-11-20", tonnageKg: 9999, cardioMin: null }, // too old
    ]);
    expect(weeks).toEqual([
      { week: "2026-11-30", tonnageKg: 0, cardioMin: 0, workouts: 0 },
      { week: "2026-12-07", tonnageKg: 2500, cardioMin: 21, workouts: 2 },
      { week: "2026-12-14", tonnageKg: 3000, cardioMin: 32, workouts: 2 },
    ]);
  });
});

describe("niceTicks", () => {
  it("steps in round numbers that cover the maximum", () => {
    expect(niceTicks(1690)).toEqual([0, 500, 1000, 1500, 2000]);
    expect(niceTicks(15871)).toEqual([0, 5000, 10000, 15000, 20000]);
    expect(niceTicks(32)).toEqual([0, 10, 20, 30, 40]);
    expect(niceTicks(1000)).toEqual([0, 250, 500, 750, 1000]);
    expect(niceTicks(0)).toEqual([0, 1]);
  });
});
