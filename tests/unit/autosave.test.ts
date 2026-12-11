import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SetSaver, type SaveStatus } from "@/lib/exercise/autosave";
import type { SessionSet } from "@/lib/exercise/session";

const row = (id: string, reps = 5): SessionSet => ({
  id,
  exercise_id: "e",
  position: 0,
  set_no: 1,
  reps,
  weight_kg: 100,
  done: false,
});

describe("SetSaver", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("batches changes after a pause, keeping only the latest version of a row", async () => {
    const send = vi.fn(async () => true);
    const statuses: SaveStatus[] = [];
    const saver = new SetSaver(send, (s) => statuses.push(s), 700);
    saver.upsert(row("a", 5));
    saver.upsert(row("a", 6));
    saver.upsert(row("b"));
    expect(send).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(700);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith([row("a", 6), row("b")], []);
    expect(statuses.at(0)).toBe("saving"); // shown as soon as a change is queued
    expect(statuses.at(-1)).toBe("saved");
    expect(saver.pending).toBe(false);
  });

  it("a removed row is deleted, not upserted", async () => {
    const send = vi.fn(async () => true);
    const saver = new SetSaver(send);
    saver.upsert(row("a"));
    saver.remove("a");
    await saver.flush();
    expect(send).toHaveBeenCalledWith([], ["a"]);
  });

  it("retries a failed batch, without overwriting newer edits", async () => {
    const send = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
    const statuses: SaveStatus[] = [];
    const saver = new SetSaver(send, (s) => statuses.push(s), 700, 4000);
    saver.upsert(row("a", 5));
    saver.upsert(row("b", 5));
    expect(await saver.flush()).toBe(false);
    expect(statuses.at(-1)).toBe("error");
    saver.upsert(row("a", 9)); // newer edit while waiting to retry
    await vi.advanceTimersByTimeAsync(700);
    expect(send).toHaveBeenLastCalledWith([row("a", 9), row("b", 5)], []);
    expect(statuses.at(-1)).toBe("saved");
  });

  it("treats a thrown send as a failure", async () => {
    const saver = new SetSaver(async () => {
      throw new Error("offline");
    });
    saver.upsert(row("a"));
    expect(await saver.flush()).toBe(false);
    expect(saver.pending).toBe(true);
    saver.dispose();
  });

  it("flushAll sends everything, including edits made during a send", async () => {
    const batches: string[][] = [];
    const saver: SetSaver = new SetSaver(async (upserts) => {
      batches.push(upserts.map((r) => r.id));
      if (batches.length === 1) saver.upsert(row("late"));
      return true;
    });
    saver.upsert(row("a"));
    expect(await saver.flushAll()).toBe(true);
    expect(batches).toEqual([["a"], ["late"]]);
    expect(saver.pending).toBe(false);
  });
});
