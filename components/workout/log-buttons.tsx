"use client";

import { CalendarPlus, Footprints, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { refreshProgress } from "@/lib/gamification/notify";
import { createPastWorkout, deleteWorkout } from "@/app/(app)/workout/actions";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { CardioForm, type CardioInitial } from "@/components/workout/cardio-form";
import type { Exercise } from "@/lib/exercise/library";
import { parseAmount } from "@/lib/exercise/session";
import { addDays, DIARY_DAYS_BACK } from "@/lib/meals/dates";
import type { Units } from "@/lib/units";

type Shared = { exercises: Exercise[]; units: Units; weightKg: number | null; today: string };

/** "Log cardio" and "Log a past workout", under Start on the Workout tab. */
export function LogButtons(props: Shared) {
  const router = useRouter();
  const [open, setOpen] = useState<"cardio" | "past" | null>(null);

  return (
    <div className="grid grid-cols-2 gap-2">
      <Button variant="outline" onClick={() => setOpen("cardio")}>
        <Footprints /> Log cardio
      </Button>
      <Button variant="outline" onClick={() => setOpen("past")}>
        <CalendarPlus /> Past workout
      </Button>

      <Sheet open={open != null} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent side="bottom" className="max-h-[92dvh] overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{open === "past" ? "Log a past workout" : "Log cardio"}</SheetTitle>
            <SheetDescription>
              {open === "past"
                ? "Pick the day and how long it took, then add what you lifted."
                : "Enter the time, plus distance or speed where it applies."}
            </SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {open === "cardio" && (
              <CardioForm
                {...props}
                onSaved={() => {
                  setOpen(null);
                  toast.success("Cardio saved");
                  router.refresh();
                  refreshProgress();
                }}
              />
            )}
            {open === "past" && <PastWorkoutForm today={props.today} />}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function PastWorkoutForm({ today }: { today: string }) {
  const [date, setDate] = useState(addDays(today, -1));
  const [minutesText, setMinutesText] = useState("60");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const id = useId();
  const minutes = parseAmount(minutesText);
  const bad = minutes == null || minutes < 1 || minutes > 1440;

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (bad) return setError("Enter a duration between 1 and 1,440 minutes.");
        start(async () => {
          // Redirects to the new workout on success.
          const result = await createPastWorkout({ localDate: date, durationMin: minutes });
          if (result && !result.ok) setError(result.error);
        });
      }}
    >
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
            inputMode="numeric"
            value={minutesText}
            onChange={(e) => {
              setMinutesText(e.target.value);
              setError(null);
            }}
            aria-invalid={bad || undefined}
          />
        </div>
      </div>
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : null} Continue
      </Button>
    </form>
  );
}

/** A saved cardio workout, edited on its own page. */
export function CardioEditor({ initial, ...props }: Shared & { initial: CardioInitial }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-4">
      <CardioForm
        {...props}
        initial={initial}
        onSaved={() => {
          toast.success("Cardio saved");
          router.push("/workout");
        }}
      />
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="ghost" className="self-center text-destructive" disabled={pending}>
            Delete
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this cardio?</AlertDialogTitle>
            <AlertDialogDescription>This can&apos;t be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() =>
                start(async () => {
                  const result = await deleteWorkout(initial.workoutId);
                  if (!result.ok) return void toast.error(result.error);
                  toast.success("Cardio deleted");
                  router.replace("/workout");
                })
              }
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
