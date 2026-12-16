import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import type { AnalyzeResponse } from "@/lib/ai/api";
import type { ChatResponse } from "@/lib/coach/api";

// The plan's happy path: guest demo → text log → review → save → in the diary
// → start a workout, add a set, finish → Remaining updates → XP goes up → ask
// the coach and get a reply. /api/analyze and /api/chat are stubbed, so no
// Gemini calls; everything else (auth, RLS, server actions, XP) is real.

process.loadEnvFile?.(".env.local");

const MEAL: AnalyzeResponse = {
  ok: true,
  items: [
    { name: "Greek yogurt", quantity_text: "200 g", kcal: 260, protein_g: 20, carbs_g: 8, fat_g: 16, ai_confidence: 0.8 },
    { name: "Blueberries", quantity_text: "1 cup", kcal: 85, protein_g: 1, carbs_g: 21, fat_g: 0, ai_confidence: 0.9 },
  ],
  dropped: 0,
  remaining: 19,
  ai_raw: { stub: true },
  model: "e2e-stub",
};
const MEAL_KCAL = 345;
const WORKOUT_KCAL = 300;
const EATBACK = 0.5; // the default exercise_eatback_pct
const REPLY = "Nice work on the squats today. Keep protein around 120 g and sleep well.";

const guestIds: string[] = [];

test.afterAll(async () => {
  if (guestIds.length === 0) return;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) return; // the nightly cron deletes week-old guests anyway
  const admin = createClient(url, secret, { auth: { persistSession: false } });
  for (const id of guestIds) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) throw error;
  }
});

/** Starts the guest demo and records the guest for cleanup. */
async function startDemo(page: Page, context: BrowserContext) {
  await page.goto("/");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await page.waitForURL("**/diary", { timeout: 90_000 });
  const id = await userIdFrom(context);
  expect(id).toBeTruthy();
  guestIds.push(id!);
}

test("guest logs a meal and a workout, earns XP and asks the coach", async ({ page, context }) => {
  // --- stubs
  let analyzeBody = "";
  await page.route("**/api/analyze", async (route) => {
    analyzeBody = route.request().postData() ?? "";
    await route.fulfill({ json: MEAL });
  });
  let chatBody = "";
  await page.route("**/api/chat", async (route) => {
    chatBody = route.request().postData() ?? "";
    const body: ChatResponse = { ok: true, reply: REPLY, xp: { gained: 10, reason: "ok" }, remaining: 19 };
    await route.fulfill({ json: body });
  });

  // --- guest demo
  await startDemo(page, context);

  const start = await calories(page);
  const xp0 = await xp(page);

  // --- text log → review → save
  await page.goto("/log");
  await visible(page.getByRole("tab", { name: "Describe" })).click();
  await visible(page.getByLabel("What did you eat?")).fill("A bowl of Greek yogurt with blueberries");
  await visible(page.getByRole("button", { name: "Estimate" })).click();
  await expect(visible(page.getByText("Review your meal"))).toBeVisible();
  expect(analyzeBody).toContain("Greek yogurt with blueberries");
  await visible(page.getByRole("button", { name: "Save meal" })).click();
  await visible(page.getByRole("link", { name: "View diary" })).click();

  // --- appears in the diary, Remaining drops by the meal
  await page.waitForURL("**/diary");
  await expect(visible(page.getByText(/Greek yogurt/))).toBeVisible();
  await expect.poll(async () => (await calories(page)).eaten).toBe(start.eaten + MEAL_KCAL);
  const afterMeal = await calories(page);
  expect(afterMeal.remaining).toBe(start.remaining - MEAL_KCAL);
  await expect.poll(() => xp(page)).toBeGreaterThan(xp0);
  const xp1 = await xp(page);

  // --- start a workout, add a set, finish
  await page.goto("/workout");
  await visible(page.getByRole("button", { name: "Start workout" })).click();
  await page.waitForURL(/\/workout\/[0-9a-f-]{36}/);
  await visible(page.getByRole("button", { name: "Add exercise" })).click();
  await page.getByRole("dialog").getByPlaceholder("Search exercises").fill("Back squat");
  await page.getByRole("dialog").getByRole("button", { name: /Back squat/ }).first().click();
  const squat = visible(page.getByRole("region", { name: "Back squat" }));
  await expect(squat).toBeVisible();
  // The exercise's guide: form cues and a demo link.
  await squat.getByRole("button", { name: "How to do Back squat" }).click();
  const guide = page.getByRole("dialog", { name: "Back squat" });
  await expect(guide.getByRole("heading", { name: "How to do it" })).toBeVisible();
  await expect(guide.getByRole("img", { name: /^Muscle map\. Main: quadriceps, glutes\./ })).toBeVisible();
  await expect(guide.getByRole("link", { name: "Watch a demo" })).toHaveAttribute("href", /youtube\.com\/results\?search_query=.*Back%20squat/);
  await page.keyboard.press("Escape");
  await expect(guide).toBeHidden();
  // Sets pre-fill from yesterday's demo session; add one more and tick it.
  await squat.getByRole("button", { name: "Add set" }).click();
  const doneBoxes = squat.getByRole("checkbox", { name: /Back squat set \d+ done/ });
  const last = doneBoxes.last();
  const lastName = (await last.getAttribute("aria-label"))!.replace(/ done$/, "");
  await squat.getByLabel(`${lastName} reps`).fill("8");
  await squat.getByLabel(new RegExp(`^${lastName} weight in`)).fill("60");
  await last.click();
  await expect(last).toHaveAttribute("aria-checked", "true");
  await expect(visible(page.getByRole("status").filter({ hasText: "Saved" })).first()).toBeVisible();

  await visible(page.getByRole("button", { name: "Finish", exact: true })).click();
  const sheet = page.getByRole("dialog", { name: "Finish workout?" });
  await sheet.getByLabel("Calories burned (optional)").fill(String(WORKOUT_KCAL));
  await sheet.getByRole("button", { name: "Finish workout" }).click();
  await page.waitForURL(/\/workout$/);

  // --- Remaining goes up by the counted exercise, XP goes up again
  await page.goto("/diary");
  await expect.poll(async () => (await calories(page)).target).toBe(afterMeal.target + WORKOUT_KCAL * EATBACK);
  const afterWorkout = await calories(page);
  expect(afterWorkout.remaining).toBe(afterMeal.remaining + WORKOUT_KCAL * EATBACK);
  await expect.poll(() => xp(page)).toBeGreaterThan(xp1);

  // --- ask the coach
  await page.goto("/coach");
  await visible(page.getByPlaceholder("Ask about training, recovery or nutrition")).fill("How did I do today?");
  await visible(page.getByRole("button", { name: "Send message" })).click();
  await expect(visible(page.getByText(REPLY))).toBeVisible();
  expect(JSON.parse(chatBody)).toEqual({ message: "How did I do today?" });
});

