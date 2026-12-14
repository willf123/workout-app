import { NextResponse } from "next/server";
import { coachReply, GeminiError } from "@/lib/ai/gemini";
import type { ChatErrorCode, ChatResponse } from "@/lib/coach/api";
import { readChatBody, systemPrompt } from "@/lib/coach/prompt";
import { loadDiarySummary, loadHistory } from "@/lib/coach/server";
import { awardXp } from "@/lib/gamification/server";
import { consumeAiQuota } from "@/lib/limits/consume";
import { createClient } from "@/lib/supabase/server";

// POST /api/chat: { message } in, the coach's markdown reply out.
// Flow: session -> input check -> cap check -> last 10 turns + diary summary
// -> Gemini -> save both turns -> award XP. Errors come back as a message the
// coach screen shows under the user's bubble, with a Retry button.

export const maxDuration = 45; // Gemini itself is cut off at 25 s

// fitness-coach's user-facing errors.
const ERRORS = {
  timeout: "The coach is taking too long to respond. Please try again.",
  busy: "The coach is unavailable right now. Please try again.",
  network: "Couldn't reach the coach. Please try again.",
  unexpected: "The coach sent an unexpected response.",
};

function fail(status: number, code: ChatErrorCode, message: string) {
  return NextResponse.json<ChatResponse>({ ok: false, error: { code, message } }, { status });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const claims = auth?.claims;
  if (!claims?.sub) {
    return fail(401, "unauthorized", "Your session has expired. Reload the page to continue.");
  }
  const session = { supabase, userId: claims.sub };

  const input = readChatBody(await request.json().catch(() => null));
  if (!input.ok) return fail(400, "invalid_input", input.message);
  const sentAt = new Date();

  // Count the call before making it, so concurrent requests can't overshoot.
  let cap: Awaited<ReturnType<typeof consumeAiQuota>>;
  try {
    cap = await consumeAiQuota(claims.sub, "chat", claims.is_anonymous === true);
  } catch (err) {
    console.error("[chat] cap check failed", err);
    return fail(503, "busy", ERRORS.busy);
  }
  if (!cap.allowed) return fail(429, cap.reason, cap.message);

  // A missing summary shouldn't stop the coach from answering.
  const [history, summary] = await Promise.all([loadHistory(session), loadDiarySummary(session)]);
  if (!summary) console.warn("[chat] diary summary unavailable");

  let reply: string;
  try {
    reply = (await coachReply(systemPrompt(summary), history, input.message, request.signal)).text;
  } catch (err) {
    if (err instanceof GeminiError) {
      console.error(`[chat] gemini ${err.kind}: ${err.message}`);
      switch (err.kind) {
        case "timeout":
          return fail(504, "timeout", ERRORS.timeout);
        case "busy":
          return fail(503, "busy", ERRORS.busy);
        case "blocked":
          return fail(422, "blocked", "The coach can't answer that one. Try rephrasing your question.");
        default:
          return fail(502, "ai_error", ERRORS.unexpected);
      }
    }
    console.error("[chat] unexpected error", err);
    return fail(502, "ai_error", ERRORS.network);
  }

  // Explicit times keep the pair in order: the reply always sorts after the question.
  const { error: saveError } = await supabase.from("chat_messages").insert([
    { role: "user", content: input.message, created_at: sentAt.toISOString() },
    { role: "assistant", content: reply, created_at: new Date(Math.max(Date.now(), sentAt.getTime() + 1)).toISOString() },
  ]);
  if (saveError) console.error("[chat] couldn't save the turns", saveError.message);

  const result = await awardXp(session, { kind: "chat", text: input.message });

  return NextResponse.json<ChatResponse>({
    ok: true,
    reply,
    xp: result ? { gained: result.gained, reason: result.reason } : null,
    remaining: cap.remaining,
  });
}
