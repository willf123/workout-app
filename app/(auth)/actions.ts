"use server";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { writeDemoProgress } from "@/lib/demo/progress";
import { seedDemo } from "@/lib/demo/seed";
import { FALLBACK_TIMEZONE, isValidTimeZone } from "@/lib/meals/time";
import type { Database } from "@/lib/supabase/database.types";
import { supabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export type DemoResult = { ok: false; message: string };

/**
 * "Try demo": signs in as an anonymous guest and seeds a sample profile and
 * week, then opens the diary. The browser passes its timezone and unit
 * preference so the sample days line up with the visitor's own today.
 */
export async function startDemo(input: { timezone?: unknown; units?: unknown }): Promise<DemoResult> {
  const supabase = await createClient();
  const { data: current } = await supabase.auth.getClaims();
  if (current?.claims?.sub) redirect("/diary");

  const { data, error } = await supabase.auth.signInAnonymously();
  if (error || !data.session || !data.user) {
    console.error("[startDemo] anonymous sign-in failed", error?.message);
    return {
      ok: false,
      message:
        error?.status === 429
          ? "Too many demos were started from your network. Try again in an hour."
          : "We couldn't start the demo. Try again.",
    };
  }

  // The cookie client may not see the new session until the next request, so
  // seed through a client that carries the fresh access token directly.
  const { url, publishableKey } = supabaseEnv();
  const db = createSupabaseClient<Database>(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${data.session.access_token}` } },
  });

  const seeded = await seedDemo(db, data.user.id, {
    timezone: isValidTimeZone(input.timezone) ? input.timezone : FALLBACK_TIMEZONE,
    units: input.units === "imperial" ? "imperial" : "metric",
  });
  if (!seeded.ok) {
    console.error("[startDemo] seeding failed at", seeded.step, seeded.message);
    // Leave no half-seeded session behind; the nightly job removes the user.
    await supabase.auth.signOut();
    return { ok: false, message: "We couldn't set up the demo. Try again." };
  }
  await writeDemoProgress(data.user.id, seeded.progress);

  redirect("/diary");
}

/** Signs out on this device and returns to the landing page. */
export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}
