import { z } from "zod";

// Public Supabase config. These values are safe to ship to the browser:
// row-level security, not secrecy, protects the data.
//
// Next.js only inlines NEXT_PUBLIC_* vars into client bundles when they are
// referenced literally, so read them by name here rather than dynamically.
const schema = z.object({
  url: z.url({ message: "NEXT_PUBLIC_SUPABASE_URL must be a URL" }),
  publishableKey: z
    .string({ message: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is not set" })
    .min(1, "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is not set"),
});

function read() {
  return schema.safeParse({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
}

/** True when the public Supabase config is present and valid. */
export function hasSupabaseEnv(): boolean {
  return read().success;
}

/** The public Supabase config. Throws a readable error if it is missing. */
export function supabaseEnv(): { url: string; publishableKey: string } {
  const result = read();
  if (!result.success) {
    const problems = result.error.issues.map((i) => i.message).join("; ");
    throw new Error(
      `Supabase is not configured: ${problems}. Copy .env.example to .env.local (or set the vars in Vercel).`,
    );
  }
  return result.data;
}
