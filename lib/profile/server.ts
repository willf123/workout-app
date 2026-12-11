import "server-only";
import {
  ageFrom,
  calculateTargets,
  type ActivityLevel,
  type DailyTargets,
  type Formula,
  type Goal,
} from "@/lib/nutrition/tdee";
import { DEFAULT_EATBACK, isEatbackPct, type EatbackPct } from "@/lib/nutrition/totals";
import type { Session } from "@/lib/supabase/session";
import type { Units } from "@/lib/units";
import type { Gender } from "./schema";

export type ProfileView = {
  units: Units;
  gender: Gender | null;
  formula: Formula | null;
  age: number | null;
  heightCm: number | null;
  activity: ActivityLevel | null;
  goal: Goal | null;
  timezone: string;
  targets: DailyTargets | null;
  targetsOverridden: boolean;
  /** Latest weigh-in, which is the current weight. */
  weightKg: number | null;
  /** Share of exercise calories added to the day's budget: 0, 50 or 100. */
  eatbackPct: EatbackPct;
};

/** The profile plus the latest weight, in the shapes the forms use. */
export async function loadProfile({ supabase, userId }: Session, today: string): Promise<ProfileView | null> {
  const [{ data: p }, { data: w }] = await Promise.all([
    supabase
      .from("profiles")
      .select(
        "units_pref, gender, formula_sex, birth_year, height_cm, activity_level, goal, timezone, target_kcal, target_protein_g, target_carbs_g, target_fat_g, targets_overridden, exercise_eatback_pct",
      )
      .eq("id", userId)
      .maybeSingle(),
    supabase
      .from("weight_entries")
      .select("weight_kg")
      .eq("user_id", userId)
      .order("local_date", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (!p) return null;

  const t = [p.target_kcal, p.target_protein_g, p.target_carbs_g, p.target_fat_g];
  return {
    units: p.units_pref as Units,
    gender: p.gender as Gender | null,
    formula: p.formula_sex as Formula | null,
    age: p.birth_year == null ? null : ageFrom(p.birth_year, today),
    heightCm: p.height_cm == null ? null : Number(p.height_cm),
    activity: p.activity_level as ActivityLevel | null,
    goal: p.goal as Goal | null,
    timezone: p.timezone,
    targets: t.every((v) => v != null)
      ? { kcal: t[0]!, protein_g: t[1]!, carbs_g: t[2]!, fat_g: t[3]! }
      : null,
    targetsOverridden: p.targets_overridden,
    weightKg: w ? Number(w.weight_kg) : null,
    eatbackPct: isEatbackPct(p.exercise_eatback_pct) ? p.exercise_eatback_pct : DEFAULT_EATBACK,
  };
}

/** Calculated targets for a profile, or null when a field is missing. */
export function calculatedFor(p: ProfileView): DailyTargets | null {
  if (!p.formula || p.age == null || p.heightCm == null || p.weightKg == null || !p.activity || !p.goal) return null;
  return calculateTargets({
    formula: p.formula,
    age: p.age,
    heightCm: p.heightCm,
    weightKg: p.weightKg,
    activity: p.activity,
    goal: p.goal,
  });
}

/**
 * Records today's weight; a second weigh-in on the same day replaces the first.
 * `created` is false for a replacement, which earns no more XP.
 */
export async function saveWeighIn(
  { supabase, userId }: Session,
  localDate: string,
  weightKg: number,
): Promise<{ error: { message: string } | null; created: boolean }> {
  const { count } = await supabase
    .from("weight_entries")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("local_date", localDate);
  const { error } = await supabase
    .from("weight_entries")
    .upsert(
      { user_id: userId, local_date: localDate, weight_kg: weightKg, is_sample: false },
      { onConflict: "user_id,local_date" },
    );
  return { error, created: !error && count === 0 };
}

export const targetColumns = (t: DailyTargets) => ({
  target_kcal: t.kcal,
  target_protein_g: t.protein_g,
  target_carbs_g: t.carbs_g,
  target_fat_g: t.fat_g,
});
