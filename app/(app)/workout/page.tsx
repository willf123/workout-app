import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ExerciseLibrary } from "@/components/workout/exercise-library";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { loadExercises } from "@/lib/exercise/server";
import { getSession } from "@/lib/supabase/session";

export const metadata: Metadata = { title: "Workout" };

export default function WorkoutPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Workout</h1>
      <Suspense fallback={<Skeleton className="h-[60vh] w-full" />}>
        <Library />
      </Suspense>
    </>
  );
}

async function Library() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=%2Fworkout");
  const exercises = await loadExercises(session);
  if (!exercises) {
    return (
      <Alert variant="destructive">
        <AlertDescription>We couldn&apos;t load the exercises. Reload the page to try again.</AlertDescription>
      </Alert>
    );
  }
  return <ExerciseLibrary initial={exercises} />;
}
