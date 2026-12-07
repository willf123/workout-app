import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secretKey = process.env.SUPABASE_SECRET_KEY;

if (!url || !publishableKey || !secretKey) {
  throw new Error(
    "DB tests need NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY in .env.local",
  );
}

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

/** Service-role client: bypasses RLS. Used only for setup, checks and cleanup. */
export const admin: SupabaseClient = createClient(url, secretKey, noSession);

/** A client with no session at all (Postgres role `anon`). */
export const anonymous: SupabaseClient = createClient(url, publishableKey, noSession);

export type Guest = { client: SupabaseClient; userId: string };

/** Signs in a fresh anonymous guest, exactly as "Try demo" will. */
export async function newGuest(): Promise<Guest> {
  const client = createClient(url!, publishableKey!, noSession);
  const { data, error } = await client.auth.signInAnonymously();
  if (error || !data.user) throw error ?? new Error("anonymous sign-in returned no user");
  return { client, userId: data.user.id };
}

/** Deletes a test user and everything they own (rows cascade; photos don't). */
export async function deleteGuest(guest: Guest | undefined) {
  if (!guest) return;
  const { data: files } = await admin.storage.from("meal-photos").list(guest.userId);
  if (files?.length) {
    await admin.storage
      .from("meal-photos")
      .remove(files.map((f) => `${guest.userId}/${f.name}`));
  }
  await admin.auth.admin.deleteUser(guest.userId);
}

/** Postgres "insufficient_privilege". */
export const PERMISSION_DENIED = "42501";
