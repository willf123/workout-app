import "server-only";
import { loadDayWorkouts, loadDoneWorkoutsSince } from "@/lib/exercise/workouts";
import { addDays } from "@/lib/meals/dates";
import { FALLBACK_TIMEZONE, localDateIn } from "@/lib/meals/time";
import { DEFAULT_EATBACK, sumItems } from "@/lib/nutrition/totals";
import type { Session } from "@/lib/supabase/session";
import type { Units } from "@/lib/units";
import { buildDiarySummary, HISTORY_TURNS, type ChatTurn } from "./prompt";

// Reads what the coach needs, as the user (RLS applies).

export type StoredMessage = ChatTurn & { id: string; createdAt: string };

/** The latest `limit` messages, oldest first. */
export async function loadMessages({ supabase }: Session, limit: number): Promise<StoredMessage[] | null> {
  const { data, error } = await supabase
    .from("chat_messages")
    .select("id, role, content, created_at")
    .order("created_at", { ascending: false })
    .order("role", { ascending: true }) // a tie puts "assistant" after "user" once reversed
    .limit(limit);
  if (error) return null;
  return data
    .reverse()
    .map((m) => ({ id: m.id, role: m.role === "assistant" ? "assistant" : "user", content: m.content, createdAt: m.created_at }));
}

/** The last HISTORY_TURNS exchanges, sent to Gemini with the new message. */
export async function loadHistory(session: Session): Promise<ChatTurn[]> {
  const rows = (await loadMessages(session, HISTORY_TURNS * 2)) ?? [];
  // Gemini expects the conversation to start with the user.
  const start = rows.findIndex((m) => m.role === "user");
  return start === -1 ? [] : rows.slice(start).map(({ role, content }) => ({ role, content }));
}

/** Today's diary in numbers for the coach, or null if it couldn't be read. */
export async function loadDiarySummary(session: Session): Promise<string | null> {
  const { supabase, userId } = session;
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("timezone, units_pref, goal, exercise_eatback_pct, target_kcal, target_protein_g, target_carbs_g, target_fat_g")
    .eq("id", userId)
    .maybeSingle();
  if (error || !profile) return null;

  const today = localDateIn(profile.timezone ?? FALLBACK_TIMEZONE);
  const weekAgo = addDays(today, -7);
  const [{ data: meals, error: mealsError }, workoutsToday, week] = await Promise.all([
    supabase
      .from("meals")
      .select("local_date, meal_items(kcal, protein_g, carbs_g, fat_g)")
      .gte("local_date", weekAgo)
      .lte("local_date", today),
    loadDayWorkouts(session, today),
    loadDoneWorkoutsSince(session, addDays(today, -6)),
  ]);
  if (mealsError || !workoutsToday || !week) return null;

  const byDay = new Map<string, number>();
  const todayItems = [];
  for (const m of meals ?? []) {
    if (m.local_date === today) todayItems.push(...m.meal_items);
    else byDay.set(m.local_date, (byDay.get(m.local_date) ?? 0) + sumItems(m.meal_items).kcal);
  }

  return buildDiarySummary({
    today,
    units: (profile.units_pref === "imperial" ? "imperial" : "metric") as Units,
    goal: profile.goal,
    targets: {
      kcal: profile.target_kcal,
      protein_g: profile.target_protein_g,
      carbs_g: profile.target_carbs_g,
      fat_g: profile.target_fat_g,
    },
    eaten: sumItems(todayItems),
    pastDaysKcal: [...byDay.values()].filter((kcal) => kcal > 0),
    workoutsToday,
    eatbackPct: profile.exercise_eatback_pct ?? DEFAULT_EATBACK,
    weekTonnageKg: week.reduce((sum, w) => sum + w.tonnageKg, 0),
    weekWorkouts: week.length,
  });
}
