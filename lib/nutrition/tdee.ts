// Daily targets from the profile: Mifflin-St Jeor BMR x activity, adjusted
// for the goal, then split into protein, fat and carbs. Pure, so it's tested.

import type { Macros } from "./totals";

/** Calculated or user-set daily targets: kcal plus grams of each macro. */
export type DailyTargets = Macros;

export const ACTIVITY_LEVELS = ["sedentary", "light", "moderate", "active", "very_active"] as const;
export type ActivityLevel = (typeof ACTIVITY_LEVELS)[number];

export const GOALS = ["lose", "maintain", "gain"] as const;
export type Goal = (typeof GOALS)[number];

export const FORMULAS = ["male", "female", "average"] as const;
export type Formula = (typeof FORMULAS)[number];

export const ACTIVITY_FACTOR: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

/** About 0.5 kg (1 lb) a week down, or a slow lean gain. */
export const GOAL_KCAL: Record<Goal, number> = { lose: -500, maintain: 0, gain: 300 };

/** Targets never go below this, whatever the inputs. */
export const MIN_KCAL = 1200;

/** Mifflin-St Jeor's sex constant; "average" sits halfway between. */
const SEX_CONSTANT: Record<Formula, number> = { male: 5, female: -161, average: -78 };

/** Protein per kg of body weight: higher while losing or gaining. */
const PROTEIN_G_PER_KG: Record<Goal, number> = { lose: 1.8, maintain: 1.6, gain: 1.8 };
/** Protein is capped at this share of calories, for heavy users on low targets. */
const PROTEIN_MAX_SHARE = 0.35;
const FAT_SHARE = 0.3;

export type BodyStats = {
  formula: Formula;
  weightKg: number;
  heightCm: number;
  age: number;
  activity: ActivityLevel;
  goal: Goal;
};

export function bmr({ formula, weightKg, heightCm, age }: Pick<BodyStats, "formula" | "weightKg" | "heightCm" | "age">) {
  return 10 * weightKg + 6.25 * heightCm - 5 * age + SEX_CONSTANT[formula];
}

/** Maintenance calories: BMR x activity factor. */
export function tdee(stats: BodyStats): number {
  return bmr(stats) * ACTIVITY_FACTOR[stats.activity];
}

export function calculateTargets(stats: BodyStats): DailyTargets {
  const kcal = Math.max(MIN_KCAL, Math.round((tdee(stats) + GOAL_KCAL[stats.goal]) / 10) * 10);
  const protein = Math.round(
    Math.min(stats.weightKg * PROTEIN_G_PER_KG[stats.goal], (kcal * PROTEIN_MAX_SHARE) / 4),
  );
  const fat = Math.round((kcal * FAT_SHARE) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein_g: protein, carbs_g: carbs, fat_g: fat };
}

export function sameTargets(a: DailyTargets, b: DailyTargets): boolean {
  return a.kcal === b.kcal && a.protein_g === b.protein_g && a.carbs_g === b.carbs_g && a.fat_g === b.fat_g;
}

/** Age from a birth year, as of a YYYY-MM-DD date (one year either way is fine for the formula). */
export const ageFrom = (birthYear: number, today: string) => Number(today.slice(0, 4)) - birthYear;
export const birthYearFor = (age: number, today: string) => Number(today.slice(0, 4)) - age;

/**
 * Which targets to save after a profile change:
 * - targets the user just typed are kept, and count as overridden unless they
 *   happen to equal the calculation;
 * - otherwise targets that aren't overridden follow the new calculation;
 * - overridden targets stay put, and the calculation is offered as a suggestion.
 */
export function resolveTargets({
  edited,
  current,
  overridden,
  calculated,
}: {
  edited: DailyTargets | null;
  current: DailyTargets | null;
  overridden: boolean;
  calculated: DailyTargets;
}): { targets: DailyTargets; overridden: boolean; suggested: DailyTargets | null } {
  if (edited) {
    const own = !sameTargets(edited, calculated);
    return { targets: edited, overridden: own, suggested: own ? calculated : null };
  }
  if (!overridden || !current) return { targets: calculated, overridden: false, suggested: null };
  return { targets: current, overridden: true, suggested: sameTargets(current, calculated) ? null : calculated };
}
