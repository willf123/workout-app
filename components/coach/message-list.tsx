"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Markdown } from "./markdown";

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  /** XP earned by this user message (shown inline). */
  xp?: number;
  /** Short explanation when a message earned no XP. */
  xpNote?: string;
  /** Set on a user message whose reply failed. */
  error?: string;
};

type Props = { messages: ChatMessage[]; pending: boolean; onRetry: (id: string) => void };

// From fitness-coach: user bubbles on the right, the coach's markdown in full
// width, typing dots while waiting.
export function MessageList({ messages, pending, onRetry }: Props) {
  const first = useRef(true);

  useEffect(() => {
    // To the very bottom, so the sticky composer sits below the latest message
    // instead of over it. Jump on arrival; glide for new messages.
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: first.current ? "instant" : "smooth" });
    first.current = false;
  }, [messages.length, pending]);

  return (
    <div className="flex-1 pt-2 pb-4">
      <ol className="space-y-6" aria-live="polite" aria-relevant="additions">
        {messages.map((m) =>
          m.role === "user" ? (
            <li key={m.id} className="flex flex-col items-end gap-1.5">
              <div className="max-w-[85%] rounded-2xl rounded-br-md bg-muted px-4 py-2.5 break-words whitespace-pre-wrap">
                {m.content}
              </div>
              {m.error ? (
                <div className="flex flex-wrap items-center justify-end gap-x-2 text-sm text-destructive" role="alert">
                  <span>{m.error}</span>
                  <Button variant="ghost" size="sm" onClick={() => onRetry(m.id)} disabled={pending}>
                    <RotateCcw aria-hidden />
                    Retry
                  </Button>
                </div>
              ) : m.xp ? (
                <span className="rounded-full bg-lime-soft px-2 py-0.5 text-xs font-medium text-foreground tabular-nums">
                  +{m.xp} XP
                </span>
              ) : m.xpNote ? (
                <span className="text-xs text-muted-foreground">{m.xpNote}</span>
              ) : null}
            </li>
          ) : (
            <li key={m.id} className="leading-relaxed break-words">
              <span className="sr-only">Coach: </span>
              <Markdown>{m.content}</Markdown>
            </li>
          ),
        )}
        {pending && (
          <li aria-label="Coach is typing" className="flex h-6 items-center gap-1">
            {["[animation-delay:0ms]", "[animation-delay:150ms]", "[animation-delay:300ms]"].map((delay) => (
              <span
                key={delay}
                className={`size-1.5 rounded-full bg-muted-foreground/60 motion-safe:animate-pulse ${delay}`}
              />
            ))}
          </li>
        )}
      </ol>
    </div>
  );
}
