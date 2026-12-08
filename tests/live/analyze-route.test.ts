import { createServerClient } from "@supabase/ssr";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AnalyzeResponse } from "@/lib/ai/api";
import { admin, deleteGuest, type Guest } from "../db/helpers";

// End-to-end check of POST /api/analyze through a running Next.js server:
// proxy, session cookie, input checks, the cap, Gemini and the JSON contract.
// Start the app (npm run dev) and set TEST_BASE_URL, e.g. http://localhost:3000.
// Makes exactly one real Gemini call.

const base = process.env.TEST_BASE_URL;
const nyToday = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());

// (describe.runIf crashes in vitest 5.1 at collection time, so pick the suite by hand.)
const suite = base ? describe : describe.skip;

suite("POST /api/analyze (live server)", () => {
  let guest: Guest;
  let cookie = "";
  let globalBefore: number | null = null;

  const globalRow = () =>
    admin
      .from("ai_usage")
      .select("id, count")
      .is("user_id", null)
      .eq("kind", "analyze")
      .eq("usage_date", nyToday)
      .maybeSingle();

  const post = async (body: FormData | null, withCookie = true) => {
    const res = await fetch(`${base}/api/analyze`, {
      method: "POST",
      headers: withCookie ? { cookie } : {},
      body: body ?? new FormData(),
    });
    return { status: res.status, json: (await res.json()) as AnalyzeResponse };
  };

  const text = (t: string) => {
    const f = new FormData();
    f.append("text", t);
    return f;
  };

  beforeAll(async () => {
    globalBefore = (await globalRow()).data?.count ?? null;

    // Sign in a guest with the same cookie storage the app uses.
    const jar = new Map<string, string>();
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        cookies: {
          getAll: () => [...jar].map(([name, value]) => ({ name, value })),
          setAll: (cookies) => cookies.forEach(({ name, value }) => jar.set(name, value)),
        },
      },
    );
    const { data, error } = await supabase.auth.signInAnonymously();
    if (error || !data.user) throw error ?? new Error("no user");
    guest = { client: supabase, userId: data.user.id };
    cookie = [...jar].map(([n, v]) => `${n}=${v}`).join("; ");
  });

  afterAll(async () => {
    await deleteGuest(guest);
    const { data: row } = await globalRow();
    if (!row) return;
    if (globalBefore === null) await admin.from("ai_usage").delete().eq("id", row.id);
    else await admin.from("ai_usage").update({ count: globalBefore }).eq("id", row.id);
  });

  it("rejects requests without a session", async () => {
    const { status, json } = await post(text("an apple"), false);
    expect(status).toBe(401);
    expect(json).toMatchObject({ ok: false, error: { code: "unauthorized" } });
  });

  it("rejects bad input before counting it against the cap", async () => {
    const empty = await post(null);
    expect(empty.status).toBe(400);
    expect(empty.json).toMatchObject({ ok: false, error: { code: "invalid_input" } });

    const fake = new FormData();
    fake.append("photo", new Blob(["<html>not an image</html>"], { type: "image/jpeg" }), "x.jpg");
    const notImage = await post(fake);
    expect(notImage.status).toBe(400);

    const { data } = await admin.from("ai_usage").select("id").eq("user_id", guest.userId);
    expect(data).toEqual([]);
  });

  it("itemizes a meal for a guest and reports what's left", async () => {
    const { status, json } = await post(text("a bowl of oatmeal with blueberries and a coffee with milk"));
    console.log(JSON.stringify(json, null, 2));
    expect(status).toBe(200);
    expect(json.ok).toBe(true);
    if (!json.ok) return;
    expect(json.items.length).toBeGreaterThanOrEqual(2);
    expect(json.remaining).toBe(4); // guests get 5 a day
    expect(json.ai_raw).toHaveProperty("items");
  });

  it("refuses once the guest's daily cap is used up, without calling Gemini", async () => {
    await admin
      .from("ai_usage")
      .update({ count: 5 })
      .eq("user_id", guest.userId)
      .eq("kind", "analyze");

    const started = Date.now();
    const { status, json } = await post(text("a sandwich"));
    expect(status).toBe(429);
    expect(json).toMatchObject({ ok: false, error: { code: "user_cap" } });
    if (!json.ok) expect(json.error.message).toContain("Create a free account");
    expect(Date.now() - started).toBeLessThan(3000); // no model call
  });
});
