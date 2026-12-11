import "server-only";
import type { Session } from "@/lib/supabase/session";
import { type PrefillSet, type SessionSet } from "./session";
import { tonnage } from "./tonnage";

export type WorkoutView = {
  id: string;
  localDate: string;
  startedAt: string;
  endedAt: string | null;
  status: "active" | "done";
  durationMin: number | null;
  kcalBurned: number | null;
  kcalOverride: number | null;
  sets: SessionSet[];
};

export type WorkoutSummary = {
  id: string;
  localDate: string;
  durationMin: number | null;
  kcal: number | null;
  exercises: number;
  tonnageKg: number;
};

const SET_COLUMNS = "id, exercise_id, position, set_no, reps, weight_kg, done";
const WORKOUT_COLUMNS = "id, local_date, started_at, ended_at, status, duration_min, kcal_burned, kcal_override";

const num = (v: number | string | null) => (v == null ? null : Number(v));

function toSets(rows: { id: string; exercise_id: string; position: number; set_no: number; reps: number; weight_kg: number | string; done: boolean }[]): SessionSet[] {
  return rows.map((s) => ({ ...s, weight_kg: Number(s.weight_kg) }));
}

/** Closes the user's workouts left active for over 12 hours (spec). */
export async function autoCloseWorkouts({ supabase }: Session): Promise<void> {
  const { error } = await supabase.rpc("auto_close_workouts");
  if (error) console.error("[workout] auto-close failed", error.message);
}

export async function loadActiveWorkoutId({ supabase }: Session): Promise<string | null> {
  const { data } = await supabase.from("workouts").select("id").eq("status", "active").maybeSingle();
  return data?.id ?? null;
}

/** A workout with its sets, or null when it doesn't exist or isn't the user's. */
export async function loadWorkout({ supabase }: Session, id: string): Promise<WorkoutView | null> {
  const [{ data: w }, { data: sets }] = await Promise.all([
    supabase.from("workouts").select(WORKOUT_COLUMNS).eq("id", id).maybeSingle(),
    supabase.from("workout_sets").select(SET_COLUMNS).eq("workout_id", id).order("position").order("set_no"),
  ]);
  if (!w) return null;
  return {
    id: w.id,
    localDate: w.local_date,
    startedAt: w.started_at,
    endedAt: w.ended_at,
    status: w.status === "done" ? "done" : "active",
    durationMin: num(w.duration_min),
    kcalBurned: num(w.kcal_burned),
    kcalOverride: num(w.kcal_override),
    sets: toSets(sets ?? []),
  };
}

/** The most recent finished workouts with their tonnage. */
export async function loadRecentWorkouts({ supabase }: Session, limit = 5): Promise<WorkoutSummary[]> {
  const { data: workouts } = await supabase
    .from("workouts")
    .select("id, local_date, duration_min, kcal_burned, kcal_override")
    .eq("status", "done")
    .order("started_at", { ascending: false })
    .limit(limit);
  if (!workouts?.length) return [];
  const { data: sets } = await supabase
    .from("workout_sets")
    .select("workout_id, exercise_id, reps, weight_kg, done")
    .in(
      "workout_id",
      workouts.map((w) => w.id),
    );
  return workouts.map((w) => {
    const own = (sets ?? []).filter((s) => s.workout_id === w.id).map((s) => ({ ...s, weight_kg: Number(s.weight_kg) }));
    return {
      id: w.id,
      localDate: w.local_date,
      durationMin: num(w.duration_min),
      kcal: num(w.kcal_override) ?? num(w.kcal_burned),
      exercises: new Set(own.map((s) => s.exercise_id)).size,
      tonnageKg: tonnage(own),
    };
  });
}

/** The sets from the most recent other workout that included this exercise. */
export async function lastSetsFor({ supabase }: Session, exerciseId: string, excludeWorkoutId: string): Promise<PrefillSet[]> {
  const { data: latest } = await supabase
    .from("workout_sets")
    .select("workout_id")
    .eq("exercise_id", exerciseId)
    .neq("workout_id", excludeWorkoutId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!latest) return [];
  const { data } = await supabase
    .from("workout_sets")
    .select("reps, weight_kg")
    .eq("workout_id", latest.workout_id)
    .eq("exercise_id", exerciseId)
    .order("set_no");
  return (data ?? []).map((s) => ({ reps: s.reps, weight_kg: Number(s.weight_kg) }));
}
