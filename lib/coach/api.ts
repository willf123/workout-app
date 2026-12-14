// The /api/chat contract, shared by the route and the coach screen.

export type ChatErrorCode =
  | "unauthorized"
  | "invalid_input"
  | "user_cap"
  | "global_cap"
  | "timeout"
  | "busy"
  | "blocked"
  | "ai_error";

export type ChatXp = { gained: number; reason: "ok" | "too-short" | "cooldown" | "daily-limit" };

export type ChatResponse =
  | { ok: true; reply: string; xp: ChatXp | null; remaining: number | null }
  | { ok: false; error: { code: ChatErrorCode; message: string } };
