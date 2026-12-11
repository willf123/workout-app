"use server";

import { redirect } from "next/navigation";
import { birthYearFor, calculateTargets, sameTargets } from "@/lib/nutrition/tdee";
import { isValidTimeZone, localDateIn } from "@/lib/meals/time";
import { formulaFor, onboardingSchema } from "@/lib/profile/schema";
import { awardXp } from "@/lib/gamification/server";
import { saveWeighIn, targetColumns } from "@/lib/profile/server";
import { getSession, SESSION_EXPIRED, userToday } from "@/lib/supabase/session";

export type OnboardingResult = { ok: false; error: string };

const SAVE_FAILED = "We couldn't save your profile. Try again.";

/**
 * Saves the profile and the first weigh-in, then sends the user to the diary.
 * Targets are recalculated here; ones the user changed are kept and marked
 * as overridden, so later profile changes don't replace them.
 */
export async function finishOnboarding(input: unknown): Promise<OnboardingResult> {
  const parsed = onboardingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Some answers are missing or out of range. Go back and check them." };
  const p = parsed.data;
  // Male and female always use their own formula, whatever the client sent.
  const formula = formulaFor(p.gender, p.formula) ?? p.formula;

  const session = await getSession();
  if (!session) return { ok: false, error: SESSION_EXPIRED };

  // Real accounts still have the default timezone; take the device's.
  const timezone = isValidTimeZone(p.timezone) ? p.timezone : (await userToday(session)).timezone;
  const today = localDateIn(timezone);

  const calculated = calculateTargets({
    formula,
    age: p.age,
    heightCm: p.heightCm,
    weightKg: p.weightKg,
    activity: p.activity,
    goal: p.goal,
  });
  const targets = p.targets ?? calculated;

  // Weight first: the profile update marks onboarding done, so it goes last.
  const { error: weightError, created } = await saveWeighIn(session, today, p.weightKg);
  if (weightError) return { ok: false, error: SAVE_FAILED };

  const { error } = await session.supabase
    .from("profiles")
    .update({
      units_pref: p.units,
      gender: p.gender,
      formula_sex: formula,
      birth_year: birthYearFor(p.age, today),
      height_cm: p.heightCm,
      activity_level: p.activity,
      goal: p.goal,
      timezone,
      ...targetColumns(targets),
      targets_overridden: !sameTargets(targets, calculated),
      onboarded_at: new Date().toISOString(),
    })
    .eq("id", session.userId);
  if (error) return { ok: false, error: SAVE_FAILED };

  // After the profile update, so the award uses the timezone just saved.
  if (created) await awardXp(session, { kind: "weigh_in" });
  redirect("/diary");
}
