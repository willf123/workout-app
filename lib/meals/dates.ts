// Calendar-date helpers for the diary. Dates are plain "YYYY-MM-DD" strings in
// the user's timezone (see time.ts); the math runs in UTC so no zone or DST
// shift can move a date. Pure, so it's unit-tested.

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function toUtc(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

/** True for a real calendar date written as YYYY-MM-DD (rejects 2026-02-30). */
export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const d = toUtc(value);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** The date `days` after (or before, if negative) `iso`. */
export function addDays(iso: string, days: number): string {
  const d = toUtc(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** How far back the diary and the log form reach. */
export const DIARY_DAYS_BACK = 365;

/** Whether `iso` is a date the diary can show: not after today, not too old. */
export function isDiaryDate(iso: string, today: string): boolean {
  return isIsoDate(iso) && iso <= today && iso >= addDays(today, -DIARY_DAYS_BACK);
}

/** The diary URL for a day: /diary for today, /diary/YYYY-MM-DD otherwise. */
export function diaryHref(iso: string, today: string): string {
  return iso === today ? "/diary" : `/diary/${iso}`;
}

/** "Today", "Yesterday", or e.g. "Mon, Dec 7" (with the year if it isn't this year's). */
export function dayLabel(iso: string, today: string): string {
  if (iso === today) return "Today";
  if (iso === addDays(today, -1)) return "Yesterday";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(iso.slice(0, 4) !== today.slice(0, 4) && { year: "numeric" }),
  }).format(toUtc(iso));
}
