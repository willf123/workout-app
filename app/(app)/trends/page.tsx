import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { TrendsView } from "@/components/trends/trends-view";
import { Skeleton } from "@/components/ui/skeleton";
import { getSession } from "@/lib/supabase/session";
import { loadTrends } from "@/lib/trends/server";

export const metadata: Metadata = { title: "Trends" };

export default function TrendsPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Trends</h1>
      <Suspense fallback={<Skeleton className="h-[70vh] w-full" />}>
        <Trends />
      </Suspense>
    </>
  );
}

async function Trends() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=%2Ftrends");
  const data = await loadTrends(session);
  if (!data) {
    return (
      <p role="alert" className="text-sm text-destructive">
        We couldn&apos;t load your trends. Reload the page to try again.
      </p>
    );
  }
  return <TrendsView data={data} />;
}
