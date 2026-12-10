import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "./database.types";
import { hasSupabaseEnv, supabaseEnv } from "./env";

type PendingCookie = { name: string; value: string; options: CookieOptions };

/**
 * Refreshes the Supabase session on every matched request and writes any
 * renewed auth cookies to both the request and the response.
 *
 * Returns the response, the verified JWT claims (null when signed out) and
 * the client, so the caller can look up the profile for its redirects.
 */
export async function updateSession(request: NextRequest) {
  // Without config there is no session to refresh. Let public pages render
  // instead of failing every request; pages that need Supabase will throw
  // a readable error from supabaseEnv().
  if (!hasSupabaseEnv()) {
    return { response: NextResponse.next({ request }), claims: null, supabase: null };
  }

  const { url, publishableKey } = supabaseEnv();
  let response = NextResponse.next({ request });

  // setAll can run more than once per request, and @supabase/ssr passes the
  // no-store cache headers only on the first call. Keep everything written so
  // far and re-apply it whenever the response is rebuilt, so no response that
  // carries a session cookie goes out cacheable.
  const cookies = new Map<string, PendingCookie>();
  const cacheHeaders: Record<string, string> = {};

  const supabase = createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach((cookie) => {
          request.cookies.set(cookie.name, cookie.value);
          cookies.set(cookie.name, cookie);
        });
        Object.assign(cacheHeaders, headers);

        response = NextResponse.next({ request });
        cookies.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(cacheHeaders).forEach(([key, value]) =>
          response.headers.set(key, value),
        );
      },
    },
  });

  // Do not run code between createServerClient and getClaims(): getClaims
  // verifies the JWT and triggers the refresh that keeps users signed in.
  const { data } = await supabase.auth.getClaims();

  // `response` is reassigned inside setAll, so hand back a getter, not a copy.
  return {
    get response() {
      return response;
    },
    claims: data?.claims ?? null,
    supabase,
  };
}
