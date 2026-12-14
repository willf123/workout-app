import type { MacroKey, MacroSplit } from "@/lib/trends/aggregate";
import { MACRO_KEYS } from "@/lib/trends/aggregate";
import { cn } from "@/lib/utils";

// The average macro split as one tall segmented bar: each part's share of
// calories printed inside when it fits, a legend of names and grams below.
// Fills are the diary's macro colors; text inside them is near-black in both
// modes (it clears 4.5:1 on all three fills).

const NAMES: Record<MacroKey, string> = { protein_g: "Protein", carbs_g: "Carbs", fat_g: "Fat" };
const FILLS: Record<MacroKey, string> = {
  protein_g: "bg-macro-protein",
  carbs_g: "bg-macro-carbs",
  fat_g: "bg-macro-fat",
};
/** Below this share a block is too narrow for its label; the legend carries it. */
const MIN_LABELED = 12;

export function MacroSplitBar({ split, target }: { split: MacroSplit; target: Record<MacroKey, number> | null }) {
  const parts = MACRO_KEYS.filter((k) => split.shares[k] > 0);
  const sentence = MACRO_KEYS.map((k) => `${NAMES[k]} ${split.shares[k]}%`).join(", ");
  return (
    <div className="flex flex-col gap-3">
      <div role="img" aria-label={`Share of calories: ${sentence}.`} className="flex h-7 w-full gap-0.5">
        {parts.map((k) => (
          <div
            key={k}
            className={cn("flex items-center overflow-hidden rounded px-2 text-xs font-semibold text-[#0a0a0a]", FILLS[k])}
            style={{ width: `${split.shares[k]}%` }}
            title={`${NAMES[k]}: ${split.shares[k]}% of calories, ${split.grams[k]} g a day`}
          >
            {split.shares[k] >= MIN_LABELED && <span className="tabular-nums">{split.shares[k]}%</span>}
          </div>
        ))}
      </div>
      <ul className="grid grid-cols-3 gap-2 text-xs">
        {MACRO_KEYS.map((k) => (
          <li key={k} className="flex flex-col gap-0.5">
            <span className="flex items-center gap-1.5 font-medium">
              <span className={cn("size-2 rounded-full", FILLS[k])} aria-hidden />
              {NAMES[k]}
            </span>
            <span className="text-muted-foreground tabular-nums">
              {split.grams[k]} g a day
              {split.shares[k] < MIN_LABELED && ` · ${split.shares[k]}%`}
            </span>
          </li>
        ))}
      </ul>
      {target && (
        <p className="text-xs text-muted-foreground">
          Your targets aim for{" "}
          <span className="tabular-nums">
            {MACRO_KEYS.map((k) => `${target[k]}% ${NAMES[k].toLowerCase()}`).join(", ")}
          </span>
          .
        </p>
      )}
    </div>
  );
}
