import "server-only";
import { FALLBACK_TIMEZONE, localDateIn } from "@/lib/meals/time";
import { createClient } from "./server";

export type UserClient = Awaited<ReturnType<typeof createClient>>;
export type Session = { supabase: UserClient; userId: string };

/**
 * The signed-in user and a client acting as them, or null when signed out.
 * The id comes from the verified session, never from the request body.
 */
export async function getSession(): Promise<Session | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  return userId ? { supabase, userId } : null;
}

/** Who is visiting: null when signed out; isGuest for the demo's anonymous users. */
export async function getViewer(): Promise<{ userId: string; isGuest: boolean } | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims as { sub?: string; is_anonymous?: boolean } | undefined;
  return claims?.sub ? { userId: claims.sub, isGuest: claims.is_anonymous === true } : null;
}

/** The user's timezone and today's date in it. */
export async function userToday({ supabase, userId }: Session): Promise<{ timezone: string; today: string }> {
  const { data } = await supabase.from("profiles").select("timezone").eq("id", userId).maybeSingle();
  const timezone = data?.timezone ?? FALLBACK_TIMEZONE;
  return { timezone, today: localDateIn(timezone) };
}

export const SESSION_EXPIRED = "Your session has expired. Reload the page to continue.";
