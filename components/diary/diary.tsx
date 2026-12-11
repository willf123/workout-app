import { Camera, ChevronRight, Dumbbell, Footprints, Mic, PencilLine, Plus, Star, Timer, Type } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { DateNav } from "@/components/diary/date-nav";
import { DayProgress } from "@/components/diary/day-progress";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatMass, formatMinutes } from "@/lib/exercise/format";
import { distanceUnit, fromKm } from "@/lib/exercise/units";
import { loadDayWorkouts, type WorkoutSummary } from "@/lib/exercise/workouts";
import { dayLabel, isDiaryDate } from "@/lib/meals/dates";
import { MEAL_LABELS, MEAL_TYPES, type MealType } from "@/lib/meals/time";
import { budget, dayProgress, DEFAULT_EATBACK, exerciseCredit, sumItems } from "@/lib/nutrition/totals";
import type { Units } from "@/lib/units";
import { getSession, userToday } from "@/lib/supabase/session";

// One diary day: date navigation, progress against targets, the four meal
// sections, then the day's exercise. Rendered per request, so it sits inside a Suspense boundary.

/** How long a photo thumbnail link stays valid. The page is rendered per visit. */
const SIGNED_URL_SECONDS = 60 * 60;

const SOURCE_ICONS = { photo: Camera, voice: Mic, text: Type, manual: PencilLine, favorite: Star } as const;

type MealRow = {
  id: string;
  meal_type: MealType;
  source: keyof typeof SOURCE_ICONS;
  photo_path: string | null;
  items: { name: string; kcal: number; protein_g: number; carbs_g: number; fat_g: number }[];
  thumbUrl: string | null;
};

