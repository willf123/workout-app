// Daily AI caps (docs/SPEC.md, "Cap numbers" and "Chat caps").
//
// The pure parts (which caps apply, what a refusal means for the user) are
// here and unit-tested. Counting happens in Postgres: consumeAiQuota() calls
// increment_ai_usage(), which dates the counter in America/New_York and bumps
// the per-user and global counters atomically.

export type AiKind = "analyze" | "chat";

/** Per-user daily caps. */
export const USER_CAPS: Record<AiKind, { guest: number; member: number }> = {
  analyze: { guest: 5, member: 30 },
  chat: { guest: 10, member: 50 },
};

/**
 * Global daily caps across all users: the kill-switch that protects the
 * shared Gemini free-tier quota (per Google Cloud project). Set them to about
 * 80% of the project's requests-per-day, with chat lower than analyze so heavy
 * chat can't starve food logging. 0 switches the feature off.
 * Analyze and chat share gemini-3.5-flash-lite (500 RPD free): 300 + 100 = 80%.
 */
export const DEFAULT_GLOBAL_CAPS: Record<AiKind, number> = {
  analyze: 300,
  chat: 100,
};

const GLOBAL_CAP_ENV: Record<AiKind, string> = {
  analyze: "AI_GLOBAL_CAP_ANALYZE",
  chat: "AI_GLOBAL_CAP_CHAT",
};

/** Reads a global cap override from the environment, falling back to the default. */
export function globalCapFor(
  kind: AiKind,
  env: Record<string, string | undefined> = process.env,
): number {
  const raw = env[GLOBAL_CAP_ENV[kind]];
  if (raw === undefined || raw.trim() === "") return DEFAULT_GLOBAL_CAPS[kind];
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : DEFAULT_GLOBAL_CAPS[kind];
}

export function capsFor(
  kind: AiKind,
  isGuest: boolean,
  env?: Record<string, string | undefined>,
): { userCap: number; globalCap: number } {
  return {
    userCap: isGuest ? USER_CAPS[kind].guest : USER_CAPS[kind].member,
    globalCap: globalCapFor(kind, env),
  };
}

/** What increment_ai_usage() returns. */
export type CapCheck = {
  allowed: boolean;
  user_count: number | null;
  global_count: number | null;
  reason: string | null;
};

export type CapDecision =
  | { allowed: true; remaining: number }
  | { allowed: false; reason: "user_cap" | "global_cap"; message: string };

/** Turns the database's answer into what the route and the UI need. */
export function decideCap(
  check: CapCheck,
  kind: AiKind,
  isGuest: boolean,
  userCap: number,
): CapDecision {
  if (check.allowed) {
    return { allowed: true, remaining: Math.max(0, userCap - (check.user_count ?? userCap)) };
  }
  if (check.reason === "global_cap") {
    return {
      allowed: false,
      reason: "global_cap",
      message:
        kind === "analyze"
          ? "AI logging is resting for today. You can still add this meal by hand."
          : "The coach is resting for today. Check back tomorrow.",
    };
  }
  const what = kind === "analyze" ? "AI logs" : "coach messages";
  const upsell = isGuest ? " Create a free account for more." : "";
  return {
    allowed: false,
    reason: "user_cap",
    message: `You've used all ${userCap} ${what} for today.${upsell}${
      kind === "analyze" ? " You can still add this meal by hand." : ""
    }`,
  };
}
