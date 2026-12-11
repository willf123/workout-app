import {
  BADGES,
  checkedInToday,
  currentStreak,
  DAILY_GOAL,
  EVENT_XP,
  plateCounts,
  recentDays,
  todayCount,
  type Progress,
} from "@/lib/gamification/engine";
import { cn } from "@/lib/utils";
import { BadgeGrid } from "./badge-grid";
import { Barbell } from "./barbell";
import { GoalRing } from "./goal-ring";

// Ported from fitness-coach: level, streak, today's goal and badges. `today`
// is the user's date from the server, so streaks follow their timezone.

export function ProgressPanel({ progress, today }: { progress: Progress; today: string }) {
  const { info, slots, filled } = plateCounts(progress.xp);
  const streak = currentStreak(progress, today);
  const count = todayCount(progress, today);
  const days = recentDays(progress, today);
  const unlocked = BADGES.filter((b) => progress.badges[b.id]).length;
  const goalDone = count >= DAILY_GOAL;
  const left = DAILY_GOAL - count;

  return (
    <div className="divide-y divide-border">
      <section aria-labelledby="level-heading" className="px-6 pt-6 pb-5">
        <p className="text-sm text-muted-foreground">Level {info.level}</p>
        <h2 id="level-heading" className="text-[2.5rem] leading-none font-semibold tracking-tight">
          {info.name}
        </h2>
        <Barbell key={info.level} filled={filled} slots={slots} className="mt-4" />
        <div className="mt-3 flex items-baseline justify-between text-sm tabular-nums">
          <span>
            <span className="font-medium">{info.into}</span>
            <span className="text-muted-foreground"> / {info.needed} XP</span>
          </span>
          <span className="text-muted-foreground">
            {info.needed - info.into} XP to level {info.level + 1}
          </span>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Meal +{EVENT_XP.meal} · Weigh-in +{EVENT_XP.weigh_in} · Workout +{EVENT_XP.workout} · Coach +{EVENT_XP.chat}.
          Your first log of the day adds a bonus.
        </p>
      </section>

      <section aria-labelledby="streak-heading" className="px-6 py-5">
        <div className="flex items-baseline justify-between">
          <h2 id="streak-heading" className="flex items-baseline gap-2">
            <span className="text-4xl leading-none font-semibold tabular-nums">{streak}</span>
            <span className="text-sm text-muted-foreground">day streak</span>
          </h2>
          <span className="text-xs text-muted-foreground tabular-nums">Best {progress.bestStreak}</span>
        </div>
        <ol className="mt-4 grid grid-cols-7 gap-1.5" aria-label="Last 7 days">
          {days.map((d) => (
            <li key={d.key} className="flex flex-col items-center gap-1.5">
              <span
                className={cn(
                  "h-2 w-full rounded-full",
                  d.active ? "bg-lime" : d.isToday ? "border border-dashed border-foreground/40" : "bg-border",
                )}
              />
              <span className="sr-only">
                {d.key}: {d.active ? "active" : "nothing logged"}
              </span>
              <span
                aria-hidden
                className={cn("text-[11px] text-muted-foreground", d.isToday && "font-medium text-foreground")}
              >
                {d.label}
              </span>
            </li>
          ))}
        </ol>
        {!checkedInToday(progress, today) && (
          <p className="mt-3 text-xs text-muted-foreground">
            {streak > 0 ? "Log something today to keep your streak going." : "Log something today to start a streak."}
          </p>
        )}
      </section>

      <section aria-labelledby="today-heading" className="flex items-center gap-4 px-6 py-5">
        <div className="relative shrink-0">
          <GoalRing done={count} goal={DAILY_GOAL} />
          <span className="absolute inset-0 flex items-center justify-center text-lg font-semibold tabular-nums">
            {Math.min(count, DAILY_GOAL)}/{DAILY_GOAL}
          </span>
        </div>
        <div>
          <h2 id="today-heading" className="text-sm font-medium">
            {goalDone ? "Daily goal complete" : "Today's goal"}
          </h2>
          <p className="text-sm text-muted-foreground">
            {goalDone
              ? "Nice work. Come back tomorrow."
              : `${left} more log${left === 1 ? "" : "s"} to hit it: meals, weigh-ins, workouts or coach check-ins.`}
          </p>
        </div>
      </section>

      <section aria-labelledby="badges-heading" className="px-6 py-5">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 id="badges-heading" className="text-sm font-medium">
            Badges
          </h2>
          <span className="text-xs text-muted-foreground tabular-nums">
            {unlocked} of {BADGES.length}
          </span>
        </div>
        <BadgeGrid progress={progress} />
      </section>
    </div>
  );
}
