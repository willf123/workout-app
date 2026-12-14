import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import type { Budget, Macros, Progress } from "@/lib/nutrition/totals";
import { cn } from "@/lib/utils";

// The day's intake against the profile targets: calories up top, with
// Goal − Food + Exercise = Remaining, then macros below.

type Props = {
  progress: Record<keyof Macros, Progress>;
  /** null before the profile has a calorie target. */
  budget: Budget | null;
  /** All exercise calories burned today; `budget.exercise` is the counted share. */
  burned: number;
  eatbackPct: number;
};

const MACROS = [
  { key: "protein_g", label: "Protein", color: "bg-macro-protein" },
  { key: "carbs_g", label: "Carbs", color: "bg-macro-carbs" },
  { key: "fat_g", label: "Fat", color: "bg-macro-fat" },
] as const;

export function DayProgress({ progress, budget, burned, eatbackPct }: Props) {
  const kcal = progress.kcal;
  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        {kcal.target === null || budget === null ? (
          <div>
            <p className="text-sm text-muted-foreground">Eaten</p>
            <p className="text-3xl font-semibold tabular-nums">
              {Math.round(kcal.eaten).toLocaleString("en-US")} <span className="text-base font-normal text-muted-foreground">kcal</span>
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Your daily targets appear here once your profile is set up.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex items-end justify-between gap-2">
              <div>
                <p className="text-sm text-muted-foreground">{kcal.over ? "Over target" : "Remaining"}</p>
                <p className={cn("text-3xl font-semibold tabular-nums", kcal.over && "text-destructive")}>
                  {Math.abs(Math.round(kcal.remaining ?? 0)).toLocaleString("en-US")}{" "}
                  <span className="text-base font-normal text-muted-foreground">kcal</span>
                </p>
              </div>
            </div>
            <Bar label="Calories" progress={kcal} unit="kcal" color="bg-primary" />
            <BudgetLine budget={budget} />
            {burned > 0 && (
              <p className="text-xs text-muted-foreground">
                {eatbackPct === 100
                  ? `All ${burned} kcal burned counts.`
                  : eatbackPct === 0
                    ? `${burned} kcal burned; exercise isn't added to your budget.`
                    : `${eatbackPct}% of ${burned} kcal burned counts.`}{" "}
                <Link href="/settings#eatback" className="underline underline-offset-2">
                  Change
                </Link>
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-3 gap-3">
          {MACROS.map(({ key, label, color }) => {
            const p = progress[key];
            return (
              <div key={key} className="flex min-w-0 flex-col gap-1">
                <p className="text-xs font-medium">{label}</p>
                <Bar label={label} progress={p} unit="grams" color={color} />
                <p className="text-xs text-muted-foreground tabular-nums">
                  {Math.round(p.eaten)}
                  {p.target !== null && ` / ${p.target}`} g
                </p>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

/** Goal − Food + Exercise = Remaining, laid out as a sum. */
function BudgetLine({ budget }: { budget: Budget }) {
  const terms = [
    { label: "Goal", value: budget.goal, sign: "" },
    { label: "Food", value: budget.food, sign: "−" },
    { label: "Exercise", value: budget.exercise, sign: "+" },
    { label: "Remaining", value: budget.remaining, sign: "=" },
  ];
  return (
    <>
      <p className="sr-only">
        Goal {budget.goal} minus food {budget.food} plus exercise {budget.exercise} equals {budget.remaining} kcal
        remaining.
      </p>
      <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] items-end gap-x-1 text-center" aria-hidden>
        {terms.map((t) => (
          <Term key={t.label} {...t} />
        ))}
      </div>
    </>
  );
}

function Term({ label, value, sign }: { label: string; value: number; sign: string }) {
  return (
    <>
      {sign && <span className="pb-0.5 text-sm text-muted-foreground">{sign}</span>}
      <span className="flex min-w-0 flex-col">
        <span className="text-[11px] text-muted-foreground">{label}</span>
        <span className="text-sm font-semibold tabular-nums">{value.toLocaleString("en-US")}</span>
      </span>
    </>
  );
}

function Bar({ label, progress, unit, color }: { label: string; progress: Progress; unit: string; color: string }) {
  const valueText =
    progress.target === null
      ? `${Math.round(progress.eaten)} ${unit}, no target set`
      : `${Math.round(progress.eaten)} of ${progress.target} ${unit}`;
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={progress.target ?? 0}
      aria-valuenow={Math.min(progress.eaten, progress.target ?? progress.eaten)}
      aria-valuetext={valueText}
      className="h-2 overflow-hidden rounded-full bg-muted"
    >
      <div
        className={cn("h-full rounded-full transition-[width]", progress.over ? "bg-destructive" : color)}
        style={{ width: `${progress.fraction * 100}%` }}
      />
    </div>
  );
}
