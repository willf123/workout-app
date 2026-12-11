import type { SupabaseClient } from "@supabase/supabase-js";
import { localDateIn, localHourIn } from "@/lib/meals/time";
import type { Database } from "@/lib/supabase/database.types";
import type { Progress } from "@/lib/gamification/engine";
import { DEMO_PROFILE, demoBirthYear, demoProgress, demoWeek } from "@/supabase/seed/demo-week";

// Fills a fresh guest's account with the sample profile and week. Runs with
// the guest's own client, so RLS applies like any other write. Every seeded
// meal, weigh-in and workout is is_sample = true, so converting the guest
// removes exactly these (sets and cardio entries go with their workout).

export type DemoOptions = { timezone: string; units: "metric" | "imperial"; now?: Date };

export async function seedDemo(
  db: SupabaseClient<Database>,
  userId: string,
  { timezone, units, now = new Date() }: DemoOptions,
): Promise<{ ok: true; progress: Progress } | { ok: false; step: string; message: string }> {
  const today = localDateIn(timezone, now);
  const { meals, weights, workouts } = demoWeek(today, localHourIn(timezone, now), units);

  // Meal ids are made here so the items can reference them in one insert.
  const mealRows = meals.map((m) => ({
    id: crypto.randomUUID(),
    local_date: m.local_date,
    meal_type: m.meal_type,
    source: m.source,
    is_sample: true,
  }));
  const itemRows = meals.flatMap((m, i) => m.items.map((item) => ({ ...item, meal_id: mealRows[i].id })));

  // Built-in exercises have generated ids, so look them up by name.
  const names = [...new Set(workouts.flatMap((w) => [...w.sets.map((s) => s.exercise), ...(w.cardio ? [w.cardio.exercise] : [])]))];
  const { data: exercises, error: exError } = await db
    .from("exercises")
    .select("id, name")
    .is("user_id", null)
    .in("name", names);
  if (exError) return { ok: false, step: "exercises", message: exError.message };
  const exerciseId = new Map((exercises ?? []).map((e) => [e.name, e.id]));
  const missing = names.filter((n) => !exerciseId.has(n));
  if (missing.length) return { ok: false, step: "exercises", message: `Not in the catalog: ${missing.join(", ")}` };

  // Each sample workout ends an hour before now, that many days back; only
  // local_date matters to the diary.
  const workoutRows = workouts.map((w) => {
    const endedAt = new Date(now.getTime() - w.days_ago * 86_400_000 - 3_600_000);
    return {
      id: crypto.randomUUID(),
      local_date: w.local_date,
      started_at: new Date(endedAt.getTime() - w.duration_min * 60_000).toISOString(),
      ended_at: endedAt.toISOString(),
      duration_min: w.duration_min,
      status: "done",
      kcal_burned: w.kcal_burned,
      is_sample: true,
    };
  });
  const setRows = workouts.flatMap((w, i) =>
    w.sets.map((s) => ({
      workout_id: workoutRows[i].id,
      exercise_id: exerciseId.get(s.exercise)!,
      position: s.position,
      set_no: s.set_no,
      reps: s.reps,
      weight_kg: s.weight_kg,
      done: true,
    })),
  );
  const cardioRows = workouts.flatMap((w, i) =>
    w.cardio
      ? [
          {
            workout_id: workoutRows[i].id,
            exercise_id: exerciseId.get(w.cardio.exercise)!,
            duration_min: w.cardio.duration_min,
            distance_km: w.cardio.distance_km,
            speed_kmh: w.cardio.speed_kmh,
            kcal_burned: w.cardio.kcal_burned,
          },
        ]
      : [],
  );

  const steps: [string, () => PromiseLike<{ error: { message: string } | null }>][] = [
    ["meals", () => db.from("meals").insert(mealRows)],
    ["meal_items", () => db.from("meal_items").insert(itemRows)],
    ["weight_entries", () => db.from("weight_entries").insert(weights.map((w) => ({ ...w, is_sample: true })))],
    ["workouts", () => db.from("workouts").insert(workoutRows)],
    ["workout_sets", () => db.from("workout_sets").insert(setRows)],
    ["cardio_entries", () => db.from("cardio_entries").insert(cardioRows)],
    // Last, so a guest whose seed failed isn't marked as onboarded.
    [
      "profile",
      () =>
        db
          .from("profiles")
          .update({
            ...DEMO_PROFILE,
            birth_year: demoBirthYear(today),
            timezone,
            units_pref: units,
            onboarded_at: now.toISOString(),
          })
          .eq("id", userId),
    ],
  ];

  for (const [step, run] of steps) {
    const { error } = await run();
    if (error) return { ok: false, step, message: error.message };
  }
  // The caller writes this with the server's client: clients can't write progress.
  return { ok: true, progress: demoProgress({ meals, weights, workouts }) };
}
