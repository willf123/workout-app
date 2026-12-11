# WORKOUT-APP

A mobile-first PWA that combines AI food logging (photo, voice, text), an exercise tracker, an AI fitness coach and gamification. It's a public portfolio project by William Fiore.

## Status
Phase 1 (scaffold and infra) was done 2026-12-04. Phase 2 (schema and security) was done 2026-12-07: migrations are applied to the live project and `npm run test:db` passes. Phase 3 (AI logging core) was done 2026-12-08: `/api/analyze`, caps, the Gemini client, and `/log` (photo or description → review card → save, with the manual form as the fallback for every error), plus `/privacy`. Phase 4 (diary, favorites, past days) was done 2026-12-09: `/diary` (today) and `/diary/[date]` (the past 365 days) with progress against profile targets and signed-URL thumbnails, `/meal/[id]` to edit, delete or save as a favorite, a Favorites tab in `/log` (also listed under the manual form), and logging to a past day via `/log?date=…&meal=…`. Phase 5 (accounts, guest demo and auth) was built 2026-12-10: landing page, "Try the demo", `/signup`, `/login`, `/forgot-password`, `/reset-password`, `/auth/callback`, the proxy's onboarding redirect and the nightly cron. Phase 6 (onboarding and voice) was built 2026-12-10: a 7-step `/onboarding` (units from Accept-Language, gender + formula, age, height, weight as the first weigh-in, activity and goal, editable targets), `/settings`, a dictation button on the Describe tab, and the PWA manifest, generated icons and an offline banner. Phase 7 (exercise tracker, Days 9–12) started 2026-12-11: Day 9 built the exercise catalog and `/workout` (a searchable library grouped by muscle, plus custom exercises). Day 10 built the live strength session: Start / Resume / Finish / Discard on `/workout`, the editor at `/workout/[id]` (timer, sets pre-filled from last time, autosave, Wake Lock, tonnage, Finish with an estimate and an override) and recent workouts. Day 11 added logging after the fact ("Past workout" → the same editor in logged mode), editing and deleting finished workouts from Recent workouts, and the cardio form ("Log cardio", and edit at `/workout/[id]`). Day 12 added the diary's Exercise section (the day's workouts and cardio, plus a live session shown as in progress), the line Goal − Food + Exercise = Remaining, and the eat-back setting in Settings (0 / 50 / 100%, default 50). Phase 8 (coach and gamification, Days 13–15) started 2026-12-11: Day 13 built XP on the server and the progress bar. Next is Day 14: `/api/chat` and the coach screen.

- "Try the demo" (`app/(auth)/actions.ts`) signs in anonymously and seeds `supabase/seed/demo-week.ts` through `lib/demo/seed.ts` with the guest's own session, so RLS applies. Sample rows have `is_sample=true`; today only gets meals whose time has passed. The week also has four finished workouts: strength 5 days ago and yesterday (Back squat in both, so a new session pre-fills it), a run 3 days ago, and today's walk after 8 am. Lift weights are set per unit (e.g. 50 kg or 110 lb), and built-in exercise ids are looked up by name at seed time.
- Converting a guest fires `handle_user_converted` (migration `20261210000100`): it clears `is_guest` and `onboarded_at` and deletes the `is_sample` rows, keeping the guest's own logs.
- Guest email sign-up uses `updateUser({email, password})`. Supabase refuses a password on an anonymous user without a confirmed email, so on `validation_failed` it sends `updateUser({email})` and the confirm link leads to `/reset-password?first=1`. Google from a guest uses `linkIdentity` (manual linking must be enabled in Supabase Auth).
- `/auth/callback` handles both `code` (PKCE, same browser only) and `token_hash` + `type`. When SMTP is set up, change the email templates to `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=…`, so links also work in another browser.
- Targets come from `lib/nutrition/tdee.ts`: Mifflin-St Jeor (the "average" formula uses −78) × activity (1.2–1.9), then −500 / 0 / +300 kcal for lose / maintain / gain, rounded to 10 with a 1,200 floor. Protein is 1.8 g/kg (1.6 when maintaining), capped at 35% of kcal; fat is 30%; carbs take the rest. The demo profile uses the same calculator. Age is stored as `birth_year`; onboarding requires 18+.
- `resolveTargets` decides recalculation: targets the user typed are kept and marked overridden; otherwise non-overridden targets follow the profile; overridden ones stay and Settings offers "Recalculate?". Settings sends null for untouched height, weight and targets, so switching units never rewrites stored values with rounded ones. A changed weight is upserted as today's weigh-in.
- Voice uses the browser's Web Speech API (hidden where unsupported); dictated text goes through `/api/analyze` like typed text and the meal saves with `source = 'voice'`. There's no service worker; the manifest and the offline banner are the PWA pieces.
- `/api/cron/nightly` (Vercel Cron, 08:00 UTC, `vercel.json`) needs `CRON_SECRET` (16+ chars) in Vercel and `.env.local`. It deletes guests older than 7 days (photos first) and closes workouts active for over 12 hours.
- Saving runs as a server action (`app/(app)/log/actions.ts`) under the user's session, so RLS and storage policies apply. It undoes the photo and meal if a later step fails.
- Meal edits and favorite re-logs go through `update_meal` and `log_favorite` (migration `20261209000100`). Both are `security invoker`, so RLS applies; they only make the multi-row writes atomic. A favorite stores a snapshot of the items, so editing the original meal doesn't change it.
- Gamification: `lib/gamification/engine.ts` is fitness-coach's engine (4dcb47d), extended to meal +10, weigh-in +5, finished workout +20 and chat +10. The first log of a day adds +15, and the streak bonuses apply to whichever event makes the day active; any of the four counts toward the streak and the daily goal of 3. The word minimum and the 20 s cooldown apply to chat only (`last_xp_at` holds the last chat award). Days and hours come from the profile timezone.
- `awardXp` (`lib/gamification/server.ts`) is the only writer of `progress`: service-role client, compare-and-swap on `total_events`, retried. It runs after a save succeeds and never fails the save. Only new events earn XP: a new meal or favorite re-log, a new day's weigh-in (`saveWeighIn` reports `created`), the call that actually finishes a workout, a past workout, a new cardio log. Edits earn nothing.
- The progress bar (`components/progress/progress-bar.tsx`, in the header) starts from the server render and refetches `/api/progress` after navigation, on visibility, and on `refreshProgress()` (`lib/gamification/notify.ts`), which saves that don't navigate must call. It works out toasts and the level-up pulse by comparing with the previous values. Badges: fitness-coach's 8 (First Rep now means the first workout; the first coach message is Hello, Coach) plus First Bite and On the Scale.
- Daily XP limits (`DAILY_XP_LIMIT`): 6 meals, 1 weigh-in, 3 workouts per day, tracked in `progress.today_counts` (migration `20261211000300`). Past the limit an event saves but earns nothing and doesn't count toward the goal.
- The demo's progress comes from `demoProgress()` replaying the sample week through the engine; `startDemo` writes it with the service role (`lib/demo/progress.ts`). `handle_user_converted` resets progress along with deleting the sample rows.
- Initial rows in client editors need deterministic keys (not `crypto.randomUUID()` in a state initializer), or the server render and hydration disagree.

- Gemini runs on the free tier (billing disabled on Google Cloud project `workout-app-516717`). Limits are per project per model: `gemini-3.5-flash-lite` 15 RPM / 500 RPD, `gemini-3.6-flash` 5 RPM / 20 RPD (AI Studio, 2026-12-08). RPD resets at midnight Pacific. The privacy note must say Google may use prompts and photos to improve its products.
- So flash-lite is the default for analyze and chat, and a busy answer (429 or 5xx) falls back once to `GEMINI_FALLBACK_MODEL` (default `gemini-3.6-flash`, `none` turns it off) within the same 15 s budget. The first model gets at most 10 s of it, so a stalled model doesn't use up the fallback's time. Google rejects request deadlines under 10 s, so per-attempt cutoffs use an AbortSignal, not `httpOptions.timeout`. See `lib/ai/models.ts` and `lib/ai/gemini.ts`.
- Google often answers free-tier calls with 503 "high demand" or stalls, especially on flash-lite. That's expected; the manual form covers it.
- Global caps in `lib/limits/caps.ts`: analyze 300 + chat 100 = 80% of flash-lite's 500 RPD. Override with `AI_GLOBAL_CAP_ANALYZE` / `AI_GLOBAL_CAP_CHAT`.

- Schema additions beyond SPEC.md: `workout_sets.done_at` (for the auto-close cap), `profiles.onboarded_at` (proxy uses it to tell a finished profile from an unfinished one; cleared when a guest converts) and `progress.active_days` (matches the coach's `Progress` type).
- Built-in exercises come from `lib/exercise/catalog.ts` (83 exercises, METs from the 2024 Adult Compendium). The seed migration `20261211000100_exercise_catalog.sql` is generated from it: `tests/unit/exercise.test.ts` checks the file matches `catalogSeedSql()`. It's applied, so later catalog changes need a new migration (and the test pointed at it).
- Each Compendium speed range is stored as one row at its midpoint (`met_by_speed`, km/h), and `lib/exercise/met.ts` interpolates between rows and clamps at the ends. Strength exercises have no MET of their own; a strength session uses `STRENGTH_MET` (5.0). A cardio exercise's `met` is used when no speed is entered. Custom cardio picks Light 3.5 / Moderate 5.0 / Vigorous 8.0.
- Lifting weights are stored in kg to 2 decimals (`lib/exercise/units.ts`), so 2.5 lb steps round-trip. Don't use `lbToKg` from `lib/units.ts` for them: it rounds to 1 decimal.
- `/workout` is reached from a dumbbell icon in the header until the bottom navigation arrives (Days 13–15).
- A new session pre-fills each exercise from the latest other workout containing it, by `local_date` then `started_at` (`lastSetsFor`), not by when the sets were saved.
- Sets autosave through `SetSaver` (`lib/exercise/autosave.ts`): changes are batched, sent by the `syncSets` server action as upserts by client-generated id, retried on failure, and flushed when the app is hidden and before Finish. `syncSets` also accepts done workouts, for Day 11's editing.
- `workout_sets.done_at` is stamped by a trigger (never by the client). `auto_close_workouts()` (security invoker) closes workouts active for over 12 hours, ending each at its last ticked set with kcal = 5.0 × latest weigh-in × hours. The nightly cron (service role, everyone) and the Workout tab (the user, through RLS) both call it.
- `cardio_entries` takes duration alone, or distance + speed (constraint `cardio_duration_or_two`).
- Each cardio log is its own finished workout holding one cardio entry, with no sets and null workout kcal; `/workout/[id]` shows the cardio form for those and the set editor otherwise. A workout's calories are `workoutKcal()` (`lib/exercise/logging.ts`): its own override or estimate plus each entry's. The live session's picker is strength-only, so cardio kcal is never counted twice.
- `saveCardio` re-solves distance and speed and recomputes kcal on the server (`computeCardio`); only the override comes from the client. Activities with a speed table take duration plus distance or speed; the others take duration only.
- The diary counts only finished workouts toward exercise calories (`workoutKcal`), scaled by `profiles.exercise_eatback_pct` through `exerciseCredit` in `lib/nutrition/totals.ts`; counted calories raise the day's calorie target, not the macros. A live session is listed but adds nothing until it's finished.
- Workouts logged after the fact get `ended_at` = when they were logged and `started_at` = that minus the duration; `local_date` is what the diary uses. Their sets default to done.
- With `cacheComponents`, Next keeps a visited page's client state for back navigation, hidden in the DOM. Leave a finished session with `router.replace`, and in browser tests query only visible elements, since the hidden copy has the same labels.

- Repo: github.com/willf123/workout-app (public). CI runs lint, typecheck and tests on push to `main`.
- Vercel: project `workout-app` (team `willf123-2697s-projects`), Node 24.x, functions in `iad1`. Public production URL: https://workout-app-livid-xi.vercel.app. Team-scoped URLs and previews sit behind Vercel login (Standard Protection).
- Supabase: project in us-east-1. Anonymous, email + password (confirmation on) and Google are enabled. The Google OAuth app is still in Testing mode; the home page and `/privacy` now exist, so it can be published.
- Supabase's built-in mailer only sends to team members, so email sign-up needs Resend SMTP plus a domain before launch (still undecided).

## Commands
- `npm run dev` / `npm run build`
- `npm run lint`, `npm run typecheck` (runs `next typegen` first so the global `LayoutProps`/`PageProps` types exist), `npm test` (Vitest, `tests/unit/`, offline, runs in CI)
- `npm run test:db`: security tests in `tests/db/` against the live Supabase project from `.env.local`. They create throwaway guests and clean up after themselves. Not run in CI.
- `npm run test:ai`: live tests in `tests/live/` that make real Gemini calls (watch the 5 RPM limit). The photo test runs only if `TEST_FOOD_PHOTO` points to a local image; the route test runs only if `TEST_BASE_URL` points to a running dev server. Not run in CI.
- Vitest sometimes fails every file with "Cannot read properties of undefined (reading 'config')" (the test file's `describe` reaches a different Vitest instance than the runner's). Both configs set `fsModuleCache: false`, which made it rarer but didn't stop it. It has also happened while `next dev` was running; rerunning, or stopping the dev server and rerunning, has cleared it. The cause isn't confirmed.
- `cacheComponents` is on in `next.config.ts`, so route files can't export `runtime`, `dynamic`, `revalidate` or `fetchCache` (`maxDuration` is fine).
- `npm run db:push` (apply new migrations), `npm run db:types` (regenerate `lib/supabase/database.types.ts`). The Supabase CLI is pinned in devDependencies and linked to the project. CLI v3 targets a local stack by default, so remote commands need `--remote` (the scripts include it).

## Database rules
- New migrations go in `supabase/migrations/`. Default privileges are closed: every new table needs explicit GRANTs plus RLS, and every new function needs an explicit `grant execute` (functions get none by default).
- `progress` and `ai_usage` are written only by the server (service role or `security definer` functions). Never grant clients write access to them.
- `ai_usage` dates come from `increment_ai_usage()`, computed in America/New_York. Don't compute cap dates in app code.

## Env vars
See `.env.example`. Supabase uses the new key names: `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` (server only, via `createAdminClient()` in `lib/supabase/server.ts`).

## Source of truth
- [docs/SPEC.md](docs/SPEC.md) is the agreed product spec: scope, flows, data model, assumptions and risks.
- [docs/IMPLEMENTATION-PLAN.md](docs/IMPLEMENTATION-PLAN.md) has the pinned versions, file layout, the 10 build phases (about 18 days) and verification steps.

Build to these documents. If a change would conflict with a decision recorded in them, raise it with William instead of quietly switching to something else.

## Key decisions
- Stack: Next.js 16 + Tailwind 4 + shadcn/ui, hosted on Vercel, with Supabase (Postgres, auth, storage, RLS).
- AI: Gemini for both food-photo analysis and coach chat. No OpenRouter and no n8n.
- Accounts: Google, or email + password, or a one-tap guest demo. The guest's own logs are kept when they create an account; sample rows (`is_sample`) are deleted.
- Security: `progress` (XP) and `ai_usage` (caps) are read-only to clients and written only on the server. Cap dates are set on the server.
- Next.js 16 uses `proxy.ts` (formerly `middleware.ts`). Background work runs as one nightly Vercel Cron route.
- Profile: metric or imperial (stored in metric), gender plus formula choice, TDEE-based targets the user can override.
- Coach code comes from github.com/willf123/fitness-coach at main `4dcb47d`, not from the stale local `fitness-coach-duplicate` folder.

## Before starting Phase 1, William needs
- A Supabase project, a Vercel account and a Gemini API key, with keys kept in `.env.local` and never committed.
- Optionally a domain for Resend SMTP; without one, use Supabase's built-in mailer.
