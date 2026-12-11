"use server";

import { customExerciseSchema, nameTaken, toExercise, type Exercise } from "@/lib/exercise/library";
import { EXERCISE_COLUMNS, loadExercises } from "@/lib/exercise/server";
import { getSession, SESSION_EXPIRED } from "@/lib/supabase/session";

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
