# WORKOUT-APP: v1 Implementation Plan

The spec this plan builds to is [SPEC.md](SPEC.md). Package versions were checked on npm on 2026-12-04.

## Stack (pinned at scaffold time)
| Piece | Package | Version |
|---|---|---|
| Framework | next / react | 16.5.0 / 19.3.1 |
| Styling | tailwindcss | 4.3.5 |
| DB / auth / storage | @supabase/supabase-js / @supabase/ssr | 2.120.0 / 0.12.7 |
| AI | @google/genai | 3.7.0 |
| Validation | zod | 4.6.7 |
| Charts | recharts | 3.11.3 |
| Photo compression | browser-image-compression | 2.0.2 |
| Tests | vitest / @playwright/test | 5.1.2 / 1.65.2 |
| UI kit (from coach) | shadcn (CLI) / lucide-react / sonner | 4.24.1 / 1.87.0 / 2.0.8 |
| Chat markdown | react-markdown / remark-gfm | 10.1.0 / 4.0.1 |
| Runtime | Node 24.14, npm 11.9 | |

**Gemini model.** *Update 2026-12-08: the free tier gives `gemini-3.6-flash` only 20 requests a day, against 500 for `gemini-3.5-flash-lite`, and flash-lite's photo estimates held up in testing. Flash-lite is now the default for analyze and chat, with `gemini-3.6-flash` as a one-shot fallback when flash-lite is busy (`GEMINI_FALLBACK_MODEL`). The original plan follows.* Default to `gemini-3.6-flash`; Google recommends it for multimodal reasoning. It's set through the `GEMINI_MODEL` env var so we can switch to `gemini-3.5-flash-lite`, which is cheaper and faster, if the photo estimates hold up. Phase 3 starts by confirming free-tier limits and structured-output syntax for @google/genai 3.x against the live docs, because Google now pushes an "Interactions API".

**One AI provider.** Gemini runs both `/api/analyze` (photo/text → items) and `/api/chat` (coach). They share `lib/ai/gemini.ts` for the client, timeout and retry. `GEMINI_MODEL` sets the analyze model and `GEMINI_CHAT_MODEL` the chat model; both default to `gemini-3.6-flash`. The coach's OpenRouter code from fitness-coach is **not** ported. Only its system prompt and its error and retry behavior are kept.

**Source for coach code.** Copy from `github.com/willf123/fitness-coach` at `main`, commit `4dcb47d` (after the n8n removal). Don't use the stale local `fitness-coach-duplicate` folder.

**Trigger.dev: not adopted in v1.** Our one AI call is synchronous, and the user is waiting on the review card for about 2–5 seconds. That fits a Vercel function, and putting a job queue in that path would add latency and complexity. The only background work is one nightly job (guest cleanup and auto-closing workouts), and a Vercel Cron route handles that. If we add slow work later, such as weekly AI summaries or bulk re-analysis, Trigger.dev (@trigger.dev/sdk 4.9.2) slots in cleanly then.

