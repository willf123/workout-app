import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { BackLink, BackToDiary } from "@/components/log/back-to-diary";
import type { FavoriteSummary } from "@/components/log/favorites-list";
import { LogScreen } from "@/components/log/log-screen";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { dayLabel, isDiaryDate } from "@/lib/meals/dates";
import { MAX_FAVORITES, readSnapshot } from "@/lib/meals/favorites";
import { defaultMealType, isMealType, localHourIn } from "@/lib/meals/time";
import { sumItems } from "@/lib/nutrition/totals";
import { getSession, userToday, type Session } from "@/lib/supabase/session";

export const metadata: Metadata = { title: "Log a meal" };

type SearchParams = Promise<{ date?: string | string[]; meal?: string | string[] }>;

export default function LogPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <header className="flex items-center gap-1">
        {/* Reading ?date= makes it dynamic, so it streams in after the static shell. */}
        <Suspense fallback={<BackLink href="/diary" />}>
          <BackToDiary />
        </Suspense>
        <h1 className="text-xl font-semibold tracking-tight">Log a meal</h1>
      </header>
      {/* The session is read per request, so it streams in behind a skeleton. */}
      <Suspense fallback={<LogSkeleton />}>
        <LogLoader searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function LogLoader({ searchParams }: { searchParams: SearchParams }) {
  // Per-request render: Cache Components flags any clock read (Supabase checks
  // token expiry, we pick the meal type) unless the request is dynamic first.
  await connection();
  const session = await getSession();

  if (!session) {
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

  const [{ timezone, today }, favorites, params] = await Promise.all([
    userToday(session),
    loadFavorites(session),
    searchParams,
  ]);

  // ?date= logs to a past diary day (from the diary's Add links); anything
  // else, including today's date, logs to today.
  const date = typeof params.date === "string" ? params.date : null;
  const logDate = date && date !== today && isDiaryDate(date, today) ? { iso: date, label: dayLabel(date, today) } : null;
  const meal = typeof params.meal === "string" && isMealType(params.meal) ? params.meal : null;

  return (
    <LogScreen
      defaultMealType={meal ?? defaultMealType(localHourIn(timezone))}
      favorites={favorites}
      logDate={logDate}
    />
  );
}

/** Most-used favorites first. Malformed snapshots are skipped. */
async function loadFavorites({ supabase }: Session): Promise<FavoriteSummary[]> {
  const { data, error } = await supabase
    .from("favorites")
    .select("id, name, items")
    .order("use_count", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(MAX_FAVORITES);
  if (error) console.error("[log] couldn't load favorites", error.message);

  return (data ?? []).flatMap((fav) => {
    const items = readSnapshot(fav.items);
    if (!items) return [];
    return [{ id: fav.id, name: fav.name, kcal: sumItems(items).kcal, items: items.map((i) => i.name).join(", ") }];
  });
}

function LogSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden>
      <Skeleton className="h-8" />
      <Skeleton className="aspect-[4/3] w-full" />
    </div>
  );
}