/** `date` is null for today, or the raw [date] route segment. */
export async function Diary({ date: dateParam }: { date: Promise<string | null> }) {
  await connection();
  const session = await getSession();
  if (!session) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-lg border p-4">
        <p className="text-sm">Sign in to see your diary.</p>
        <Button asChild variant="outline">
          <Link href="/">Back to home</Link>
        </Button>
      </div>
    );
  }
  const { supabase, userId } = session;

  const [{ today }, requested] = await Promise.all([userToday(session), dateParam]);
  const date = requested ?? today;
  if (!isDiaryDate(date, today)) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-lg border p-4">
        <p className="text-sm">There&apos;s no diary for that date. The diary covers the past year up to today.</p>
        <Button asChild variant="outline">
          <Link href="/diary">Go to today</Link>
        </Button>
      </div>
    );
  }

  const [{ data: profile }, { data: rows, error }, workouts] = await Promise.all([
    supabase
      .from("profiles")
      .select("units_pref, exercise_eatback_pct, target_kcal, target_protein_g, target_carbs_g, target_fat_g")
      .eq("id", userId)
      .maybeSingle(),
    supabase
      .from("meals")
      .select("id, meal_type, source, photo_path, meal_items(name, kcal, protein_g, carbs_g, fat_g)")
      .eq("local_date", date)
      .order("logged_at"),
    loadDayWorkouts(session, date),
  ]);
  if (error) console.error("[diary] couldn't load meals", error.message);

  // One request signs every photo on the page.
  const paths = (rows ?? []).flatMap((m) => (m.photo_path ? [m.photo_path] : []));
  const signed = new Map<string, string>();
  if (paths.length > 0) {
    const { data } = await supabase.storage.from("meal-photos").createSignedUrls(paths, SIGNED_URL_SECONDS);
    for (const s of data ?? []) if (s.path && s.signedUrl) signed.set(s.path, s.signedUrl);
  }

  const meals: MealRow[] = (rows ?? []).map((m) => ({
    id: m.id,
    meal_type: m.meal_type as MealType,
    source: m.source as MealRow["source"],
    photo_path: m.photo_path,
    items: m.meal_items,
    thumbUrl: m.photo_path ? (signed.get(m.photo_path) ?? null) : null,
  }));

  const units = (profile?.units_pref ?? "metric") as Units;
  const eatbackPct = profile?.exercise_eatback_pct ?? DEFAULT_EATBACK;
  // A live session has no calories until it's finished.
  const burned = (workouts ?? []).reduce((sum, w) => sum + (w.status === "done" ? w.kcal : 0), 0);
  const counted = exerciseCredit(burned, eatbackPct);

  const totals = sumItems(meals.flatMap((m) => m.items));
  const progress = dayProgress(
    totals,
    {
      kcal: profile?.target_kcal ?? null,
      protein_g: profile?.target_protein_g ?? null,
      carbs_g: profile?.target_carbs_g ?? null,
      fat_g: profile?.target_fat_g ?? null,
    },
    counted,
  );
  const kcalBudget = profile?.target_kcal == null ? null : budget(profile.target_kcal, totals.kcal, counted);
  const dateQuery = date === today ? "" : `&date=${date}`;

  return (
    <div className="flex flex-col gap-4">
      <DateNav date={date} today={today} label={dayLabel(date, today)} />
      <DayProgress progress={progress} budget={kcalBudget} burned={burned} eatbackPct={eatbackPct} />

      {error && (
        <p role="alert" className="text-sm text-destructive">
          We couldn&apos;t load this day&apos;s meals. Reload the page to try again.
        </p>
      )}

      {MEAL_TYPES.map((type) => {
        const list = meals.filter((m) => m.meal_type === type);
        const kcal = sumItems(list.flatMap((m) => m.items)).kcal;
        const headingId = `section-${type}`;
        return (
          <section key={type} aria-labelledby={headingId} className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h2 id={headingId} className="text-sm font-semibold">
                {MEAL_LABELS[type]}
                {list.length > 0 && " "}
                {list.length > 0 && (
                  <span className="ml-2 font-normal text-muted-foreground tabular-nums">{kcal} kcal</span>
                )}
              </h2>
              <Button asChild variant="ghost" size="sm">
                <Link href={`/log?meal=${type}${dateQuery}`} aria-label={`Add to ${MEAL_LABELS[type].toLowerCase()}`}>
                  <Plus data-icon="inline-start" />
                  Add
                </Link>
              </Button>
            </div>
            {list.length === 0 ? (
              <p className="rounded-lg border border-dashed px-3 py-3 text-xs text-muted-foreground">Nothing logged</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {list.map((meal) => (
                  <li key={meal.id}>
                    <MealCard meal={meal} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}

      <ExerciseSection workouts={workouts} burned={burned} units={units} today={date === today} />
    </div>
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function ExerciseSection({
  workouts,
  burned,
  units,
  today,
}: {
  workouts: WorkoutSummary[] | null;
  burned: number;
  units: Units;
  today: boolean;
}) {
  return (
    <section aria-labelledby="section-exercise" className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h2 id="section-exercise" className="text-sm font-semibold">
          Exercise
          {burned > 0 && " "}
          {burned > 0 && <span className="ml-2 font-normal text-muted-foreground tabular-nums">{burned} kcal</span>}
        </h2>
        <Button asChild variant="ghost" size="sm">
          <Link href="/workout" aria-label="Add exercise">
            <Plus data-icon="inline-start" />
            Add
          </Link>
        </Button>
      </div>
      {workouts === null ? (
        <p role="alert" className="text-sm text-destructive">
          We couldn&apos;t load this day&apos;s exercise. Reload the page to try again.
        </p>
      ) : workouts.length === 0 ? (
        <p className="rounded-lg border border-dashed px-3 py-3 text-xs text-muted-foreground">
          {today ? "No exercise yet" : "No exercise logged"}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {workouts.map((w) => (
            <li key={w.id}>
              <WorkoutCard workout={w} units={units} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function WorkoutCard({ workout: w, units }: { workout: WorkoutSummary; units: Units }) {
  const live = w.status === "active";
  const Icon = live ? Timer : w.cardio ? Footprints : Dumbbell;
  const title = live ? "Workout in progress" : w.cardio ? w.cardio.name : "Strength workout";
  const detail = w.cardio
    ? [formatMinutes(w.durationMin), w.cardio.distanceKm != null && `${fromKm(w.cardio.distanceKm, units)} ${distanceUnit(units)}`]
    : [
        !live && formatMinutes(w.durationMin),
        plural(w.exercises, "exercise"),
        w.tonnageKg > 0 && formatMass(w.tonnageKg, units),
      ];
  return (
    <Link
      href={`/workout/${w.id}`}
      className="flex items-center gap-3 rounded-lg border bg-card p-2 pr-3 transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <span className="flex size-14 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
        <Icon className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-sm font-medium">{title}</span>{" "}
        <span className="block text-xs text-muted-foreground tabular-nums">
          {detail.filter(Boolean).join(" · ")}
        </span>{" "}
      </span>
      {live ? (
        <span className="shrink-0 text-xs font-medium text-muted-foreground">Resume</span>
      ) : (
        <>
          <span className="shrink-0 text-sm font-semibold tabular-nums">{w.kcal}</span>
          <span className="sr-only"> kcal burned. Edit this workout.</span>
        </>
      )}
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

function MealCard({ meal }: { meal: MealRow }) {
  const kcal = sumItems(meal.items).kcal;
  const names = meal.items.map((i) => i.name);
  const Icon = SOURCE_ICONS[meal.source] ?? PencilLine;
  return (
    <Link
      href={`/meal/${meal.id}`}
      className="flex items-center gap-3 rounded-lg border bg-card p-2 pr-3 transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      {meal.thumbUrl ? (
        // A short-lived signed URL, which next/image can't cache.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={meal.thumbUrl} alt="" loading="lazy" className="size-14 shrink-0 rounded-md object-cover" />
      ) : (
        <span className="flex size-14 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
          <Icon className="size-5" aria-hidden />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-sm font-medium">{names.join(", ") || "Meal"}</span>{" "}
        <span className="block text-xs text-muted-foreground">
          {names.length} {names.length === 1 ? "item" : "items"}
        </span>{" "}
      </span>
      <span className="shrink-0 text-sm font-semibold tabular-nums">{kcal}</span>
      <span className="sr-only"> kcal. Edit this meal.</span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

export function DiarySkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden>
      <Skeleton className="h-9" />
      <Skeleton className="h-36" />
      <Skeleton className="h-20" />
      <Skeleton className="h-20" />
      <Skeleton className="h-20" />
    </div>
  );
}
