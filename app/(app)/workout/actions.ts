"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { customExerciseSchema, nameTaken, type Exercise } from "@/lib/exercise/library";
import { EXERCISE_COLUMNS, loadExercises } from "@/lib/exercise/server";
import { toExercise } from "@/lib/exercise/library";
import {
  cardioSchema,
  computeCardio,
  loggedTimes,
  pastWorkoutSchema,
  workoutDetailsSchema,
} from "@/lib/exercise/logging";
import { durationMinutes, prefillRows, strengthKcal, syncSchema, type PrefillSet } from "@/lib/exercise/session";
import { awardXp } from "@/lib/gamification/server";
import { isDiaryDate } from "@/lib/meals/dates";
import { lastSetsFor, loadActiveWorkoutId } from "@/lib/exercise/workouts";
import { loadProfile } from "@/lib/profile/server";
import { getSession, SESSION_EXPIRED, userToday } from "@/lib/supabase/session";

export type ExerciseResult = { ok: true; exercise: Exercise } | { ok: false; error: string };

const taken = (name: string) => `"${name}" is already in the list.`;

/** Creates a custom exercise for the signed-in user (RLS ties it to them). */
export async function createExercise(input: unknown): Promise<ExerciseResult> {
  const parsed = customExerciseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Enter a name and pick the options." };
  const p = parsed.data;

  const session = await getSession();
  if (!session) return { ok: false, error: SESSION_EXPIRED };

  const existing = await loadExercises(session);
  if (!existing) return { ok: false, error: "We couldn't save the exercise. Try again." };
  if (nameTaken(existing, p.name)) return { ok: false, error: taken(p.name) };

  const { data, error } = await session.supabase
    .from("exercises")
    .insert({
      user_id: session.userId,
      name: p.name,
      kind: p.kind,
      muscle_group: p.kind === "strength" ? p.muscleGroup : null,
      met: p.kind === "cardio" ? p.met : null,
    })
    .select(EXERCISE_COLUMNS)
    .single();
  if (error?.code === "23505") return { ok: false, error: taken(p.name) };
  if (error || !data) return { ok: false, error: "We couldn't save the exercise. Try again." };
  return { ok: true, exercise: toExercise(data) };
}

