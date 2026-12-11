// Autosave queue for a live session. Changes are batched and sent after a
// short pause; a failed send keeps its rows (unless something newer replaced
// them) and retries. Framework-free so it is unit-tested with fake timers.

import type { SessionSet } from "./session";

export type SaveStatus = "saved" | "saving" | "error";
export type Send = (upserts: SessionSet[], deletes: string[]) => Promise<boolean>;

export class SetSaver {
  private upserts = new Map<string, SessionSet>();
  private deletes = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private inFlight: Promise<boolean> | null = null;

  constructor(
    private readonly send: Send,
    private readonly onStatus: (status: SaveStatus) => void = () => {},
    private readonly delayMs = 700,
    private readonly retryMs = 4000,
  ) {}

  get pending(): boolean {
    return this.upserts.size > 0 || this.deletes.size > 0 || this.inFlight != null;
  }

  upsert(row: SessionSet) {
    this.deletes.delete(row.id);
    this.upserts.set(row.id, row);
    this.queued();
  }

  remove(id: string) {
    this.upserts.delete(id);
    this.deletes.add(id);
    this.queued();
  }

  /** Sends what is queued now. Resolves false when the send failed. */
  async flush(): Promise<boolean> {
    this.clearTimer();
    if (this.inFlight) {
      const ok = await this.inFlight;
      if (!ok) return false;
    }
    if (this.upserts.size === 0 && this.deletes.size === 0) {
      this.onStatus("saved");
      return true;
    }
    const upserts = [...this.upserts.values()];
    const deletes = [...this.deletes];
    this.upserts.clear();
    this.deletes.clear();
    this.onStatus("saving");

    this.inFlight = this.send(upserts, deletes).catch(() => false);
    const ok = await this.inFlight;
    this.inFlight = null;

    if (!ok) {
      // Put the batch back, unless the row was changed or removed meanwhile.
      for (const row of upserts) {
        if (!this.upserts.has(row.id) && !this.deletes.has(row.id)) this.upserts.set(row.id, row);
      }
      for (const id of deletes) if (!this.upserts.has(id)) this.deletes.add(id);
      this.onStatus("error");
      this.schedule(this.retryMs);
      return false;
    }
    if (this.upserts.size || this.deletes.size) this.schedule(this.delayMs);
    else this.onStatus("saved");
    return true;
  }

  /** Keeps flushing until nothing is queued; false on the first failure. */
  async flushAll(): Promise<boolean> {
    for (let i = 0; i < 10; i++) {
      if (!(await this.flush())) return false;
      if (!this.pending) return true;
    }
    return !this.pending;
  }

  dispose() {
    this.clearTimer();
  }

  /** Shows "saving" as soon as a change is queued, not only once it's sent. */
  private queued() {
    this.onStatus("saving");
    this.schedule(this.delayMs);
  }

  private schedule(ms: number) {
    this.clearTimer();
    this.timer = setTimeout(() => void this.flush(), ms);
  }

  private clearTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
