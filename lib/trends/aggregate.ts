// Numbers behind the Trends tab. Pure, so it's unit-tested. Dates are the
// user's local dates (YYYY-MM-DD); weeks start on Monday.

import { addDays } from "@/lib/meals/dates";
import { sumItems, type Macros } from "@/lib/nutrition/totals";

export type MealRow = { local_date: string; items: readonly Macros[] };

export type DayTotal = {
  date: string;
  /** null when nothing was logged that day (drawn as a gap, not as zero). */
  kcal: number | null;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
};

/** The `days` dates ending today, oldest first. */
export function dateRange(today: string, days: number): string[] {
  return Array.from({ length: days }, (_, i) => addDays(today, i - days + 1));
}

/** One row per date, with the day's food totals. */
export function dailyTotals(dates: readonly string[], meals: readonly MealRow[]): DayTotal[] {
  const byDate = new Map<string, Macros[]>();
  for (const m of meals) {
    const list = byDate.get(m.local_date);
    if (list) list.push(...m.items);
    else byDate.set(m.local_date, [...m.items]);
  }
  return dates.map((date) => {
    const items = byDate.get(date);
    if (!items?.length) return { date, kcal: null, protein_g: 0, carbs_g: 0, fat_g: 0 };
    const t = sumItems(items);
    return { date, kcal: t.kcal, protein_g: t.protein_g, carbs_g: t.carbs_g, fat_g: t.fat_g };
  });
}

export type KcalStats = {
  /** Average over the days with food logged; null when none were. */
  average: number | null;
  loggedDays: number;
  days: number;
};

export function kcalStats(days: readonly DayTotal[]): KcalStats {
  const logged = days.filter((d) => d.kcal !== null);
  const average = logged.length ? Math.round(logged.reduce((s, d) => s + (d.kcal ?? 0), 0) / logged.length) : null;
  return { average, loggedDays: logged.length, days: days.length };
}

export type MacroKey = "protein_g" | "carbs_g" | "fat_g";
export const MACRO_KEYS: readonly MacroKey[] = ["protein_g", "carbs_g", "fat_g"];
const KCAL_PER_G: Record<MacroKey, number> = { protein_g: 4, carbs_g: 4, fat_g: 9 };

/** Whole percentages that add up to exactly 100 (largest remainder). */
export function wholeShares(values: readonly number[]): number[] {
  const total = values.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return values.map(() => 0);
  const raw = values.map((v) => (v / total) * 100);
  const floors = raw.map(Math.floor);
  let left = 100 - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, rem: r - Math.floor(r) })).sort((a, b) => b.rem - a.rem);
  for (const { i } of order) {
    if (left <= 0) break;
    floors[i] += 1;
    left -= 1;
  }
  return floors;
}

export type MacroSplit = {
  /** Average grams a day over the days with food. */
  grams: Record<MacroKey, number>;
  /** Share of calories from each macro, whole percent adding to 100. */
  shares: Record<MacroKey, number>;
};

/** The average macro split over the logged days, or null when none were. */
export function macroSplit(days: readonly DayTotal[]): MacroSplit | null {
  const logged = days.filter((d) => d.kcal !== null);
  if (!logged.length) return null;
  const grams = Object.fromEntries(
    MACRO_KEYS.map((k) => [k, Math.round(logged.reduce((s, d) => s + d[k], 0) / logged.length)]),
  ) as Record<MacroKey, number>;
  return { grams, shares: sharesOf(grams) };
}

/** The split the targets aim for, or null without all three targets. */
export function targetSplit(targets: Record<MacroKey, number | null>): Record<MacroKey, number> | null {
  if (MACRO_KEYS.some((k) => targets[k] === null || !(targets[k]! > 0))) return null;
  return sharesOf(targets as Record<MacroKey, number>);
}

function sharesOf(grams: Record<MacroKey, number>): Record<MacroKey, number> {
  const shares = wholeShares(MACRO_KEYS.map((k) => grams[k] * KCAL_PER_G[k]));
  if (shares.every((s) => s === 0)) return { protein_g: 0, carbs_g: 0, fat_g: 0 };
  return { protein_g: shares[0], carbs_g: shares[1], fat_g: shares[2] };
}

/* ---------- weeks ---------- */

/** The Monday on or before a date. */
export function weekStart(date: string): string {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(date, -((day + 6) % 7));
}

export type WorkoutRow = {
  localDate: string;
  tonnageKg: number;
  /** Set for cardio logs (each is its own workout); null for strength. */
  cardioMin: number | null;
};

export type WeekTotal = { week: string; tonnageKg: number; cardioMin: number; workouts: number };

/** The last `weeks` weeks, oldest first, this week included. */
export function weeklyTotals(today: string, weeks: number, workouts: readonly WorkoutRow[]): WeekTotal[] {
  const current = weekStart(today);
  const rows: WeekTotal[] = Array.from({ length: weeks }, (_, i) => ({
    week: addDays(current, (i - weeks + 1) * 7),
    tonnageKg: 0,
    cardioMin: 0,
    workouts: 0,
  }));
  const byWeek = new Map(rows.map((r) => [r.week, r]));
  for (const w of workouts) {
    const row = byWeek.get(weekStart(w.localDate));
    if (!row) continue;
    row.tonnageKg += w.tonnageKg;
    row.cardioMin += w.cardioMin ?? 0;
    row.workouts += 1;
  }
  return rows.map((r) => ({ ...r, tonnageKg: Math.round(r.tonnageKg), cardioMin: Math.round(r.cardioMin) }));
}

/* ---------- axes ---------- */

/**
 * Round axis ticks from 0 that cover `max`: about `count` steps of 1, 2, 2.5
 * or 5 × a power of ten (0 / 500 / 1,000 / 1,500 / 2,000).
 */
export function niceTicks(max: number, count = 4): number[] {
  if (!(max > 0)) return [0, 1];
  const rough = max / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? 10 * power;
  const top = Math.ceil(max / step) * step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => Math.round(i * step * 100) / 100);
}
