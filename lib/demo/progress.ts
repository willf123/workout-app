import "server-only";
import { toRow, type Progress } from "@/lib/gamification/engine";
import type { Json } from "@/lib/supabase/database.types";
import { createAdminClient } from "@/lib/supabase/server";

/**
 * Stores the demo's sample progress. Clients can't write `progress`, so this
 * uses the server's client. A failure leaves the guest at level 1, which is
 * still a working demo, so it's logged rather than returned.
 */
export async function writeDemoProgress(userId: string, progress: Progress): Promise<void> {
  const row = toRow(progress);
  const { error } = await createAdminClient()
    .from("progress")
    .update({
      ...row,
      badges: row.badges as { [key: string]: Json },
      today_counts: row.today_counts as { [key: string]: Json },
    })
    .eq("user_id", userId);
  if (error) console.error("[demo] couldn't store sample progress", error.message);
}
