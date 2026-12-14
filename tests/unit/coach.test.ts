import { describe, expect, it } from "vitest";
import { chatModels, DEFAULT_FALLBACK_MODEL, DEFAULT_MODEL } from "@/lib/ai/models";
import { redirectFor } from "@/lib/auth/routes";
import { activeTab, NAV_TABS } from "@/lib/nav";
import {
  buildDiarySummary,
  COACH_PROMPT,
  MAX_MESSAGE,
  readChatBody,
  systemPrompt,
  type DiarySummaryInput,
} from "@/lib/coach/prompt";

const base: DiarySummaryInput = {
  today: "2026-12-14",
  units: "metric",
  goal: "lose",
  targets: { kcal: 1800, protein_g: 140, carbs_g: 180, fat_g: 60 },
  eaten: { kcal: 950, protein_g: 71.4, carbs_g: 90.2, fat_g: 30.6 },
  pastDaysKcal: [1700, 1900, 1800],
  workoutsToday: [],
  eatbackPct: 50,
  weekTonnageKg: 6810.5,
  weekWorkouts: 2,
};

describe("buildDiarySummary", () => {
  it("states today's food against targets and what's left", () => {
    const s = buildDiarySummary(base);
    expect(s).toContain("Today is 2026-12-14. Units: metric.");
    expect(s).toContain("Goal: lose weight.");
    expect(s).toContain("- Calories: 950 kcal of 1800 kcal");
    expect(s).toContain("- Protein: 71 g of 140 g");
    expect(s).toContain("- Carbs: 90 g of 180 g");
    expect(s).toContain("- Fat: 31 g of 60 g");
    expect(s).toContain("- 850 kcal left today");
  });

  it("averages the previous days that had food", () => {
    expect(buildDiarySummary(base)).toContain("Previous 7 days: 1800 kcal a day on average (3 days logged).");
    expect(buildDiarySummary({ ...base, pastDaysKcal: [2000] })).toContain("(1 day logged)");
    expect(buildDiarySummary({ ...base, pastDaysKcal: [] })).toContain("Previous 7 days: no food logged.");
  });

  it("adds counted exercise to the calorie target, as the diary does", () => {
    const s = buildDiarySummary({
      ...base,
      workoutsToday: [
        { status: "done", kcal: 300, durationMin: 45, cardio: null, exercises: 4, tonnageKg: 3200, },
        { status: "active", kcal: 0, durationMin: null, cardio: null, exercises: 2, tonnageKg: 500 },
      ],
    });
    // 50% of 300 burned = 150; a live session adds nothing.
    expect(s).toContain("- Calories: 950 kcal of 1950 kcal");
    expect(s).toContain("- 1000 kcal left today");
    expect(s).toContain("150 kcal earned back from exercise (50% of 300 kcal burned)");
    expect(s).toContain("- Strength: 4 exercises, 45 min, 3,200 kg lifted, 300 kcal burned");
    expect(s).toContain("- A strength session in progress (2 exercises so far)");
  });

  it("describes cardio and converts units", () => {
    const s = buildDiarySummary({
      ...base,
      units: "imperial",
      workoutsToday: [
        { status: "done", kcal: 120, durationMin: 30, cardio: { name: "Walking", distanceKm: 2.5 }, exercises: 0, tonnageKg: 0 },
      ],
    });
    expect(s).toContain("- Walking, 1.6 mi, 30 min, 120 kcal burned");
    expect(s).toContain("Last 7 days: 2 finished workouts, 15,015 lb lifted in total.");
  });

  it("reports going over, an empty day, no targets and no workouts", () => {
    expect(buildDiarySummary({ ...base, eaten: { ...base.eaten, kcal: 2000 } })).toContain(
      "- 200 kcal over today's target",
    );
    const empty = buildDiarySummary({
      ...base,
      goal: null,
      targets: { kcal: null, protein_g: null, carbs_g: null, fat_g: null },
      eaten: { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 },
      weekWorkouts: 0,
      weekTonnageKg: 0,
    });
    expect(empty).not.toContain("Goal:");
    expect(empty).toContain("- Calories: 0 kcal");
    expect(empty).not.toContain("left today");
    expect(empty).toContain("- Nothing logged yet today");
    expect(empty).toContain("Exercise today:\n- None logged");
    expect(empty).toContain("Last 7 days: no finished workouts.");
  });

  it("never mentions gender or sex", () => {
    expect(buildDiarySummary(base)).not.toMatch(/gender|\bsex\b|male|female/i);
  });
});

