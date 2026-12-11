// Cardio: any two of duration, distance and speed give the third (the
// database enforces "two of three"). Metric in, metric out.

export type CardioInput = {
  durationMin: number | null;
  distanceKm: number | null;
  speedKmh: number | null;
};

export type CardioSolved = { durationMin: number; distanceKm: number; speedKmh: number };

const usable = (n: number | null): n is number => n != null && Number.isFinite(n) && n > 0;

/**
 * Fills in the missing value. With all three given, distance and duration win
 * and speed is recalculated, so the stored row is always consistent.
 * Returns null when fewer than two usable values are given.
 */
export function solveCardio({ durationMin, distanceKm, speedKmh }: CardioInput): CardioSolved | null {
  if (usable(durationMin) && usable(distanceKm)) {
    return { durationMin, distanceKm, speedKmh: round2(distanceKm / (durationMin / 60)) };
  }
  if (usable(durationMin) && usable(speedKmh)) {
    return { durationMin, distanceKm: round2(speedKmh * (durationMin / 60)), speedKmh };
  }
  if (usable(distanceKm) && usable(speedKmh)) {
    return { durationMin: round1((distanceKm / speedKmh) * 60), distanceKm, speedKmh };
  }
  return null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;
