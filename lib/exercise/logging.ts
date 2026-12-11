// Logging after the fact and cardio: validation and the calorie maths, shared
// by the forms (for the preview) and the server actions (which recompute).

import { z } from "zod";
import { solveCardio } from "./cardio";
import { cardioMet, kcalBurned, type MetSource } from "./met";
import { MAX_DURATION_MIN } from "./session";

const uuid = z.string().uuid();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const duration = z.number().min(1).max(MAX_DURATION_MIN);
const kcal = z.number().int().min(0).max(10000).nullable();

export const pastWorkoutSchema = z.object({ localDate: isoDate, durationMin: duration });

export const workoutDetailsSchema = z.object({
  workoutId: uuid,
  localDate: isoDate,
  durationMin: duration,
  kcalOverride: kcal,
});

export const cardioSchema = z.object({
  /** Set when editing an existing cardio workout. */
  workoutId: uuid.nullable(),
  exerciseId: uuid,
  localDate: isoDate,
  durationMin: duration,
  distanceKm: z.number().gt(0).max(1000).nullable(),
  speedKmh: z.number().gt(0).max(100).nullable(),
  kcalOverride: kcal,
});
export type CardioInput = z.infer<typeof cardioSchema>;

export type CardioResult = {
  durationMin: number;
  distanceKm: number | null;
  speedKmh: number | null;
  met: number | null;
  kcal: number;
};

/**
 * Fills in the missing value (distance from speed or speed from distance)
 * and estimates kcal with the MET for that speed. Duration alone uses the
 * exercise's own MET. Returns null when the solved values are out of range.
 */
export function computeCardio(
  exercise: MetSource,
  input: { durationMin: number; distanceKm: number | null; speedKmh: number | null },
  weightKg: number | null,
): CardioResult | null {
  let distanceKm: number | null = null;
  let speedKmh: number | null = null;
  if (input.distanceKm != null || input.speedKmh != null) {
    const solved = solveCardio(input);
    if (!solved) return null;
    distanceKm = solved.distanceKm;
    speedKmh = solved.speedKmh;
    if (distanceKm > 1000 || speedKmh > 100) return null;
  }
  const met = cardioMet(exercise, speedKmh);
  return { durationMin: input.durationMin, distanceKm, speedKmh, met, kcal: kcalBurned(met, weightKg, input.durationMin) };
}

/** A workout's calories: strength (override, else estimate) plus each cardio entry's. */
export function workoutKcal(
  workout: { kcal_burned: number | null; kcal_override: number | null },
  entries: readonly { kcal_burned: number | null; kcal_override: number | null }[] = [],
): number {
  let total = workout.kcal_override ?? workout.kcal_burned ?? 0;
  for (const e of entries) total += e.kcal_override ?? e.kcal_burned ?? 0;
  return Math.round(total);
}

/**
 * Timestamps for a workout logged after the fact: it "ended" when it was
 * logged and started `durationMin` before. The diary uses local_date, so
 * these only need to be consistent (ended_at >= started_at).
 */
export function loggedTimes(durationMin: number, now = new Date()): { startedAt: string; endedAt: string } {
  return {
    startedAt: new Date(now.getTime() - durationMin * 60_000).toISOString(),
    endedAt: now.toISOString(),
  };
}
