import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CoachChat } from "@/components/coach/coach-chat";
import { Skeleton } from "@/components/ui/skeleton";
import { loadMessages } from "@/lib/coach/server";
import { getSession } from "@/lib/supabase/session";

export const metadata: Metadata = { title: "Coach" };

/** Messages shown when the screen opens (the coach itself sees the last 10 turns). */
const SHOWN_MESSAGES = 60;

export default function CoachPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 flex-col gap-4">
          <h1 className="text-2xl font-semibold tracking-tight">Coach</h1>
          <Skeleton className="h-[60vh] w-full" />
        </div>
      }
    >
      <Coach />
    </Suspense>
  );
}

async function Coach() {
  await connection();
  const session = await getSession();
  if (!session) redirect("/login?next=%2Fcoach");
  const messages = await loadMessages(session, SHOWN_MESSAGES);
  return (
    <>
      {messages === null && (
        <p role="alert" className="text-sm text-destructive">
          We couldn&apos;t load your earlier messages. You can still ask the coach.
        </p>
      )}
      <CoachChat initial={(messages ?? []).map(({ id, role, content }) => ({ id, role, content }))} />
    </>
  );
}
