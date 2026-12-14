"use server";

import { awardXp } from "@/lib/gamification/server";
import { saveWeighIn } from "@/lib/profile/server";
import { getSession, SESSION_EXPIRED, userToday } from "@/lib/supabase/session";
import { isWeighInDate, weightInputSchema } from "@/lib/weight/log";
import { syncTargetsToWeight } from "@/lib/weight/server";

export type WeightResult = { ok: true; replaced: boolean } | { ok: false; error: string };

const FAILED = "We couldn't save that weigh-in. Try again.";

/**
 * Records a weigh-in for today or a past day; a second one on the same day
 * replaces the first. Only a new weigh-in for today earns XP: weigh-ins earn
 * once a day, so a back-dated one would use up today's.
 */
export async function saveWeight(input: unknown): Promise<WeightResult> {
  const parsed = weightInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Enter a weight between 30 and 300 kg (67 and 661 lb)." };
  const { localDate, weightKg } = parsed.data;

  const session = await getSession();
  if (!session) return { ok: false, error: SESSION_EXPIRED };
  const { today } = await userToday(session);
  if (!isWeighInDate(localDate, today)) return { ok: false, error: "Pick today or a day in the past year." };

  const { error, created } = await saveWeighIn(session, localDate, weightKg);
  if (error) return { ok: false, error: FAILED };
  if (created && localDate === today) await awardXp(session, { kind: "weigh_in" });
  await syncTargetsToWeight(session, today);
  return { ok: true, replaced: !created };
}

/** Deletes a weigh-in, keeping at least one: calories burned and targets need a weight. */
export async function deleteWeight(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const session = await getSession();
  if (!session) return { ok: false, error: SESSION_EXPIRED };

  const { count } = await session.supabase.from("weight_entries").select("id", { count: "exact", head: true });
  if ((count ?? 0) <= 1) return { ok: false, error: "Keep at least one weigh-in: it's your current weight." };

  const { data, error } = await session.supabase.from("weight_entries").delete().eq("id", id).select("id");
  if (error || !data?.length) return { ok: false, error: "We couldn't delete that weigh-in. Try again." };

  const { today } = await userToday(session);
  await syncTargetsToWeight(session, today);
  return { ok: true };
}
