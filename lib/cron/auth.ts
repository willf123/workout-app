import { timingSafeEqual } from "node:crypto";

// Vercel Cron calls the route with "Authorization: Bearer <CRON_SECRET>".
// Refuses when the secret isn't configured, so a missing env var never leaves
// the route open.

export const MIN_CRON_SECRET_LENGTH = 16;

export function isCronAuthorized(header: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < MIN_CRON_SECRET_LENGTH || !header) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Guests older than this many days are deleted by the nightly job. */
export const GUEST_TTL_DAYS = 7;
/** Workouts still active after this many hours are closed by the nightly job. */
export const WORKOUT_AUTO_CLOSE_HOURS = 12;

/** The ISO timestamp `hours` before `now`. */
export function hoursBefore(now: Date, hours: number): string {
  return new Date(now.getTime() - hours * 3_600_000).toISOString();
}
