import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, deleteGuest, newGuest, type Guest } from "./helpers";

// Live sessions: done_at is stamped by the database, and auto_close_workouts()
// closes only the caller's stale workouts, ending them at the last ticked set.
let a: Guest;
let b: Guest;
let exerciseId: string;
const today = new Date().toISOString().slice(0, 10);
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();

beforeAll(async () => {
  a = await newGuest();
  b = await newGuest();
  const { data, error } = await admin.from("exercises").select("id").is("user_id", null).eq("name", "Bench press").single();
  if (error) throw error;
  exerciseId = data.id;
});

afterAll(async () => {
  await deleteGuest(a);
  await deleteGuest(b);
});

async function workout(g: Guest, startedAt: string) {
  const { data, error } = await g.client
    .from("workouts")
    .insert({ local_date: today, started_at: startedAt })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

describe("workout_sets.done_at", () => {
  it("is stamped when a set is ticked, kept on later edits and cleared on untick", async () => {
    const id = await workout(a, hoursAgo(1));
    const fake = "2000-01-01T00:00:00Z";
    const { data: set, error } = await a.client
      .from("workout_sets")
      .insert({ workout_id: id, exercise_id: exerciseId, position: 0, set_no: 1, reps: 5, weight_kg: 60, done_at: fake })
      .select("id, done_at")
      .single();
    expect(error).toBeNull();
    expect(set!.done_at).toBeNull();

    const ticked = await a.client.from("workout_sets").update({ done: true, done_at: fake }).eq("id", set!.id).select("done_at").single();
    const stamp = ticked.data!.done_at as string;
    expect(Math.abs(new Date(stamp).getTime() - Date.now())).toBeLessThan(60_000);

    const edited = await a.client.from("workout_sets").update({ reps: 6, done_at: fake }).eq("id", set!.id).select("done_at").single();
    expect(new Date(edited.data!.done_at as string).getTime()).toBe(new Date(stamp).getTime());

    const unticked = await a.client.from("workout_sets").update({ done: false }).eq("id", set!.id).select("done_at").single();
    expect(unticked.data!.done_at).toBeNull();

    await a.client.from("workouts").delete().eq("id", id);
  });
});

describe("auto_close_workouts", () => {
  it("closes only the caller's workouts that are over 12 hours old", async () => {
    // A: a stale workout with one ticked set, and a fresh one. B: a stale one.
    const stale = await workout(a, hoursAgo(13));
    const sets = await a.client.from("workout_sets").insert([
      { workout_id: stale, exercise_id: exerciseId, position: 0, set_no: 1, reps: 5, weight_kg: 100, done: true },
      { workout_id: stale, exercise_id: exerciseId, position: 0, set_no: 2, reps: 5, weight_kg: 100, done: false },
    ]);
    expect(sets.error).toBeNull();
    // Only one active workout per user, so A's fresh one waits until after.
    const bStale = await workout(b, hoursAgo(14));

    const { data: count, error } = await a.client.rpc("auto_close_workouts");
    expect(error).toBeNull();
    expect(count).toBe(1);

    const { data: closed } = await admin
      .from("workouts")
      .select("status, started_at, ended_at, duration_min, kcal_burned")
      .eq("id", stale)
      .single();
    expect(closed!.status).toBe("done");
    // Ended at the ticked set (just now), not at the 12-hour mark.
    expect(Math.abs(new Date(closed!.ended_at as string).getTime() - Date.now())).toBeLessThan(60_000);
    expect(Number(closed!.duration_min)).toBeGreaterThan(12 * 60);
    // A guest with no weigh-in gets no invented calories.
    expect(closed!.kcal_burned).toBeNull();

    const { data: other } = await admin.from("workouts").select("status").eq("id", bStale).single();
    expect(other!.status).toBe("active");

    // A fresh workout is left alone.
    const fresh = await workout(a, hoursAgo(1));
    const again = await a.client.rpc("auto_close_workouts");
    expect(again.data).toBe(0);
    const { data: still } = await admin.from("workouts").select("status").eq("id", fresh).single();
    expect(still!.status).toBe("active");
  });

  it("ends a session with no ticked sets at its start, with zero duration", async () => {
    const { error: weighIn } = await b.client.from("weight_entries").insert({ local_date: today, weight_kg: 80 });
    expect(weighIn).toBeNull();
    const { data: count } = await b.client.rpc("auto_close_workouts");
    expect(count).toBe(1);
    const { data } = await admin
      .from("workouts")
      .select("started_at, ended_at, duration_min, kcal_burned")
      .eq("user_id", b.userId)
      .single();
    expect(new Date(data!.ended_at as string).getTime()).toBe(new Date(data!.started_at as string).getTime());
    expect(Number(data!.duration_min)).toBe(0);
    expect(Number(data!.kcal_burned)).toBe(0);
  });

  it("closes workouts with a weigh-in using MET 5.0", async () => {
    const id = await workout(b, hoursAgo(13));
    const { error } = await b.client.from("workout_sets").insert({
      workout_id: id, exercise_id: exerciseId, position: 0, set_no: 1, reps: 5, weight_kg: 100, done: true,
    });
    expect(error).toBeNull();
    await b.client.rpc("auto_close_workouts");
    const { data } = await admin.from("workouts").select("duration_min, kcal_burned").eq("id", id).single();
    const expected = Math.round(5.0 * 80 * (Number(data!.duration_min) / 60));
    expect(Math.abs(Number(data!.kcal_burned) - expected)).toBeLessThanOrEqual(1);
  });
});

describe("cardio_entries", () => {
  it("accepts duration alone or distance + speed, and refuses anything less", async () => {
    // A finished workout (A still has an active one from the tests above).
    const { data: w, error } = await a.client
      .from("workouts")
      .insert({ local_date: today, started_at: hoursAgo(1), ended_at: new Date().toISOString(), status: "done" })
      .select("id")
      .single();
    expect(error).toBeNull();
    const id = w!.id as string;
    const { data: ex } = await admin.from("exercises").select("id").is("user_id", null).eq("name", "Elliptical").single();
    const row = (extra: Record<string, number>) => ({ workout_id: id, exercise_id: ex!.id, ...extra });

    expect((await a.client.from("cardio_entries").insert(row({ duration_min: 30 }))).error).toBeNull();
    expect((await a.client.from("cardio_entries").insert(row({ distance_km: 5, speed_kmh: 10 }))).error).toBeNull();
    const onlyDistance = await a.client.from("cardio_entries").insert(row({ distance_km: 5 }));
    expect(onlyDistance.error?.code).toBe("23514");
    await a.client.from("workouts").delete().eq("id", id);
  });
});