## File layout
```
app/
  page.tsx                 landing + "Try demo" + privacy note
  (app)/diary/[date]/      diary for a day (today by default)
  (app)/log/               capture: photo | voice | text | manual | favorites
  (app)/trends/  (app)/weight/  (app)/settings/
  (app)/coach/             chat + progress panel (ported from fitness-coach)
  (app)/workout/           today's workouts, Start, live session, history
  (app)/workout/[id]/      live or finished session: exercises, sets, tonnage, timer
  (app)/workout/cardio/    cardio entry form
  api/chat/route.ts        cap check → load last 10 turns + today's summary → Gemini → save turns → award XP
  onboarding/              steps: units → gender/age/height/weight → activity/goal → review targets
  (auth)/signup/  (auth)/login/  (auth)/forgot-password/  (auth)/reset-password/
  auth/callback/route.ts   Google OAuth, identity-link and email-confirmation callback
  api/analyze/route.ts     cap check → Gemini → zod → JSON
  manifest.ts              PWA manifest
lib/
  nutrition/tdee.ts        Mifflin-St Jeor + macro split (pure)
  nutrition/totals.ts      daily sums, Goal − Food + Exercise×eatback% = Remaining (pure)
  exercise/met.ts          MET lookup + speed interpolation, kcal = MET × kg × h (pure)
  exercise/tonnage.ts      per-exercise and per-session tonnage (pure)
  exercise/cardio.ts       solve the missing value among duration, distance and speed (pure)
  exercise/catalog.ts      ~80 built-in exercises with METs (seeded into `exercises`)
  ai/gemini.ts             client + prompt + response schema
  ai/parse.ts              zod validation, clamping, "no food" detection (pure)
  limits/caps.ts           cap decision logic per kind (analyze|chat) (pure) + DB increment RPC wrapper
  coach/prompt.ts          system prompt (from fitness-coach) + diary-summary builder (pure)
  gamification.ts          ported pure engine, extended with event types meal|weigh_in|chat
  progress.ts              server-side awardXp(userId, event) → read/compute/write progress row
                           (events: meal | weigh_in | workout | chat)
  supabase/{server,client,proxy}.ts
proxy.ts                   Next.js 16 proxy (formerly middleware.ts): Supabase session refresh + onboarding redirect
  units.ts                 metric ↔ imperial (kg↔lb, cm↔ft+in, km↔mi), rounding rules (pure)
components/  ReviewCard, MealList, MacroRings, PhotoCapture, MicButton, ManualForm, BottomNav …
components/chat/  components/progress/  components/ui/   ported from fitness-coach (shadcn)
supabase/migrations/       schema, RLS (progress + ai_usage SELECT-only), storage policies, increment_ai_usage RPC (server-only)
supabase/seed/demo-week.ts sample profile + sample week generator for new guests (rows marked is_sample)
app/api/cron/nightly/route.ts  Vercel Cron: delete stale guests (Storage API for photos) + auto-close workouts
tests/unit/  tests/e2e/
.github/workflows/ci.yml
```

## Build phases (about 18 working days)
1. **Day 1. Scaffold and infra.** Run create-next-app (TS, Tailwind, App Router) and git init. Run `shadcn init` and add the coach's UI primitives (button, scroll-area, sheet, sonner, textarea, tooltip). Write `.gitignore` as a file, not a folder, and put secrets in `.env.local`. Create the Supabase project with anonymous sign-ins, Google OAuth, email/password (with confirmation required) and manual identity linking enabled. Set up Resend SMTP if William has a domain; otherwise use Supabase's mailer for now. Add the Supabase SSR session refresh in `proxy.ts` (Next.js 16 renamed `middleware.ts` to `proxy.ts`). Set up Vitest, ESLint and CI (lint, typecheck, unit tests). Create a Vercel project with env vars.
2. **Day 2. Schema and security.** Migrations for every table in the spec, including `progress`, `chat_messages`, the `kind` column on `ai_usage`, and the exercise tables (`exercises`, `workouts`, `workout_sets`, `cardio_entries`). Built-in exercises (user_id null) are readable by everyone and editable by no one. RLS of the form `user_id = auth.uid()` on all of them, **except** `progress` and `ai_usage`: clients may only SELECT these, and only the server writes them. Unique constraints on `ai_usage` and `exercises` use `NULLS NOT DISTINCT`. Add an `is_sample` column to `meals`, `workouts` and `weight_entries`. A private `meal-photos` bucket with access policies scoped to each user's folder. An atomic `increment_ai_usage(user, kind, cap, global_cap)` RPC, `security definer` with EXECUTE revoked from `anon` and `authenticated` and called only with the service role. It computes `usage_date` itself in America/New_York, so caps hold under concurrent requests and can't be reset by changing timezone. Add a migration test that an authenticated client can't UPDATE `progress`, can't INSERT into `ai_usage` and can't call the RPC. Generate TypeScript types.
3. **Days 3–4. AI logging core (main differentiator).**
   - `/api/analyze` takes a photo or text. It checks the cap, calls Gemini with a JSON response schema and a 15-second timeout, validates with zod, and clamps values: kcal 0–3000 per item, at most 15 items.
   - Prompts treat any text inside an image as data, never as instructions.
   - The review card lets the user edit and delete items. Save uploads the photo and writes the meal and its items.
   - The manual form is the fallback for every error. Unit tests cover parse.ts and caps.ts.