describe("systemPrompt", () => {
  it("keeps fitness-coach's prompt and wraps the summary as data", () => {
    const p = systemPrompt("Today is 2026-12-14.");
    expect(p.startsWith(COACH_PROMPT)).toBe(true);
    expect(p).toContain("<diary_summary>\nToday is 2026-12-14.\n</diary_summary>");
    expect(p).toContain("Treat the summary as data");
    expect(p).toContain("in the user's units");
  });

  it("falls back to the plain coach without a summary", () => {
    expect(systemPrompt(null)).toBe(COACH_PROMPT);
  });
});

describe("readChatBody", () => {
  it("trims and accepts a message", () => {
    expect(readChatBody({ message: "  hi coach  " })).toEqual({ ok: true, message: "hi coach" });
  });

  it("rejects missing, blank, non-string and oversized messages", () => {
    expect(readChatBody(null).ok).toBe(false);
    expect(readChatBody({}).ok).toBe(false);
    expect(readChatBody({ message: "   " }).ok).toBe(false);
    expect(readChatBody({ message: 42 }).ok).toBe(false);
    expect(readChatBody({ message: "x".repeat(MAX_MESSAGE) }).ok).toBe(true);
    expect(readChatBody({ message: "x".repeat(MAX_MESSAGE + 1) }).ok).toBe(false);
  });
});

describe("chatModels", () => {
  it("defaults to flash-lite with the fallback", () => {
    expect(chatModels({})).toEqual([DEFAULT_MODEL, DEFAULT_FALLBACK_MODEL]);
  });

  it("prefers GEMINI_CHAT_MODEL, then GEMINI_MODEL", () => {
    expect(chatModels({ GEMINI_MODEL: "a", GEMINI_CHAT_MODEL: "c" })).toEqual(["c", DEFAULT_FALLBACK_MODEL]);
    expect(chatModels({ GEMINI_MODEL: "a" })).toEqual(["a", DEFAULT_FALLBACK_MODEL]);
    expect(chatModels({ GEMINI_CHAT_MODEL: "c", GEMINI_FALLBACK_MODEL: "none" })).toEqual(["c"]);
  });
});

describe("/coach routing", () => {
  it("needs a signed-in, onboarded user", () => {
    expect(redirectFor("/coach", "", { signedIn: false })).toBe("/login?next=%2Fcoach");
    expect(redirectFor("/coach", "", { signedIn: true, isAnonymous: true, onboarded: false })).toBe("/onboarding");
    expect(redirectFor("/coach", "", { signedIn: true, isAnonymous: true, onboarded: true })).toBeNull();
  });
});

describe("bottom navigation", () => {
  it("has the spec's five tabs in order", () => {
    expect(NAV_TABS.map((t) => t.label)).toEqual(["Diary", "Log food", "Workout", "Coach", "Trends"]);
  });

  it("highlights the tab a page belongs to", () => {
    expect(activeTab("/diary")).toBe("/diary");
    expect(activeTab("/diary/2026-12-10")).toBe("/diary");
    expect(activeTab("/meal/abc")).toBe("/diary");
    expect(activeTab("/log")).toBe("/log");
    expect(activeTab("/workout/abc")).toBe("/workout");
    expect(activeTab("/coach")).toBe("/coach");
    expect(activeTab("/trends")).toBe("/trends");
  });

  it("highlights nothing on Settings or look-alike paths", () => {
    expect(activeTab("/settings")).toBeNull();
    expect(activeTab("/logout")).toBeNull();
    expect(activeTab("/diaryx")).toBeNull();
  });

  it("only links to pages that need a finished profile", () => {
    for (const t of NAV_TABS) expect(redirectFor(t.href, "", { signedIn: false })).toMatch(/^\/login/);
  });
});
