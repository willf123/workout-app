import { ChevronRight, Dumbbell, Footprints, Play } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ExerciseLibrary } from "@/components/workout/exercise-library";
import { LogButtons } from "@/components/workout/log-buttons";
import { StartedAgo } from "@/components/workout/started-ago";
import { formatMass, formatMinutes } from "@/lib/exercise/format";
import { distanceUnit, fromKm } from "@/lib/exercise/units";
import { loadExercises } from "@/lib/exercise/server";
import { autoCloseWorkouts, loadActiveWorkoutId, loadRecentWorkouts, loadWorkout } from "@/lib/exercise/workouts";
import { dayLabel } from "@/lib/meals/dates";
import { loadProfile } from "@/lib/profile/server";
import { getSession, userToday } from "@/lib/supabase/session";
import { startWorkout } from "./actions";

export const metadata: Metadata = { title: "Workout" };

export default function WorkoutPage({ searchParams }: PageProps<"/workout">) {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Workout</h1>
      <Suspense fallback={<Skeleton className="h-[70vh] w-full" />}>
        <Workout startFailed={searchParams.then((s) => s.error === "start")} />
      </Suspense>
    </>
  );
}

async function Workout({ startFailed }: { startFailed: Promise<boolean> }) {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=%2Fworkout");

  // The same 12-hour auto-close the nightly job runs (spec).
  await autoCloseWorkouts(session);
  const [{ today }, activeId, recent, exercises] = await Promise.all([
    userToday(session),
    loadActiveWorkoutId(session),
    loadRecentWorkouts(session),
    loadExercises(session),
  ]);
  const [profile, active] = await Promise.all([
    loadProfile(session, today),
    activeId ? loadWorkout(session, activeId) : null,
  ]);
  const units = profile?.units ?? "metric";

  return (
    <>
      {(await startFailed) && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>We couldn&apos;t start a workout. Try again.</AlertDescription>
        </Alert>
      )}

      {active ? (
        <Card>
          <CardHeader>
            <CardTitle>Workout in progress</CardTitle>
            <CardDescription>
              Started <StartedAgo at={active.startedAt} />
              {active.sets.length > 0 && ` · ${progressLine(active.sets)}`}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-2">
            <Button asChild size="lg">
              <Link href={`/workout/${active.id}`}>Resume</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href={`/workout/${active.id}?finish=1`}>Finish</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <form action={startWorkout}>
          <Button type="submit" size="lg" className="h-14 w-full text-base">
            <Play /> Start workout
          </Button>
        </form>
      )}
      {exercises && (
        <LogButtons exercises={exercises} units={units} weightKg={profile?.weightKg ?? null} today={today} />
      )}

      {recent.length > 0 && (
        <section className="flex flex-col gap-2" aria-labelledby="recent-heading">
          <h2 id="recent-heading" className="text-sm font-medium text-muted-foreground">
            Recent workouts
          </h2>
          <ul className="divide-y rounded-lg border">
            {recent.map((w) => (
              <li key={w.id}>
                <Link
                  href={`/workout/${w.id}`}
                  className="flex items-center gap-3 px-3 py-2.5 text-sm hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
                >
                  {w.cardio ? (
                    <Footprints className="size-4 shrink-0 text-muted-foreground" />
                  ) : (
                    <Dumbbell className="size-4 shrink-0 text-muted-foreground" />
                  )}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-medium">
                      {dayLabel(w.localDate, today)}
                      {w.cardio && ` · ${w.cardio.name}`}
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {formatMinutes(w.durationMin)} ·{" "}
                      {w.cardio
                        ? w.cardio.distanceKm != null
                          ? `${fromKm(w.cardio.distanceKm, units)} ${distanceUnit(units)}`
                          : "cardio"
                        : `${plural(w.exercises, "exercise")} · ${formatMass(w.tonnageKg, units)}`}
                    </span>
                  </span>
                  {w.kcal > 0 && <span className="text-xs tabular-nums text-muted-foreground">{w.kcal} kcal</span>}
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-2" aria-labelledby="exercises-heading">
        <h2 id="exercises-heading" className="text-sm font-medium text-muted-foreground">
          Exercises
        </h2>
        {exercises ? (
          <ExerciseLibrary initial={exercises} />
        ) : (
          <Alert variant="destructive">
            <AlertDescription>We couldn&apos;t load the exercises. Reload the page to try again.</AlertDescription>
          </Alert>
        )}
      </section>
    </>
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function progressLine(sets: { exercise_id: string }[]): string {
  return `${plural(new Set(sets.map((s) => s.exercise_id)).size, "exercise")}, ${plural(sets.length, "set")}`;
}
