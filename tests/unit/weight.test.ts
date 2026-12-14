import { describe, expect, it } from "vitest";
import { redirectFor } from "@/lib/auth/routes";
import { inRange, isWeighInDate, weightInputSchema, weightStats, weightTicks, type WeightEntry } from "@/lib/weight/log";

const e = (date: string, kg: number): WeightEntry => ({ id: date, date, kg });

describe("inRange", () => {
  it("keeps the last N days, today included, oldest first", () => {
    const entries = [e("2026-12-14", 70), e("2026-11-14", 72), e("2026-11-15", 71.8), e("2026-12-01", 71)];
    expect(inRange(entries, "2026-12-14", 30).map((x) => x.date)).toEqual(["2026-11-15", "2026-12-01", "2026-12-14"]);
    expect(inRange(entries, "2026-12-14", 1).map((x) => x.date)).toEqual(["2026-12-14"]);
  });
});

describe("weightStats", () => {
  it("reports the latest weight and the change since the first in range", () => {
    expect(weightStats([e("2026-12-01", 72.4), e("2026-12-08", 71.9), e("2026-12-14", 71.15)])).toEqual({
      latest: e("2026-12-14", 71.15),
      change: -1.25,
      since: "2026-12-01",
    });
  });

  it("has no change with fewer than two weigh-ins", () => {
    expect(weightStats([e("2026-12-14", 70)])).toEqual({ latest: e("2026-12-14", 70), change: null, since: null });
    expect(weightStats([])).toEqual({ latest: null, change: null, since: null });
  });
});

describe("weightTicks", () => {
  it("frames the data in round steps instead of starting at zero", () => {
    expect(weightTicks([157.2, 158.9, 156.4])).toEqual([156, 157, 158, 159]);
    expect(weightTicks([70.3, 72.8])).toEqual([70, 71, 72, 73]);
    expect(weightTicks([150, 165])).toEqual([145, 150, 155, 160, 165, 170]);
  });

  it("leaves room around a flat line", () => {
    expect(weightTicks([70])).toEqual([69.5, 70, 70.5]);
  });

  it("is empty without data", () => {
    expect(weightTicks([])).toEqual([]);
  });
});

describe("weigh-in input", () => {
  it("takes today or a day in the past year, never the future", () => {
    expect(isWeighInDate("2026-12-14", "2026-12-14")).toBe(true);
    expect(isWeighInDate("2026-01-01", "2026-12-14")).toBe(true);
    expect(isWeighInDate("2026-12-15", "2026-12-14")).toBe(false);
    expect(isWeighInDate("2025-12-01", "2026-12-14")).toBe(false);
  });

  it("checks the weight against the profile's range", () => {
    expect(weightInputSchema.safeParse({ localDate: "2026-12-14", weightKg: 81.65 }).success).toBe(true);
    expect(weightInputSchema.safeParse({ localDate: "2026-12-14", weightKg: 10 }).success).toBe(false);
    expect(weightInputSchema.safeParse({ localDate: "2026-12-14", weightKg: "80" }).success).toBe(false);
  });

  it("is a signed-in page", () => {
    expect(redirectFor("/weight", "", { signedIn: false })).toBe("/login?next=%2Fweight");
  });
});
