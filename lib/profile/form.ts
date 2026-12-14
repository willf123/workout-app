// Form-string helpers for the profile forms: fill fields from stored metric
// values, convert them when the user switches units, and parse targets.
// Pure, so it's unit-tested.

import type { DailyTargets } from "@/lib/nutrition/tdee";
import { cmToFtIn, KG_PER_LB, kgToLb, type Units } from "@/lib/units";
import { parseHeight, parseTarget, parseWeight, TARGET_LIMITS } from "./schema";

export type HeightValue = { cm: string; ft: string; inches: string };
export type TargetKey = keyof typeof TARGET_LIMITS;
export const TARGET_KEYS: TargetKey[] = ["kcal", "protein_g", "carbs_g", "fat_g"];
export type TargetStrings = Record<TargetKey, string>;

const trim1 = (n: number) => String(Math.round(n * 10) / 10);

export function heightStrings(cm: number | null, units: Units): HeightValue {
  if (cm == null) return { cm: "", ft: "", inches: "" };
  if (units === "metric") return { cm: trim1(cm), ft: "", inches: "" };
  const { ft, inches } = cmToFtIn(cm);
  return { cm: "", ft: String(ft), inches: String(inches) };
}

export function weightString(kg: number | null, units: Units): string {
  if (kg == null) return "";
  return units === "metric" ? trim1(kg) : String(kgToLb(kg));
}

/** Re-expresses a height field in the other units; unparseable input is cleared. */
export function convertHeight(value: HeightValue, from: Units, to: Units): HeightValue {
  if (from === to) return value;
  const parsed = parseHeight(from, value.cm, value.ft, value.inches);
  return heightStrings(parsed.value ?? null, to);
}

export function convertWeight(value: string, from: Units, to: Units): string {
  if (from === to) return value;
  const parsed = parseWeight(from, value);
  if (parsed.value == null) return "";
  // Straight from what was typed: the parsed kg is already rounded, and
  // rounding it again to 1 decimal can land a step off (180 lb -> 81.6 kg).
  return to === "metric" ? trim1(Number(value.trim()) * KG_PER_LB) : weightString(parsed.value, to);
}

export const targetStrings = (t: DailyTargets): TargetStrings => ({
  kcal: String(t.kcal),
  protein_g: String(t.protein_g),
  carbs_g: String(t.carbs_g),
  fat_g: String(t.fat_g),
});

export function parseTargets(
  value: TargetStrings,
): { targets: DailyTargets; errors: null } | { targets: null; errors: Partial<Record<TargetKey, string>> } {
  const errors: Partial<Record<TargetKey, string>> = {};
  const out: Partial<DailyTargets> = {};
  for (const key of TARGET_KEYS) {
    const r = parseTarget(key, value[key]);
    if (r.error) errors[key] = r.error;
    else out[key] = r.value;
  }
  return Object.keys(errors).length ? { targets: null, errors } : { targets: out as DailyTargets, errors: null };
}

/** Calories implied by the macros, to show when they don't add up to the kcal target. */
export const macroKcal = (t: DailyTargets) => t.protein_g * 4 + t.carbs_g * 4 + t.fat_g * 9;
