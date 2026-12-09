// Daily sums and progress against targets for the diary. Pure, so it's
// unit-tested. Exercise calories join the budget with the workout tracker.

export type Macros = { kcal: number; protein_g: number; carbs_g: number; fat_g: number };
export type Targets = { [K in keyof Macros]: number | null };

const round1 = (n: number) => Math.round(n * 10) / 10;

export const ZERO: Macros = { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 };

/** Sums items. kcal rounds to a whole number, macros to one decimal. */
export function sumItems(items: readonly Macros[]): Macros {
  const total = items.reduce<Macros>(
    (acc, item) => ({
      kcal: acc.kcal + item.kcal,
      protein_g: acc.protein_g + item.protein_g,
      carbs_g: acc.carbs_g + item.carbs_g,
      fat_g: acc.fat_g + item.fat_g,
    }),
    ZERO,
  );
  return {
    kcal: Math.round(total.kcal),
    protein_g: round1(total.protein_g),
    carbs_g: round1(total.carbs_g),
    fat_g: round1(total.fat_g),
  };
}

export type Progress = {
  eaten: number;
  /** null when the user has no target yet (before onboarding). */
  target: number | null;
  /** target − eaten; negative when over. null without a target. */
  remaining: number | null;
  /** Share of the target eaten, 0–1, capped at 1 for drawing a bar. */
  fraction: number;
  over: boolean;
};

export function progress(eaten: number, target: number | null): Progress {
  if (target === null || target <= 0) {
    return { eaten, target: null, remaining: null, fraction: 0, over: false };
  }
  const remaining = round1(target - eaten);
  return { eaten, target, remaining, fraction: Math.min(1, eaten / target), over: eaten > target };
}

/** Progress for calories and each macro. */
export function dayProgress(totals: Macros, targets: Targets): Record<keyof Macros, Progress> {
  return {
    kcal: progress(totals.kcal, targets.kcal),
    protein_g: progress(totals.protein_g, targets.protein_g),
    carbs_g: progress(totals.carbs_g, targets.carbs_g),
    fat_g: progress(totals.fat_g, targets.fat_g),
  };
}
