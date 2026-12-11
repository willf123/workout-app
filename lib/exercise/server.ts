import "server-only";
import type { Session } from "@/lib/supabase/session";
import { toExercise, type Exercise } from "./library";

export const EXERCISE_COLUMNS = "id, user_id, name, kind, muscle_group, met, met_by_speed";

/** Built-ins plus the user's own exercises (RLS hides everyone else's). */
export async function loadExercises({ supabase }: Session): Promise<Exercise[] | null> {
  const { data, error } = await supabase.from("exercises").select(EXERCISE_COLUMNS).order("name").limit(1000);
  if (error || !data) return null;
  return data.map(toExercise);
}
