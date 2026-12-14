import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { WeightLog } from "@/components/weight/weight-log";
import { getSession, userToday } from "@/lib/supabase/session";
import type { Units } from "@/lib/units";
import { loadWeights } from "@/lib/weight/server";

export const metadata: Metadata = { title: "Weight" };

export default function WeightPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Weight</h1>
      <Suspense fallback={<Skeleton className="h-[70vh] w-full" />}>
        <Weight />
      </Suspense>
    </>
  );
}

async function Weight() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=%2Fweight");
  const { today } = await userToday(session);
  const [entries, { data: profile }] = await Promise.all([
    loadWeights(session, today),
    session.supabase.from("profiles").select("units_pref").eq("id", session.userId).maybeSingle(),
  ]);
  if (!entries) {
    return (
      <p role="alert" className="text-sm text-destructive">
        We couldn&apos;t load your weigh-ins. Reload the page to try again.
      </p>
    );
  }
  const units: Units = profile?.units_pref === "imperial" ? "imperial" : "metric";
  // Keyed by the entries, so the form starts fresh after a save or a delete.
  return <WeightLog key={entries.map((e) => `${e.date}:${e.kg}`).join("|")} entries={entries} today={today} units={units} />;
}
