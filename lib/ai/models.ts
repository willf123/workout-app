// Which Gemini models to call. Pure, so it can be unit tested.
//
// Free-tier limits per project and model (AI Studio, 2026-12-08):
//   gemini-3.5-flash-lite: 15 RPM, 500 RPD   gemini-3.6-flash: 5 RPM, 20 RPD
// Flash-lite is the default because 20 a day can't serve a public demo.
// Google also sheds free-tier traffic with 503s at busy times, so a busy
// primary falls back to the other model, which has its own quota.

export const DEFAULT_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_FALLBACK_MODEL = "gemini-3.6-flash";

/**
 * Models to try in order: GEMINI_MODEL, then GEMINI_FALLBACK_MODEL
 * (set it to "none" to turn the fallback off).
 */
export function analyzeModels(env: Record<string, string | undefined> = process.env): string[] {
  return withFallback(env.GEMINI_MODEL?.trim() || DEFAULT_MODEL, env);
}

/** Models for the coach: GEMINI_CHAT_MODEL (else GEMINI_MODEL), then the same fallback. */
export function chatModels(env: Record<string, string | undefined> = process.env): string[] {
  return withFallback(env.GEMINI_CHAT_MODEL?.trim() || env.GEMINI_MODEL?.trim() || DEFAULT_MODEL, env);
}

function withFallback(primary: string, env: Record<string, string | undefined>): string[] {
  const raw = env.GEMINI_FALLBACK_MODEL?.trim();
  const fallback = raw === "none" ? "" : raw || DEFAULT_FALLBACK_MODEL;
  return fallback && fallback !== primary ? [primary, fallback] : [primary];
}
