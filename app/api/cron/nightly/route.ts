import { NextResponse, type NextRequest } from "next/server";
import { GUEST_TTL_DAYS, hoursBefore, isCronAuthorized } from "@/lib/cron/auth";
import { createAdminClient } from "@/lib/supabase/server";

// Nightly Vercel Cron (vercel.json). Vercel sends "Authorization: Bearer
// $CRON_SECRET"; anything else gets 401.
//  1. Deletes guests that never converted, GUEST_TTL_DAYS after they started.
//     Photos go first through the Storage API (deleting the user cascades
//     their rows but leaves files behind), then the auth user.
//  2. Closes workouts still active after 12 hours.
// Each run handles a bounded batch; anything left waits for the next night.

export const maxDuration = 60;

const GUEST_BATCH = 100;
const PHOTO_PAGE = 1000;

export async function GET(request: NextRequest) {
  if (!isCronAuthorized(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const now = new Date();
  const report = { guestsDeleted: 0, photosRemoved: 0, guestErrors: 0, workoutsClosed: 0 };

  // ------------------------------------------------------------ stale guests
  const { data: guests, error: guestError } = await admin
    .from("profiles")
    .select("id")
    .eq("is_guest", true)
    .lt("created_at", hoursBefore(now, GUEST_TTL_DAYS * 24))
    .order("created_at")
    .limit(GUEST_BATCH);
  if (guestError) console.error("[cron] couldn't list guests", guestError.message);

  for (const { id } of guests ?? []) {
    try {
      // Re-check with the auth admin API: only ever delete anonymous users.
      const { data: user } = await admin.auth.admin.getUserById(id);
      if (!user?.user?.is_anonymous) continue;

      for (;;) {
        const { data: files, error } = await admin.storage.from("meal-photos").list(id, { limit: PHOTO_PAGE });
        if (error) throw error;
        if (!files?.length) break;
        const { error: removeError } = await admin.storage
          .from("meal-photos")
          .remove(files.map((f) => `${id}/${f.name}`));
        if (removeError) throw removeError;
        report.photosRemoved += files.length;
        if (files.length < PHOTO_PAGE) break;
      }

      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) throw error;
      report.guestsDeleted++;
    } catch (err) {
      report.guestErrors++;
      console.error("[cron] couldn't delete guest", id, err instanceof Error ? err.message : err);
    }
  }

  // ------------------------------------------------------- forgotten workouts
  // auto_close_workouts() (migration 20261211000200) ends each one at its last
  // completed set; the Workout tab runs the same function for its user.
  const { data: closed, error: workoutError } = await admin.rpc("auto_close_workouts");
  if (workoutError) console.error("[cron] couldn't close workouts", workoutError.message);
  else report.workoutsClosed = closed ?? 0;

  console.log("[cron] nightly", JSON.stringify(report));
  return NextResponse.json(report);
}
