"use client";

import { CircleHelp, ExternalLink } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { MuscleMap } from "@/components/workout/muscle-map";
import { MUSCLE_LABELS } from "@/lib/exercise/catalog";
import { GUIDE_MUSCLES } from "@/lib/exercise/guide-muscles";
import { demoSearchUrl, guideFor } from "@/lib/exercise/guides";
import type { Exercise } from "@/lib/exercise/library";

type GuideExercise = Pick<Exercise, "name" | "kind" | "muscleGroup" | "custom">;

/** A "?" button that opens how to do the exercise: muscles, form cues, mistakes and a demo link. */
export function HowToButton({ exercise }: { exercise: GuideExercise }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="icon-sm" aria-label={`How to do ${exercise.name}`} onClick={() => setOpen(true)}>
        <CircleHelp />
      </Button>
      <ExerciseGuideSheet exercise={exercise} open={open} onOpenChange={setOpen} />
    </>
  );
}

function ExerciseGuideSheet({
  exercise,
  open,
  onOpenChange,
}: {
  exercise: GuideExercise;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const guide = guideFor(exercise);
  const muscles = guide?.muscles ?? (exercise.muscleGroup ? MUSCLE_LABELS[exercise.muscleGroup] : null);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{exercise.name}</SheetTitle>
          <SheetDescription>{muscles ? `Works: ${muscles}` : "How to do it"}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-5 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {guide ? (
            <>
              {GUIDE_MUSCLES[exercise.name] && <MuscleMap muscles={GUIDE_MUSCLES[exercise.name]} />}
              <section aria-labelledby="guide-steps" className="flex flex-col gap-2">
                <h3 id="guide-steps" className="text-sm font-medium">
                  How to do it
                </h3>
                <ol className="flex flex-col gap-2 text-sm">
                  {guide.cues.map((cue, i) => (
                    <li key={cue} className="flex gap-3">
                      <span
                        className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold tabular-nums"
                        aria-hidden
                      >
                        {i + 1}
                      </span>
                      <span className="pt-0.5">{cue}</span>
                    </li>
                  ))}
                </ol>
              </section>
              <section aria-labelledby="guide-mistakes" className="flex flex-col gap-2">
                <h3 id="guide-mistakes" className="text-sm font-medium">
                  Common mistakes
                </h3>
                <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted-foreground">
                  {guide.mistakes.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </section>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {exercise.custom
                ? "This is an exercise you added, so there's no written guide. A demo video can help."
                : "There's no written guide for this one yet. A demo video can help."}
            </p>
          )}
          <div className="flex flex-col gap-1.5">
            <Button asChild variant="outline">
              <a href={demoSearchUrl(exercise.name, exercise.kind)} target="_blank" rel="noopener noreferrer">
                <ExternalLink data-icon="inline-start" />
                Watch a demo
              </a>
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              Opens a YouTube search. Start light, and stop if anything hurts.
            </p>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
