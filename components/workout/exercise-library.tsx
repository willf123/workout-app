"use client";

import { Plus, Search, Trash2 } from "lucide-react";
import { useId, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { createExercise, deleteExercise } from "@/app/(app)/workout/actions";
import { ChoiceList } from "@/components/profile/fields";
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
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { HowToButton } from "@/components/workout/exercise-guide";
import {
  CUSTOM_CARDIO_METS,
  MUSCLE_GROUPS,
  MUSCLE_LABELS,
  type ExerciseKind,
  type MuscleGroup,
} from "@/lib/exercise/catalog";
import {
  CUSTOM_NAME_MAX,
  FILTERS,
  groupExercises,
  type Exercise,
  type ExerciseFilter,
} from "@/lib/exercise/library";
import { cn } from "@/lib/utils";

/**
 * Searchable, grouped list of built-in and custom exercises. With onPick the
 * rows become buttons (the workout editor's picker); without it, a library
 * where custom exercises can be added and deleted.
 */
export function ExerciseLibrary({
  initial,
  onPick,
  only,
}: {
  initial: Exercise[];
  onPick?: (exercise: Exercise) => void;
  /** Limit the list (and new exercises) to one kind, e.g. strength in a lifting session. */
  only?: ExerciseKind;
}) {
  const [all, setExercises] = useState(initial);
  const exercises = useMemo(() => (only ? all.filter((e) => e.kind === only) : all), [all, only]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ExerciseFilter>("all");
  const [creating, setCreating] = useState<string | null>(null);
  const searchId = useId();

  const groups = useMemo(() => groupExercises(exercises, query, filter), [exercises, query, filter]);
  const visibleFilters = FILTERS.filter((f) => {
    if (f.value === "mine") return exercises.some((e) => e.custom);
    if (only === "strength") return f.value !== "cardio";
    if (only === "cardio") return f.value === "all" || f.value === "cardio";
    return true;
  });

  function added(exercise: Exercise) {
    setExercises((list) => [...list, exercise]);
    setCreating(null);
    setQuery("");
    setFilter("all");
    toast.success(`Added ${exercise.name}`);
    onPick?.(exercise);
  }

  function removed(id: string) {
    const next = all.filter((e) => e.id !== id);
    setExercises(next);
    if (filter === "mine" && !next.some((e) => e.custom)) setFilter("all");
  }

  return (
    <section className="flex flex-col gap-3" aria-label="Exercises">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Label htmlFor={searchId} className="sr-only">
            Search exercises
          </Label>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id={searchId}
            type="search"
            placeholder="Search exercises"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9"
            autoComplete="off"
          />
        </div>
        <Button variant="outline" onClick={() => setCreating(query.trim())}>
          <Plus /> New
        </Button>
      </div>

      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" role="group" aria-label="Filter by group">
        {visibleFilters.map((f) => (
          <Button
            key={f.value}
            size="sm"
            variant={filter === f.value ? "default" : "outline"}
            aria-pressed={filter === f.value}
            className="shrink-0 rounded-full"
            onClick={() => setFilter(f.value)}
          >
            {f.label}
          </Button>
        ))}
      </div>

      {groups.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          <p>No exercises match{query.trim() ? ` “${query.trim()}”` : ""}.</p>
          <Button variant="outline" size="sm" onClick={() => setCreating(query.trim())}>
            <Plus /> Create {query.trim() ? `“${query.trim().slice(0, CUSTOM_NAME_MAX)}”` : "an exercise"}
          </Button>
        </div>
      ) : (
        groups.map((g) => (
          <div key={g.label} className="flex flex-col">
            <h2 className="sticky top-0 z-10 bg-background py-1.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {g.label}
            </h2>
            <ul className="divide-y rounded-lg border">
              {g.items.map((e) => (
                <ExerciseRow key={e.id} exercise={e} onPick={onPick} onDeleted={removed} />
              ))}
            </ul>
          </div>
        ))
      )}

      <Sheet open={creating != null} onOpenChange={(open) => !open && setCreating(null)}>
        <SheetContent side="bottom" className="max-h-[90dvh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>New exercise</SheetTitle>
            <SheetDescription>Only you can see exercises you create.</SheetDescription>
          </SheetHeader>
          {creating != null && (
            <NewExerciseForm key={creating} initialName={creating} onCreated={added} only={only} />
          )}
        </SheetContent>
      </Sheet>
    </section>
  );
}

function detail(e: Exercise): string | null {
  if (e.kind !== "cardio" || e.met == null) return null;
  return e.metBySpeed ? "Calories by speed" : `MET ${e.met.toFixed(1)}`;
}

function ExerciseRow({
  exercise: e,
  onPick,
  onDeleted,
}: {
  exercise: Exercise;
  onPick?: (exercise: Exercise) => void;
  onDeleted: (id: string) => void;
}) {
  const [pending, start] = useTransition();
  const sub = detail(e);
  const body = (
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="truncate font-medium">{e.name}</span>
      {sub && <span className="text-xs text-muted-foreground">{sub}</span>}
    </span>
  );

  function remove() {
    start(async () => {
      const result = await deleteExercise(e.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      onDeleted(e.id);
      toast.success(`Deleted ${e.name}`);
    });
  }

  return (
    <li className="flex min-h-12 items-center gap-2 px-3 py-2 text-sm">
      {onPick ? (
        <button
          type="button"
          className="flex flex-1 items-center gap-2 text-left focus-visible:outline-none"
          onClick={() => onPick(e)}
        >
          {body}
        </button>
      ) : (
        body
      )}
      {e.custom && <Badge variant="secondary">Custom</Badge>}
      <HowToButton exercise={e} />
      {e.custom && !onPick && (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Delete ${e.name}`} disabled={pending}>
              <Trash2 />
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete {e.name}?</AlertDialogTitle>
              <AlertDialogDescription>
                It disappears from your list. Exercises already in a logged workout can&apos;t be deleted.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={remove}>
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </li>
  );
}

type Kind = "strength" | "cardio";
type Intensity = (typeof CUSTOM_CARDIO_METS)[number]["label"];

function NewExerciseForm({
  initialName,
  onCreated,
  only,
}: {
  initialName: string;
  onCreated: (e: Exercise) => void;
  only?: ExerciseKind;
}) {
  const [name, setName] = useState(initialName.slice(0, CUSTOM_NAME_MAX));
  const [kind, setKind] = useState<Kind>(only ?? "strength");
  const [muscle, setMuscle] = useState<MuscleGroup | null>(null);
  const [intensity, setIntensity] = useState<Intensity | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const nameId = useId();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) return setError("Enter a name.");
    if (kind === "strength" && !muscle) return setError("Pick a muscle group.");
    const met = CUSTOM_CARDIO_METS.find((m) => m.label === intensity)?.met;
    if (kind === "cardio" && met == null) return setError("Pick an intensity.");
    setError(null);
    start(async () => {
      const result = await createExercise(
        kind === "strength" ? { kind, name, muscleGroup: muscle } : { kind, name, met },
      );
      if (result.ok) onCreated(result.exercise);
      else setError(result.error);
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="flex flex-col gap-2">
        <Label htmlFor={nameId}>Name</Label>
        <Input
          id={nameId}
          value={name}
          maxLength={CUSTOM_NAME_MAX}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
          }}
          autoComplete="off"
          required
        />
      </div>
      {!only && (
        <ChoiceList<Kind>
          legend="Type"
          name="kind"
          value={kind}
          onChange={(v) => {
            setKind(v);
            setError(null);
          }}
          options={[
            { value: "strength", label: "Strength", hint: "Sets of reps and weight" },
            { value: "cardio", label: "Cardio", hint: "Time, plus distance where it applies" },
          ]}
        />
      )}
      {kind === "strength" ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">Muscle group</legend>
          <div className="flex flex-wrap gap-1.5">
            {MUSCLE_GROUPS.map((m) => (
              <Button
                key={m}
                type="button"
                size="sm"
                variant={muscle === m ? "default" : "outline"}
                aria-pressed={muscle === m}
                className={cn("rounded-full")}
                onClick={() => {
                  setMuscle(m);
                  setError(null);
                }}
              >
                {MUSCLE_LABELS[m]}
              </Button>
            ))}
          </div>
        </fieldset>
      ) : (
        <ChoiceList<Intensity>
          legend="Intensity"
          name="intensity"
          value={intensity}
          onChange={(v) => {
            setIntensity(v);
            setError(null);
          }}
          options={CUSTOM_CARDIO_METS.map((m) => ({
            value: m.label,
            label: m.label,
            hint: `MET ${m.met.toFixed(1)}, used to estimate calories`,
          }))}
        />
      )}
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save exercise"}
      </Button>
    </form>
  );
}
