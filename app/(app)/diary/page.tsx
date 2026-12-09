import type { Metadata } from "next";
import { Suspense } from "react";
import { Diary, DiarySkeleton } from "@/components/diary/diary";

export const metadata: Metadata = { title: "Diary" };

// Today's diary. Past days live at /diary/YYYY-MM-DD.
export default function DiaryTodayPage() {
  return (
    <>
      <h1 className="text-xl font-semibold tracking-tight">Diary</h1>
      <Suspense fallback={<DiarySkeleton />}>
        <Diary date={Promise.resolve(null)} />
      </Suspense>
    </>
  );
}
