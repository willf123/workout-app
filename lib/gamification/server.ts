import "server-only";
import { FALLBACK_TIMEZONE, localDateIn, localHourIn } from "@/lib/meals/time";
import type { Json } from "@/lib/supabase/database.types";
import { createAdminClient } from "@/lib/supabase/server";
import type { Session } from "@/lib/supabase/session";
import { award, fromRow, toRow, type AwardResult, type ProgressRow, type XpEvent } from "./engine";

// The only writer of `progress`. Clients can read their row but never write
// it, so XP can't be edited from devtools or the Supabase API. Runs after a
// save has succeeded; a failure here is logged and never fails the save.

const COLUMNS =
  "xp, total_events, last_xp_at, streak, best_streak, last_active_day, active_days, today_day, today_count, today_counts, goals_hit, badges";
const ATTEMPTS = 4;

export async function awardXp(session: Session, event: XpEvent, now = new Date()): Promise<AwardResult | null> {
  try {
    const { data: profile } = await session.supabase
      .from("profiles")
      .select("timezone")
      .eq("id", session.userId)
      .maybeSingle();
    const timezone = profile?.timezone ?? FALLBACK_TIMEZONE;
    const clock = { now, today: localDateIn(timezone, now), hour: localHourIn(timezone, now) };

    const admin = createAdminClient();
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const { data: row, error } = await admin
        .from("progress")
        .select(COLUMNS)
        .eq("user_id", session.userId)
        .single();
      if (error || !row) throw new Error(error?.message ?? "no progress row");

      const result = award(fromRow(row as ProgressRow), event, clock);
      const next = toRow(result.next);
      // Compare-and-swap: every award bumps total_events, so a concurrent
      // award makes this update match no row, and we start over from its result.
      const { data: updated, error: updateError } = await admin
        .from("progress")
        .update({
          ...next,
          badges: next.badges as { [key: string]: Json },
          today_counts: next.today_counts as { [key: string]: Json },
        })
        .eq("user_id", session.userId)
        .eq("total_events", row.total_events)
        .select("user_id");
      if (updateError) throw new Error(updateError.message);
      if (updated.length === 1) return result;
    }
    throw new Error("kept conflicting with concurrent awards");
  } catch (e) {
    console.error(`[xp] couldn't award ${event.kind}:`, e instanceof Error ? e.message : e);
    return null;
  }
}
