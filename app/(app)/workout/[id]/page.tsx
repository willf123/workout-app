import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CardioEditor } from "@/components/workout/log-buttons";
import { SessionEditor } from "@/components/workout/session-editor";
import { loadExercises } from "@/lib/exercise/server";
import { loadWorkout } from "@/lib/exercise/workouts";
import { loadProfile } from "@/lib/profile/server";
import { getSession, userToday } from "@/lib/supabase/session";

export const metadata: Metadata = { title: "Workout" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function WorkoutSessionPage({ params, searchParams }: PageProps<"/workout/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[70vh] w-full" />}>
      <Session id={params.then((p) => p.id)} finish={searchParams.then((s) => s.finish === "1")} />
    </Suspense>
  );
}

async function Session({ id: idParam, finish }: { id: Promise<string>; finish: Promise<boolean> }) {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=%2Fworkout");
  const id = await idParam;
  if (!UUID.test(id)) return <Missing />;

  const [workout, exercises, { today }] = await Promise.all([
    loadWorkout(session, id),
    loadExercises(session),
    userToday(session),
  ]);
  if (!workout || !exercises) return <Missing />;
  const profile = await loadProfile(session, today);
  const units = profile?.units ?? "metric";
  const weightKg = profile?.weightKg ?? null;

  // A cardio workout (one entry, no sets) is edited with the cardio form.
  const entry = workout.cardio[0];
  if (workout.status === "done" && entry && workout.sets.length === 0) {
    return (
      <>
        <h1 className="text-2xl font-semibold tracking-tight">Edit cardio</h1>
        <CardioEditor
          exercises={exercises}
          units={units}
          weightKg={weightKg}
          today={today}
          initial={{
            workoutId: workout.id,
            exerciseId: entry.exerciseId,
            localDate: workout.localDate,
            durationMin: entry.durationMin ?? workout.durationMin ?? 1,
            distanceKm: entry.distanceKm,
            speedKmh: entry.distanceKm == null ? entry.speedKmh : null,
            kcalOverride: entry.kcalOverride,
          }}
        />
      </>
    );
  }

  return (
    <SessionEditor
      workoutId={workout.id}
      startedAt={workout.startedAt}
      initialSets={workout.sets}
      exercises={exercises}
      units={units}
      weightKg={weightKg}
      openFinish={await finish}
      logged={
        workout.status === "done"
          ? {
              localDate: workout.localDate,
              today,
              durationMin: workout.durationMin ?? 0,
              kcalOverride: workout.kcalOverride,
            }
          : null
      }
    />
  );
}

function Missing() {
  return (
    <div className="flex flex-col items-start gap-3">
      <p className="text-sm text-muted-foreground">We couldn&apos;t find that workout. It may have been discarded.</p>
      <Button asChild variant="outline">
        <Link href="/workout">Back to Workout</Link>
      </Button>
    </div>
  );
}
