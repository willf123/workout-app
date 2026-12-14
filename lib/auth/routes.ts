// Where proxy.ts sends a request. Pure, so it's unit-tested.

/** Pages that need a signed-in user with a finished profile. */
const APP_PREFIXES = ["/coach", "/diary", "/log", "/meal", "/settings", "/trends", "/weight", "/workout"];
/** Pages for signed-out users; a fully signed-in user goes to the diary instead. */
const SIGNED_OUT_ONLY = ["/login", "/signup"];

const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

export type Viewer =
  | { signedIn: false }
  | { signedIn: true; isAnonymous: boolean; onboarded: boolean };

/** True when the proxy needs the profile (onboarded_at) to decide. */
export function needsProfile(path: string): boolean {
  return APP_PREFIXES.some((p) => under(path, p)) || under(path, "/onboarding") || SIGNED_OUT_ONLY.some((p) => under(path, p));
}

/**
 * Returns a redirect target, or null to let the request through.
 * - App pages: signed out -> /login?next=…; not onboarded -> /onboarding.
 * - /onboarding: signed out -> /login; already onboarded -> /diary.
 * - /login and /signup: a real (non-guest) signed-in user goes to the diary.
 *   Guests may use them: /signup converts the guest, /login switches account.
 */
export function redirectFor(path: string, search: string, viewer: Viewer): string | null {
  if (APP_PREFIXES.some((p) => under(path, p))) {
    if (!viewer.signedIn) return `/login?next=${encodeURIComponent(path + search)}`;
    if (!viewer.onboarded) return "/onboarding";
    return null;
  }
  if (under(path, "/onboarding")) {
    if (!viewer.signedIn) return "/login";
    if (viewer.onboarded) return "/diary";
    return null;
  }
  if (SIGNED_OUT_ONLY.some((p) => under(path, p))) {
    if (viewer.signedIn && !viewer.isAnonymous) return viewer.onboarded ? "/diary" : "/onboarding";
    return null;
  }
  return null;
}
