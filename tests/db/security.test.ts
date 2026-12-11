import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  admin,
  anonymous,
  deleteGuest,
  newGuest,
  PERMISSION_DENIED,
  type Guest,
} from "./helpers";

// Two guests, A and B, prove that rows, files and server-only tables are
// isolated. A third, no-session client proves `anon` gets nothing.
let a: Guest;
let b: Guest;
const today = new Date().toISOString().slice(0, 10);

beforeAll(async () => {
  a = await newGuest();
  b = await newGuest();
});

afterAll(async () => {
  await deleteGuest(a);
  await deleteGuest(b);
});

describe("new user", () => {
  it("gets a guest profile and a zeroed progress row from the trigger", async () => {
    const { data: profile, error } = await a.client
      .from("profiles")
      .select("id, is_guest, units_pref, exercise_eatback_pct")
      .single();
    expect(error).toBeNull();
    expect(profile).toMatchObject({
      id: a.userId,
      is_guest: true,
      units_pref: "metric",
      exercise_eatback_pct: 50,
    });

    const { data: progress } = await a.client.from("progress").select("xp, streak").single();
    expect(progress).toEqual({ xp: 0, streak: 0 });
  });
});

describe("progress (read-only to clients)", () => {
  it("can't be updated by its owner", async () => {
    const { error } = await a.client.from("progress").update({ xp: 999_999 }).eq("user_id", a.userId);
    expect(error?.code).toBe(PERMISSION_DENIED);

    const { data } = await admin.from("progress").select("xp").eq("user_id", a.userId).single();
    expect(data?.xp).toBe(0);
  });

  it("can't be inserted or deleted by a client", async () => {
    const insert = await a.client.from("progress").insert({ user_id: a.userId, xp: 5 });
    expect(insert.error?.code).toBe(PERMISSION_DENIED);
    const del = await a.client.from("progress").delete().eq("user_id", a.userId);
    expect(del.error?.code).toBe(PERMISSION_DENIED);
  });

  it("isn't visible to other users", async () => {
    const { data } = await b.client.from("progress").select("user_id").eq("user_id", a.userId);
    expect(data).toEqual([]);
  });
});

describe("ai_usage (read-only to clients)", () => {
  it("can't be inserted into by a client", async () => {
    const { error } = await a.client
      .from("ai_usage")
      .insert({ user_id: a.userId, usage_date: today, kind: "analyze", count: 0 });
    expect(error?.code).toBe(PERMISSION_DENIED);
  });

  it("can't be updated or deleted by a client", async () => {
    const update = await a.client.from("ai_usage").update({ count: 0 }).eq("user_id", a.userId);
    expect(update.error?.code).toBe(PERMISSION_DENIED);
    const del = await a.client.from("ai_usage").delete().eq("user_id", a.userId);
    expect(del.error?.code).toBe(PERMISSION_DENIED);
  });
});

