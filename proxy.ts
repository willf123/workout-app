import { NextResponse, type NextRequest } from "next/server";
import { needsProfile, redirectFor, type Viewer } from "@/lib/auth/routes";
import { updateSession } from "@/lib/supabase/proxy";

// Next.js 16 proxy (formerly middleware.ts): refreshes the Supabase session,
// then applies the route rules in lib/auth/routes.ts (sign-in and onboarding
// redirects). The profile is read only on the routes whose rule needs it.
export async function proxy(request: NextRequest) {
  const session = await updateSession(request);
  const path = request.nextUrl.pathname;
  if (!session.supabase || !needsProfile(path)) return session.response;

  let viewer: Viewer = { signedIn: false };
  const userId = session.claims?.sub;
  if (userId) {
    const { data } = await session.supabase
      .from("profiles")
      .select("onboarded_at")
      .eq("id", userId)
      .maybeSingle();
    viewer = {
      signedIn: true,
      isAnonymous: (session.claims as { is_anonymous?: boolean }).is_anonymous === true,
      onboarded: Boolean(data?.onboarded_at),
    };
  }

  const target = redirectFor(path, request.nextUrl.search, viewer);
  if (!target) return session.response;

  // Carry over any refreshed session cookies and no-store headers.
  const redirect = NextResponse.redirect(new URL(target, request.url));
  const response = session.response;
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  for (const header of ["cache-control", "expires", "pragma"]) {
    const value = response.headers.get(header);
    if (value) redirect.headers.set(header, value);
  }
  return redirect;
}

export const config = {
  matcher: [
    // Everything except static assets, image optimization, the PWA manifest
    // and image files. API routes are included so their sessions refresh too.
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
