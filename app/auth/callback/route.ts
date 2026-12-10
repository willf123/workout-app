import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { safeNext } from "@/lib/auth/forms";
import { createClient } from "@/lib/supabase/server";

// Lands every auth link: Google sign-in and identity linking (?code=, PKCE),
// and email links (?token_hash=&type=, or ?code= from the default templates):
// sign-up confirmation, a guest's email change, and password recovery.
// On success it continues to ?next= (same-site paths only).
//
// A guest who links Google or confirms an email stops being anonymous here;
// the on_auth_user_converted trigger then removes the sample rows and clears
// onboarded_at, so proxy.ts sends them to onboarding.

const OTP_TYPES: EmailOtpType[] = ["signup", "invite", "magiclink", "recovery", "email_change", "email"];

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const next = safeNext(params.get("next"));
  // Errors go back to the page the flow started from.
  const errorPage = params.get("from") === "signup" ? "/signup" : "/login";
  const fail = (code: string | null) => redirect(`${errorPage}?error=${encodeURIComponent(code || "link_failed")}`);

  // The provider or Supabase reports a failure (e.g. identity_already_exists).
  const providerError = params.get("error_code") ?? params.get("error");
  if (providerError) fail(providerError);

  const supabase = await createClient();
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      console.error("[auth/callback] code exchange failed", error.code, error.message);
      fail(error.code ?? null);
    }
  } else if (tokenHash && type && OTP_TYPES.includes(type)) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) {
      console.error("[auth/callback] verify failed", error.code, error.message);
      fail(error.code ?? null);
    }
  } else {
    fail("link_failed");
  }

  // redirect() keeps the session cookies set above on the response.
  redirect(next);
}