describe("increment_ai_usage", () => {
  it("can't be called by a signed-in client", async () => {
    const { data, error } = await a.client.rpc("increment_ai_usage", {
      p_user: a.userId,
      p_kind: "analyze",
      p_cap: 1000,
      p_global_cap: 1000,
    });
    expect(error).not.toBeNull();
    expect(data).toBeNull();

    const { data: rows } = await admin.from("ai_usage").select("id").eq("user_id", a.userId);
    expect(rows).toEqual([]);
  });

  it("can't be called without a session", async () => {
    const { error } = await anonymous.rpc("increment_ai_usage", {
      p_user: a.userId,
      p_kind: "analyze",
      p_cap: 1000,
      p_global_cap: 1000,
    });
    expect(error).not.toBeNull();
  });

  describe("called by the server", () => {
    // The function dates counters in America/New_York; so must the test.
    const nyToday = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(
      new Date(),
    );
    const globalRow = () =>
      admin
        .from("ai_usage")
        .select("id, count")
        .is("user_id", null)
        .eq("kind", "chat")
        .eq("usage_date", nyToday)
        .maybeSingle();

    // These calls also bump today's real global counter, so put it back after.
    let globalBefore: number | null = null;

    beforeAll(async () => {
      const { data } = await globalRow();
      globalBefore = data?.count ?? null;
    });

    afterAll(async () => {
      const { data: row } = await globalRow();
      if (!row) return;
      if (globalBefore === null) {
        await admin.from("ai_usage").delete().eq("id", row.id);
      } else {
        await admin.from("ai_usage").update({ count: globalBefore }).eq("id", row.id);
      }
    });

    const call = (user: Guest, cap: number, globalCap: number) =>
      admin
        .rpc("increment_ai_usage", {
          p_user: user.userId,
          p_kind: "chat",
          p_cap: cap,
          p_global_cap: globalCap,
        })
        .single<{ allowed: boolean; user_count: number | null; global_count: number | null; reason: string | null }>();

    it("counts up to the user's cap, then refuses", async () => {
      const big = 1_000_000;
      const first = await call(a, 2, big);
      expect(first.error).toBeNull();
      expect(first.data).toMatchObject({ allowed: true, user_count: 1, reason: null });

      const second = await call(a, 2, big);
      expect(second.data).toMatchObject({ allowed: true, user_count: 2 });

      const third = await call(a, 2, big);
      expect(third.data).toMatchObject({ allowed: false, user_count: 2, reason: "user_cap" });
    });

    it("lets the user see their own count, but not the global row", async () => {
      const { data } = await a.client.from("ai_usage").select("user_id, kind, count");
      expect(data).toEqual([{ user_id: a.userId, kind: "chat", count: 2 }]);
    });

    it("refuses at the global cap and gives the user's increment back", async () => {
      const { data: global } = await globalRow();
      const current = global!.count as number;

      // Room for exactly one more call globally.
      const ok = await call(b, 10, current + 1);
      expect(ok.data).toMatchObject({ allowed: true, user_count: 1, global_count: current + 1 });

      const refused = await call(b, 10, current + 1);
      expect(refused.data).toMatchObject({ allowed: false, reason: "global_cap", user_count: 1 });

      const { data: bRow } = await admin
        .from("ai_usage")
        .select("count")
        .eq("user_id", b.userId)
        .single();
      expect(bRow?.count).toBe(1);
    });

    it("treats a cap of 0 as switched off", async () => {
      const off = await call(b, 10, 0);
      expect(off.data).toMatchObject({ allowed: false, reason: "global_cap" });
    });

    it("holds the cap under concurrent calls", async () => {
      const results = await Promise.all(
        Array.from({ length: 8 }, () => call(a, 5, 1_000_000)),
      );
      // A already used 2 of 5 above, so exactly 3 of these 8 may pass.
      expect(results.filter((r) => r.data?.allowed).length).toBe(3);
      const { data } = await admin.from("ai_usage").select("count").eq("user_id", a.userId).single();
      expect(data?.count).toBe(5);
    });
  });
});

describe("profiles", () => {
  it("lets the owner edit profile fields, and sets formula_sex from gender", async () => {
    const { error } = await a.client
      .from("profiles")
      .update({ units_pref: "imperial", gender: "male" })
      .eq("id", a.userId);
    expect(error).toBeNull();

    const { data } = await a.client.from("profiles").select("units_pref, gender, formula_sex").single();
    expect(data).toEqual({ units_pref: "imperial", gender: "male", formula_sex: "male" });
  });

  it("requires a formula choice for non-binary and undisclosed", async () => {
    const { error } = await a.client
      .from("profiles")
      .update({ gender: "non_binary", formula_sex: null })
      .eq("id", a.userId);
    expect(error).not.toBeNull();
  });

  it("lets the owner set the exercise eat-back share to 0, 50 or 100 only", async () => {
    const ok = await a.client.from("profiles").update({ exercise_eatback_pct: 100 }).eq("id", a.userId);
    expect(ok.error).toBeNull();
    const bad = await a.client.from("profiles").update({ exercise_eatback_pct: 75 }).eq("id", a.userId);
    expect(bad.error).not.toBeNull();
    const { data } = await a.client.from("profiles").select("exercise_eatback_pct").single();
    expect(data?.exercise_eatback_pct).toBe(100);
  });

  it("won't let a guest mark themselves as not a guest", async () => {
    const { error } = await a.client.from("profiles").update({ is_guest: false }).eq("id", a.userId);
    expect(error?.code).toBe(PERMISSION_DENIED);
  });

  it("won't let a user edit someone else's profile", async () => {
    const { data } = await b.client
      .from("profiles")
      .update({ units_pref: "imperial" })
      .eq("id", a.userId)
      .select();
    expect(data).toEqual([]);
  });
});

