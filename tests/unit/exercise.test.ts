import { describe, expect, it } from "vitest";
import { solveCardio } from "@/lib/exercise/cardio";
import { CATALOG, catalogSeedSql, MUSCLE_GROUPS } from "@/lib/exercise/catalog";
import { cardioMet, kcalBurned, metForSpeed, STRENGTH_MET } from "@/lib/exercise/met";
import { sessionTonnage, tonnage } from "@/lib/exercise/tonnage";
import { fromKm, LIFT_STEP, liftFromKg, liftToKg, toKm } from "@/lib/exercise/units";
import {
  customExerciseSchema,
  type Exercise,
  groupExercises,
  matches,
  nameTaken,
  toExercise,
} from "@/lib/exercise/library";
import {
  durationMinutes,
  formatElapsed,
  groupSets,
  nextSet,
  parseAmount,
  prefillRows,
  renumber,
  sessionSetSchema,
  type SessionSet,
  strengthKcal,
  syncSchema,
} from "@/lib/exercise/session";
import {
  cardioSchema,
  computeCardio,
  loggedTimes,
  pastWorkoutSchema,
  workoutDetailsSchema,
  workoutKcal,
} from "@/lib/exercise/logging";
import { lbToKg } from "@/lib/units";

const byName = (name: string) => {
  const e = CATALOG.find((x) => x.name === name);
  if (!e) throw new Error(`missing ${name}`);
  return e;
};
const MPH = 1.609344;

describe("metForSpeed", () => {
  const table = [
    { speed_kmh: 10, met: 10 },
    { speed_kmh: 6, met: 6 },
    { speed_kmh: 8, met: 9 },
  ];

  it("returns a row's MET at its exact speed, whatever the table order", () => {
    expect(metForSpeed(table, 8)).toBe(9);
    expect(metForSpeed(table, 6)).toBe(6);
  });

  it("interpolates between rows", () => {
    expect(metForSpeed(table, 7)).toBe(7.5);
    expect(metForSpeed(table, 9)).toBe(9.5);
  });

  it("clamps below and above the table instead of extrapolating", () => {
    expect(metForSpeed(table, 1)).toBe(6);
    expect(metForSpeed(table, 0)).toBe(6);
    expect(metForSpeed(table, 40)).toBe(10);
  });

  it("returns null for an empty table or a non-number", () => {
    expect(metForSpeed([], 8)).toBeNull();
    expect(metForSpeed(table, Number.NaN)).toBeNull();
  });

  it("handles a one-row table", () => {
    expect(metForSpeed([{ speed_kmh: 5, met: 4 }], 12)).toBe(4);
  });
});

describe("Compendium tables", () => {
  it("running at 6 mph is about MET 9.2 (between the 5.5–5.8 and 6.0–6.3 rows)", () => {
    const met = cardioMet(byName("Running"), 6 * MPH);
    expect(met).toBeGreaterThan(9.0);
    expect(met).toBeLessThanOrEqual(9.3);
  });

  it("running at a listed single speed returns the Compendium value", () => {
    expect(cardioMet(byName("Running"), 7 * MPH)).toBe(11.0);
    expect(cardioMet(byName("Running"), 10 * MPH)).toBe(14.8);
  });

  it("walking at 2.5 mph is MET 3.0", () => {
    expect(cardioMet(byName("Walking"), 2.5 * MPH)).toBe(3.0);
  });

  it("uses the fixed MET when there is no speed or no table", () => {
    expect(cardioMet(byName("Running"), null)).toBe(10.5);
    expect(cardioMet(byName("Elliptical"), 9)).toBe(5.0);
  });

  it("every speed table rises with speed", () => {
    for (const e of CATALOG) {
      if (!e.met_by_speed) continue;
      for (let i = 1; i < e.met_by_speed.length; i++) {
        expect(e.met_by_speed[i].speed_kmh, e.name).toBeGreaterThan(e.met_by_speed[i - 1].speed_kmh);
        expect(e.met_by_speed[i].met, e.name).toBeGreaterThanOrEqual(e.met_by_speed[i - 1].met);
      }
    }
  });
});

