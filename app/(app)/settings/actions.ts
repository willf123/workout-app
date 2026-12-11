"use server";

import { birthYearFor, calculateTargets, resolveTargets, type DailyTargets } from "@/lib/nutrition/tdee";
import { formulaFor, settingsSchema } from "@/lib/profile/schema";
import { calculatedFor, loadProfile, saveWeighIn, targetColumns } from "@/lib/profile/server";
import { awardXp } from "@/lib/gamification/server";
import { isEatbackPct } from "@/lib/nutrition/totals";
import { getSession, SESSION_EXPIRED, userToday } from "@/lib/supabase/session";

export type SettingsResult =
  | {
      ok: true;
      targets: DailyTargets;
      targetsOverridden: boolean;
      /** Set when the saved targets are the user's own and differ from the calculated ones. */
      suggested: DailyTargets | null;
    }
  | { ok: false; error: string };

const SAVE_FAILED = "We couldn't save your settings. Try again.";

/**
 * Saves the profile. Height, weight and targets are null when untouched.
 * - Targets the user edited are saved and marked as overridden.
 * - Otherwise, targets that aren't overridden follow the new profile.
 * - Overridden targets stay put; the result suggests the calculated ones.
 * A changed weight is recorded as today's weigh-in.
 */
export async function saveSettings(input: unknown): Promise<SettingsResult> {
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Some fields are missing or out of range." };
  const p = parsed.data;
  const formula = formulaFor(p.gender, p.formula) ?? p.formula;

  const session = await getSession();
  if (!session) return { ok: false, error: SESSION_EXPIRED };
  const { today } = await userToday(session);
  const current = await loadProfile(session, today);
  if (!current) return { ok: false, error: SAVE_FAILED };

  const heightCm = p.heightCm ?? current.heightCm;
  const weightKg = p.weightKg ?? current.weightKg;
  if (heightCm == null || weightKg == null) return { ok: false, error: "Enter your height and weight." };

  if (p.weightKg != null && p.weightKg !== current.weightKg) {
    const { error, created } = await saveWeighIn(session, today, p.weightKg);
    if (error) return { ok: false, error: SAVE_FAILED };
    if (created) await awardXp(session, { kind: "weigh_in" });
  }

  const calculated = calculateTargets({ formula, age: p.age, heightCm, weightKg, activity: p.activity, goal: p.goal });
  const { targets, overridden, suggested } = resolveTargets({
    edited: p.targets,
    current: current.targets,
    overridden: current.targetsOverridden,
    calculated,
  });

  const { error } = await session.supabase
    .from("profiles")
    .update({
      units_pref: p.units,
      gender: p.gender,
      formula_sex: formula,
      birth_year: birthYearFor(p.age, today),
      height_cm: heightCm,
      activity_level: p.activity,
      goal: p.goal,
      ...targetColumns(targets),
      targets_overridden: overridden,
    })
    .eq("id", session.userId);
  if (error) return { ok: false, error: SAVE_FAILED };

  return { ok: true, targets, targetsOverridden: overridden, suggested };
}

/** Replaces the user's own targets with the calculated ones. */
export async function applyCalculatedTargets(): Promise<SettingsResult> {
  const session = await getSession();
  if (!session) return { ok: false, error: SESSION_EXPIRED };
  const { today } = await userToday(session);
  const profile = await loadProfile(session, today);
  const calculated = profile && calculatedFor(profile);
  if (!calculated) return { ok: false, error: "Finish your profile first." };

  const { error } = await session.supabase
    .from("profiles")
    .update({ ...targetColumns(calculated), targets_overridden: false })
    .eq("id", session.userId);
  if (error) return { ok: false, error: SAVE_FAILED };
  return { ok: true, targets: calculated, targetsOverridden: false, suggested: null };
}

/** Saves how much of the day's exercise counts toward the calorie budget. */
export async function saveEatback(pct: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isEatbackPct(pct)) return { ok: false, error: "Choose 0, 50 or 100%." };
  const session = await getSession();
  if (!session) return { ok: false, error: SESSION_EXPIRED };
  const { error } = await session.supabase
    .from("profiles")
    .update({ exercise_eatback_pct: pct })
    .eq("id", session.userId);
  if (error) return { ok: false, error: "We couldn't save that. Try again." };
  return { ok: true };
}
