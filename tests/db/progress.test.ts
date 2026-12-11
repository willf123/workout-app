import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { awardXp } from "@/lib/gamification/server";
import { admin, deleteGuest, newGuest, type Guest } from "./helpers";

// awardXp against the live project: the server writes progress for the user,
// in their timezone, and concurrent awards don't lose updates.

let g: Guest;
beforeAll(async () => {
  g = await newGuest();
  await admin.from("profiles").update({ timezone: "America/New_York" }).eq("id", g.userId);
});
afterAll(async () => {
  await deleteGuest(g);
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- test helper client is untyped
const session = () => ({ supabase: g.client as any, userId: g.userId });
const row = async () =>
  (await admin.from("progress").select("xp, total_events, today_day, today_count, today_counts, goals_hit, streak, badges").eq("user_id", g.userId).single()).data;

describe("awardXp", () => {
  it("adds a meal's XP and the first-of-day bonus, on the user's local day", async () => {
    // 2 am UTC on the 12th is still the 11th in New York.
    const result = await awardXp(session(), { kind: "meal" }, new Date("2026-12-12T02:00:00Z"));
    expect(result?.gained).toBe(25);
    expect(await row()).toMatchObject({
      xp: 25,
      total_events: 1,
      today_day: "2026-12-11",
      today_count: 1,
      streak: 1,
      badges: { "first-bite": expect.any(Number) },
    });
  });

  it("doesn't lose XP when awards race", async () => {
    const now = new Date("2026-12-12T03:00:00Z");
    const results = await Promise.all(
      Array.from({ length: 5 }, () => awardXp(session(), { kind: "meal" }, now)),
    );
    expect(results.every((r) => r !== null)).toBe(true);
    // 5 more meals at +10 on the same day (6 is the daily limit); the third hit the goal.
    expect(await row()).toMatchObject({
      xp: 75,
      total_events: 6,
      today_count: 6,
      today_counts: { meal: 6 },
      goals_hit: 1,
    });
  });

  it("stops paying past the daily limit", async () => {
    const result = await awardXp(session(), { kind: "meal" }, new Date("2026-12-12T03:30:00Z"));
    expect(result).toMatchObject({ gained: 0, reason: "daily-limit" });
    expect(await row()).toMatchObject({ xp: 75, total_events: 7 });
  });
});
