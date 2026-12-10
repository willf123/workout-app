// Auth form rules and messages. Pure, so it's unit-tested.

export const PASSWORD_MIN = 8;
/** Supabase's bcrypt limit; longer passwords would be silently truncated. */
export const PASSWORD_MAX = 72;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function checkEmail(email: string): string | null {
  const e = email.trim();
  if (!e) return "Enter your email.";
  if (!EMAIL.test(e) || e.length > 254) return "That doesn't look like an email address.";
  return null;
}

/** Validates a new password and its confirmation. */
export function checkNewPassword(password: string, confirm: string): string | null {
  if (password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  if (new TextEncoder().encode(password).length > PASSWORD_MAX) return `Use at most ${PASSWORD_MAX} characters.`;
  if (password !== confirm) return "The passwords don't match.";
  return null;
}

type AuthErrorLike = { code?: string; message?: string; status?: number } | null | undefined;

/**
 * A friendly message for a Supabase auth error. Uses the error code when
 * there is one (supabase-js 2.x sets `code`), falling back to the message.
 */
export function authErrorMessage(error: AuthErrorLike): string {
  const code = error?.code ?? "";
  const msg = (error?.message ?? "").toLowerCase();

  if (code === "invalid_credentials" || msg.includes("invalid login credentials")) {
    return "Wrong email or password.";
  }
  if (code === "email_not_confirmed" || msg.includes("email not confirmed")) {
    return "Confirm your email first: open the link we sent you, then log in.";
  }
  if (code === "user_already_exists" || code === "email_exists" || msg.includes("already registered")) {
    return "An account with this email already exists. Log in instead.";
  }
  if (code === "identity_already_exists" || msg.includes("identity is already linked")) {
    return "That Google account already has an account here. Log in with Google instead.";
  }
  if (code === "weak_password" || msg.includes("password should")) {
    return "Pick a stronger password: at least 8 characters, and not a common one.";
  }
  if (code === "same_password") return "Choose a password you haven't used here before.";
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || error?.status === 429) {
    return "Too many attempts. Wait a few minutes and try again.";
  }
  if (code === "otp_expired" || msg.includes("expired")) {
    return "That link has expired or was already used. Request a new one.";
  }
  if (
    code === "link_failed" ||
    code === "bad_code_verifier" ||
    code === "flow_state_not_found" ||
    code === "flow_state_expired"
  ) {
    return "That link didn't work. It may have expired, or been opened in a different browser from the one you started in. Try again.";
  }
  if (code === "access_denied") return "Sign-in was cancelled.";
  if (code === "email_address_invalid") return "That email address can't be used. Try another.";
  if (code === "signup_disabled" || code === "email_provider_disabled") {
    return "Sign-up with email is turned off right now. Continue with Google instead.";
  }
  return "Something went wrong. Try again.";
}

/**
 * The path to continue to after auth. Only same-site paths are allowed, so a
 * crafted link can't bounce the user to another site.
 */
export function safeNext(next: string | null | undefined, fallback = "/diary"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
