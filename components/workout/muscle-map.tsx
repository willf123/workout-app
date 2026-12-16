import { cn } from "@/lib/utils";
import type { GuideMuscles } from "@/lib/exercise/guide-muscles";
import {
  BODY_SILHOUETTES,
  MUSCLE_MAP_VIEWBOX,
  MUSCLE_PATHS,
  type BodySide,
  type MapMuscle,
} from "@/lib/exercise/muscle-map-paths";

// Front and back figures with the exercise's main muscles in full color and the
// helpers lighter. The drawing is MoveKit's (MIT, see muscle-map-paths.ts).
// The sheet also lists the muscles in words, so the map is never the only cue.

const SIDES: { side: BodySide; label: string }[] = [
  { side: "front", label: "Front" },
  { side: "back", label: "Back" },
];

export function MuscleMap({ muscles, className }: { muscles: GuideMuscles; className?: string }) {
  const level = (muscle: MapMuscle) =>
    muscles.primary.includes(muscle) ? "primary" : muscles.secondary.includes(muscle) ? "secondary" : null;
  const describe = (list: MapMuscle[]) => list.join(", ").toLowerCase();
  const summary =
    `Muscle map. Main: ${describe(muscles.primary)}.` +
    (muscles.secondary.length ? ` Also works: ${describe(muscles.secondary)}.` : "");

  return (
    <figure className={cn("flex flex-col items-center gap-2", className)} role="img" aria-label={summary}>
      <div className="flex justify-center gap-6" aria-hidden>
        {SIDES.map(({ side, label }) => {
          const body = BODY_SILHOUETTES[side];
          return (
            <div key={side} className="flex flex-col items-center gap-1">
              <svg viewBox={MUSCLE_MAP_VIEWBOX} className="h-48 w-auto">
                <g className="fill-muted stroke-muted-foreground/50" strokeWidth={1.4} strokeLinejoin="round">
                  <path d={body.body} />
                  {body.ears.map((d) => (
                    <path key={d} d={d} strokeWidth={1.2} />
                  ))}
                  <path d={body.head} />
                </g>
                <g className="fill-none stroke-muted-foreground/40" strokeWidth={1.1} strokeLinecap="round">
                  {body.accents.map((d) => (
                    <path key={d} d={d} />
                  ))}
                </g>
                {(Object.entries(MUSCLE_PATHS[side]) as [MapMuscle, readonly string[]][]).map(([muscle, paths]) => {
                  const lvl = level(muscle);
                  return paths.map((d, i) => (
                    <path
                      key={`${muscle}-${i}`}
                      d={d}
                      strokeWidth={0.85}
                      strokeLinejoin="round"
                      className={cn(
                        "stroke-muted-foreground/45",
                        lvl === "primary" && "fill-muscle-primary stroke-muscle-primary",
                        lvl === "secondary" && "fill-muscle-secondary",
                        lvl === null && "fill-muted",
                      )}
                    />
                  ));
                })}
              </svg>
              <span className="text-xs text-muted-foreground">{label}</span>
            </div>
          );
        })}
      </div>
      <figcaption className="flex items-center gap-4 text-xs text-muted-foreground" aria-hidden>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-muscle-primary" /> Main
        </span>
        {muscles.secondary.length > 0 && (
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm bg-muscle-secondary" /> Also works
          </span>
        )}
      </figcaption>
    </figure>
  );
}