describe("kcalBurned", () => {
  it("is MET × kg × hours, rounded", () => {
    expect(kcalBurned(10, 80, 60)).toBe(800);
    expect(kcalBurned(STRENGTH_MET, 81.6, 45)).toBe(306);
  });

  it("a 30-minute 6 mph run for a 180 lb person is about 375 kcal with 2024 METs", () => {
    const met = cardioMet(byName("Running"), 6 * MPH);
    const kcal = kcalBurned(met, lbToKg(180), 30);
    expect(kcal).toBeGreaterThanOrEqual(370);
    expect(kcal).toBeLessThanOrEqual(380);
  });

  it("is 0 when anything is missing or not positive", () => {
    expect(kcalBurned(null, 80, 30)).toBe(0);
    expect(kcalBurned(8, null, 30)).toBe(0);
    expect(kcalBurned(8, 80, 0)).toBe(0);
    expect(kcalBurned(8, -1, 30)).toBe(0);
    expect(kcalBurned(Number.NaN, 80, 30)).toBe(0);
  });
});

describe("tonnage", () => {
  it("sums reps × weight over completed sets only", () => {
    expect(
      tonnage([
        { reps: 10, weight_kg: 60, done: true },
        { reps: 8, weight_kg: 70, done: true },
        { reps: 6, weight_kg: 80, done: false },
      ]),
    ).toBe(1160);
  });

  it("equals sets × reps × weight when every set is the same", () => {
    const sets = Array.from({ length: 3 }, () => ({ reps: 5, weight_kg: 100, done: true }));
    expect(tonnage(sets)).toBe(3 * 5 * 100);
  });

  it("ignores bodyweight (0 kg) and empty sets, and avoids float noise", () => {
    expect(tonnage([{ reps: 12, weight_kg: 0, done: true }])).toBe(0);
    expect(tonnage([{ reps: 3, weight_kg: 0.1, done: true }])).toBe(0.3);
  });

  it("splits by exercise and totals the session", () => {
    const { byExercise, total } = sessionTonnage([
      { exercise_id: "a", reps: 5, weight_kg: 100, done: true },
      { exercise_id: "b", reps: 10, weight_kg: 20, done: true },
      { exercise_id: "a", reps: 5, weight_kg: 102.5, done: true },
      { exercise_id: "b", reps: 10, weight_kg: 20, done: false },
    ]);
    expect(byExercise.get("a")).toBe(1012.5);
    expect(byExercise.get("b")).toBe(200);
    expect(total).toBe(1212.5);
  });
});

describe("solveCardio", () => {
  it("speed from duration and distance", () => {
    expect(solveCardio({ durationMin: 30, distanceKm: 5, speedKmh: null })).toEqual({
      durationMin: 30,
      distanceKm: 5,
      speedKmh: 10,
    });
  });

  it("distance from duration and speed", () => {
    expect(solveCardio({ durationMin: 45, distanceKm: null, speedKmh: 8 })?.distanceKm).toBe(6);
  });

  it("duration from distance and speed", () => {
    expect(solveCardio({ durationMin: null, distanceKm: 10, speedKmh: 12 })?.durationMin).toBe(50);
  });

  it("with all three, keeps duration and distance and recalculates speed", () => {
    expect(solveCardio({ durationMin: 60, distanceKm: 9, speedKmh: 99 })?.speedKmh).toBe(9);
  });

  it("returns null with fewer than two usable values", () => {
    expect(solveCardio({ durationMin: 30, distanceKm: null, speedKmh: null })).toBeNull();
    expect(solveCardio({ durationMin: 30, distanceKm: 0, speedKmh: null })).toBeNull();
    expect(solveCardio({ durationMin: null, distanceKm: -2, speedKmh: 8 })).toBeNull();
  });
});

