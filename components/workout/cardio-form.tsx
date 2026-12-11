"use client";

import { Loader2 } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { saveCardio } from "@/app/(app)/workout/actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Exercise } from "@/lib/exercise/library";
import { computeCardio } from "@/lib/exercise/logging";
import { parseAmount } from "@/lib/exercise/session";
import { distanceUnit, fromKm, speedUnit, toKm } from "@/lib/exercise/units";
import { addDays, DIARY_DAYS_BACK } from "@/lib/meals/dates";
import type { Units } from "@/lib/units";
import { cn } from "@/lib/utils";

export type CardioInitial = {
  workoutId: string;
  exerciseId: string;
  localDate: string;
  durationMin: number;
  distanceKm: number | null;
  speedKmh: number | null;
  kcalOverride: number | null;
};

type Mode = "distance" | "speed";

const text = (n: number | null | undefined) => (n == null ? "" : String(n));

/**
 * Logs (or edits) cardio: activity, date, duration, then distance or speed
 * for activities that have a speed table, with the other one calculated.
 * The preview uses the same maths the server runs when saving.
 */
export function CardioForm({
  exercises,
  units,
  weightKg,
  today,
  initial,
  onSaved,
}: {
  exercises: Exercise[];
  units: Units;
  weightKg: number | null;
  today: string;
  initial?: CardioInitial;
  onSaved: (workoutId: string) => void;
}) {
  const cardio = exercises.filter((e) => e.kind === "cardio").sort((a, b) => a.name.localeCompare(b.name));
  const [exerciseId, setExerciseId] = useState(initial?.exerciseId ?? "");
  const [date, setDate] = useState(initial?.localDate ?? today);
  const [minutesText, setMinutesText] = useState(text(initial?.durationMin));
  const [mode, setMode] = useState<Mode>(initial?.speedKmh != null && initial.distanceKm == null ? "speed" : "distance");
  const [amountText, setAmountText] = useState(
    initial?.distanceKm != null
      ? text(fromKm(initial.distanceKm, units))
      : initial?.speedKmh != null
        ? text(fromKm(initial.speedKmh, units))
        : "",
  );
  const [kcalText, setKcalText] = useState(text(initial?.kcalOverride));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const id = useId();

  const exercise = cardio.find((e) => e.id === exerciseId) ?? null;
  const bySpeed = !!exercise?.metBySpeed;
  const minutes = minutesText.trim() === "" ? null : parseAmount(minutesText);
  const minutesBad = minutes != null && (minutes <= 0 || minutes > 1440);
  const amount = amountText.trim() === "" ? null : parseAmount(amountText);
  const amountBad = amountText.trim() !== "" && (amount == null || amount <= 0);
  const amountKm = bySpeed && amount != null && amount > 0 ? toKm(amount, units) : null;
  const kcal = kcalText.trim() === "" ? null : parseAmount(kcalText, { integer: true });
  const kcalBad = kcalText.trim() !== "" && (kcal == null || kcal > 10000);

  const result =
    exercise && minutes != null && !minutesBad && !amountBad
      ? computeCardio(
          { met: exercise.met, met_by_speed: exercise.metBySpeed },
          {
            durationMin: minutes,
            distanceKm: mode === "distance" ? amountKm : null,
            speedKmh: mode === "speed" ? amountKm : null,
          },
          weightKg,
        )
      : null;
  const outOfRange = exercise && minutes != null && !minutesBad && !amountBad && !result;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!exercise) return setError("Pick an activity.");
    if (minutes == null || minutesBad) return setError("Enter a duration between 1 and 1,440 minutes.");
    if (amountBad || outOfRange) return setError("Check the distance or speed.");
    if (kcalBad) return setError("Enter calories as a whole number up to 10,000.");
    setError(null);
    start(async () => {
      const saved = await saveCardio({
        workoutId: initial?.workoutId ?? null,
        exerciseId: exercise.id,
        localDate: date,
        durationMin: minutes,
        distanceKm: mode === "distance" ? amountKm : null,
        speedKmh: mode === "speed" ? amountKm : null,
        kcalOverride: kcal,
      });
      if (saved.ok) onSaved(saved.workoutId);
      else setError(saved.error);
    });
  }

  // The calculated counterpart, in the user's units: speed from distance or the reverse.
  const otherKm = result && amountKm != null ? (mode === "distance" ? result.speedKmh : result.distanceKm) : null;
  const otherValue = otherKm == null ? null : fromKm(otherKm, units);
  const other =
    otherValue == null ? null : `${otherValue} ${mode === "distance" ? speedUnit(units) : distanceUnit(units)}`;

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-activity`}>Activity</Label>
        <select
          id={`${id}-activity`}
          value={exerciseId}
          onChange={(e) => {
            setExerciseId(e.target.value);
            setError(null);
          }}
          className="h-10 rounded-lg border border-input bg-transparent px-3 text-base focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none md:text-sm dark:bg-input/30"
          required
        >
          <option value="" disabled>
            Choose…
          </option>
          {cardio.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
              {e.custom ? " (yours)" : ""}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-date`}>Date</Label>
          <Input
            id={`${id}-date`}
            type="date"
            value={date}
            min={addDays(today, -DIARY_DAYS_BACK)}
            max={today}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-min`}>Minutes</Label>
          <Input
            id={`${id}-min`}
            inputMode="decimal"
            value={minutesText}
            onChange={(e) => setMinutesText(e.target.value)}
            aria-invalid={minutesBad || undefined}
            required
          />
        </div>
      </div>

      {bySpeed && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">
            Distance or speed <span className="font-normal text-muted-foreground">(optional)</span>
          </legend>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1" role="radiogroup" aria-label="Enter">
            {(["distance", "speed"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                onClick={() => {
                  if (m === mode) return;
                  // Carry the calculated value over, so switching doesn't lose it.
                  setAmountText(otherValue == null ? "" : String(otherValue));
                  setMode(m);
                }}
                className={cn(
                  "h-8 rounded-md text-sm font-medium transition-colors",
                  mode === m ? "bg-background shadow-sm" : "text-muted-foreground",
                )}
              >
                {m === "distance" ? `Distance (${distanceUnit(units)})` : `Speed (${speedUnit(units)})`}
              </button>
            ))}
          </div>
          <Input
            inputMode="decimal"
            aria-label={mode === "distance" ? `Distance in ${distanceUnit(units)}` : `Speed in ${speedUnit(units)}`}
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            aria-invalid={amountBad || outOfRange || undefined}
          />
          {other && (
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {mode === "distance" ? "Average speed" : "Distance"}: {other}
            </p>
          )}
        </fieldset>
      )}

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-kcal`}>Calories burned (optional)</Label>
        <Input
          id={`${id}-kcal`}
          inputMode="numeric"
          placeholder={result?.kcal ? String(result.kcal) : "kcal"}
          value={kcalText}
          onChange={(e) => setKcalText(e.target.value)}
          aria-invalid={kcalBad || undefined}
        />
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {!weightKg
            ? "Add your weight in Settings to get an estimate."
            : result?.kcal
              ? `Estimate: ${result.kcal} kcal (MET ${result.met?.toFixed(1)}). Leave empty to use it.`
              : "Pick an activity and enter the minutes to see an estimate."}
        </p>
      </div>

      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Button type="submit" size="lg" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : null} {initial ? "Save changes" : "Save cardio"}
      </Button>
    </form>
  );
}
