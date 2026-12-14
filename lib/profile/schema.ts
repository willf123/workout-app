// Profile input rules, shared by the onboarding steps, settings and the
// server actions that save them. Values are metric here; the forms convert.

import { z } from "zod";
import { ACTIVITY_LEVELS, FORMULAS, GOALS, type ActivityLevel, type Formula, type Goal } from "@/lib/nutrition/tdee";
import { ftInToCm, KG_PER_LB, type Units } from "@/lib/units";

export const GENDERS = ["male", "female", "non_binary", "undisclosed"] as const;
export type Gender = (typeof GENDERS)[number];

export const GENDER_LABELS: Record<Gender, string> = {
  male: "Male",
  female: "Female",
  non_binary: "Non-binary",
  undisclosed: "Prefer not to say",
};

export const FORMULA_LABELS: Record<Formula, string> = {
  male: "Male formula",
  female: "Female formula",
  average: "Average of both",
};

export const ACTIVITY_LABELS: Record<ActivityLevel, { label: string; hint: string }> = {
  sedentary: { label: "Mostly sitting", hint: "Desk job, little or no exercise" },
  light: { label: "Lightly active", hint: "Exercise 1–3 days a week" },
  moderate: { label: "Moderately active", hint: "Exercise 3–5 days a week" },
  active: { label: "Very active", hint: "Hard exercise 6–7 days a week" },
  very_active: { label: "Extremely active", hint: "Physical job plus daily training" },
};

export const GOAL_LABELS: Record<Goal, { label: string; hint: string }> = {
  lose: { label: "Lose weight", hint: "About 0.5 kg (1 lb) a week" },
  maintain: { label: "Maintain", hint: "Stay where you are" },
  gain: { label: "Gain weight", hint: "A slow, lean gain" },
};

/** Male and female pick their own formula; the other two choose one. */
export const needsFormulaChoice = (gender: Gender) => gender === "non_binary" || gender === "undisclosed";
export const formulaFor = (gender: Gender, chosen: Formula | null): Formula | null =>
  needsFormulaChoice(gender) ? chosen : gender === "male" ? "male" : "female";

export const AGE_MIN = 18;
export const AGE_MAX = 100;
export const HEIGHT_CM_MIN = 100;
export const HEIGHT_CM_MAX = 250;
export const WEIGHT_KG_MIN = 30;
export const WEIGHT_KG_MAX = 300;

export const TARGET_LIMITS = {
  kcal: { min: 800, max: 6000 },
  protein_g: { min: 0, max: 400 },
  carbs_g: { min: 0, max: 900 },
  fat_g: { min: 0, max: 400 },
} as const;

const targetsSchema = z.object({
  kcal: z.number().int().min(TARGET_LIMITS.kcal.min).max(TARGET_LIMITS.kcal.max),
  protein_g: z.number().int().min(TARGET_LIMITS.protein_g.min).max(TARGET_LIMITS.protein_g.max),
  carbs_g: z.number().int().min(TARGET_LIMITS.carbs_g.min).max(TARGET_LIMITS.carbs_g.max),
  fat_g: z.number().int().min(TARGET_LIMITS.fat_g.min).max(TARGET_LIMITS.fat_g.max),
});

const base = {
  units: z.enum(["metric", "imperial"]),
  gender: z.enum(GENDERS),
  formula: z.enum(FORMULAS),
  age: z.number().int().min(AGE_MIN).max(AGE_MAX),
  activity: z.enum(ACTIVITY_LEVELS),
  goal: z.enum(GOALS),
};
const heightCm = z.number().min(HEIGHT_CM_MIN).max(HEIGHT_CM_MAX);
const weightKg = z.number().min(WEIGHT_KG_MIN).max(WEIGHT_KG_MAX);

/** Onboarding sends everything. targets is null when the user kept the calculated ones. */
export const onboardingSchema = z.object({
  ...base,
  heightCm,
  weightKg,
  targets: targetsSchema.nullable(),
  timezone: z.string().max(64),
});
export type OnboardingInput = z.infer<typeof onboardingSchema>;

/**
 * Settings sends null for height, weight and targets the user didn't touch,
 * so switching units back and forth never rewrites them with rounded values.
 */
export const settingsSchema = z.object({
  ...base,
  heightCm: heightCm.nullable(),
  weightKg: weightKg.nullable(),
  targets: targetsSchema.nullable(),
});
export type SettingsInput = z.infer<typeof settingsSchema>;

// ---------------------------------------------------------------- form fields

export type Parsed = { value: number; error?: never } | { value?: never; error: string };

const num = (raw: string) => (raw.trim() === "" ? NaN : Number(raw));

export function parseAge(raw: string): Parsed {
  const age = num(raw);
  if (!Number.isInteger(age)) return { error: "Enter your age in whole years." };
  if (age < AGE_MIN) return { error: `This app is for adults (${AGE_MIN} and over).` };
  if (age > AGE_MAX) return { error: `Enter an age up to ${AGE_MAX}.` };
  return { value: age };
}

/** Height from the form, in cm. Imperial uses feet and inches. */
export function parseHeight(units: Units, cm: string, ft: string, inches: string): Parsed {
  let value: number;
  if (units === "metric") {
    value = num(cm);
    if (!Number.isFinite(value)) return { error: "Enter your height in cm." };
  } else {
    const f = num(ft);
    const i = inches.trim() === "" ? 0 : Number(inches);
    if (!Number.isInteger(f) || !Number.isFinite(i) || i < 0 || i >= 12) {
      return { error: "Enter feet, and inches from 0 to 11." };
    }
    value = ftInToCm(f, i);
  }
  if (value < HEIGHT_CM_MIN || value > HEIGHT_CM_MAX) {
    return { error: units === "metric" ? "Enter a height between 100 and 250 cm." : "Enter a height between 3′4″ and 8′2″." };
  }
  return { value };
}

/** Weight from the form, in kg. */
export function parseWeight(units: Units, raw: string): Parsed {
  const n = num(raw);
  if (!Number.isFinite(n) || n <= 0) return { error: `Enter your weight in ${units === "metric" ? "kg" : "lb"}.` };
  // Pounds keep 2 decimals of kg (the column's precision), so any 0.1 lb entry
  // shows the same again: 180 lb -> 81.65 kg -> 180.0 lb (1 decimal gave 179.9).
  const kg = units === "metric" ? Math.round(n * 10) / 10 : Math.round(n * KG_PER_LB * 100) / 100;
  if (kg < WEIGHT_KG_MIN || kg > WEIGHT_KG_MAX) {
    return { error: units === "metric" ? "Enter a weight between 30 and 300 kg." : "Enter a weight between 67 and 661 lb." };
  }
  return { value: kg };
}

export function parseTarget(key: keyof typeof TARGET_LIMITS, raw: string): Parsed {
  const n = num(raw);
  const { min, max } = TARGET_LIMITS[key];
  if (!Number.isInteger(n) || n < min || n > max) {
    return { error: `Whole number from ${min} to ${max}.` };
  }
  return { value: n };
}
