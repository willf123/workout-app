"use client";

import { useState, useTransition } from "react";
import { saveEatback } from "@/app/(app)/settings/actions";
import { ChoiceList } from "@/components/profile/fields";
import type { EatbackPct } from "@/lib/nutrition/totals";

// How much of the day's exercise is added to the calorie budget. Saves as soon
// as a choice is made, and goes back to the saved value if that fails.

const OPTIONS: { value: `${EatbackPct}`; label: string; hint: string }[] = [
  { value: "0", label: "None", hint: "Your goal stays the same on active days" },
  { value: "50", label: "Half (recommended)", hint: "Allows for burn estimates that run high" },
  { value: "100", label: "All of it", hint: "Every calorie burned is added to your goal" },
];

export function EatbackSetting({ initial }: { initial: EatbackPct }) {
  const [saved, setSaved] = useState(initial);
  const [value, setValue] = useState(initial);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function choose(next: `${EatbackPct}`) {
    const pct = Number(next) as EatbackPct;
    setValue(pct);
    setStatus(null);
    startTransition(async () => {
      const result = await saveEatback(pct);
      if (result.ok) {
        setSaved(pct);
        setStatus({ ok: true, text: "Saved" });
      } else {
        setValue(saved);
        setStatus({ ok: false, text: result.error });
      }
    });
  }

  return (
    <div className="flex flex-col gap-2" aria-busy={pending}>
      <ChoiceList
        legend="Exercise calories added to your daily goal"
        srOnlyLegend
        name="eatback"
        value={`${value}`}
        onChange={choose}
        options={OPTIONS}
      />
      <p
        role={status && !status.ok ? "alert" : "status"}
        className={status && !status.ok ? "text-sm text-destructive" : "text-xs text-muted-foreground"}
      >
        {pending ? "Saving…" : status?.text}
      </p>
    </div>
  );
}
