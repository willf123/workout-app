import { describe, expect, it } from "vitest";
import { authErrorMessage, checkEmail, checkNewPassword, safeNext } from "@/lib/auth/forms";
import { needsProfile, redirectFor, type Viewer } from "@/lib/auth/routes";
import { hoursBefore, isCronAuthorized } from "@/lib/cron/auth";
import { isValidTimeZone } from "@/lib/meals/time";
import { liftFromKg } from "@/lib/exercise/units";
import { sumItems } from "@/lib/nutrition/totals";
import { currentStreak, levelInfo } from "@/lib/gamification/engine";
import { DEMO_DAYS, DEMO_PROFILE, demoBirthYear, demoProgress, demoWeek } from "@/supabase/seed/demo-week";

const out: Viewer = { signedIn: false };
const guest: Viewer = { signedIn: true, isAnonymous: true, onboarded: true };
const member: Viewer = { signedIn: true, isAnonymous: false, onboarded: true };
const newMember: Viewer = { signedIn: true, isAnonymous: false, onboarded: false };

describe("route rules", () => {
  it("sends signed-out visitors of app pages to log in, keeping where they were going", () => {
    expect(redirectFor("/diary/2026-12-01", "", out)).toBe("/login?next=%2Fdiary%2F2026-12-01");
    expect(redirectFor("/log", "?meal=lunch", out)).toBe("/login?next=%2Flog%3Fmeal%3Dlunch");
  });

  it("sends users without a finished profile to onboarding", () => {
    expect(redirectFor("/diary", "", newMember)).toBe("/onboarding");
    expect(redirectFor("/onboarding", "", newMember)).toBeNull();
    expect(redirectFor("/onboarding", "", member)).toBe("/diary");
    expect(redirectFor("/onboarding", "", out)).toBe("/login");
  });

  it("lets onboarded users and seeded guests into the app", () => {
    expect(redirectFor("/diary", "", member)).toBeNull();
    expect(redirectFor("/meal/abc", "", guest)).toBeNull();
  });

  it("keeps real users off log-in and sign-up, but lets guests convert", () => {
    expect(redirectFor("/login", "", member)).toBe("/diary");
    expect(redirectFor("/signup", "", newMember)).toBe("/onboarding");
    expect(redirectFor("/signup", "", guest)).toBeNull();
    expect(redirectFor("/login", "", out)).toBeNull();
  });

  it("leaves public pages alone and only reads the profile where needed", () => {
    for (const path of ["/", "/privacy", "/auth/callback", "/api/analyze", "/reset-password", "/diaryx"]) {
      expect(redirectFor(path, "", out)).toBeNull();
    }
    expect(needsProfile("/")).toBe(false);
    expect(needsProfile("/api/analyze")).toBe(false);
    expect(needsProfile("/diary/2026-12-01")).toBe(true);
    expect(needsProfile("/signup")).toBe(true);
  });
});

