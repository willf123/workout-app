import { NextResponse } from "next/server";
import type { AnalyzeErrorCode, AnalyzeResponse } from "@/lib/ai/api";
import { analyzeFood, GeminiError } from "@/lib/ai/gemini";
import { readAnalyzeForm } from "@/lib/ai/input";
import { parseAnalysis } from "@/lib/ai/parse";
import { consumeAiQuota } from "@/lib/limits/consume";
import { createClient } from "@/lib/supabase/server";

// POST /api/analyze: a meal photo or description in, itemized estimates out.
// Flow: session -> input check -> cap check -> Gemini -> validate and clamp.
// Every failure returns a message the UI shows above the manual form.

// Node.js runtime is the default. (A `runtime` export isn't allowed with
// cacheComponents, which this app has on.)
export const maxDuration = 30; // Gemini itself is cut off at 15 s

function fail(status: number, code: AnalyzeErrorCode, message: string) {
  return NextResponse.json<AnalyzeResponse>({ ok: false, error: { code, message } }, { status });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const claims = auth?.claims;
  if (!claims?.sub) {
    return fail(401, "unauthorized", "Your session has expired. Reload the page to continue.");
  }

  // Reject oversized bodies before reading them.
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > 4.5 * 1024 * 1024) {
    return fail(413, "invalid_input", "That photo is too large. Try a smaller one.");
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail(400, "invalid_input", "Send either a photo or a description of the meal.");
  }
  const input = await readAnalyzeForm(form);
  if (!input.ok) return fail(400, "invalid_input", input.message);

  // Count the call before making it, so concurrent requests can't overshoot.
  const isGuest = claims.is_anonymous === true;
  let cap: Awaited<ReturnType<typeof consumeAiQuota>>;
  try {
    cap = await consumeAiQuota(claims.sub, "analyze", isGuest);
  } catch (err) {
    console.error("[analyze] cap check failed", err);
    return fail(503, "busy", "AI logging is unavailable right now. You can still add this meal by hand.");
  }
  if (!cap.allowed) return fail(429, cap.reason, cap.message);

  try {
    const result = await analyzeFood(input.request, request.signal);
    const parsed = parseAnalysis(result.text);

    if (!parsed.ok) {
      return parsed.reason === "no_food"
        ? fail(422, "no_food", "We couldn't spot any food in that. Try another photo or add it by hand.")
        : fail(502, "ai_error", "The AI's answer didn't make sense. Try again or add it by hand.");
    }

    return NextResponse.json<AnalyzeResponse>({
      ok: true,
      items: parsed.items,
      dropped: parsed.dropped,
      remaining: cap.remaining,
      ai_raw: JSON.parse(result.text),
      model: result.model,
    });
  } catch (err) {
    if (err instanceof GeminiError) {
      console.error(`[analyze] gemini ${err.kind}: ${err.message}`);
      switch (err.kind) {
        case "timeout":
          return fail(504, "timeout", "The AI took too long. Try again or add it by hand.");
        case "busy":
          return fail(503, "busy", "The AI is busy right now. Try again in a minute or add it by hand.");
        case "blocked":
          return fail(422, "no_food", "We couldn't analyze that. Try another photo or add it by hand.");
        default:
          return fail(502, "ai_error", "Something went wrong with the AI. Try again or add it by hand.");
      }
    }
    console.error("[analyze] unexpected error", err);
    return fail(500, "ai_error", "Something went wrong. Try again or add it by hand.");
  }
}
