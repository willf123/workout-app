import "server-only";
import { tonnage } from "@/lib/exercise/tonnage";
import { addDays } from "@/lib/meals/dates";
import { FALLBACK_TIMEZONE, localDateIn } from "@/lib/meals/time";
import type { Session } from "@/lib/supabase/session";
import type { Units } from "@/lib/units";
import { dailyTotals, dateRange, weeklyTotals, weekStart, type DayTotal, type MacroKey, type WeekTotal, type WorkoutRow } from "./aggregate";

// Reads the Trends tab's data as the user (RLS applies). Sums are done here so
// the page ships totals, not rows.

export const TREND_DAYS = 30;
export const TREND_WEEKS = 8;
/** PostgREST returns at most this many rows per request (Supabase default). */
const PAGE = 1000;

export type TrendsData = {
  today: string;
  units: Units;
  kcalTarget: number | null;
  macroTargets: Record<MacroKey, number | null>;
  /** The last TREND_DAYS days, oldest first. */
  days: DayTotal[];
  /** The last TREND_WEEKS weeks, oldest first. */
  weeks: WeekTotal[];
};

/** Fetches every page of a query built by `page(from, to)`. */
async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error || !data) return null;
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

export async function loadTrends(session: Session): Promise<TrendsData | null> {
  const { supabase, userId } = session;
  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone, units_pref, target_kcal, target_protein_g, target_carbs_g, target_fat_g")
    .eq("id", userId)
    .maybeSingle();
  if (!profile) return null;

  const today = localDateIn(profile.timezone ?? FALLBACK_TIMEZONE);
  const dates = dateRange(today, TREND_DAYS);
  const firstWeek = addDays(weekStart(today), -(TREND_WEEKS - 1) * 7);

  const [meals, sets, cardio] = await Promise.all([
    allRows((from, to) =>
      supabase
        .from("meals")
        .select("local_date, meal_items(kcal, protein_g, carbs_g, fat_g)")
        .gte("local_date", dates[0])
        .lte("local_date", today)
        .order("id")
        .range(from, to),
    ),
    // Through the parent workout, so no list of ids goes in the URL.
    allRows((from, to) =>
      supabase
        .from("workout_sets")
        .select("id, workout_id, reps, weight_kg, done, workouts!inner(local_date, status)")
        .eq("workouts.status", "done")
        .gte("workouts.local_date", firstWeek)
        .order("id")
        .range(from, to),
    ),
    allRows((from, to) =>
      supabase
        .from("cardio_entries")
        .select("id, workout_id, duration_min, workouts!inner(local_date, status)")
        .eq("workouts.status", "done")
        .gte("workouts.local_date", firstWeek)
        .order("id")
        .range(from, to),
    ),
  ]);
  if (!meals || !sets || !cardio) return null;

  // One row per workout: its tonnage, or its cardio minutes.
  const byWorkout = new Map<string, WorkoutRow & { sets: { reps: number; weight_kg: number; done: boolean }[] }>();
  const row = (id: string, localDate: string) => {
    let r = byWorkout.get(id);
    if (!r) byWorkout.set(id, (r = { localDate, tonnageKg: 0, cardioMin: null, sets: [] }));
    return r;
  };
  for (const s of sets) {
    row(s.workout_id, s.workouts.local_date).sets.push({ reps: s.reps, weight_kg: Number(s.weight_kg), done: s.done });
  }
  for (const c of cardio) {
    const r = row(c.workout_id, c.workouts.local_date);
    r.cardioMin = (r.cardioMin ?? 0) + Number(c.duration_min ?? 0);
  }
  const workouts: WorkoutRow[] = [...byWorkout.values()].map((w) => ({
    localDate: w.localDate,
    tonnageKg: tonnage(w.sets),
    cardioMin: w.cardioMin,
  }));

  return {
    today,
    units: profile.units_pref === "imperial" ? "imperial" : "metric",
    kcalTarget: profile.target_kcal,
    macroTargets: {
      protein_g: profile.target_protein_g,
      carbs_g: profile.target_carbs_g,
      fat_g: profile.target_fat_g,
    },
    days: dailyTotals(
      dates,
      meals.map((m) => ({ local_date: m.local_date, items: m.meal_items })),
    ),
    weeks: weeklyTotals(today, TREND_WEEKS, workouts),
  };
}