/** Deletes one of the user's own exercises. Built-ins are protected by RLS. */
export async function deleteExercise(id: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  if (typeof id !== "string" || id.length > 64) return { ok: false, error: "Unknown exercise." };
  const session = await getSession();
  if (!session) return { ok: false, error: SESSION_EXPIRED };

  const { data, error } = await session.supabase
    .from("exercises")
    .delete()
    .eq("id", id)
    .eq("user_id", session.userId)
    .select("id");
  // on delete restrict: logged sets or cardio still point at it.
  if (error?.code === "23503") {
    return { ok: false, error: "This exercise is in a logged workout, so it can't be deleted." };
  }
  if (error) return { ok: false, error: "We couldn't delete the exercise. Try again." };
  if (!data?.length) return { ok: false, error: "Unknown exercise." };
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Live session
// ---------------------------------------------------------------------------

type Done = { ok: true } | { ok: false; error: string };
const uuid = z.string().uuid();

/** Starts a workout, or resumes the one already active (one per user). */
export async function startWorkout(): Promise<void> {
  const session = await getSession();
  if (!session) redirect("/login?next=%2Fworkout");
  const { today } = await userToday(session);
  const { data, error } = await session.supabase
    .from("workouts")
    .insert({ user_id: session.userId, local_date: today })
    .select("id")
    .single();
  if (data) redirect(`/workout/${data.id}`);
  // 23505: workouts_one_active_per_user, so there is one to resume.
  const active = error?.code === "23505" ? await loadActiveWorkoutId(session) : null;
  redirect(active ? `/workout/${active}` : "/workout?error=start");
}

/** Sets to pre-fill for an exercise: last time's reps and weights, or one empty set. */
export async function prefillFor(
  exerciseId: unknown,
  workoutId: unknown,
): Promise<{ ok: true; sets: PrefillSet[] } | { ok: false; error: string }> {
  if (!uuid.safeParse(exerciseId).success || !uuid.safeParse(workoutId).success) {
    return { ok: false, error: "Unknown exercise." };
  }
  const session = await getSession();
  if (!session) return { ok: false, error: SESSION_EXPIRED };
  const last = await lastSetsFor(session, exerciseId as string, workoutId as string);
  return { ok: true, sets: prefillRows(last) };
}

/**
 * Autosave: upserts changed sets and deletes removed ones. RLS and the
 * composite foreign key keep every row on the user's own workout.
 */
export async function syncSets(input: unknown): Promise<Done> {
  const parsed = syncSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Some sets have values out of range." };
  const { workoutId, upserts, deletes } = parsed.data;
  const session = await getSession();
  if (!session) return { ok: false, error: SESSION_EXPIRED };

  if (upserts.length) {
    const { error } = await session.supabase
      .from("workout_sets")
      .upsert(
        upserts.map((s) => ({ ...s, workout_id: workoutId, user_id: session.userId })),
        { onConflict: "id" },
      );
    if (error) return { ok: false, error: "Couldn't save your sets." };
  }
  if (deletes.length) {
    const { error } = await session.supabase.from("workout_sets").delete().eq("workout_id", workoutId).in("id", deletes);
    if (error) return { ok: false, error: "Couldn't save your sets." };
  }
  return { ok: true };
}

const finishSchema = z.object({
  workoutId: uuid,
  kcalOverride: z.number().int().min(0).max(10000).nullable(),
});

/**
 * Finishes the active workout: ends it now and stores the duration and the
 * estimate (MET 5.0 × latest weigh-in × hours), plus the user's override.
 */
export async function finishWorkout(input: unknown): Promise<Done> {
  const parsed = finishSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Enter calories between 0 and 10,000." };
  const { workoutId, kcalOverride } = parsed.data;
  const session = await getSession();
  if (!session) return { ok: false, error: SESSION_EXPIRED };

  const { data: w } = await session.supabase
    .from("workouts")
    .select("started_at, status")
    .eq("id", workoutId)
    .maybeSingle();
  if (!w) return { ok: false, error: "Workout not found." };
  if (w.status !== "active") return { ok: true };

  const { today } = await userToday(session);
  const profile = await loadProfile(session, today);
  const now = new Date();
  const durationMin = durationMinutes(w.started_at, now);
  const { data, error } = await session.supabase
    .from("workouts")
    .update({
      status: "done",
      ended_at: now.toISOString(),
      duration_min: durationMin,
      kcal_burned: profile?.weightKg ? strengthKcal(profile.weightKg, durationMin) : null,
      kcal_override: kcalOverride,
    })
    .eq("id", workoutId)
    .eq("status", "active")
    .select("id");
  if (error) return { ok: false, error: "Couldn't finish the workout. Try again." };
  // Only the call that actually finished it earns XP (not a double tap).
  if (data?.length === 1) await awardXp(session, { kind: "workout" });
  return { ok: true };
}

/** Deletes a workout (live or finished) with its sets and cardio entries. */
export async function deleteWorkout(workoutId: unknown): Promise<Done> {
  if (!uuid.safeParse(workoutId).success) return { ok: false, error: "Workout not found." };
  const session = await getSession();
  if (!session) return { ok: false, error: SESSION_EXPIRED };
  const { data, error } = await session.supabase
    .from("workouts")
    .delete()
    .eq("id", workoutId as string)
    .select("id");
  if (error || !data?.length) return { ok: false, error: "Couldn't delete the workout. Try again." };
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Logging after the fact
// ---------------------------------------------------------------------------

const DATE_RANGE = "Pick a date in the past year, up to today.";

/** Creates a finished strength workout for a past date, then opens it to add sets. */
export async function createPastWorkout(input: unknown): Promise<{ ok: false; error: string }> {
  const parsed = pastWorkoutSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Enter a date and a duration between 1 and 1,440 minutes." };
  const { localDate, durationMin } = parsed.data;
  const session = await getSession();
  if (!session) return { ok: false, error: SESSION_EXPIRED };
  const { today } = await userToday(session);
  if (!isDiaryDate(localDate, today)) return { ok: false, error: DATE_RANGE };

  const profile = await loadProfile(session, today);
  const { startedAt, endedAt } = loggedTimes(durationMin);
  const { data, error } = await session.supabase
    .from("workouts")
    .insert({
      user_id: session.userId,
      local_date: localDate,
      started_at: startedAt,
      ended_at: endedAt,
      status: "done",
      duration_min: durationMin,
      kcal_burned: profile?.weightKg ? strengthKcal(profile.weightKg, durationMin) : null,
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "Couldn't create the workout. Try again." };
  await awardXp(session, { kind: "workout" });
  redirect(`/workout/${data.id}`);
}

/** Date, duration and calories of a finished strength workout. */
export async function updateWorkoutDetails(input: unknown): Promise<Done> {
  const parsed = workoutDetailsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the date, duration and calories." };
  const { workoutId, localDate, durationMin, kcalOverride } = parsed.data;
  const session = await getSession();
  if (!session) return { ok: false, error: SESSION_EXPIRED };
  const { today } = await userToday(session);
  if (!isDiaryDate(localDate, today)) return { ok: false, error: DATE_RANGE };

  const { data: w } = await session.supabase
    .from("workouts")
    .select("started_at, status")
    .eq("id", workoutId)
    .maybeSingle();
  if (!w) return { ok: false, error: "Workout not found." };
  if (w.status !== "done") return { ok: false, error: "Finish the workout first." };

  const profile = await loadProfile(session, today);
  const { error } = await session.supabase
    .from("workouts")
    .update({
      local_date: localDate,
      duration_min: durationMin,
      ended_at: new Date(new Date(w.started_at).getTime() + durationMin * 60_000).toISOString(),
      kcal_burned: profile?.weightKg ? strengthKcal(profile.weightKg, durationMin) : null,
      kcal_override: kcalOverride,
    })
    .eq("id", workoutId);
  if (error) return { ok: false, error: "Couldn't save the changes. Try again." };
  return { ok: true };
}

/**
 * Saves a cardio workout: one finished workout holding one cardio entry. The
 * server re-solves distance / speed and recomputes kcal from the exercise's
 * MET and the latest weigh-in; only the override comes from the user.
 */
export async function saveCardio(input: unknown): Promise<{ ok: true; workoutId: string } | { ok: false; error: string }> {
  const parsed = cardioSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the duration, distance and speed." };
  const p = parsed.data;
  const session = await getSession();
  if (!session) return { ok: false, error: SESSION_EXPIRED };
  const { today } = await userToday(session);
  if (!isDiaryDate(p.localDate, today)) return { ok: false, error: DATE_RANGE };

  const { data: row } = await session.supabase
    .from("exercises")
    .select(EXERCISE_COLUMNS)
    .eq("id", p.exerciseId)
    .maybeSingle();
  const exercise = row && toExercise(row);
  if (!exercise || exercise.kind !== "cardio") return { ok: false, error: "Pick a cardio activity." };

  const profile = await loadProfile(session, today);
  const result = computeCardio(
    { met: exercise.met, met_by_speed: exercise.metBySpeed },
    p,
    profile?.weightKg ?? null,
  );
  if (!result) return { ok: false, error: "That distance or speed is out of range." };

  const { startedAt, endedAt } = loggedTimes(result.durationMin);
  const entry = {
    exercise_id: exercise.id,
    duration_min: result.durationMin,
    distance_km: result.distanceKm,
    speed_kmh: result.speedKmh,
    kcal_burned: profile?.weightKg ? result.kcal : null,
    kcal_override: p.kcalOverride,
  };
  const FAILED = "Couldn't save the cardio. Try again.";

  if (p.workoutId) {
    const { data: w } = await session.supabase
      .from("workouts")
      .select("started_at, status")
      .eq("id", p.workoutId)
      .maybeSingle();
    if (!w || w.status !== "done") return { ok: false, error: "Workout not found." };
    const [wu, eu] = await Promise.all([
      session.supabase
        .from("workouts")
        .update({
          local_date: p.localDate,
          duration_min: result.durationMin,
          ended_at: new Date(new Date(w.started_at).getTime() + result.durationMin * 60_000).toISOString(),
        })
        .eq("id", p.workoutId),
      session.supabase.from("cardio_entries").update(entry).eq("workout_id", p.workoutId).select("id"),
    ]);
    if (wu.error || eu.error || !eu.data?.length) return { ok: false, error: FAILED };
    return { ok: true, workoutId: p.workoutId };
  }

  const { data: w, error } = await session.supabase
    .from("workouts")
    .insert({
      user_id: session.userId,
      local_date: p.localDate,
      started_at: startedAt,
      ended_at: endedAt,
      status: "done",
      duration_min: result.durationMin,
    })
    .select("id")
    .single();
  if (error || !w) return { ok: false, error: FAILED };
  const { error: entryError } = await session.supabase
    .from("cardio_entries")
    .insert({ ...entry, workout_id: w.id, user_id: session.userId });
  if (entryError) {
    // Don't leave an empty workout behind.
    await session.supabase.from("workouts").delete().eq("id", w.id);
    return { ok: false, error: FAILED };
  }
  await awardXp(session, { kind: "workout" });
  return { ok: true, workoutId: w.id };
}
