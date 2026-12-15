"use client";

import { Check, CloudOff, Loader2, Plus, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { toast } from "sonner";
import {
  deleteWorkout,
  finishWorkout,
  prefillFor,
  syncSets,
  updateWorkoutDetails,
} from "@/app/(app)/workout/actions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { HowToButton } from "@/components/workout/exercise-guide";
import { ExerciseLibrary } from "@/components/workout/exercise-library";
import { SetSaver, type SaveStatus } from "@/lib/exercise/autosave";
import type { Exercise } from "@/lib/exercise/library";
import {
  durationMinutes,
  formatElapsed,
  groupSets,
  MAX_EXERCISES,
  MAX_SETS_PER_EXERCISE,
  nextSet,
  parseAmount,
  renumber,
  strengthKcal,
  type SessionSet,
} from "@/lib/exercise/session";
import { sessionTonnage } from "@/lib/exercise/tonnage";
import { LIFT_STEP, liftFromKg, liftToKg, liftUnit } from "@/lib/exercise/units";
import { formatMass, formatMinutes } from "@/lib/exercise/format";
import { addDays, dayLabel, DIARY_DAYS_BACK } from "@/lib/meals/dates";
import type { Units } from "@/lib/units";
import { cn } from "@/lib/utils";

/** A set plus what's typed in its boxes (which may not parse yet). */
type Row = SessionSet & { repsText: string; weightText: string };

const toRow = (s: SessionSet, units: Units): Row => ({
  ...s,
  repsText: s.reps ? String(s.reps) : "",
  weightText: s.weight_kg ? String(liftFromKg(s.weight_kg, units)) : "",
});
const toSet = (r: Row): SessionSet => ({
  id: r.id,
  exercise_id: r.exercise_id,
  position: r.position,
  set_no: r.set_no,
  reps: r.reps,
  weight_kg: r.weight_kg,
  done: r.done,
});

// The timer ticks once a second on the client; the server renders a placeholder.
const subscribeSecond = (cb: () => void) => {
  const id = setInterval(cb, 1000);
  return () => clearInterval(id);
};
const useNowSeconds = () =>
  useSyncExternalStore(
    subscribeSecond,
    () => Math.floor(Date.now() / 1000),
    () => null,
  );

/** Keeps the screen on while the session is open, where supported. */
function useWakeLock(enabled: boolean) {
  useEffect(() => {
    if (!enabled || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let disposed = false;
    const acquire = async () => {
      try {
        const next = await navigator.wakeLock.request("screen");
        if (disposed) void next.release();
        else lock = next;
      } catch {
        // Denied (battery saver, hidden tab): the session works without it.
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void acquire();
    };
    void acquire();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release().catch(() => {});
    };
  }, [enabled]);
}

/** A finished workout being edited (or logged after the fact) instead of a live one. */
export type LoggedDetails = {
  localDate: string;
  today: string;
  durationMin: number;
  kcalOverride: number | null;
};

export function SessionEditor({
  workoutId,
  startedAt,
  initialSets,
  exercises: initialExercises,
  units,
  weightKg,
  openFinish,
  logged: initialLogged,
}: {
  workoutId: string;
  startedAt: string;
  initialSets: SessionSet[];
  exercises: Exercise[];
  units: Units;
  weightKg: number | null;
  openFinish: boolean;
  /** Null for a live session. */
  logged: LoggedDetails | null;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>(() => initialSets.map((s) => toRow(s, units)));
  const [exercises, setExercises] = useState(initialExercises);
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [saver] = useState(
    () =>
      new SetSaver(async (upserts, deletes) => (await syncSets({ workoutId, upserts, deletes })).ok, setStatus),
  );
  const [picking, setPicking] = useState(false);
  const [adding, setAdding] = useState(false);
  const [finishing, setFinishing] = useState(openFinish && !initialLogged);
  const [logged, setLogged] = useState(initialLogged);
  const [editingDetails, setEditingDetails] = useState(false);
  const live = logged == null;
  const now = useNowSeconds();
  useWakeLock(live);

  // Save before the app goes to the background or the tab closes.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void saver.flush();
    };
    const onUnload = (e: BeforeUnloadEvent) => {
      if (!saver.pending) return;
      void saver.flush();
      e.preventDefault();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("beforeunload", onUnload);
      saver.dispose();
    };
  }, [saver]);

  const byId = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const groups = useMemo(() => groupSets(rows), [rows]);
  const totals = useMemo(() => sessionTonnage(rows), [rows]);
  const elapsedMs = now == null ? null : now * 1000 - new Date(startedAt).getTime();

  function change(next: Row[], changed: Row[]) {
    setRows(next);
    for (const r of changed) saver.upsert(toSet(r));
  }

  function update(id: string, patch: Partial<Row>) {
    const current = rows.find((r) => r.id === id);
    if (!current) return;
    let row = { ...current, ...patch };
    // Only valid numbers are saved; the box shows the error until fixed.
    const reps = parseAmount(row.repsText, { integer: true });
    const weight = parseAmount(row.weightText);
    const valid = reps != null && reps <= 1000 && weight != null && liftToKg(weight, units) <= 1000;
    if (valid) row = { ...row, reps, weight_kg: liftToKg(weight, units) };
    setRows(rows.map((r) => (r.id === id ? row : r)));
    if (valid) saver.upsert(toSet(row));
  }

  async function addExercise(exercise: Exercise) {
    setPicking(false);
    if (!byId.has(exercise.id)) setExercises((list) => [...list, exercise]);
    if (groups.some((g) => g.exerciseId === exercise.id)) {
      toast.info(`${exercise.name} is already in this workout.`);
      return;
    }
    if (groups.length >= MAX_EXERCISES) {
      toast.error(`A workout can have up to ${MAX_EXERCISES} exercises.`);
      return;
    }
    setAdding(true);
    const result = await prefillFor(exercise.id, workoutId);
    setAdding(false);
    const prefill = result.ok ? result.sets : [{ reps: 0, weight_kg: 0 }];
    const position = rows.reduce((max, r) => Math.max(max, r.position + 1), 0);
    const added = prefill.map((p, i) =>
      toRow(
        // Logged after the fact: what you enter is what you did.
        { id: crypto.randomUUID(), exercise_id: exercise.id, position, set_no: i + 1, ...p, done: !live },
        units,
      ),
    );
    change([...rows, ...added], added);
  }

  function addSet(exerciseId: string) {
    const sets = rows.filter((r) => r.exercise_id === exerciseId).sort((a, b) => a.set_no - b.set_no);
    if (sets.length >= MAX_SETS_PER_EXERCISE) return;
    const last = sets.at(-1);
    const row = toRow(
      {
        id: crypto.randomUUID(),
        exercise_id: exerciseId,
        position: last?.position ?? 0,
        set_no: (last?.set_no ?? 0) + 1,
        ...nextSet(last),
        done: !live,
      },
      units,
    );
    // Keep whatever is typed in the previous set's boxes, even mid-edit.
    if (last) Object.assign(row, { repsText: last.repsText, weightText: last.weightText });
    change([...rows, row], [row]);
  }

  function removeSet(id: string) {
    const target = rows.find((r) => r.id === id);
    if (!target) return;
    const remaining = rows.filter((r) => r.id !== id);
    const renumbered = renumber(remaining.filter((r) => r.exercise_id === target.exercise_id));
    const next = remaining.map((r) => renumbered.find((x) => x.id === r.id) ?? r);
    saver.remove(id);
    change(next, renumbered);
  }

  function removeExercise(exerciseId: string) {
    const gone = rows.filter((r) => r.exercise_id === exerciseId);
    for (const r of gone) saver.remove(r.id);
    setRows(rows.filter((r) => r.exercise_id !== exerciseId));
  }

  const unit = liftUnit(units);

  return (
    <div className="flex flex-col gap-4">
      <div className="sticky top-0 z-20 -mx-4 flex items-center gap-3 border-b bg-background/95 px-4 py-2 backdrop-blur">
        <div className="flex min-w-0 flex-1 flex-col">
          {live ? (
            <span className="font-mono text-2xl font-semibold tabular-nums" aria-label="Elapsed time">
              {elapsedMs == null ? "–:––" : formatElapsed(elapsedMs)}
            </span>
          ) : (
            <button
              type="button"
              className="flex flex-col items-start text-left"
              onClick={() => setEditingDetails(true)}
              aria-label="Edit date, duration and calories"
            >
              <span className="text-lg font-semibold">{dayLabel(logged.localDate, logged.today)}</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {formatMinutes(logged.durationMin)} ·{" "}
                {logged.kcalOverride ?? strengthKcal(weightKg, logged.durationMin)} kcal · Edit
              </span>
            </button>
          )}
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="tabular-nums">{formatMass(totals.total, units)} total</span>
            <span aria-hidden>·</span>
            <SaveIndicator status={status} />
          </span>
        </div>
        {live ? (
          <Button onClick={() => setFinishing(true)}>Finish</Button>
        ) : (
          <Button
            onClick={async () => {
              if (!(await saver.flushAll())) {
                toast.error("Your last changes aren't saved yet. Check your connection and try again.");
                return;
              }
              router.push("/workout");
            }}
          >
            Done
          </Button>
        )}
      </div>

      {groups.length === 0 && (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          Add your first exercise. Its sets fill in from the last time you did it.
        </p>
      )}

      {groups.map((g) => {
        const exercise = byId.get(g.exerciseId);
        const name = exercise?.name ?? "Exercise";
        return (
          <section key={g.exerciseId} className="flex flex-col gap-2 rounded-xl border p-3" aria-label={name}>
            <header className="flex items-start gap-2">
              <div className="flex min-w-0 flex-1 flex-col">
                <h2 className="truncate font-semibold">{name}</h2>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {formatMass(totals.byExercise.get(g.exerciseId) ?? 0, units)}
                </span>
              </div>
              {exercise && <HowToButton exercise={exercise} />}
              <RemoveExercise name={name} onConfirm={() => removeExercise(g.exerciseId)} />
            </header>

            <div className="grid grid-cols-[2rem_1fr_1fr_3rem_2rem] items-center gap-x-2 gap-y-1.5 text-sm">
              <span className="text-xs text-muted-foreground">Set</span>
              <span className="text-xs text-muted-foreground">{unit}</span>
              <span className="text-xs text-muted-foreground">Reps</span>
              <span className="text-center text-xs text-muted-foreground">Done</span>
              <span />
              {g.sets.map((s) => (
                <SetRow
                  key={s.id}
                  row={s}
                  units={units}
                  exerciseName={name}
                  onChange={(patch) => update(s.id, patch)}
                  onRemove={() => removeSet(s.id)}
                />
              ))}
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="self-start"
              onClick={() => addSet(g.exerciseId)}
              disabled={g.sets.length >= MAX_SETS_PER_EXERCISE}
            >
              <Plus /> Add set
            </Button>
          </section>
        );
      })}

      <Button variant="outline" size="lg" onClick={() => setPicking(true)} disabled={adding}>
        {adding ? <Loader2 className="animate-spin" /> : <Plus />} Add exercise
      </Button>

      <DiscardWorkout
        live={live}
        onConfirm={async () => {
          saver.dispose();
          const result = await deleteWorkout(workoutId);
          if (!result.ok) return void toast.error(result.error);
          toast.success(live ? "Workout discarded" : "Workout deleted");
          router.replace("/workout");
        }}
      />

      {logged && (
        <DetailsSheet
          open={editingDetails}
          onOpenChange={setEditingDetails}
          details={logged}
          weightKg={weightKg}
          onSave={async (next) => {
            const result = await updateWorkoutDetails({ workoutId, ...next });
            if (!result.ok) {
              toast.error(result.error);
              return;
            }
            setLogged({ ...logged, ...next });
            setEditingDetails(false);
            toast.success("Saved");
          }}
        />
      )}

      <Sheet open={picking} onOpenChange={setPicking}>
        <SheetContent side="bottom" className="h-[85dvh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Add exercise</SheetTitle>
            <SheetDescription className="sr-only">Pick an exercise to add to this workout.</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-4">
            <ExerciseLibrary initial={exercises} onPick={addExercise} only="strength" />
          </div>
        </SheetContent>
      </Sheet>

      <FinishSheet
        open={finishing}
        onOpenChange={setFinishing}
        minutes={now == null ? null : durationMinutes(startedAt, new Date(now * 1000))}
        tonnage={formatMass(totals.total, units)}
        weightKg={weightKg}
        ticked={rows.some((r) => r.done)}
        onFinish={async (kcalOverride) => {
          if (!(await saver.flushAll())) {
            toast.error("Your last changes aren't saved yet. Check your connection and try again.");
            return false;
          }
          const result = await finishWorkout({ workoutId, kcalOverride });
          if (!result.ok) {
            toast.error(result.error);
            return false;
          }
          toast.success("Workout saved");
          // Replace, so Back doesn't return to the closed session's editor
          // (Next keeps a visited page's state around for back navigation).
          setFinishing(false);
          router.replace("/workout");
          return true;
        }}
      />
    </div>
  );
}

