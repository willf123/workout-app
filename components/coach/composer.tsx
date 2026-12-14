"use client";

import { ArrowUp } from "lucide-react";
import { useState, type FormEvent, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { MIN_WORDS } from "@/lib/gamification/engine";
import { MAX_MESSAGE } from "@/lib/coach/prompt";

// From fitness-coach: Enter sends, Shift + Enter adds a line.
export function Composer({ onSend, disabled }: { onSend: (text: string) => void; disabled: boolean }) {
  const [value, setValue] = useState("");
  const trimmed = value.trim();
  const tooLong = trimmed.length > MAX_MESSAGE;
  const canSend = !disabled && trimmed.length > 0 && !tooLong;

  function submit(e?: FormEvent) {
    e?.preventDefault();
    if (!canSend) return;
    onSend(trimmed);
    setValue("");
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  }

  return (
    <form
      onSubmit={submit}
      className="sticky bottom-0 -mx-4 bg-background/95 px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur"
    >
      <div className="relative rounded-2xl border border-input bg-card transition-colors focus-within:border-foreground/40">
        <label htmlFor="composer" className="sr-only">
          Message your coach
        </label>
        <Textarea
          id="composer"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Ask about training, recovery or nutrition"
          rows={1}
          aria-invalid={tooLong || undefined}
          aria-describedby="composer-hint"
          className="max-h-40 min-h-[52px] resize-none border-0 bg-transparent py-3.5 pr-14 pl-4 text-base shadow-none focus-visible:ring-0"
        />
        <Button
          type="submit"
          size="icon"
          disabled={!canSend}
          aria-label="Send message"
          className="absolute right-2.5 bottom-2.5 size-8 rounded-full"
        >
          <ArrowUp className="size-4" strokeWidth={2.25} />
        </Button>
      </div>
      <p id="composer-hint" className="mt-1.5 px-1 text-xs text-muted-foreground">
        {tooLong ? (
          <span className="text-destructive tabular-nums">
            {trimmed.length} / {MAX_MESSAGE} characters. Shorten your message to send it.
          </span>
        ) : (
          `Messages of ${MIN_WORDS}+ words earn XP. Not medical advice.`
        )}
      </p>
    </form>
  );
}