describe("lifting weight units", () => {
  it("lb round-trips through kg storage on 2.5 lb steps", () => {
    for (let lb = 0; lb <= 600; lb += LIFT_STEP.imperial) {
      expect(liftFromKg(liftToKg(lb, "imperial"), "imperial")).toBe(lb);
    }
  });

  it("kg stays as typed on 1.25 kg steps", () => {
    for (let kg = 0; kg <= 300; kg += LIFT_STEP.metric) {
      expect(liftFromKg(liftToKg(kg, "metric"), "metric")).toBe(kg);
    }
  });

  it("converts 225 lb to 102.06 kg", () => {
    expect(liftToKg(225, "imperial")).toBe(102.06);
  });

  it("converts distances and speeds", () => {
    expect(toKm(3.1, "imperial")).toBe(4.99);
    expect(fromKm(10, "imperial")).toBe(6.21);
    expect(toKm(5, "metric")).toBe(5);
  });
});

describe("catalog", () => {
  it("has about 80 exercises with unique names", () => {
    expect(CATALOG.length).toBeGreaterThanOrEqual(75);
    const names = CATALOG.map((e) => e.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });

  it("strength has a muscle group and no MET; cardio has a MET", () => {
    for (const e of CATALOG) {
      if (e.kind === "strength") {
        expect(MUSCLE_GROUPS, e.name).toContain(e.muscle_group);
        expect(e.met, e.name).toBeNull();
        expect(e.met_by_speed, e.name).toBeNull();
      } else {
        expect(e.met, e.name).toBeGreaterThan(0);
        expect(e.met!, e.name).toBeLessThanOrEqual(30);
      }
    }
  });

  it("fits the table's column limits", () => {
    for (const e of CATALOG) {
      expect(e.name.length).toBeLessThanOrEqual(100);
      for (const row of e.met_by_speed ?? []) {
        expect(row.met).toBeLessThanOrEqual(30);
        expect(row.speed_kmh).toBeGreaterThan(0);
      }
    }
  });

  it("matches the seed migration", async () => {
    await expect(catalogSeedSql()).toMatchFileSnapshot(
      "../../supabase/migrations/20261211000100_exercise_catalog.sql",
    );
  });
});

describe("exercise library", () => {
  const ex = (name: string, extra: Partial<Exercise> = {}): Exercise => ({
    id: name,
    name,
    kind: "strength",
    muscleGroup: "chest",
    met: null,
    metBySpeed: null,
    custom: false,
    ...extra,
  });
  const list = [
    ex("Push-up"),
    ex("Bench press"),
    ex("Dumbbell row", { muscleGroup: "back" }),
    ex("Running", { kind: "cardio", muscleGroup: null, met: 10.5 }),
    ex("Sled push", { muscleGroup: "legs", custom: true }),
  ];

  it("search ignores case and punctuation and needs every word", () => {
    expect(matches(list[0], "PUSHUP")).toBe(true);
    expect(matches(list[2], "row db")).toBe(false);
    expect(matches(list[2], "dumb row")).toBe(true);
    expect(matches(list[1], "chest")).toBe(true);
    expect(matches(list[1], "  ")).toBe(true);
    expect(matches(ex("Crunch", { muscleGroup: "core" }), "run")).toBe(false);
    expect(matches(list[3], "run")).toBe(true);
  });

  it("groups in catalog order with names A–Z, cardio last", () => {
    const groups = groupExercises(list, "", "all");
    expect(groups.map((g) => g.label)).toEqual(["Chest", "Back", "Legs", "Cardio"]);
    expect(groups[0].items.map((e) => e.name)).toEqual(["Bench press", "Push-up"]);
  });

  it("filters by group, cardio and the user's own", () => {
    expect(groupExercises(list, "", "back").flatMap((g) => g.items.map((e) => e.name))).toEqual(["Dumbbell row"]);
    expect(groupExercises(list, "", "cardio").flatMap((g) => g.items.map((e) => e.name))).toEqual(["Running"]);
    expect(groupExercises(list, "", "mine").flatMap((g) => g.items.map((e) => e.name))).toEqual(["Sled push"]);
    expect(groupExercises(list, "zzz", "all")).toEqual([]);
  });

  it("maps rows, ignoring junk in the speed table", () => {
    const e = toExercise({
      id: "1",
      user_id: null,
      name: "Running",
      kind: "cardio",
      muscle_group: "chest",
      met: 10.5,
      met_by_speed: [{ speed_kmh: 8, met: 8.5 }, { speed_kmh: "x" }, null],
    });
    expect(e).toMatchObject({ kind: "cardio", muscleGroup: null, custom: false });
    expect(e.metBySpeed).toEqual([{ speed_kmh: 8, met: 8.5 }]);
    expect(toExercise({ ...e, user_id: "u", kind: "strength", muscle_group: "nope", met_by_speed: null }))
      .toMatchObject({ muscleGroup: null, custom: true, metBySpeed: null });
  });

  it("validates custom exercises", () => {
    expect(customExerciseSchema.safeParse({ kind: "strength", name: " Sled push ", muscleGroup: "legs" }).data?.name)
      .toBe("Sled push");
    expect(customExerciseSchema.safeParse({ kind: "strength", name: "X", muscleGroup: "neck" }).success).toBe(false);
    expect(customExerciseSchema.safeParse({ kind: "cardio", name: "Boxing", met: 8 }).success).toBe(true);
    expect(customExerciseSchema.safeParse({ kind: "cardio", name: "Boxing", met: 99 }).success).toBe(false);
    expect(customExerciseSchema.safeParse({ kind: "cardio", name: "   ", met: 5 }).success).toBe(false);
  });

  it("treats names as taken case-insensitively, built-ins included", () => {
    expect(nameTaken(list, " bench PRESS ")).toBe(true);
    expect(nameTaken(list, "Bench press 2")).toBe(false);
  });
});

describe("live session helpers", () => {
  const set = (id: string, exercise_id: string, position: number, set_no: number, extra: Partial<SessionSet> = {}): SessionSet => ({
    id, exercise_id, position, set_no, reps: 5, weight_kg: 100, done: false, ...extra,
  });

  it("prefills from last session, not ticked, or one empty set the first time", () => {
    expect(prefillRows([{ reps: 8, weight_kg: 60 }, { reps: 6, weight_kg: 65 }])).toEqual([
      { reps: 8, weight_kg: 60 },
      { reps: 6, weight_kg: 65 },
    ]);
    expect(prefillRows([])).toEqual([{ reps: 0, weight_kg: 0 }]);
    expect(prefillRows(Array.from({ length: 50 }, () => ({ reps: 1, weight_kg: 1 })))).toHaveLength(30);
  });

  it("a new set copies the previous one", () => {
    expect(nextSet({ reps: 10, weight_kg: 42.5 })).toEqual({ reps: 10, weight_kg: 42.5 });
    expect(nextSet(undefined)).toEqual({ reps: 0, weight_kg: 0 });
  });

  it("groups sets by exercise in session order", () => {
    const groups = groupSets([set("1", "b", 1, 2), set("2", "a", 0, 1), set("3", "b", 1, 1)]);
    expect(groups.map((g) => g.exerciseId)).toEqual(["a", "b"]);
    expect(groups[1].sets.map((s) => s.id)).toEqual(["3", "1"]);
  });

  it("renumbers after a delete and returns only changed rows", () => {
    const changed = renumber([set("1", "a", 0, 1), set("3", "a", 0, 3), set("4", "a", 0, 4)]);
    expect(changed.map((s) => [s.id, s.set_no])).toEqual([["3", 2], ["4", 3]]);
  });

  it("measures duration in minutes, capped at 24 hours", () => {
    expect(durationMinutes("2026-12-11T10:00:00Z", "2026-12-11T10:45:30Z")).toBe(45.5);
    expect(durationMinutes("2026-12-11T10:00:00Z", "2026-12-11T09:00:00Z")).toBe(0);
    expect(durationMinutes("2026-12-10T00:00:00Z", "2026-12-12T00:00:00Z")).toBe(1440);
  });

  it("formats the timer", () => {
    expect(formatElapsed(307_000)).toBe("5:07");
    expect(formatElapsed(3_723_000)).toBe("1:02:03");
    expect(formatElapsed(-5)).toBe("0:00");
  });

  it("estimates strength kcal at MET 5.0", () => {
    expect(strengthKcal(80, 60)).toBe(400);
    expect(strengthKcal(null, 60)).toBe(0);
  });

  it("parses typed amounts", () => {
    expect(parseAmount("")).toBe(0);
    expect(parseAmount("102,5")).toBe(102.5);
    expect(parseAmount("8", { integer: true })).toBe(8);
    expect(parseAmount("8.5", { integer: true })).toBeNull();
    expect(parseAmount("-1")).toBeNull();
    expect(parseAmount("abc")).toBeNull();
  });

  it("validates synced sets", () => {
    const ok = { id: crypto.randomUUID(), exercise_id: crypto.randomUUID(), position: 0, set_no: 1, reps: 5, weight_kg: 100, done: true };
    expect(syncSchema.safeParse({ workoutId: crypto.randomUUID(), upserts: [ok], deletes: [] }).success).toBe(true);
    expect(syncSchema.safeParse({ workoutId: "x", upserts: [], deletes: [] }).success).toBe(false);
    expect(sessionSetSchema.safeParse({ ...ok, reps: 2.5 }).success).toBe(false);
    expect(sessionSetSchema.safeParse({ ...ok, weight_kg: 5000 }).success).toBe(false);
  });
});

describe("logging after the fact and cardio", () => {
  const running = byName("Running");
  const elliptical = byName("Elliptical");

  it("solves speed from distance and uses that speed's MET", () => {
    // 5 km in 30 min = 10 km/h.
    const r = computeCardio(running, { durationMin: 30, distanceKm: 5, speedKmh: null }, 80)!;
    expect(r.speedKmh).toBe(10);
    expect(r.met).toBe(cardioMet(running, 10));
    expect(r.kcal).toBe(kcalBurned(r.met, 80, 30));
  });

  it("solves distance from speed", () => {
    const r = computeCardio(running, { durationMin: 45, distanceKm: null, speedKmh: 8 }, 80)!;
    expect(r.distanceKm).toBe(6);
  });

  it("duration alone uses the exercise's own MET", () => {
    const r = computeCardio(elliptical, { durationMin: 40, distanceKm: null, speedKmh: null }, 70)!;
    expect(r).toMatchObject({ distanceKm: null, speedKmh: null, met: 5.0, kcal: Math.round(5 * 70 * (40 / 60)) });
  });

  it("refuses solved values the table can't store", () => {
    expect(computeCardio(running, { durationMin: 1, distanceKm: 900, speedKmh: null }, 80)).toBeNull();
  });

  it("is 0 kcal without a weight", () => {
    expect(computeCardio(running, { durationMin: 30, distanceKm: 5, speedKmh: null }, null)!.kcal).toBe(0);
  });

  it("totals a workout's calories, overrides first", () => {
    expect(workoutKcal({ kcal_burned: 200, kcal_override: null })).toBe(200);
    expect(workoutKcal({ kcal_burned: 200, kcal_override: 250 })).toBe(250);
    expect(
      workoutKcal({ kcal_burned: null, kcal_override: null }, [
        { kcal_burned: 300, kcal_override: null },
        { kcal_burned: 100, kcal_override: 120 },
      ]),
    ).toBe(420);
  });

  it("gives a logged workout consistent times", () => {
    const now = new Date("2026-12-11T12:00:00Z");
    expect(loggedTimes(45, now)).toEqual({ startedAt: "2026-12-11T11:15:00.000Z", endedAt: "2026-12-11T12:00:00.000Z" });
  });

  it("validates the forms", () => {
    const id = crypto.randomUUID();
    const ok = { workoutId: null, exerciseId: id, localDate: "2026-12-11", durationMin: 30, distanceKm: 5, speedKmh: null, kcalOverride: null };
    expect(cardioSchema.safeParse(ok).success).toBe(true);
    expect(cardioSchema.safeParse({ ...ok, durationMin: 0 }).success).toBe(false);
    expect(cardioSchema.safeParse({ ...ok, speedKmh: 120 }).success).toBe(false);
    expect(pastWorkoutSchema.safeParse({ localDate: "11/12/2026", durationMin: 30 }).success).toBe(false);
    expect(workoutDetailsSchema.safeParse({ workoutId: id, localDate: "2026-12-10", durationMin: 60, kcalOverride: 300 }).success).toBe(true);
  });
});
