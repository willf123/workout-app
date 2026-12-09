import { Card, CardContent } from "@/components/ui/card";
import type { Macros, Progress } from "@/lib/nutrition/totals";
import { cn } from "@/lib/utils";

// The day's intake against the profile targets: calories up top, macros below.

type Props = { progress: Record<keyof Macros, Progress> };

const MACROS = [
  { key: "protein_g", label: "Protein", color: "bg-sky-500" },
  { key: "carbs_g", label: "Carbs", color: "bg-amber-500" },
  { key: "fat_g", label: "Fat", color: "bg-rose-500" },
] as const;

export function DayProgress({ progress }: Props) {
  const kcal = progress.kcal;
  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        {kcal.target === null ? (
          <div>
            <p className="text-sm text-muted-foreground">Eaten</p>
            <p className="text-3xl font-semibold tabular-nums">
              {kcal.eaten} <span className="text-base font-normal text-muted-foreground">kcal</span>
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
                  {Math.abs(Math.round(kcal.remaining ?? 0))}{" "}
                  <span className="text-base font-normal text-muted-foreground">kcal</span>
                </p>
              </div>
              <p className="text-right text-xs text-muted-foreground tabular-nums">
                {kcal.eaten} eaten
                <br />
                {kcal.target} goal
              </p>
            </div>
            <Bar label="Calories" progress={kcal} unit="kcal" color="bg-primary" />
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
