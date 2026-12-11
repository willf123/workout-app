import { KG_PER_LB, type Units } from "@/lib/units";

/** Tonnage for display: whole lb or kg with thousands separators ("4,250 lb"). */
export function formatMass(kg: number, units: Units): string {
  const value = units === "imperial" ? kg / KG_PER_LB : kg;
  // A fixed locale, so the server render and the browser agree.
  return `${Math.round(value).toLocaleString("en-US")} ${units === "imperial" ? "lb" : "kg"}`;
}

/** "45 min", "1 h 05 min". */
export function formatMinutes(minutes: number | null): string {
  if (minutes == null) return "–";
  const m = Math.round(minutes);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
}
