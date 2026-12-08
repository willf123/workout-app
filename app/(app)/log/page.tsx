import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { LogScreen } from "@/components/log/log-screen";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { defaultMealType, FALLBACK_TIMEZONE, localHourIn } from "@/lib/meals/time";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Log a meal" };

export default function LogPage() {
  return (
    <>
      <h1 className="text-xl font-semibold tracking-tight">Log a meal</h1>
      {/* The session is read per request, so it streams in behind a skeleton. */}
      <Suspense fallback={<LogSkeleton />}>
        <LogLoader />
      </Suspense>
    </>
  );
}

async function LogLoader() {
  // Per-request render: Cache Components flags any clock read (Supabase checks
  // token expiry, we pick the meal type) unless the request is dynamic first.
  await connection();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;

  if (!userId) {
    // Sign-in and the guest demo arrive with the accounts phase.
    return (
      <div className="flex flex-col items-start gap-3 rounded-lg border p-4">
        <p className="text-sm">Sign in to log meals.</p>
        <Button asChild variant="outline">
          <Link href="/">Back to home</Link>
        </Button>
      </div>
    );
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("id", userId)
    .maybeSingle();
  const hour = localHourIn(profile?.timezone ?? FALLBACK_TIMEZONE);

  return <LogScreen defaultMealType={defaultMealType(hour)} />;
}

function LogSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden>
      <Skeleton className="h-8" />
      <Skeleton className="aspect-[4/3] w-full" />
    </div>
  );
}
