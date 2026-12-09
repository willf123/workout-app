import type { Metadata } from "next";
import { Suspense } from "react";
import { Diary, DiarySkeleton } from "@/components/diary/diary";

export const metadata: Metadata = { title: "Diary" };

// A past day's diary. The date is checked against the user's own "today",
// which needs the session, so it's done inside the Suspense boundary.
export default function DiaryDayPage({ params }: PageProps<"/diary/[date]">) {
  return (
    <>
      <h1 className="text-xl font-semibold tracking-tight">Diary</h1>
      <Suspense fallback={<DiarySkeleton />}>
        <Diary date={params.then((p) => p.date)} />
      </Suspense>
    </>
  );
}
