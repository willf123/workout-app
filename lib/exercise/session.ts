// Pure helpers for the live strength session: set rows, prefill, the timer
// and the Finish numbers. No React, no database.

import { z } from "zod";
import { kcalBurned, STRENGTH_MET } from "./met";

export type SessionSet = {
  id: string;
  exercise_id: string;
  position: number;
  set_no: number;
  reps: number;
  weight_kg: number;
  done: boolean;
};

export type PrefillSet = { reps: number; weight_kg: number };

/** Longest duration the workouts table accepts (24 h). */
export const MAX_DURATION_MIN = 1440;
export const MAX_SETS_PER_EXERCISE = 30;
export const MAX_EXERCISES = 40;

/**
 * The sets for a newly added exercise: last session's reps and weights (not
 * ticked), or a single empty set the first time.
 */
export function prefillRows(last: readonly PrefillSet[]): PrefillSet[] {
  const rows = last.slice(0, MAX_SETS_PER_EXERCISE).map((s) => ({ reps: s.reps, weight_kg: s.weight_kg }));
  return rows.length ? rows : [{ reps: 0, weight_kg: 0 }];
}

/** "Add set" copies the previous set's reps and weight. */
export function nextSet(previous: PrefillSet | undefined): PrefillSet {
  return previous ? { reps: previous.reps, weight_kg: previous.weight_kg } : { reps: 0, weight_kg: 0 };
}

/** Exercises in session order: by position, each with its sets by set_no. */
export function groupSets<T extends SessionSet>(sets: readonly T[]): { exerciseId: string; position: number; sets: T[] }[] {
  const byExercise = new Map<string, { exerciseId: string; position: number; sets: T[] }>();
  for (const s of sets) {
    const g = byExercise.get(s.exercise_id);
    if (g) {
      g.sets.push(s);
      g.position = Math.min(g.position, s.position);
    } else {
      byExercise.set(s.exercise_id, { exerciseId: s.exercise_id, position: s.position, sets: [s] });
    }
  }
  const groups = [...byExercise.values()].sort((a, b) => a.position - b.position);
  for (const g of groups) g.sets.sort((a, b) => a.set_no - b.set_no);
  return groups;
}

/** Set numbers 1..n in their current order, returning only the rows that changed. */
export function renumber<T extends SessionSet>(sets: readonly T[]): T[] {
  return [...sets]
    .sort((a, b) => a.set_no - b.set_no)
    .map((s, i) => (s.set_no === i + 1 ? null : { ...s, set_no: i + 1 }))
    .filter((s): s is T => s != null);
}

/** Whole minutes and seconds between two instants, capped at 24 h, to 0.1 min. */
export function durationMinutes(startedAt: string | Date, endedAt: string | Date): number {
  const ms = new Date(endedAt).getTime() - new Date(startedAt).getTime();
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  return Math.min(MAX_DURATION_MIN, Math.round(ms / 6000) / 10);
}

/** 5:07, 42:10, 1:02:03. */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** The strength estimate shown at Finish: MET 5.0 × kg × hours. */
export function strengthKcal(weightKg: number | null, minutes: number): number {
  return kcalBurned(STRENGTH_MET, weightKg, minutes);
}

const uuid = z.string().uuid();

export const sessionSetSchema = z.object({
  id: uuid,
  exercise_id: uuid,
  position: z.number().int().min(0).max(1000),
  set_no: z.number().int().min(1).max(MAX_SETS_PER_EXERCISE),
  reps: z.number().int().min(0).max(1000),
  weight_kg: z.number().min(0).max(1000),
  done: z.boolean(),
});

export const syncSchema = z.object({
  workoutId: uuid,
  upserts: z.array(sessionSetSchema).max(MAX_SETS_PER_EXERCISE * MAX_EXERCISES),
  deletes: z.array(uuid).max(MAX_SETS_PER_EXERCISE * MAX_EXERCISES),
});
export type SyncInput = z.infer<typeof syncSchema>;

/** A typed number: "" is 0, anything unparsable or negative is null. */
export function parseAmount(text: string, { integer = false } = {}): number | null {
  const t = text.trim().replace(",", ".");
  if (t === "") return 0;
  if (!/^\d*\.?\d*$/.test(t)) return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) return null;
  if (integer && !Number.isInteger(n)) return null;
  return n;
}
