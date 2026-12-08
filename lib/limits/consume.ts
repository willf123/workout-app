import "server-only";
import { createAdminClient } from "@/lib/supabase/server";
import { capsFor, decideCap, type AiKind, type CapCheck, type CapDecision } from "./caps";

/**
 * Counts one AI call against the user's and the global daily cap, or refuses.
 * Runs increment_ai_usage() with the service role; clients can't call it.
 */
export async function consumeAiQuota(
  userId: string,
  kind: AiKind,
  isGuest: boolean,
): Promise<CapDecision> {
  const { userCap, globalCap } = capsFor(kind, isGuest);
  const { data, error } = await createAdminClient()
    .rpc("increment_ai_usage", {
      p_user: userId,
      p_kind: kind,
      p_cap: userCap,
      p_global_cap: globalCap,
    })
    .single<CapCheck>();
  if (error || !data) {
    throw new Error(`increment_ai_usage failed: ${error?.message ?? "no row returned"}`);
  }
  return decideCap(data, kind, isGuest, userCap);
}
