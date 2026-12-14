// The coach's first screen, adapted from fitness-coach: the suggestions lean
// on the diary, since the coach can see today's numbers.

const SUGGESTIONS = [
  "What should I eat for dinner to hit my protein?",
  "How did my training go this week?",
  "Build me a 3-day full body plan for a beginner",
  "My bench press has stalled for a month. What should I change?",
];

export function EmptyState({ onPick, disabled }: { onPick: (text: string) => void; disabled: boolean }) {
  return (
    <div className="flex flex-1 flex-col justify-end gap-6 pt-6 pb-4">
      <div>
        <h2 className="text-3xl leading-tight font-semibold tracking-tight text-balance">What are we training today?</h2>
        <p className="mt-3 text-sm text-muted-foreground">
          Ask about workouts, programming, recovery or food. The coach sees today&apos;s diary, so it can work with
          your actual numbers. Every question loads a plate on your bar.
        </p>
      </div>
      <ul className="grid gap-2">
        {SUGGESTIONS.map((s) => (
          <li key={s}>
            <button
              type="button"
              onClick={() => onPick(s)}
              disabled={disabled}
              className="w-full rounded-xl border bg-card px-4 py-3 text-left text-sm transition-colors hover:border-foreground/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
            >
              {s}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
