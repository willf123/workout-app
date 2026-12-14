import "server-only";
import { addDays } from "@/lib/meals/dates";
import { calculatedFor, loadProfile, targetColumns } from "@/lib/profile/server";
import type { Session } from "@/lib/supabase/session";
import type { WeightEntry } from "./log";

/** Weigh-ins from the past year, oldest first. */
export async function loadWeights({ supabase }: Session, today: string): Promise<WeightEntry[] | null> {
  const { data, error } = await supabase
    .from("weight_entries")
    .select("id, local_date, weight_kg")
    .gte("local_date", addDays(today, -365))
    .lte("local_date", today)
    .order("local_date")
    .limit(400);
  if (error) return null;
  return data.map((w) => ({ id: w.id, date: w.local_date, kg: Number(w.weight_kg) }));
}

/**
 * The latest weigh-in is the current weight. When it changes, targets the
 * user hasn't overridden follow it (spec); overridden ones stay, and Settings
 * offers "Recalculate?".
 */
export async function syncTargetsToWeight(session: Session, today: string): Promise<void> {
  const profile = await loadProfile(session, today);
  if (!profile || profile.targetsOverridden) return;
  const calculated = calculatedFor(profile);
  if (!calculated) return;
  const t = profile.targets;
  if (
    t &&
    t.kcal === calculated.kcal &&
    t.protein_g === calculated.protein_g &&
    t.carbs_g === calculated.carbs_g &&
    t.fat_g === calculated.fat_g
  ) {
    return;
  }
  const { error } = await session.supabase
    .from("profiles")
    .update(targetColumns(calculated))
    .eq("id", session.userId);
  if (error) console.error("[weight] couldn't update targets", error.message);
}
