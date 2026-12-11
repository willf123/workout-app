// Tonnage = Σ(reps × weight) over completed sets (spec). Calculated, never
// stored, so it stays right when the weight changes between sets.

export type SetLike = { reps: number; weight_kg: number; done: boolean };

export function tonnage(sets: readonly SetLike[]): number {
  let total = 0;
  for (const s of sets) {
    if (!s.done) continue;
    if (!(s.reps > 0) || !(s.weight_kg > 0)) continue;
    total += s.reps * s.weight_kg;
  }
  return Math.round(total * 100) / 100;
}

/** Tonnage per exercise, keyed by exercise id, plus the session total. */
export function sessionTonnage<T extends SetLike & { exercise_id: string }>(
  sets: readonly T[],
): { byExercise: Map<string, number>; total: number } {
  const groups = new Map<string, T[]>();
  for (const s of sets) {
    const list = groups.get(s.exercise_id);
    if (list) list.push(s);
    else groups.set(s.exercise_id, [s]);
  }
  const byExercise = new Map<string, number>();
  for (const [id, list] of groups) byExercise.set(id, tonnage(list));
  return { byExercise, total: tonnage(sets) };
}