test("a busy AI offers Try again, which re-sends the same meal", async ({ page, context }) => {
  const bodies: string[] = [];
  await page.route("**/api/analyze", async (route) => {
    bodies.push(route.request().postData() ?? "");
    const busy: AnalyzeResponse = {
      ok: false,
      error: { code: "busy", message: "The AI is busy right now. Try again or add it by hand." },
    };
    await route.fulfill({ json: bodies.length === 1 ? busy : MEAL });
  });

  await startDemo(page, context);
  await page.goto("/log");
  await visible(page.getByRole("tab", { name: "Describe" })).click();
  await visible(page.getByLabel("What did you eat?")).fill("3 pancakes with butter");
  await visible(page.getByRole("button", { name: "Estimate" })).click();

  const alert = visible(page.getByRole("alert").filter({ hasText: "The AI couldn't help this time" }));
  await expect(alert).toBeVisible();
  await alert.getByRole("button", { name: "Try again" }).click();
  await expect(visible(page.getByText("Review your meal"))).toBeVisible();
  expect(bodies).toHaveLength(2);
  expect(bodies[1]).toContain("3 pancakes with butter");
});

/** With cacheComponents, Next keeps hidden copies of visited pages: act on the visible one. */
function visible(locator: Locator) {
  return locator.filter({ visible: true }).first();
}

/** Today's calorie meter: eaten and target (target includes counted exercise). */
async function calories(page: Page) {
  const meter = visible(page.getByRole("meter", { name: "Calories" }));
  await expect(meter).toBeVisible();
  const text = (await meter.getAttribute("aria-valuetext")) ?? "";
  const m = /^(\d+) of (\d+) kcal$/.exec(text);
  if (!m) throw new Error(`unexpected calorie meter text: ${text}`);
  const eaten = Number(m[1]);
  const target = Number(m[2]);
  return { eaten, target, remaining: target - eaten };
}

/** Total XP, read the way the progress bar reads it. */
async function xp(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const res = await fetch("/api/progress", { cache: "no-store" });
    const body = (await res.json()) as { progress: { xp: number } };
    return body.progress.xp;
  });
}

/** The signed-in user's id, from Supabase's (possibly chunked, base64) auth cookie. */
async function userIdFrom(context: BrowserContext): Promise<string | null> {
  const cookies = (await context.cookies()).filter((c) => /^sb-.+-auth-token(\.\d+)?$/.test(c.name));
  if (cookies.length === 0) return null;
  cookies.sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
  let raw = cookies.map((c) => decodeURIComponent(c.value)).join("");
  if (raw.startsWith("base64-")) raw = Buffer.from(raw.slice(7), "base64url").toString("utf8");
  try {
    return (JSON.parse(raw) as { user?: { id?: string } }).user?.id ?? null;
  } catch {
    return null;
  }
}
