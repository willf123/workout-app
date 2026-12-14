import { Camera, ChartColumnBig, Dumbbell, MessageCircle, NotebookPen, Trophy } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { DemoButton } from "@/components/landing/demo-button";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getViewer } from "@/lib/supabase/session";

const FEATURES = [
  {
    icon: Camera,
    title: "Snap, describe or type a meal",
    body: "Gemini lists each food with calories and macros on a card you can edit before saving.",
  },
  {
    icon: NotebookPen,
    title: "A diary that keeps you honest",
    body: "Daily totals against your targets, photo thumbnails, past days and one-tap favorites.",
  },
  {
    icon: Dumbbell,
    title: "Workouts and cardio",
    body: "Live sessions that pre-fill last time's sets, plus runs, rides and walks with calories burned.",
  },
  {
    icon: MessageCircle,
    title: "An AI coach",
    body: "Ask what to eat next or how to train; it sees today's numbers.",
  },
  {
    icon: Trophy,
    title: "XP, streaks and trends",
    body: "Earn XP for every log, keep a streak going, and watch your calories, weight and training over time.",
  },
] as const;

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-10 px-5 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <section className="flex flex-col gap-5">
        <span className="flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <ChartColumnBig className="size-6" aria-hidden />
        </span>
        <div className="flex flex-col gap-3">
          <h1 className="text-4xl leading-[1.1] font-semibold tracking-tight text-balance">
            Snap your meal. See your macros.
          </h1>
          <p className="text-base text-muted-foreground text-pretty">
            Workout App turns a food photo into calories and macros in a few seconds, tracks your day against your
            targets, and keeps your training and coaching in one place.
          </p>
        </div>
        <Suspense fallback={<Skeleton className="h-28" />}>
          <Actions />
        </Suspense>
      </section>

      <section aria-labelledby="features" className="flex flex-col gap-4">
        <h2 id="features" className="sr-only">
          Features
        </h2>
        <ul className="flex flex-col gap-4">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <li key={title} className="flex gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                <Icon className="size-4.5" aria-hidden />
              </span>
              <div>
                <p className="text-sm font-medium">{title}</p>
                <p className="text-sm text-muted-foreground">{body}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <footer className="mt-auto flex flex-col gap-2 border-t pt-5 text-xs text-muted-foreground">
        <p>
          Food photos and descriptions are analyzed by Google Gemini on its free tier, and Google may use them to
          improve its products. Estimates can be off by 20–40%.{" "}
          <Link href="/privacy" className="underline underline-offset-2">
            Privacy note
          </Link>
        </p>
        <p>
          Built by William Fiore ·{" "}
          <a href="https://github.com/willf123/workout-app" className="underline underline-offset-2">
            Source on GitHub
          </a>
        </p>
      </footer>
    </main>
  );
}

async function Actions() {
  await connection();
  const viewer = await getViewer();

  if (viewer) {
    return (
      <div className="flex flex-col gap-2">
        <Button asChild size="lg" className="h-12 text-base">
          <Link href="/diary">Open your diary</Link>
        </Button>
        {viewer.isGuest && (
          <Button asChild variant="outline" size="lg" className="h-11">
            <Link href="/signup">Save the demo as an account</Link>
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <DemoButton />
      <p className="-mt-1 text-xs text-muted-foreground">No sign-up: a sample week is ready to explore.</p>
      <div className="grid grid-cols-2 gap-2">
        <Button asChild variant="outline" size="lg" className="h-11">
          <Link href="/signup">Create account</Link>
        </Button>
        <Button asChild variant="ghost" size="lg" className="h-11">
          <Link href="/login">Log in</Link>
        </Button>
      </div>
    </div>
  );
}
