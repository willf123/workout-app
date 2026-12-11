// Calories burned, without AI: kcal = MET × body weight (kg) × hours.
// METs come from the 2024 Adult Compendium of Physical Activities. Cardio
// with a speed table interpolates linearly between its rows and clamps at
// the ends (no extrapolation past the slowest or fastest row).

export type SpeedMet = { speed_kmh: number; met: number };

/** Every strength session uses one MET, whatever was lifted (spec). */
export const STRENGTH_MET = 5.0;

/** MET for a speed, from a speed -> MET table. Null when the table is empty. */
export function metForSpeed(table: readonly SpeedMet[], speedKmh: number): number | null {
  if (table.length === 0 || !Number.isFinite(speedKmh)) return null;
  const rows = [...table].sort((a, b) => a.speed_kmh - b.speed_kmh);
  const first = rows[0];
  const last = rows[rows.length - 1];
  if (speedKmh <= first.speed_kmh) return first.met;
  if (speedKmh >= last.speed_kmh) return last.met;
  for (let i = 1; i < rows.length; i++) {
    const hi = rows[i];
    if (speedKmh <= hi.speed_kmh) {
      const lo = rows[i - 1];
      const t = (speedKmh - lo.speed_kmh) / (hi.speed_kmh - lo.speed_kmh);
      return round1(lo.met + t * (hi.met - lo.met));
    }
  }
  return last.met;
}

export type MetSource = { met: number | null; met_by_speed: readonly SpeedMet[] | null };

/**
 * The MET for one cardio entry: the speed table when there is a speed and a
 * table, otherwise the exercise's own MET (its "self-selected pace" value).
 */
export function cardioMet(exercise: MetSource, speedKmh: number | null): number | null {
  if (speedKmh != null && exercise.met_by_speed?.length) {
    return metForSpeed(exercise.met_by_speed, speedKmh);
  }
  return exercise.met;
}

/** Whole kcal. Zero for anything missing, negative or not a number. */
export function kcalBurned(met: number | null, weightKg: number | null, minutes: number | null): number {
  if (met == null || weightKg == null || minutes == null) return 0;
  if (!(met > 0) || !(weightKg > 0) || !(minutes > 0)) return 0;
  return Math.round(met * weightKg * (minutes / 60));
}

const round1 = (n: number) => Math.round(n * 10) / 10;
