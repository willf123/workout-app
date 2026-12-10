"use client";

import { Loader2, MailCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authErrorMessage, checkEmail, checkNewPassword, PASSWORD_MIN } from "@/lib/auth/forms";
import { createClient } from "@/lib/supabase/client";

// Sign-up, log-in, forgot- and reset-password forms. They run in the browser
// so Supabase's PKCE verifier lands in this browser's cookies; /auth/callback
// finishes every redirect flow on the server.

function callbackUrl(next: string, from: "signup" | "login") {
  return `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}&from=${from}`;
}

// ------------------------------------------------------------------ pieces

function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <Alert variant="destructive" role="alert">
      <TriangleAlert />
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

function Field({
  id,
  label,
  ...props
}: { id: string; label: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} className="h-10" {...props} />
    </div>
  );
}

function CheckInbox({ email, children }: { email: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-lg border p-6 text-center" role="status">
      <MailCheck className="size-8 text-emerald-600 dark:text-emerald-400" aria-hidden />
      <p className="font-medium">Check your inbox</p>
      <p className="text-sm text-muted-foreground">
        We sent a link to <span className="font-medium text-foreground">{email}</span>. Open it in this browser to
        continue.
      </p>
      {children}
    </div>
  );
}

function Divider() {
  return (
    <div className="flex items-center gap-3 text-xs text-muted-foreground" aria-hidden>
      <span className="h-px flex-1 bg-border" />
      or
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8Z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3a7.2 7.2 0 0 1-10.8-3.8h-4v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1Z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1A7.2 7.2 0 0 1 12 4.8Z" />
    </svg>
  );
}

/**
 * "Continue with Google". For a guest it links Google to the guest user
 * (same id, data kept); otherwise it signs in or signs up.
 */
function GoogleButton({ link, next, from }: { link: boolean; next: string; from: "signup" | "login" }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function go() {
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const options = { redirectTo: callbackUrl(next, from) };
    const { error } = link
      ? await supabase.auth.linkIdentity({ provider: "google", options })
      : await supabase.auth.signInWithOAuth({ provider: "google", options });
    // On success the browser is already leaving for Google.
    if (error) {
      setBusy(false);
      setError(authErrorMessage(error));
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button type="button" variant="outline" size="lg" className="h-11" onClick={go} disabled={busy}>
        {busy ? <Loader2 className="animate-spin" aria-hidden /> : <GoogleIcon />}
        Continue with Google
      </Button>
      <FormError message={error} />
    </div>
  );
}

// ------------------------------------------------------------------ sign up

/**
 * New account. For a guest, the account attaches to the guest user, so the
 * meals they logged stay; the sample week is removed when it converts.
 */
export function SignupForm({ isGuest, initialError }: { isGuest: boolean; initialError: string | null }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [needsPassword, setNeedsPassword] = useState(false);

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    const problem = checkEmail(email) ?? checkNewPassword(password, confirm);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const address = email.trim();

    let result;
    if (isGuest) {
      result = await supabase.auth.updateUser(
        { email: address, password },
        { emailRedirectTo: callbackUrl("/onboarding", "signup") },
      );
      // Supabase may refuse a password until the guest has a confirmed email.
      // Then link the email alone and ask for the password after confirming.
      if (result.error?.code === "validation_failed") {
        result = await supabase.auth.updateUser(
          { email: address },
          { emailRedirectTo: callbackUrl("/reset-password?first=1", "signup") },
        );
        if (!result.error) setNeedsPassword(true);
      }
    } else {
      result = await supabase.auth.signUp({
        email: address,
        password,
        options: { emailRedirectTo: callbackUrl("/onboarding", "signup") },
      });
    }
    setBusy(false);
    if (result.error) {
      setError(authErrorMessage(result.error));
      return;
    }
    setSentTo(address);
  }

  if (sentTo) {
    return (
      <CheckInbox email={sentTo}>
        <p className="text-sm text-muted-foreground">
          {needsPassword
            ? "After you confirm, you'll choose your password."
            : isGuest
              ? "Until you confirm, you're still in the demo and everything you log is kept."
              : "Then you'll set up your profile."}
        </p>
      </CheckInbox>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <GoogleButton link={isGuest} next="/onboarding" from="signup" />
      <Divider />
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field id="email" label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} />
        <Field
          id="password"
          label="Password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={busy}
          aria-describedby="password-hint"
        />
        <p id="password-hint" className="-mt-2 text-xs text-muted-foreground">
          At least {PASSWORD_MIN} characters.
        </p>
        <Field
          id="confirm"
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          disabled={busy}
        />
        <FormError message={error} />
        <Button type="submit" size="lg" className="h-11" disabled={busy}>
          {busy && <Loader2 className="animate-spin" data-icon="inline-start" aria-hidden />}
          Create account
        </Button>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-foreground underline underline-offset-2">
          Log in
        </Link>
      </p>
    </div>
  );
}

