import "server-only";
import type { Session } from "@/lib/supabase/session";
import { workoutKcal } from "./logging";
import { type PrefillSet, type SessionSet } from "./session";
import { tonnage } from "./tonnage";

export type CardioEntryView = {
  id: string;
  exerciseId: string;
  durationMin: number | null;
  distanceKm: number | null;
  speedKmh: number | null;
  kcalBurned: number | null;
  kcalOverride: number | null;
};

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
  cardio: CardioEntryView[];
};

export type WorkoutSummary = {
  id: string;
  localDate: string;
  status: "active" | "done";
  durationMin: number | null;
  kcal: number;
  /** Cardio-only workouts show the activity; the rest show strength totals. */
  cardio: { name: string; distanceKm: number | null } | null;
  exercises: number;
  tonnageKg: number;
};

const SET_COLUMNS = "id, exercise_id, position, set_no, reps, weight_kg, done";
const WORKOUT_COLUMNS = "id, local_date, started_at, ended_at, status, duration_min, kcal_burned, kcal_override";
const CARDIO_COLUMNS = "id, workout_id, exercise_id, duration_min, distance_km, speed_kmh, kcal_burned, kcal_override";

type CardioRow = {
  id: string;
  workout_id: string;
  exercise_id: string;
  duration_min: number | string | null;
  distance_km: number | string | null;
  speed_kmh: number | string | null;
  kcal_burned: number | string | null;
  kcal_override: number | string | null;
};

const toCardio = (c: CardioRow): CardioEntryView => ({
  id: c.id,
  exerciseId: c.exercise_id,
  durationMin: num(c.duration_min),
  distanceKm: num(c.distance_km),
  speedKmh: num(c.speed_kmh),
  kcalBurned: num(c.kcal_burned),
  kcalOverride: num(c.kcal_override),
});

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
  const [{ data: w }, { data: sets }, { data: cardio }] = await Promise.all([
    supabase.from("workouts").select(WORKOUT_COLUMNS).eq("id", id).maybeSingle(),
    supabase.from("workout_sets").select(SET_COLUMNS).eq("workout_id", id).order("position").order("set_no"),
    supabase.from("cardio_entries").select(CARDIO_COLUMNS).eq("workout_id", id).order("created_at"),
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
    cardio: (cardio ?? []).map(toCardio),
  };
}

type WorkoutRow = {
  id: string;
  local_date: string;
  status: string;
  duration_min: number | string | null;
  kcal_burned: number | string | null;
  kcal_override: number | string | null;
};
const SUMMARY_COLUMNS = "id, local_date, status, duration_min, kcal_burned, kcal_override";

/** Tonnage, exercise count, cardio activity and total kcal for each workout. */
async function summarize({ supabase }: Session, workouts: WorkoutRow[]): Promise<WorkoutSummary[]> {
  if (!workouts.length) return [];
  const ids = workouts.map((w) => w.id);
  const [{ data: sets }, { data: cardio }] = await Promise.all([
    supabase.from("workout_sets").select("workout_id, exercise_id, reps, weight_kg, done").in("workout_id", ids),
    supabase.from("cardio_entries").select(`${CARDIO_COLUMNS}, exercises(name)`).in("workout_id", ids),
  ]);
  return workouts.map((w) => {
    const own = (sets ?? []).filter((s) => s.workout_id === w.id).map((s) => ({ ...s, weight_kg: Number(s.weight_kg) }));
    const entries = (cardio ?? []).filter((c) => c.workout_id === w.id);
    const kcal = workoutKcal(
      { kcal_burned: num(w.kcal_burned), kcal_override: num(w.kcal_override) },
      entries.map((c) => ({ kcal_burned: num(c.kcal_burned), kcal_override: num(c.kcal_override) })),
    );
    const first = entries[0];
    return {
      id: w.id,
      localDate: w.local_date,
      status: w.status === "active" ? "active" : "done",
      durationMin: num(w.duration_min),
      kcal,
      cardio:
        first && own.length === 0
          ? { name: (first.exercises as { name: string } | null)?.name ?? "Cardio", distanceKm: num(first.distance_km) }
          : null,
      exercises: new Set(own.map((s) => s.exercise_id)).size,
      tonnageKg: tonnage(own),
    };
  });
}

/** The most recent finished workouts with their tonnage or cardio activity. */
export async function loadRecentWorkouts(session: Session, limit = 5): Promise<WorkoutSummary[]> {
  const { data } = await session.supabase
    .from("workouts")
    .select(SUMMARY_COLUMNS)
    .eq("status", "done")
    .order("local_date", { ascending: false })
    .order("started_at", { ascending: false })
    .limit(limit);
  return summarize(session, data ?? []);
}

/** Every workout on one diary day, live ones included, in the order they started. */
export async function loadDayWorkouts(session: Session, date: string): Promise<WorkoutSummary[] | null> {
  const { data, error } = await session.supabase
    .from("workouts")
    .select(SUMMARY_COLUMNS)
    .eq("local_date", date)
    .order("started_at")
    .limit(50);
  if (error) return null;
  return summarize(session, data ?? []);
}

/** Finished workouts from `from` (a local date) on, for the coach's weekly totals. */
export async function loadDoneWorkoutsSince(session: Session, from: string): Promise<WorkoutSummary[] | null> {
  const { data, error } = await session.supabase
    .from("workouts")
    .select(SUMMARY_COLUMNS)
    .eq("status", "done")
    .gte("local_date", from)
    .order("local_date")
    .limit(100);
  if (error) return null;
  return summarize(session, data ?? []);
}

/** The sets from the most recent other workout that included this exercise. */
export async function lastSetsFor({ supabase }: Session, exerciseId: string, excludeWorkoutId: string): Promise<PrefillSet[]> {
  // The latest workout by its day and start, not by when its sets were saved:
  // a session logged after the fact for an earlier day isn't "last time".
  const { data: latest } = await supabase
    .from("workouts")
    .select("id, workout_sets!inner(exercise_id)")
    .eq("workout_sets.exercise_id", exerciseId)
    .neq("id", excludeWorkoutId)
    .order("local_date", { ascending: false })
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!latest) return [];
  const { data } = await supabase
    .from("workout_sets")
    .select("reps, weight_kg")
    .eq("workout_id", latest.id)
    .eq("exercise_id", exerciseId)
    .order("set_no");
  return (data ?? []).map((s) => ({ reps: s.reps, weight_kg: Number(s.weight_kg) }));
}
