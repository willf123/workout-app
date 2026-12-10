"use client";

import { Loader2, Sparkles } from "lucide-react";
import { useState, useTransition } from "react";
import { startDemo } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";

// "Try the demo": the server signs in a guest, seeds a sample week that ends
// on the visitor's own today, and redirects to the diary.
export function DemoButton() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function start() {
    setError(null);
    startTransition(async () => {
      const result = await startDemo({
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        units: navigator.language === "en-US" ? "imperial" : "metric",
      }).catch(() => ({ ok: false as const, message: "We couldn't reach the server. Try again." }));
      // Success redirects, so only failures come back.
      if (result && !result.ok) setError(result.message);
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <Button size="lg" className="h-12 text-base" onClick={start} disabled={pending}>
        {pending ? <Loader2 className="animate-spin" data-icon="inline-start" aria-hidden /> : <Sparkles data-icon="inline-start" />}
        {pending ? "Setting up your demo…" : "Try the demo"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