// ------------------------------------------------------------------ log in

export function LoginForm({
  isGuest,
  next,
  initialError,
}: {
  isGuest: boolean;
  next: string;
  initialError: string | null;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError);

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    const problem = checkEmail(email) ?? (password ? null : "Enter your password.");
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setBusy(false);
      setError(authErrorMessage(error));
      return;
    }
    // A fresh navigation so the server sees the new session cookies.
    router.replace(next);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-5">
      {isGuest && (
        <Alert role="note">
          <TriangleAlert />
          <AlertDescription>
            You&apos;re in the demo. Logging in to an existing account leaves this demo&apos;s data behind. To keep
            it, <Link href="/signup" className="underline underline-offset-2">create an account</Link> instead.
          </AlertDescription>
        </Alert>
      )}
      <GoogleButton link={false} next={next} from="login" />
      <Divider />
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field id="email" label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} />
        <Field
          id="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={busy}
        />
        <Link href="/forgot-password" className="-mt-2 self-end text-xs underline underline-offset-2">
          Forgot password?
        </Link>
        <FormError message={error} />
        <Button type="submit" size="lg" className="h-11" disabled={busy}>
          {busy && <Loader2 className="animate-spin" data-icon="inline-start" aria-hidden />}
          Log in
        </Button>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        New here?{" "}
        <Link href="/signup" className="font-medium text-foreground underline underline-offset-2">
          Create an account
        </Link>
      </p>
    </div>
  );
}

// ------------------------------------------------------------------ passwords

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    const problem = checkEmail(email);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: callbackUrl("/reset-password", "login"),
    });
    setBusy(false);
    // Only rate limits are shown: any other answer would reveal whether the
    // email has an account.
    if (error?.status === 429) {
      setError(authErrorMessage(error));
      return;
    }
    setSentTo(email.trim());
  }

  if (sentTo) {
    return (
      <CheckInbox email={sentTo}>
        <p className="text-sm text-muted-foreground">If there&apos;s an account for this email, the link lets you choose a new password.</p>
      </CheckInbox>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field id="email" label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} disabled={busy} />
      <FormError message={error} />
      <Button type="submit" size="lg" className="h-11" disabled={busy}>
        {busy && <Loader2 className="animate-spin" data-icon="inline-start" aria-hidden />}
        Send reset link
      </Button>
      <Link href="/login" className="self-center text-sm underline underline-offset-2">
        Back to log in
      </Link>
    </form>
  );
}

/** Sets a new password for the signed-in user (after a recovery link, or a guest's first password). */
export function ResetPasswordForm({ first }: { first: boolean }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    const problem = checkNewPassword(password, confirm);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    const { error } = await createClient().auth.updateUser({ password });
    if (error) {
      setBusy(false);
      setError(authErrorMessage(error));
      return;
    }
    // The proxy sends a converted guest on to onboarding.
    router.replace(first ? "/onboarding" : "/diary");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field
        id="password"
        label={first ? "Password" : "New password"}
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        disabled={busy}
        aria-describedby="password-hint"
      />
      <p id="password-hint" className="-mt-2 text-xs text-muted-foreground">
        At least {PASSWORD_MIN} characters.
      </p>
      <Field
        id="confirm"
        label="Confirm password"
        type="password"
        autoComplete="new-password"
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        disabled={busy}
      />
      <FormError message={error} />
      <Button type="submit" size="lg" className="h-11" disabled={busy}>
        {busy && <Loader2 className="animate-spin" data-icon="inline-start" aria-hidden />}
        {first ? "Set password" : "Save new password"}
      </Button>
    </form>
  );
}
