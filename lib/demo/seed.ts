import type { SupabaseClient } from "@supabase/supabase-js";
import { localDateIn, localHourIn } from "@/lib/meals/time";
import type { Database } from "@/lib/supabase/database.types";
import { DEMO_PROFILE, demoBirthYear, demoWeek } from "@/supabase/seed/demo-week";

// Fills a fresh guest's account with the sample profile and week. Runs with
// the guest's own client, so RLS applies like any other write. Every seeded
// row is is_sample = true, so converting the guest removes exactly these.

export type DemoOptions = { timezone: string; units: "metric" | "imperial"; now?: Date };

export async function seedDemo(
  db: SupabaseClient<Database>,
  userId: string,
  { timezone, units, now = new Date() }: DemoOptions,
): Promise<{ ok: true } | { ok: false; step: string; message: string }> {
  const today = localDateIn(timezone, now);
  const { meals, weights } = demoWeek(today, localHourIn(timezone, now));

  // Meal ids are made here so the items can reference them in one insert.
  const mealRows = meals.map((m) => ({
    id: crypto.randomUUID(),
    local_date: m.local_date,
    meal_type: m.meal_type,
    source: m.source,
    is_sample: true,
  }));
  const itemRows = meals.flatMap((m, i) => m.items.map((item) => ({ ...item, meal_id: mealRows[i].id })));

  const steps: [string, () => PromiseLike<{ error: { message: string } | null }>][] = [
    ["meals", () => db.from("meals").insert(mealRows)],
    ["meal_items", () => db.from("meal_items").insert(itemRows)],
    ["weight_entries", () => db.from("weight_entries").insert(weights.map((w) => ({ ...w, is_sample: true })))],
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
  return { ok: true };
}