4. **Day 5. Diary, favorites, past days.** Diary page with a date picker, thumbnails through signed URLs, and progress against targets. Tapping a meal opens the edit view. Favorites can be saved from any meal and re-logged without an AI call.
5. **Days 6–7. Accounts, guest demo and auth.**
   - "Try demo" signs in anonymously and seeds a **complete sample profile** (so the onboarding redirect doesn't fire and recruiters land on the diary) plus a sample week, filling only today and the days before it in the user's timezone. Every seeded row is marked `is_sample = true`.
   - **Converting a guest:** after the account is linked, send the user through onboarding to replace the sample profile. Then delete the `is_sample` rows and keep everything the guest logged themselves.
   - **Sign-up page:** a "Continue with Google" button and an email + password form, with the password entered twice and at least 8 characters.
   - **Login page, plus forgot and reset password pages.** Error messages are friendly: wrong password, email not confirmed, already registered.
   - **From a guest session:** Google uses `linkIdentity` and email uses `updateUser({ email, password })`, so the user id and data stay the same. If the Google account or email already belongs to a user, offer to sign in to it and drop the guest data.
   - `proxy.ts` sends signed-in users without a finished profile to `/onboarding`. That includes converted guests; guests still on the sample profile go straight to the diary.
   - **Nightly Vercel Cron** (`/api/cron/nightly`, checks `CRON_SECRET`): delete guests older than 7 days, removing their photos through the Storage API first and then the auth user with the admin API. The same route also auto-closes workouts still active after 12 hours.
6. **Day 8. Onboarding and voice.**
   - **Multi-step onboarding:**
     1. Units: Metric or Imperial, preselected from the browser locale.
     2. Gender (Male / Female / Non-binary / Prefer not to say). For the last two, the user also picks the formula: male, female or average. One line explains this is only used for the calorie formula.
     3. Age.
     4. Height, as cm or as ft + in.
     5. Weight, as kg or lb. This writes the first `weight_entries` row.
     6. Activity level and goal.
     7. Review the targets (kcal plus protein, carbs and fat in grams), with each field editable. Editing sets `targets_overridden`.
   - **Settings:** edit the same profile fields and switch units. Changing units converts what's displayed; stored values don't change.
   - **Unit tests:**
     - tdee.ts: male, female and average formulas, every activity and goal.
     - units.ts: round-trips like 5′11″ ↔ 180.3 cm and 180 lb ↔ 81.6 kg.
     - Recalculation when targets are overridden and when they aren't.
   - **Voice and PWA:** a mic button that uses the Web Speech API, feature-detected and hidden when unsupported. An offline banner and the PWA manifest.
7. **Days 9–12. Exercise tracker.**
   - **Exercise catalog.** Seed about 80 exercises with MET values from the 2024 Compendium of Physical Activities. Cardio entries get a speed → MET table, e.g. running at 4–10 mph and walking at 2–4.5 mph. Exercises are searchable and grouped by muscle or type. Users can create custom exercises.
   - **Live strength session.**
     - Start creates an `active` workout with a timer. Add an exercise and its sets pre-fill from the last session.
     - Each set row has large numeric inputs for reps and weight and a "done" checkbox. Tonnage shows per exercise and as a live session total.
     - The screen stays on via Wake Lock where the browser supports it. Sets autosave as they change, so closing the app loses nothing.
     - Finish stores the duration and kcal burned (MET 5.0 × kg × hours), and the user can override the kcal.
     - Leaving mid-workout gives "Resume / Finish" on return. Workouts still active after 12 hours are closed automatically, by a check when the Workout tab loads and by the nightly cron.
   - **Logging after the fact.** The same editor with a date picker and a manual duration field.
   - **Cardio form.** Pick a type, enter duration, and enter either distance or speed; the other is calculated. Types without distance (elliptical, HIIT, yoga…) take duration only. Burned kcal uses the MET for that speed and can be overridden.
   - **Diary.** Add an Exercise section and the line Goal − Food + Exercise = Remaining. The eat-back percentage is a setting (0/50/100, default 50).
   - **Unit tests.** MET interpolation and its edge cases (speeds below or above the table), tonnage when set weights differ, the cardio solver, Remaining for each eat-back setting, and lb/kg conversion of weights.
8. **Days 13–15. Coach and gamification.**
   - Port `gamification.ts` and its tests. Add event types (meal +10, weigh-in +5, finished workout +20, chat keeps its existing rules), All four events (meal, weigh-in, workout, chat) count toward the streak and the daily goal of 3 events. `awardXp` runs on the server after each successful save or chat reply; the `progress` row is updated in a transaction.
   - Port the chat and progress components. `use-progress` reads progress from the server instead of localStorage. Show a toast when XP is gained, and an animation on level-up or a new badge.
   - `/api/chat`: check the chat cap, load the last 10 turns from `chat_messages`, build the diary summary (today's kcal and macros against targets, the 7-day average, today's workouts with kcal burned, and this week's total tonnage), call Gemini with the coach prompt, then save both turns and award XP. Keep fitness-coach's single retry on transient errors and its user-facing error messages.
   - Bottom navigation: Diary / Log food / Workout / Coach / Trends (as in the spec). Settings and Weight are reached from the header.
   - Compare the coach's tone side by side, using about 5 sample prompts against the old gpt-4o-mini replies, and adjust the prompt if needed.
   - Unit tests: event XP rules, streaks that mix all four event types, the diary-summary builder, chat caps.
9. **Days 16–17. Trends and weight** (can slip). A 7/30-day kcal chart against target and the average macro split. A weight log with its chart. Weekly tonnage and weekly cardio-minutes charts.
10. **Day 18. Polish and ship.** One Playwright happy path: guest → text log → review → save → appears in diary → start a workout, add a set and finish → Remaining updates → XP goes up → ask the coach and get a reply. Both AI routes are stubbed in E2E. Test on a real iPhone (camera capture, PWA install). README with GIF, stack and architecture diagram, credited to William Fiore. Secret scan, push to a public repo and deploy.

## Verification
- `npm run lint && npm run typecheck && npm test` passes locally and in CI.
- Playwright happy path passes against `next dev` (port 3000, or 3001 if 3000 is taken).
- Account check on the deployed site: create an email account → confirmation email arrives → onboarding with Imperial → switch to Metric in Settings, and height and weight show converted values with the targets unchanged. Then reset the password, and sign up with Google in a fresh browser.
- Manual pass on the deployed URL: demo → photo log on a phone → create an account from the guest session, once with email and once with Google → guest meals still present each time. Then a second guest account can't read the first one's rows or photos (RLS check), and the 6th guest AI log shows the cap message and the manual form. Run a live workout on a phone: the screen stays on, killing the app mid-workout loses no sets, and the tonnage shown matches a manual sum. A 30-minute run at 6 mph for a 180 lb user shows about 375 kcal (2024 Compendium: MET ≈ 9.2 at 6 mph × 81.6 kg × 0.5 h). Also confirm three more things: the coach's reply mentions the actual numbers from today's diary; the 11th guest chat message shows the chat cap message while photo logging still works; and XP or streak values edited in devtools don't persist, because the server is the source of truth. With the browser's session token, a direct Supabase API call that UPDATEs `progress`, INSERTs into `ai_usage` or calls `increment_ai_usage` is refused. Changing the profile timezone doesn't reset AI caps. Clicking "Try demo" lands on the diary, not onboarding. Converting a guest removes the sample rows and keeps the guest's own logs.
- No keys in the git history before pushing.
