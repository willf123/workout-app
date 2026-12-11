// Lifting weights. Stored as kg with 2 decimals (workout_sets.weight_kg is
// numeric(6,2)), so 225 lb -> 102.06 kg -> 225 lb survives the round trip.
// The body-weight helpers in lib/units.ts round to 1 decimal, which would not.

import { KG_PER_LB, KM_PER_MI, type Units } from "@/lib/units";

/** Weight inputs step by 2.5 lb or 1.25 kg (spec). */
export const LIFT_STEP: Record<Units, number> = { imperial: 2.5, metric: 1.25 };

export const liftUnit = (units: Units) => (units === "imperial" ? "lb" : "kg");

/** A typed weight in the user's unit -> kg for storage. */
export function liftToKg(value: number, units: Units): number {
  const kg = units === "imperial" ? value * KG_PER_LB : value;
  return Math.round(kg * 100) / 100;
}

/** Stored kg -> the user's unit, to 2 decimals then trimmed (225, 102.5, 1.25). */
export function liftFromKg(kg: number, units: Units): number {
  const value = units === "imperial" ? kg / KG_PER_LB : kg;
  // One decimal is enough to land back on 2.5 lb steps; 2 keeps 1.25 kg steps.
  return units === "imperial" ? Math.round(value * 10) / 10 : Math.round(value * 100) / 100;
}

export const distanceUnit = (units: Units) => (units === "imperial" ? "mi" : "km");
export const speedUnit = (units: Units) => (units === "imperial" ? "mph" : "km/h");

/** km or km/h -> mi or mph for display (same factor). */
export function fromKm(km: number, units: Units): number {
  return units === "imperial" ? Math.round((km / KM_PER_MI) * 100) / 100 : Math.round(km * 100) / 100;
}

/** mi or mph -> km or km/h for storage. */
export function toKm(value: number, units: Units): number {
  return units === "imperial" ? Math.round(value * KM_PER_MI * 100) / 100 : Math.round(value * 100) / 100;
}
