"use client";

import { Eraser } from "lucide-react";
import { useCallback, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { clearChat } from "@/app/(app)/coach/actions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { ChatResponse, ChatXp } from "@/lib/coach/api";
import { MIN_WORDS } from "@/lib/gamification/engine";
import { refreshProgress } from "@/lib/gamification/notify";
import { Composer } from "./composer";
import { EmptyState } from "./empty-state";
import { MessageList, type ChatMessage } from "./message-list";

// The coach screen's client half, after fitness-coach's useChat. History lives
// in the database: the page passes in the saved messages, and the server
// loads the last turns itself, so the client only sends the new message.

const OFFLINE = "You appear to be offline. Check your connection and retry.";

function xpNote(xp: ChatXp | null): string | undefined {
  if (!xp || xp.gained > 0) return undefined;
  if (xp.reason === "too-short") return `Messages need ${MIN_WORDS}+ words to earn XP`;
  if (xp.reason === "cooldown") return "XP is paused for a few seconds between messages";
  return undefined;
}

let counter = 0;
const localId = () => `local-${Date.now()}-${++counter}`;

export function CoachChat({ initial }: { initial: ChatMessage[] }) {
  const [messages, setMessages] = useState<ChatMessage[]>(initial);
  const [pending, setPending] = useState(false);
  const [clearing, startClearing] = useTransition();
  const busy = useRef(false);

  const update = (id: string, patch: Partial<ChatMessage>) =>
    setMessages((list) => list.map((m) => (m.id === id ? { ...m, ...patch } : m)));

  const request = useCallback(async (msg: ChatMessage) => {
    busy.current = true;
    setPending(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: msg.content }),
      });
      const body = (await res.json().catch(() => null)) as ChatResponse | null;
      if (!body || !body.ok) {
        update(msg.id, { error: body && !body.ok ? body.error.message : "The coach sent an unexpected response." });
        return;
      }
      setMessages((list) => [
        ...list.map((m) =>
          m.id === msg.id ? { ...m, error: undefined, xp: body.xp?.gained || undefined, xpNote: xpNote(body.xp) } : m,
        ),
        { id: localId(), role: "assistant", content: body.reply },
      ]);
      if (body.xp && body.xp.gained > 0) refreshProgress();
    } catch {
      update(msg.id, { error: OFFLINE });
    } finally {
      busy.current = false;
      setPending(false);
    }
  }, []);

  const send = (text: string) => {
    const content = text.trim();
    if (!content || busy.current) return;
    const msg: ChatMessage = { id: localId(), role: "user", content };
    setMessages((list) => [...list, msg]);
    void request(msg);
  };

  const retry = (id: string) => {
    const msg = messages.find((m) => m.id === id);
    if (!msg || busy.current) return;
    update(id, { error: undefined });
    void request(msg);
  };

  const clear = () =>
    startClearing(async () => {
      const result = await clearChat();
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setMessages([]);
    });

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold tracking-tight">Coach</h1>
        {messages.length > 0 && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="sm" disabled={pending || clearing}>
                <Eraser aria-hidden />
                Clear chat
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Clear the conversation?</AlertDialogTitle>
                <AlertDialogDescription>
                  This deletes every message with the coach. Your XP and diary stay as they are.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={clear}>
                  Clear chat
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
      {messages.length === 0 ? (
        <EmptyState onPick={send} disabled={pending} />
      ) : (
        <MessageList messages={messages} pending={pending} onRetry={retry} />
      )}
      <Composer onSend={send} disabled={pending || clearing} />
    </div>
  );
}
