// Metric <-> imperial. Everything is stored in metric and converted for
// display, so these run on the way in (form -> DB) and out (DB -> screen).

export type Units = "metric" | "imperial";

export const KG_PER_LB = 0.45359237;
export const CM_PER_IN = 2.54;
export const KM_PER_MI = 1.609344;

const round = (value: number, places: number) => {
  const f = 10 ** places;
  return Math.round(value * f) / f;
};

export const kgToLb = (kg: number) => round(kg / KG_PER_LB, 1);
export const lbToKg = (lb: number) => round(lb * KG_PER_LB, 1);
export const kmToMi = (km: number) => round(km / KM_PER_MI, 2);
export const miToKm = (mi: number) => round(mi * KM_PER_MI, 2);

/** 180.3 cm -> 5 ft 11 in, rounding to the nearest inch (never 5 ft 12 in). */
export function cmToFtIn(cm: number): { ft: number; inches: number } {
  const total = Math.round(cm / CM_PER_IN);
  return { ft: Math.floor(total / 12), inches: total % 12 };
}

export const ftInToCm = (ft: number, inches: number) => round((ft * 12 + inches) * CM_PER_IN, 1);

/** Imperial for US English, metric everywhere else. */
export function unitsForLocale(locale: string | undefined): Units {
  return locale === "en-US" ? "imperial" : "metric";
}

export function formatWeight(kg: number, units: Units): string {
  return units === "imperial" ? `${kgToLb(kg)} lb` : `${round(kg, 1)} kg`;
}

export function formatHeight(cm: number, units: Units): string {
  if (units === "metric") return `${Math.round(cm)} cm`;
  const { ft, inches } = cmToFtIn(cm);
  return `${ft}′${inches}″`;
}
