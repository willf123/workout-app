// The weight log's numbers. Pure, so it's unit-tested. Weights are stored in
// kg; dates are the user's local dates.

import { z } from "zod";
import { addDays, isDiaryDate } from "@/lib/meals/dates";
import { WEIGHT_KG_MAX, WEIGHT_KG_MIN } from "@/lib/profile/schema";

export type WeightEntry = { id: string; date: string; kg: number };

export const weightInputSchema = z.object({
  localDate: z.string(),
  weightKg: z.number().min(WEIGHT_KG_MIN).max(WEIGHT_KG_MAX),
});

/** A weigh-in can be for today or any day in the diary's past year. */
export const isWeighInDate = (date: string, today: string) => isDiaryDate(date, today);

/** Entries from the last `days` days (today included), oldest first. */
export function inRange(entries: readonly WeightEntry[], today: string, days: number): WeightEntry[] {
  const from = addDays(today, -(days - 1));
  return entries.filter((e) => e.date >= from && e.date <= today).sort((a, b) => a.date.localeCompare(b.date));
}

export type WeightStats = {
  latest: WeightEntry | null;
  /** Latest minus the first entry in the range, kg; null with fewer than two. */
  change: number | null;
  since: string | null;
};

export function weightStats(range: readonly WeightEntry[]): WeightStats {
  const latest = range.at(-1) ?? null;
  const first = range[0];
  if (!latest || range.length < 2) return { latest, change: null, since: null };
  return { latest, change: Math.round((latest.kg - first.kg) * 100) / 100, since: first.date };
}

/**
 * Round y-axis ticks around the data, not from zero: weight moves a few
 * percent, so a zero baseline would flatten the line. Steps of 0.5, 1, 2, 5
 * or 10 in the display unit, about four of them, with a step of room on
 * either side when the data sits on a tick.
 */
export function weightTicks(values: readonly number[], count = 4): number[] {
  if (!values.length) return [];
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = Math.max(hi - lo, 1);
  const step = [0.5, 1, 2, 5, 10, 20, 50].find((s) => span / s <= count) ?? 50;
  let bottom = Math.floor(lo / step) * step;
  let top = Math.ceil(hi / step) * step;
  if (bottom === lo) bottom -= step;
  if (top === hi) top += step;
  const ticks: number[] = [];
  for (let v = bottom; v <= top + 1e-9; v += step) ticks.push(Math.round(v * 10) / 10);
  return ticks;
}