describe("auth forms", () => {
  it("validates email and new passwords", () => {
    expect(checkEmail("")).toMatch(/enter/i);
    expect(checkEmail("not-an-email")).toMatch(/doesn't look/);
    expect(checkEmail(" a@b.co ")).toBeNull();
    expect(checkNewPassword("short", "short")).toMatch(/at least 8/);
    expect(checkNewPassword("long enough", "long enougH")).toMatch(/don't match/);
    expect(checkNewPassword("x".repeat(73), "x".repeat(73))).toMatch(/at most 72/);
    expect(checkNewPassword("long enough", "long enough")).toBeNull();
  });

  it("maps Supabase errors to friendly messages", () => {
    expect(authErrorMessage({ code: "invalid_credentials" })).toBe("Wrong email or password.");
    expect(authErrorMessage({ code: "email_not_confirmed" })).toMatch(/confirm your email/i);
    expect(authErrorMessage({ code: "user_already_exists" })).toMatch(/already exists/);
    expect(authErrorMessage({ message: "User already registered" })).toMatch(/already exists/);
    expect(authErrorMessage({ code: "identity_already_exists" })).toMatch(/Google account/);
    expect(authErrorMessage({ status: 429 })).toMatch(/too many/i);
    expect(authErrorMessage({ code: "bad_code_verifier" })).toMatch(/different browser/);
    expect(authErrorMessage(null)).toBe("Something went wrong. Try again.");
  });

  it("only follows same-site next paths", () => {
    expect(safeNext("/log?meal=lunch")).toBe("/log?meal=lunch");
    expect(safeNext("https://evil.example")).toBe("/diary");
    expect(safeNext("//evil.example")).toBe("/diary");
    expect(safeNext("/\\evil.example")).toBe("/diary");
    expect(safeNext(null, "/onboarding")).toBe("/onboarding");
  });
});

describe("cron auth", () => {
  const secret = "s".repeat(32);
  it("accepts only the exact bearer secret", () => {
    expect(isCronAuthorized(`Bearer ${secret}`, secret)).toBe(true);
    expect(isCronAuthorized(`Bearer ${secret}x`, secret)).toBe(false);
    expect(isCronAuthorized(secret, secret)).toBe(false);
    expect(isCronAuthorized(null, secret)).toBe(false);
  });

  it("refuses everything when the secret is missing or too short", () => {
    expect(isCronAuthorized("Bearer ", undefined)).toBe(false);
    expect(isCronAuthorized("Bearer short", "short")).toBe(false);
  });

  it("computes cutoffs", () => {
    expect(hoursBefore(new Date("2026-12-10T12:00:00Z"), 12)).toBe("2026-12-10T00:00:00.000Z");
  });
});

describe("demo week", () => {
  it("fills seven days ending today, and only meals already past today", () => {
    const { meals, weights } = demoWeek("2026-12-10", 14);
    expect(demoWeek("2026-12-10", 8).meals.filter((m) => m.local_date === "2026-12-10")).toHaveLength(1);
    const dates = [...new Set(meals.map((m) => m.local_date))];
    expect(dates).toHaveLength(DEMO_DAYS);
    expect(dates[0]).toBe("2026-12-04");
    expect(dates.at(-1)).toBe("2026-12-10");
    expect(meals.filter((m) => m.local_date === "2026-12-10").map((m) => m.meal_type)).toEqual(["breakfast", "lunch"]);
    expect(weights.every((w) => w.local_date <= "2026-12-10")).toBe(true);
  });

  it("leaves today empty early in the morning", () => {
    const { meals } = demoWeek("2026-12-10", 5.5);
    expect(meals.some((m) => m.local_date === "2026-12-10")).toBe(false);
  });

  it("keeps past days near the targets and valid for the database", () => {
    const { meals, weights } = demoWeek("2026-12-10", 23);
    for (const date of [...new Set(meals.map((m) => m.local_date))]) {
      const kcal = sumItems(meals.filter((m) => m.local_date === date).flatMap((m) => m.items)).kcal;
      expect(kcal).toBeGreaterThan(DEMO_PROFILE.target_kcal * 0.7);
      expect(kcal).toBeLessThan(DEMO_PROFILE.target_kcal * 1.3);
    }
    for (const item of meals.flatMap((m) => m.items)) {
      expect(item.kcal).toBeGreaterThan(0);
      expect(item.kcal).toBeLessThanOrEqual(3000);
      expect(item.name.length).toBeLessThanOrEqual(200);
    }
    expect(meals.filter((m) => m.source === "manual").every((m) => m.items.every((i) => i.ai_confidence === null))).toBe(true);
    expect(weights.length).toBe(5);
  });

  it("adds two strength sessions, a run and, after 8 am, today's walk", () => {
    const { workouts } = demoWeek("2026-12-10", 14);
    expect(workouts.map((w) => [w.local_date, w.cardio?.exercise ?? "strength"])).toEqual([
      ["2026-12-05", "strength"],
      ["2026-12-07", "Running"],
      ["2026-12-09", "strength"],
      ["2026-12-10", "Walking"],
    ]);
    expect(demoWeek("2026-12-10", 7.5).workouts.some((w) => w.local_date === "2026-12-10")).toBe(false);

    for (const w of workouts) {
      if (w.cardio) {
        // Cardio calories sit on the entry, as when the app logs cardio.
        expect(w.kcal_burned).toBeNull();
        expect(w.sets).toEqual([]);
        expect(w.cardio.kcal_burned).toBeGreaterThan(50);
        expect(w.cardio.distance_km! / (w.cardio.duration_min / 60)).toBeCloseTo(w.cardio.speed_kmh!, 1);
      } else {
        expect(w.kcal_burned).toBeGreaterThan(150);
        expect(w.sets.length).toBeGreaterThanOrEqual(9);
      }
    }
    // A 5 km run in 32 min (9.4 km/h) at about 68 kg: MET ≈ 8.8, so about 320 kcal.
    const run = workouts[1].cardio!;
    // Plate-friendly weights in either unit: 50 kg, or 110 lb stored as kg.
    expect(workouts[2].sets[0].weight_kg).toBe(50);
    const imperial = demoWeek("2026-12-10", 14, "imperial").workouts[2].sets[0].weight_kg;
    expect(liftFromKg(imperial, "imperial")).toBe(110);
    expect(run.kcal_burned).toBeGreaterThan(280);
    expect(run.kcal_burned).toBeLessThan(360);
  });

  it("earns progress from the sample week: a 7-day streak, a level and badges", () => {
    const week = demoWeek("2026-12-10", 14);
    const p = demoProgress(week);
    expect(currentStreak(p, "2026-12-10")).toBe(7);
    expect(p.activeDays).toHaveLength(7);
    expect(p.today.day).toBe("2026-12-10");
    expect(p.today.counts).toEqual({ weigh_in: 1, meal: 2, workout: 1 });
    expect(p.totalEvents).toBe(week.meals.length + week.weights.length + week.workouts.length);
    // Level 3, a meal and a workout short of level 4, so a guest can level up in the demo.
    expect(levelInfo(p.xp)).toMatchObject({ level: 3, needed: 300 });
    expect(levelInfo(p.xp).needed - levelInfo(p.xp).into).toBeLessThanOrEqual(35);
    expect(Object.keys(p.badges).sort()).toEqual(
      ["first-bite", "first-rep", "on-a-roll", "on-the-scale", "warm-up", "week-strong"].sort(),
    );
    // Early in the morning, today has only the weigh-in.
    expect(demoProgress(demoWeek("2026-12-10", 5.5)).today.counts).toEqual({ weigh_in: 1 });
  });

  it("is deterministic and sets a sensible age", () => {
    expect(demoWeek("2026-12-10", 12)).toEqual(demoWeek("2026-12-10", 12));
    expect(demoBirthYear("2026-12-10")).toBe(1994);
  });
});

describe("time zones", () => {
  it("accepts IANA names and rejects junk", () => {
    expect(isValidTimeZone("Europe/London")).toBe(true);
    expect(isValidTimeZone("America/Los_Angeles")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);
    expect(isValidTimeZone(42)).toBe(false);
  });
});
