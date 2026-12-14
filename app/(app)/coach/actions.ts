"use server";

import { getSession, SESSION_EXPIRED } from "@/lib/supabase/session";

/** Deletes the user's coach conversation (RLS limits it to their own rows). */
export async function clearChat(): Promise<{ ok: true } | { ok: false; message: string }> {
  const session = await getSession();
  if (!session) return { ok: false, message: SESSION_EXPIRED };
  const { error } = await session.supabase.from("chat_messages").delete().eq("user_id", session.userId);
  if (error) {
    console.error("[coach] couldn't clear the chat", error.message);
    return { ok: false, message: "We couldn't clear the chat. Try again." };
  }
  return { ok: true };
}