function SaveIndicator({ status }: { status: SaveStatus }) {
  if (status === "saving") {
    return (
      <span className="flex items-center gap-1" role="status">
        <Loader2 className="size-3 animate-spin" /> Saving
      </span>
    );
  }
  if (status === "error") {
    return (
      <span className="flex items-center gap-1 text-destructive" role="status">
        <CloudOff className="size-3" /> Not saved, retrying
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1" role="status">
      <Check className="size-3" /> Saved
    </span>
  );
}

function SetRow({
  row,
  units,
  exerciseName,
  onChange,
  onRemove,
}: {
  row: Row;
  units: Units;
  exerciseName: string;
  onChange: (patch: Partial<Row>) => void;
  onRemove: () => void;
}) {
  const reps = parseAmount(row.repsText, { integer: true });
  const weight = parseAmount(row.weightText);
  const repsBad = reps == null || reps > 1000;
  const weightBad = weight == null || liftToKg(weight, units) > 1000;
  const label = `${exerciseName} set ${row.set_no}`;
  const box = "h-11 text-center text-base tabular-nums";

  return (
    <>
      <span className={cn("text-center font-medium tabular-nums", row.done && "text-muted-foreground")}>
        {row.set_no}
      </span>
      <Input
        inputMode="decimal"
        enterKeyHint="next"
        placeholder="0"
        step={LIFT_STEP[units]}
        aria-label={`${label} weight in ${liftUnit(units)}`}
        aria-invalid={weightBad || undefined}
        value={row.weightText}
        onChange={(e) => onChange({ weightText: e.target.value })}
        onFocus={(e) => e.target.select()}
        className={cn(box, row.done && "bg-muted")}
      />
      <Input
        inputMode="numeric"
        enterKeyHint="done"
        placeholder="0"
        aria-label={`${label} reps`}
        aria-invalid={repsBad || undefined}
        value={row.repsText}
        onChange={(e) => onChange({ repsText: e.target.value })}
        onFocus={(e) => e.target.select()}
        className={cn(box, row.done && "bg-muted")}
      />
      <button
        type="button"
        role="checkbox"
        aria-checked={row.done}
        aria-label={`${label} done`}
        onClick={() => onChange({ done: !row.done })}
        className={cn(
          "mx-auto flex size-11 items-center justify-center rounded-lg border transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
          row.done ? "border-foreground bg-foreground text-background" : "hover:bg-muted",
        )}
      >
        <Check className="size-5" />
      </button>
      <Button variant="ghost" size="icon-sm" aria-label={`Remove ${label}`} onClick={onRemove}>
        <X />
      </Button>
    </>
  );
}

function RemoveExercise({ name, onConfirm }: { name: string; onConfirm: () => void }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Remove ${name}`}>
          <Trash2 />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove {name}?</AlertDialogTitle>
          <AlertDialogDescription>Its sets in this workout are deleted.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onConfirm}>
            Remove
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function DiscardWorkout({ live, onConfirm }: { live: boolean; onConfirm: () => Promise<void> }) {
  const [pending, start] = useTransition();
  const verb = live ? "Discard" : "Delete";
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" className="self-center text-destructive" disabled={pending}>
          {verb} workout
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{verb} this workout?</AlertDialogTitle>
          <AlertDialogDescription>All its sets are deleted. This can&apos;t be undone.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{live ? "Keep going" : "Cancel"}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => start(onConfirm)}>
            {verb}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function FinishSheet({
  open,
  onOpenChange,
  minutes,
  tonnage,
  weightKg,
  ticked,
  onFinish,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  minutes: number | null;
  tonnage: string;
  weightKg: number | null;
  ticked: boolean;
  onFinish: (kcalOverride: number | null) => Promise<boolean>;
}) {
  const [kcalText, setKcalText] = useState("");
  const [pending, start] = useTransition();
  const kcalId = useId();
  const estimate = minutes == null ? null : strengthKcal(weightKg, minutes);
  const typed = kcalText.trim() === "" ? null : parseAmount(kcalText, { integer: true });
  const invalid = kcalText.trim() !== "" && (typed == null || typed > 10000);

  return (
    <Sheet open={open} onOpenChange={(o) => !pending && onOpenChange(o)}>
      <SheetContent side="bottom" className="max-h-[90dvh] overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Finish workout?</SheetTitle>
          <SheetDescription>The time and calories are saved with the workout.</SheetDescription>
        </SheetHeader>
        <form
          className="flex flex-col gap-4 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
          onSubmit={(e) => {
            e.preventDefault();
            if (invalid) return;
            start(async () => {
              await onFinish(typed);
            });
          }}
        >
          <dl className="grid grid-cols-3 gap-2 text-center">
            <Stat label="Time" value={minutes == null ? "–" : `${Math.round(minutes)} min`} />
            <Stat label="Lifted" value={tonnage} />
            <Stat label="Burned (est.)" value={estimate ? `${estimate} kcal` : "–"} />
          </dl>
          {!ticked && (
            <p className="text-sm text-muted-foreground">No sets are ticked, so nothing counts toward the total lifted.</p>
          )}
          <div className="flex flex-col gap-2">
            <Label htmlFor={kcalId}>Calories burned (optional)</Label>
            <Input
              id={kcalId}
              inputMode="numeric"
              placeholder={estimate ? String(estimate) : "kcal"}
              value={kcalText}
              onChange={(e) => setKcalText(e.target.value)}
              aria-invalid={invalid || undefined}
              aria-describedby={`${kcalId}-hint`}
            />
            <p id={`${kcalId}-hint`} className="text-xs text-muted-foreground">
              {weightKg
                ? "The estimate is MET 5.0 × your weight × time. Enter your own number to use it instead."
                : "Add your weight in Settings to get an estimate, or enter your own number."}
            </p>
            {invalid && <p className="text-sm text-destructive">Enter a whole number up to 10,000.</p>}
          </div>
          <Button type="submit" size="lg" disabled={pending || invalid}>
            {pending ? <Loader2 className="animate-spin" /> : null} Finish workout
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-lg bg-muted px-2 py-2.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

type DetailsInput = { localDate: string; durationMin: number; kcalOverride: number | null };

/** Date, duration and calories of a finished workout. */
function DetailsSheet({
  open,
  onOpenChange,
  details,
  weightKg,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  details: LoggedDetails;
  weightKg: number | null;
  onSave: (next: DetailsInput) => Promise<void>;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[90dvh] overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Workout details</SheetTitle>
          <SheetDescription>Calories are estimated from the duration unless you enter your own.</SheetDescription>
        </SheetHeader>
        {open && <DetailsForm details={details} weightKg={weightKg} onSave={onSave} />}
      </SheetContent>
    </Sheet>
  );
}

function DetailsForm({
  details,
  weightKg,
  onSave,
}: {
  details: LoggedDetails;
  weightKg: number | null;
  onSave: (next: DetailsInput) => Promise<void>;
}) {
  const [date, setDate] = useState(details.localDate);
  const [minutesText, setMinutesText] = useState(String(details.durationMin));
  const [kcalText, setKcalText] = useState(details.kcalOverride == null ? "" : String(details.kcalOverride));
  const [pending, start] = useTransition();
  const id = useId();
  const minutes = parseAmount(minutesText);
  const minutesBad = minutes == null || minutes < 1 || minutes > 1440;
  const kcal = kcalText.trim() === "" ? null : parseAmount(kcalText, { integer: true });
  const kcalBad = kcalText.trim() !== "" && (kcal == null || kcal > 10000);
  const estimate = minutesBad ? null : strengthKcal(weightKg, minutes!);

  return (
    <form
      className="flex flex-col gap-4 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
      onSubmit={(e) => {
        e.preventDefault();
        if (minutesBad || kcalBad || !date) return;
        start(() => onSave({ localDate: date, durationMin: minutes!, kcalOverride: kcal }));
      }}
    >
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-date`}>Date</Label>
        <Input
          id={`${id}-date`}
          type="date"
          value={date}
          min={addDays(details.today, -DIARY_DAYS_BACK)}
          max={details.today}
          onChange={(e) => setDate(e.target.value)}
          required
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-min`}>Duration (minutes)</Label>
        <Input
          id={`${id}-min`}
          inputMode="numeric"
          value={minutesText}
          onChange={(e) => setMinutesText(e.target.value)}
          aria-invalid={minutesBad || undefined}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor={`${id}-kcal`}>Calories burned (optional)</Label>
        <Input
          id={`${id}-kcal`}
          inputMode="numeric"
          placeholder={estimate ? String(estimate) : "kcal"}
          value={kcalText}
          onChange={(e) => setKcalText(e.target.value)}
          aria-invalid={kcalBad || undefined}
        />
        <p className="text-xs text-muted-foreground">
          {weightKg ? "Leave empty to use the estimate (MET 5.0 × your weight × time)." : "Add your weight in Settings to get an estimate."}
        </p>
      </div>
      <Button type="submit" size="lg" disabled={pending || minutesBad || kcalBad}>
        {pending ? <Loader2 className="animate-spin" /> : null} Save
      </Button>
    </form>
  );
}
