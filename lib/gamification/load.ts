import "server-only";
import { FALLBACK_TIMEZONE, localDateIn } from "@/lib/meals/time";
import type { Session } from "@/lib/supabase/session";
import { fromRow, initialProgress, type Progress, type ProgressRow } from "./engine";

export type ProgressSnapshot = { progress: Progress; today: string };

/** The user's own progress row (through RLS) and today's date in their timezone. */
export async function loadProgress({ supabase, userId }: Session): Promise<ProgressSnapshot> {
  const [{ data: row }, { data: profile }] = await Promise.all([
    supabase
      .from("progress")
      .select(
        "xp, total_events, last_xp_at, streak, best_streak, last_active_day, active_days, today_day, today_count, today_counts, goals_hit, badges",
      )
      .eq("user_id", userId)
      .maybeSingle(),
    supabase.from("profiles").select("timezone").eq("id", userId).maybeSingle(),
  ]);
  return {
    progress: row ? fromRow(row as ProgressRow) : initialProgress,
    today: localDateIn(profile?.timezone ?? FALLBACK_TIMEZONE),
  };
}
