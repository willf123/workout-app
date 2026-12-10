// Dates and meal types in the user's own timezone. Pure, so it's unit-tested.
// The diary groups meals by local_date, so it must come from the user's
// timezone (profiles.timezone), not the server's clock, which runs in UTC.

export const MEAL_TYPES = ["breakfast", "lunch", "dinner", "snack"] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export const MEAL_LABELS: Record<MealType, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snack",
};

export function isMealType(value: unknown): value is MealType {
  return typeof value === "string" && (MEAL_TYPES as readonly string[]).includes(value);
}

export const FALLBACK_TIMEZONE = "America/New_York";

/** True for an IANA zone name this runtime knows, e.g. "Europe/London". */
export function isValidTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

function parts(timeZone: string, now: Date) {
  const format = (tz: string) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now);

  let list: Intl.DateTimeFormatPart[];
  try {
    list = format(timeZone);
  } catch {
    // Unknown zone name in the profile: fall back rather than fail the save.
    list = format(FALLBACK_TIMEZONE);
  }
  const get = (type: string) => list.find((p) => p.type === type)?.value ?? "00";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, hour: Number(get("hour")), minute: Number(get("minute")) };
}

/** Today's date (YYYY-MM-DD) in the given IANA timezone. */
export function localDateIn(timeZone: string, now = new Date()): string {
  return parts(timeZone, now).date;
}

/** The local time of day in hours, e.g. 13.5 for 1:30 pm. */
export function localHourIn(timeZone: string, now = new Date()): number {
  const { hour, minute } = parts(timeZone, now);
  return hour + minute / 60;
}

/**
 * A sensible default meal for the time of day: breakfast 4–11, lunch 11–15,
 * dinner 17–22, a snack otherwise. The user can always change it.
 */
export function defaultMealType(hour: number): MealType {
  if (hour >= 4 && hour < 11) return "breakfast";
  if (hour >= 11 && hour < 15) return "lunch";
  if (hour >= 17 && hour < 22) return "dinner";
  return "snack";
}
