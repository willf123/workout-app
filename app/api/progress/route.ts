import { NextResponse } from "next/server";
import { loadProgress } from "@/lib/gamification/load";
import { getSession } from "@/lib/supabase/session";

// GET /api/progress: the signed-in user's XP, streak, daily goal and badges.
// Read-only; the progress bar polls it after navigation and saves.

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const snapshot = await loadProgress(session);
  return NextResponse.json(snapshot, { headers: { "Cache-Control": "private, no-store" } });
}
