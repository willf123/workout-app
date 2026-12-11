"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  currentStreak,
  DAILY_GOAL,
  levelInfo,
  progressDiff,
  todayCount,
  type Progress,
} from "@/lib/gamification/engine";
import { PROGRESS_REFRESH_EVENT } from "@/lib/gamification/notify";
import { cn } from "@/lib/utils";
import { GoalRing } from "./goal-ring";
import { ProgressPanel } from "./progress-panel";

// Ported from fitness-coach's mobile progress bar. The server is the source of
// truth: the first values come from the page render, then the bar refetches
// after each navigation, when the app comes back into view, and when a save
// asks it to. Whatever changed in between (XP, a level, badges, the daily
// goal) becomes a toast, so it works whichever way a save finished.

type Snapshot = { progress: Progress; today: string };

const CELEBRATE_MS = 1800;

export function ProgressBar({ initial }: { initial: Snapshot }) {
  const [snap, setSnap] = useState(initial);
  const [celebrate, setCelebrate] = useState(0);
  const last = useRef(initial);
  const seq = useRef(0);
  const pathname = usePathname();

  const refresh = useCallback(async () => {
    const id = ++seq.current;
    try {
      const res = await fetch("/api/progress", { cache: "no-store" });
      if (!res.ok) return;
      const next = (await res.json()) as Snapshot;
      if (id !== seq.current) return; // a newer fetch is on its way
      const diff = progressDiff(last.current.progress, next.progress);
      last.current = next;
      setSnap(next);
      announce(diff, todayCount(next.progress, next.today));
      if (diff.levelUp || diff.newBadges.length) setCelebrate((n) => n + 1);
    } catch {
      // Offline or a blip: keep showing the last known values.
    }
  }, []);

  // After each navigation (the first render already has fresh values).
  const firstPath = useRef(pathname);
  useEffect(() => {
    if (pathname === firstPath.current) return;
    firstPath.current = "";
    void refresh();
  }, [pathname, refresh]);

  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    const onRefresh = () => void refresh();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(PROGRESS_REFRESH_EVENT, onRefresh);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(PROGRESS_REFRESH_EVENT, onRefresh);
    };
  }, [refresh]);

  useEffect(() => {
    if (!celebrate) return;
    const t = setTimeout(() => setCelebrate(0), CELEBRATE_MS);
    return () => clearTimeout(t);
  }, [celebrate]);

  const { progress, today } = snap;
  const info = levelInfo(progress.xp);
  const streak = currentStreak(progress, today);
  const count = todayCount(progress, today);

  return (
    <Sheet>
      <SheetTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex w-full items-center gap-4 rounded-lg border bg-card px-3 py-2 text-left transition-colors hover:bg-muted/50",
            "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
            celebrate > 0 && "xp-celebrate",
          )}
          aria-label={`Level ${info.level}, ${info.name}: ${info.into} of ${info.needed} XP. ${streak} day streak. ${Math.min(count, DAILY_GOAL)} of ${DAILY_GOAL} logs today. Show your progress.`}
        >
          <span className="min-w-0 flex-1" aria-hidden>
            <span className="flex items-baseline gap-2">
              <span className="text-base leading-none font-semibold">{info.name}</span>
              <span className="text-xs text-muted-foreground">Level {info.level}</span>
              <span className="ml-auto text-[11px] text-muted-foreground tabular-nums">
                {info.into}/{info.needed} XP
              </span>
            </span>
            <svg viewBox="0 0 100 6" preserveAspectRatio="none" className="mt-1.5 h-1.5 w-full">
              <rect width="100" height="6" rx="3" className="fill-border" />
              <rect
                width={Math.max(info.pct * 100, 0)}
                height="6"
                rx="3"
                className="fill-lime transition-[width] duration-500"
              />
            </svg>
          </span>
          <span className="text-right" aria-hidden>
            <span className="block text-base leading-none font-semibold tabular-nums">{streak}</span>
            <span className="text-[11px] text-muted-foreground">day streak</span>
          </span>
          <GoalRing done={count} goal={DAILY_GOAL} size={32} className="shrink-0" />
        </button>
      </SheetTrigger>
      <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-2xl p-0">
        <SheetHeader className="sr-only">
          <SheetTitle>Your progress</SheetTitle>
          <SheetDescription>Level, streak, today&apos;s goal and badges.</SheetDescription>
        </SheetHeader>
        <div className="mx-auto w-full max-w-md">
          <ProgressPanel progress={progress} today={today} />
        </div>
      </SheetContent>
    </Sheet>
  );
}

function announce(diff: ReturnType<typeof progressDiff>, count: number) {
  if (diff.gained > 0) {
    toast(`+${diff.gained} XP`, {
      description: diff.goalCompleted
        ? `Daily goal complete: ${DAILY_GOAL} logs today.`
        : `${Math.min(count, DAILY_GOAL)} of ${DAILY_GOAL} logs toward today's goal.`,
    });
  }
  if (diff.levelUp) {
    toast(`Level ${diff.levelUp.level} reached`, {
      description: `You're now ${diff.levelUp.name}. Keep showing up.`,
    });
  }
  for (const b of diff.newBadges) {
    toast(`Badge unlocked: ${b.name}`, { description: b.description });
  }
}