describe("own-row tables", () => {
  let mealId: string;

  beforeAll(async () => {
    const { data, error } = await a.client
      .from("meals")
      .insert({ local_date: today, meal_type: "lunch", source: "manual" })
      .select("id, user_id")
      .single();
    if (error) throw error;
    expect(data.user_id).toBe(a.userId); // user_id defaults to auth.uid()
    mealId = data.id;
  });

  it("hides one user's meals from another", async () => {
    const { data } = await b.client.from("meals").select("id").eq("id", mealId);
    expect(data).toEqual([]);
  });

  it("won't let a user insert a row owned by someone else", async () => {
    const { error } = await b.client
      .from("meals")
      .insert({ user_id: a.userId, local_date: today, meal_type: "lunch", source: "manual" });
    expect(error).not.toBeNull();
  });

  it("won't let a user attach an item to someone else's meal", async () => {
    const { error } = await b.client
      .from("meal_items")
      .insert({ meal_id: mealId, name: "sneaky", kcal: 100 });
    expect(error).not.toBeNull();
  });

  it("rejects out-of-range nutrition values", async () => {
    const { error } = await a.client
      .from("meal_items")
      .insert({ meal_id: mealId, name: "too big", kcal: 99_999 });
    expect(error).not.toBeNull();
  });

  it("gives a session-less client nothing", async () => {
    const { error } = await anonymous.from("meals").select("id");
    expect(error?.code).toBe(PERMISSION_DENIED);
  });
});

describe("exercises", () => {
  let builtInId: string;
  let customId: string;
  let workoutId: string;
  const builtInName = `zz test built-in ${Date.now()}`;

  beforeAll(async () => {
    const { data, error } = await admin
      .from("exercises")
      .insert({ user_id: null, name: builtInName, kind: "strength", met: 5 })
      .select("id")
      .single();
    if (error) throw error;
    builtInId = data.id;

    const custom = await a.client
      .from("exercises")
      .insert({ name: "A's secret lift", kind: "strength" })
      .select("id")
      .single();
    if (custom.error) throw custom.error;
    customId = custom.data.id;

    const workout = await b.client
      .from("workouts")
      .insert({ local_date: today })
      .select("id")
      .single();
    if (workout.error) throw workout.error;
    workoutId = workout.data.id;
  });

  afterAll(async () => {
    // Sets block deleting the exercise they use (on delete restrict), and this
    // runs before the users are deleted, so remove B's workout first.
    await admin.from("workouts").delete().eq("id", workoutId);
    const { error } = await admin.from("exercises").delete().eq("id", builtInId);
    if (error) throw error;
  });

  it("shows built-ins to everyone but lets no client change them", async () => {
    const { data } = await a.client.from("exercises").select("id").eq("id", builtInId);
    expect(data).toHaveLength(1);

    const update = await a.client.from("exercises").update({ met: 1 }).eq("id", builtInId).select();
    expect(update.data).toEqual([]);
    const del = await a.client.from("exercises").delete().eq("id", builtInId).select();
    expect(del.data).toEqual([]);

    const { data: still } = await admin.from("exercises").select("met").eq("id", builtInId).single();
    expect(Number(still?.met)).toBe(5);
  });

  it("won't let a client create a built-in", async () => {
    const { error } = await a.client
      .from("exercises")
      .insert({ user_id: null, name: "fake built-in", kind: "strength" });
    expect(error).not.toBeNull();
  });

  it("keeps custom exercises private", async () => {
    const { data } = await b.client.from("exercises").select("id").eq("id", customId);
    expect(data).toEqual([]);
  });

  it("won't let a user log a set against someone else's custom exercise", async () => {
    const { error } = await b.client
      .from("workout_sets")
      .insert({ workout_id: workoutId, exercise_id: customId, position: 0, set_no: 1 });
    expect(error).not.toBeNull();
  });

  it("allows a set against a built-in exercise", async () => {
    const { error } = await b.client
      .from("workout_sets")
      .insert({ workout_id: workoutId, exercise_id: builtInId, position: 0, set_no: 1, reps: 5, weight_kg: 100 });
    expect(error).toBeNull();
  });

  it("allows only one active workout per user", async () => {
    const { error } = await b.client.from("workouts").insert({ local_date: today });
    expect(error).not.toBeNull();
  });
});

describe("meal-photos storage", () => {
  const photo = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: "image/jpeg" });

  it("lets a user upload to and read from their own folder", async () => {
    const path = `${a.userId}/test.jpg`;
    const up = await a.client.storage.from("meal-photos").upload(path, photo);
    expect(up.error).toBeNull();
    const signed = await a.client.storage.from("meal-photos").createSignedUrl(path, 60);
    expect(signed.error).toBeNull();
  });

  it("won't let a user upload into someone else's folder", async () => {
    const { error } = await b.client.storage.from("meal-photos").upload(`${a.userId}/evil.jpg`, photo);
    expect(error).not.toBeNull();
  });

  it("won't let a user read someone else's photo", async () => {
    const { error } = await b.client.storage.from("meal-photos").createSignedUrl(`${a.userId}/test.jpg`, 60);
    expect(error).not.toBeNull();
  });

  it("is not public", async () => {
    const { data } = admin.storage.from("meal-photos").getPublicUrl(`${a.userId}/test.jpg`);
    const res = await fetch(data.publicUrl);
    expect(res.ok).toBe(false);
  });
});
