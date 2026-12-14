import { Dumbbell, LogOut, MessageCircle, Settings } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { signOut } from "@/app/(auth)/actions";
import { InstallHeaderButton } from "@/components/app/install";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/progress/progress-bar";
import { loadProgress } from "@/lib/gamification/load";
import { getSession, getViewer } from "@/lib/supabase/session";

// Top bar of the signed-in app: links, then the always-visible progress bar.
// Guests get a "Create account" button and a note that the week they see is
// sample data.
export async function AppHeader() {
  await connection();
  const [viewer, session] = await Promise.all([getViewer(), getSession()]);
  const progress = session ? await loadProgress(session) : null;

  return (
    <header className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <Link href="/diary" className="text-sm font-semibold tracking-tight">
          Workout App
        </Link>
        {viewer && (
          <div className="flex items-center gap-1">
            {viewer.isGuest && (
              <Button asChild size="sm">
                <Link href="/signup">Create account</Link>
              </Button>
            )}
            <InstallHeaderButton />
            {/* Until the bottom navigation arrives (Day 15). */}
            <Button asChild variant="ghost" size="icon-sm">
              <Link href="/workout" aria-label="Workout" title="Workout">
                <Dumbbell />
              </Link>
            </Button>
            <Button asChild variant="ghost" size="icon-sm">
              <Link href="/coach" aria-label="Coach" title="Coach">
                <MessageCircle />
              </Link>
            </Button>
            <Button asChild variant="ghost" size="icon-sm">
              <Link href="/settings" aria-label="Settings" title="Settings">
                <Settings />
              </Link>
            </Button>
            <form action={signOut}>
              <Button
                type="submit"
                variant="ghost"
                size="icon-sm"
                aria-label={viewer.isGuest ? "Leave the demo" : "Sign out"}
                title={viewer.isGuest ? "Leave the demo" : "Sign out"}
              >
                <LogOut />
              </Button>
            </form>
          </div>
        )}
      </div>
      {viewer?.isGuest && (
        <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">Demo mode.</span> The past week is sample data. Anything you
          log is kept if you create an account; demo accounts are deleted after 7 days.
        </p>
      )}
      {progress && <ProgressBar initial={progress} />}
    </header>
  );
}

export function AppHeaderFallback() {
  return (
    <header className="flex h-8 items-center">
      <span className="text-sm font-semibold tracking-tight">Workout App</span>
    </header>
  );
}
