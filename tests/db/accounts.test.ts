import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { writeDemoProgress } from "@/lib/demo/progress";
import { seedDemo } from "@/lib/demo/seed";
import { DEMO_PROFILE } from "@/supabase/seed/demo-week";
import { admin, deleteGuest, newGuest, type Guest } from "./helpers";

// The guest demo end to end against the live project: seeding, converting to
// a real account (sample rows go, the guest's own rows stay, onboarding
// resets), and the nightly cleanup of stale guests.

const guests: Guest[] = [];
async function guest() {
  const g = await newGuest();
  guests.push(g);
  return g;
}

afterAll(async () => {
  for (const g of guests) await deleteGuest(g);
});

const count = async (table: "meals" | "weight_entries" | "workouts", userId: string, sample?: boolean) => {
  let q = admin.from(table).select("id", { count: "exact", head: true }).eq("user_id", userId);
  if (sample !== undefined) q = q.eq("is_sample", sample);
  return (await q).count ?? 0;
};

describe("demo seed", () => {
  let g: Guest;
  beforeAll(async () => {
    g = await guest();
  });

  it("fills a complete profile and a sample week as the guest itself", async () => {
    const now = new Date("2026-12-10T20:00:00Z"); // 3 pm in New York
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test helper client is untyped
    const result = await seedDemo(g.client as any, g.userId, { timezone: "America/New_York", units: "imperial", now });
    expect(result.ok).toBe(true);

    const { data: profile } = await admin
      .from("profiles")
      .select("is_guest, onboarded_at, target_kcal, units_pref, timezone, formula_sex")
      .eq("id", g.userId)
      .single();
    expect(profile).toMatchObject({
      is_guest: true,
      target_kcal: DEMO_PROFILE.target_kcal,
      units_pref: "imperial",
      timezone: "America/New_York",
      formula_sex: "female",
    });
    expect(profile?.onboarded_at).not.toBeNull();

    expect(await count("meals", g.userId, false)).toBe(0);
    expect(await count("meals", g.userId, true)).toBeGreaterThan(15);
    expect(await count("weight_entries", g.userId, true)).toBe(5);
    // 3 pm local: both strength sessions, the run and today's walk.
    expect(await count("workouts", g.userId, true)).toBe(4);
    const { data: sets } = await admin.from("workout_sets").select("id").eq("user_id", g.userId);
    expect(sets?.length).toBe(22);
    const { data: cardio } = await admin.from("cardio_entries").select("id").eq("user_id", g.userId);
    expect(cardio?.length).toBe(2);

    const { data: items } = await admin.from("meal_items").select("id").eq("user_id", g.userId);
    expect(items?.length).toBeGreaterThan(30);
  });
});

describe("converting a guest", () => {
  let g: Guest;
  let ownMealId: string;

  beforeAll(async () => {
    g = await guest();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test helper client is untyped
    const seeded = await seedDemo(g.client as any, g.userId, { timezone: "UTC", units: "metric" });
    if (seeded.ok) await writeDemoProgress(g.userId, seeded.progress);
    const { data } = await g.client
      .from("meals")
      .insert({ local_date: new Date().toISOString().slice(0, 10), meal_type: "snack", source: "manual" })
      .select("id")
      .single();
    ownMealId = data!.id;
  });

  it("keeps the guest's own meals, drops the sample week and restarts onboarding", async () => {
    // What a confirmed email link does to an anonymous user.
    const { error } = await admin.auth.admin.updateUserById(g.userId, {
      email: `convert-${g.userId.slice(0, 8)}@workout-app.test`,
      email_confirm: true,
      password: "a-long-test-password",
    });
    expect(error).toBeNull();

    const { data: user } = await admin.auth.admin.getUserById(g.userId);
    expect(user.user?.is_anonymous).toBe(false);

    const { data: profile } = await admin.from("profiles").select("is_guest, onboarded_at").eq("id", g.userId).single();
    expect(profile).toEqual({ is_guest: false, onboarded_at: null });

    expect(await count("meals", g.userId, true)).toBe(0);
    expect(await count("weight_entries", g.userId, true)).toBe(0);
    expect(await count("workouts", g.userId, true)).toBe(0);
    const { data: sets } = await admin.from("workout_sets").select("id").eq("user_id", g.userId);
    expect(sets).toEqual([]);
    const { data: own } = await admin.from("meals").select("id").eq("user_id", g.userId);
    expect(own).toEqual([{ id: ownMealId }]);

    // The sample week's progress goes with it.
    const { data: progress } = await admin.from("progress").select("xp, streak, badges").eq("user_id", g.userId).single();
    expect(progress).toEqual({ xp: 0, streak: 0, badges: {} });
  });
});

describe("nightly cron", () => {
  it("rejects calls without the secret", async () => {
    process.env.CRON_SECRET = "test-secret-0123456789abcdef";
    const { GET } = await import("@/app/api/cron/nightly/route");
    const res = await GET(new Request("http://x/api/cron/nightly") as never);
    expect(res.status).toBe(401);
  });

  it("deletes guests older than 7 days with their photos, and leaves new ones", async () => {
    process.env.CRON_SECRET = "test-secret-0123456789abcdef";
    const stale = await guest();
    const fresh = await guest();

    const photo = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
    const upload = await stale.client.storage
      .from("meal-photos")
      .upload(`${stale.userId}/old.jpg`, photo, { contentType: "image/jpeg" });
    expect(upload.error).toBeNull();
    await admin
      .from("profiles")
      .update({ created_at: new Date(Date.now() - 8 * 86_400_000).toISOString() })
      .eq("id", stale.userId);

    const { GET } = await import("@/app/api/cron/nightly/route");
    const res = await GET(
      new Request("http://x/api/cron/nightly", {
        headers: { authorization: "Bearer test-secret-0123456789abcdef" },
      }) as never,
    );
    expect(res.status).toBe(200);
    const report = await res.json();
    expect(report.guestsDeleted).toBeGreaterThanOrEqual(1);
    expect(report.guestErrors).toBe(0);

    const { data: gone } = await admin.auth.admin.getUserById(stale.userId);
    expect(gone.user).toBeNull();
    const { data: files } = await admin.storage.from("meal-photos").list(stale.userId);
    expect(files).toEqual([]);

    const { data: kept } = await admin.auth.admin.getUserById(fresh.userId);
    expect(kept.user?.id).toBe(fresh.userId);
  });
});
