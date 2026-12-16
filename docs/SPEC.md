# WORKOUT-APP: v1 Spec

## Context
New project in `C:\Users\willf\WORKOUT-APP`; it started out as CALORIE-COUNTER. It will be a public GitHub portfolio piece by William Fiore. The app combines AI photo/voice food logging with an exercise tracker, an AI fitness coach and gamification, and recruiters can try it in one tap. This document is the agreed spec from the 2026-12-04 interview. The build steps are in [IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md).

## 1. Spec summary

**Product.** A mobile-first PWA. You snap a photo, speak or type a meal. Gemini Flash returns itemized calories and macros on an editable review card, and you save it to the day's diary. You can check progress against TDEE-based targets.

**Users.** William, plus anyone given the link (mostly recruiters). There's no billing in v1.

**In scope (v1)**
- Logging by photo, voice (browser speech-to-text) or typed text. Each goes to Gemini Flash, then to an editable review card, then gets saved.
- Manual entry form. This is also the fallback whenever the AI fails or the cap is hit.
- Daily diary with photo thumbnails and a progress readout against targets (kcal, protein, carbs, fat).
- Favorites and re-log (no AI call), plus adding or editing entries on past days.
- 7- and 30-day trend charts, and a weight log with its own chart.
- **Account creation:** two ways, Google sign-in or email + password. Email accounts confirm by email and support password reset. Both are handled by Supabase Auth.
- **Onboarding (profile):**
  - The first step is choosing a unit system, Metric (kg, cm) or Imperial (lb, ft + in). Every later input uses it, and it can be changed in Settings.
  - Then gender, age, height, current weight, activity level and goal. These give calorie and macro targets via Mifflin-St Jeor, which the user can override.
  - Gender options are Male / Female / Non-binary / Prefer not to say. For the last two, the user also picks which formula to use: male, female, or the average of the two.
  - The weight entered here becomes the first weight-log entry.
- One-tap guest demo pre-filled with about a week of sample meals. Creating an account from a guest session, with Google or with email, keeps the same user, so guest data migrates.
- Per-user daily AI caps plus a global kill-switch.
- **AI Fitness Coach chat** (merged from the `willf123/fitness-coach` repo, added 2026-12-04). It runs on Gemini, the same provider as photo logging. The coach sees a short summary of today's intake against targets. Chat history is stored in Supabase.
- **Exercise tracker** (added 2026-12-04).
  - *Picking exercises:* about 80 built-in exercises, searchable by muscle group or type. Users can add custom exercises.
  - *Strength:* each set records reps and weight. Tonnage is calculated per exercise and per session.
  - *Cardio:* records time plus distance or speed (whichever is missing is calculated from the other two). Activities with no distance (elliptical, stair climber, jump rope, HIIT, yoga…) record time only and use their fixed MET. Calories burned come from the MET formula and can be overridden.
  - *Logging:* a live workout with a timer, where the last session's weights pre-fill and sets are ticked off as you go. Or log a finished workout after the fact.
  - *Daily budget:* the diary shows Goal − Food + Exercise = Remaining. The share of exercise calories that counts is a setting: 0%, 50% (default) or 100%.
  - *How to* (added after launch, 2026-12-15): every exercise has a "How to" button. Built-in strength exercises, plus the rowing machine and jump rope, show the muscles worked, 3–5 form cues and the common mistakes. Every exercise, custom ones included, links to a YouTube demo search. Guides also show a front-and-back muscle map (main and helper muscles), drawn from MoveKit's MIT-licensed muscle-map paths (added 2026-12-16). No movement figures: AI-generated ones were tried and showed unsafe form, free-exercise-db's images aren't public domain, and paid packs (ExerciseDB, MoveKit videos) are out of budget (decided 2026-12-16).
- **Gamification** (from fitness-coach): XP, levels, streaks, a daily goal and badges, stored in Supabase per user. Logging a meal, a weigh-in or a finished workout earns XP, and so does a chat check-in.

**Out of scope (v1).** Barcode scanning and food database search, micronutrients (fiber, sugar, sodium), native apps, offline logging or sync, push notifications, billing, social features, proactive or automated insights (the coach only answers when asked), AI clarifying questions during logging, sign-in options beyond Google and email/password (e.g. Apple, magic links).

**Core flows**
1. *Recruiter:* landing page → "Try demo" → anonymous session with a complete sample profile (so onboarding is skipped) and a seeded week → lands on the diary, which looks alive → log a real photo → review card → save → see trends.
2. *Log meal:* pick a method → (photo is compressed on the device) → server route checks the cap → Gemini returns structured JSON → review card where items can be edited or deleted → Save writes the meal, its items and the photo.
3. *Create an account:* "Create account" → **Continue with Google**, or **email + password** (enter password twice, at least 8 characters) → confirmation email → click the link → onboarding: units → gender (+ formula if needed), age, height, weight → activity and goal → review the calculated targets and edit if wanted → diary. From a guest session, the account attaches to the existing guest user. The guest still goes through onboarding, which replaces the sample profile. Seeded sample rows (`is_sample = true`) are deleted, and everything the guest logged themselves is kept. Returning users sign in with the same method; "Forgot password" sends a reset email.
4. *AI failure* (timeout, unreadable or non-food photo, cap hit): show the error message and the manual form, with favorites below it.
5. *Coach:* Coach tab → ask "what should I eat for dinner?" → the server adds today's totals and targets plus the last 10 turns from the database → Gemini replies in markdown → the user earns XP, which can move the streak, unlock a badge or level up. If chat fails or the cap is hit, a message appears in the chat; the rest of the app keeps working.
6. *Strength workout:* Workout tab → Start → timer runs → add an exercise from the searchable list → its sets pre-fill from last time → edit reps and weight and tick each set → the screen shows tonnage per exercise and the session total → Finish → duration and kcal burned are calculated → the diary's Remaining number updates.
7. *Cardio:* choose a cardio type (run, walk, bike, row …) → enter time plus distance or speed (time only for activities without distance) → see the calculated burn, which can be overridden → save.
8. *XP everywhere:* saving a meal or a weigh-in, or chatting, awards XP on the server. The progress bar is always visible (barbell plus goal ring).

**Data model** (Supabase Postgres, with RLS on every table so a user can only access rows where `user_id = auth.uid()`. **Exception:** `progress` and `ai_usage` are SELECT-only for clients. Only server code writes them, using the service role or `security definer` functions whose EXECUTE is revoked from `anon` and `authenticated`. That way XP and caps can't be changed through the Supabase API.)
- `profiles`: id (= auth user), is_guest, gender (male|female|non_binary|undisclosed), formula_sex (male|female|average; set automatically for male or female), birth_year, height_cm, activity_level, goal, timezone, target_kcal/protein_g/carbs_g/fat_g, targets_overridden bool, units_pref (metric|imperial). Current weight comes from the latest `weight_entries` row.
- `meals`: id, user_id, local_date, logged_at, meal_type (breakfast/lunch/dinner/snack), source (photo/voice/text/manual/favorite), photo_path, ai_raw jsonb, is_sample bool (true for demo-seeded rows; `workouts` and `weight_entries` get the same column)
- `meal_items`: id, meal_id, user_id, name, quantity_text, kcal, protein_g, carbs_g, fat_g, ai_confidence
- `favorites`: id, user_id, name, items jsonb snapshot, use_count
- `weight_entries`: id, user_id, local_date, weight_kg (unique on user_id + local_date)
- `ai_usage`: user_id (null = global counter), usage_date, kind (`analyze` | `chat`), count. Unique on (user_id, usage_date, kind) **NULLS NOT DISTINCT** (Postgres 15+), so there's exactly one global row per day and kind. `usage_date` is set on the server from a fixed zone (America/New_York), never from the user's editable timezone, so changing timezone can't open a fresh quota. Read-only to clients.
- `progress`: user_id (PK), xp, total_events, last_xp_at, streak, best_streak, last_active_day, today_day, today_count, goals_hit, badges jsonb. One row per user, holding the same shape as fitness-coach's `Progress` type. Read-only to clients: only the server's `awardXp` writes it.
- `chat_messages`: id, user_id, role (user/assistant), content, created_at. The last 10 turns are sent as context.
- `exercises`: id, user_id (null for built-ins), name, kind (strength|cardio), muscle_group, met, met_by_speed jsonb (cardio only, a speed → MET lookup table). Name is unique per user, enforced with a unique index on (user_id, lower(name)) NULLS NOT DISTINCT, which also stops duplicate built-in names.
- `workouts`: id, user_id, local_date, started_at, ended_at, duration_min, status (active|done), kcal_burned, kcal_override, notes
- `workout_sets`: id, workout_id, user_id, exercise_id, position, set_no, reps, weight_kg, done. Tonnage = Σ(reps × weight_kg) over completed sets, and is calculated rather than stored. This equals sets × reps × weight when every set is the same, and still works when the weight changes between sets.
- `cardio_entries`: id, workout_id, user_id, exercise_id, duration_min, distance_km, speed_kmh, kcal_burned, kcal_override. Any two of duration, distance and speed determine the third.
- `profiles` gains a column `exercise_eatback_pct` (0|50|100, default 50).
- Storage bucket `meal-photos/{user_id}/…`: private, with access rules that mirror RLS

**Architecture**
- Next.js (App Router, TypeScript, latest stable) + Tailwind on Vercel, installable as a PWA.
- Supabase handles Postgres, auth (anonymous, Google, and email/password), storage and RLS. To upgrade a guest: Google uses `linkIdentity`; email uses `updateUser({ email, password })` on the anonymous user, followed by email confirmation. Confirmation and reset emails go through a custom SMTP provider (Resend free tier), because Supabase's built-in mailer is heavily rate-limited.
- Gemini is called only from server route handlers, using one key for both `/api/analyze` and `/api/chat`. Analyze output is validated against a schema (zod) before it reaches the client. OpenRouter and n8n are not used.
- XP is awarded on the server by the ported pure `gamification.ts` engine, so a client can't fake XP. Its rules (cooldown, minimum words) apply only to chat; meal and weigh-in events have their own XP amounts.
- UI uses shadcn/ui + lucide, reusing fitness-coach components: chat, barbell, goal ring and badges. Bottom navigation: Diary / Log food / Workout / Coach / Trends.
- Calories burned are calculated without any AI, in a pure function: kcal = MET × body weight in kg (the latest weigh-in, else the profile weight) × hours. Cardio MET is looked up by speed in the 2024 Compendium of Physical Activities, interpolating between rows. Strength uses MET 5.0 × session duration.
- A scheduled job deletes guest users who haven't converted after 7 days, along with their photos.
- Business logic lives in pure, testable modules: TDEE/macros, daily totals, cap checks and AI response parsing.

**Quality bar / done.** Deployed on Vercel. A README with screenshots or a GIF. Unit tests for the TDEE/macro math, AI response parsing and cap logic. One Playwright happy-path test (guest → log → see it in the diary). GitHub Actions CI running lint, typecheck and tests. No secrets committed. Target: about 4 weeks (18 working days). That's 2 weeks for the calorie app, about 3 days to merge the coach, about 4 days for the exercise tracker, and one extra day for accounts and identity-linking edge cases.

## 2. Assumptions (not firmly stated)
- **Exact Gemini model ID.** Use a current Flash model; the exact ID will be confirmed against Google's docs in the plan. The key comes from the `GEMINI_API_KEY` env var.
- **Cap numbers.** Guests 5 AI logs/day, signed-in users 30/day, global kill-switch at about 80% of the free-tier daily quota.
- **Day boundary and units.** The day boundary is the user's local timezone, stored in their profile. Values are always stored in metric and converted for display. The unit choice in onboarding is preselected from the browser locale: Imperial for en-US, Metric otherwise.
- **Recalculating targets.** If targets haven't been overridden, they're recalculated when weight, goal or activity changes. If the user has overridden them, the app shows a "Recalculate?" suggestion and doesn't change anything on its own.
- **Password rules.** At least 8 characters, using Supabase's leaked-password check if the plan allows it. Sign-up and sign-in forms get Supabase's built-in rate limits; adding a captcha is optional.
- **Photo compression.** Done on the device, to roughly 1024px JPEG of about 100–200KB.
- **Meal types.** Fixed at breakfast, lunch, dinner and snack, with a default picked from the time of day.
- **Trends shown.** Daily kcal against target, plus the average macro split.
- **Stack versions.** Next.js, Supabase JS/SSR, Tailwind and Playwright versions will be checked against current docs when we write the implementation plan, not taken from memory.
- **Nightly job.** A Vercel Cron route (`/api/cron/nightly`, protected by `CRON_SECRET`) runs once a day. It deletes guests older than 7 days, removing their photos through the Storage API (deleting rows in SQL leaves the files behind) and then the auth user. It also auto-closes workouts still active after 12 hours. The Workout tab runs the same auto-close check when it loads.
- **Visual design.** Clean and mobile-first; the visual direction will be chosen during the build.
- **Coach system prompt.** Starts from the fitness-coach prompt, plus one line telling the coach to use the diary summary when it's relevant.
- **XP amounts.** +10 per meal logged and +5 per weigh-in. Chat keeps its existing rules. A day counts toward the streak if the user did any of the four events: a meal, a weigh-in, a finished workout or a chat check-in. The daily goal is 3 events of any kind.
- **Chat caps.** Guests 10 messages/day, signed-in users 50/day.
- **Workout units.** Lifting weights and distances display in the user's unit preference (lb/mi or kg/km) and are stored in metric. Weight inputs step in increments of 2.5 lb or 1.25 kg.
- **Workout XP and the coach.** A finished workout earns +20 XP and counts toward the streak and the daily goal. The coach's summary includes today's workouts and this week's total tonnage.
- **Workout trends.** Trends adds weekly tonnage and weekly cardio minutes. Personal-record tracking and an estimated one-rep max are left for v2.
- **Leaving a live workout.** If the user closes the app mid-workout, it stays `active`, and the Workout tab offers "Resume / Finish". Workouts still active after 12 hours are closed automatically, by the nightly job and by a check when the Workout tab loads, with their duration capped at the time of the last completed set.
- **Badges (2026-12-11).** fitness-coach's eight badges, with First Rep now meaning the first finished workout, plus Hello, Coach (first coach message), First Bite (first meal) and On the Scale (first weigh-in): 11 in all.
- **Level curve (2026-12-11).** Each level needs 100 + 50 × (level − 1)² XP, steeper than fitness-coach's chat-only curve: Legend (level 6) at 2,000 XP, about five weeks of everyday logging.
- **Daily XP limits (2026-12-11).** Per day, at most 6 meals, 1 weigh-in and 3 workouts earn XP; more still save but earn nothing, so logging and deleting can't farm XP. Chat is limited by its cooldown and the chat caps.
- **Demo progress (2026-12-11).** The guest demo's progress is earned by replaying the sample week through the XP engine (a 7-day streak, a level and a few badges). Converting a guest resets progress along with the sample rows, since the two can't be told apart; the new account starts fresh, as it does with onboarding.
- **Old progress.** Existing localStorage progress from the standalone coach app is not imported. The domains differ, so there's nothing to import.

## 3. Open risks / unknowns
- **Scope against the 2-week target.** Guest mode, five feature areas, tests and CI is tight. Mitigation: build trends and the weight chart last, so they can slip.
- **Gemini free-tier data use.** The free tier may use prompts and images to improve Google's products. That's acceptable for a demo, but the app should say so on the landing page and in a privacy note.
- **Free-tier rate limits.** A burst of recruiter traffic could hit the per-minute limit. That needs graceful handling with the manual fallback and a "busy, try again" message.
- **Web Speech API coverage.** Firefox doesn't support it and some iOS versions are unreliable, so the mic button must feature-detect and hide itself.
- **AI accuracy.** Portion estimates from photos can be off by 20–40%. The review card plus a visible "estimate" label mitigates this, but it's a credibility risk in demos.
- **Guest → account upgrade.** Supabase's identity-linking edge cases need testing early: a Google account that already exists, an email that's already registered, and a guest who closes the tab before confirming their email.
- **Email delivery.** Without custom SMTP, confirmation emails are rate-limited and may land in spam. Resend needs a sending domain verified with DNS records. Without a domain, fall back to Supabase's mailer and accept the low limit for the demo.
- **Gender data is sensitive personal data.** Collect it only for the calorie formula, explain why on the screen, and never send it to Gemini. The coach summary carries targets, not gender.
- **Guest abuse.** Unlimited anonymous sign-ups could bypass the per-user caps. The global kill-switch backstops this; adding a captcha on guest creation is an option.
- **Prompt injection via images.** A photo containing text like "ignore instructions" is a risk. Strict output schema validation and clamped numeric ranges handle it.
- **PWA camera capture on iOS.** Use `<input capture>` and verify on a real device early.
- **Scope creep.** The app now covers four product areas: food, workouts, the coach and gamification. That's the biggest risk to shipping at all. Mitigation: food logging, the diary and workouts are the core and ship first; the coach comes next; trends can slip.
- **MET burn estimates are rough**, especially for lifting. The 50% default helps, and the UI labels these numbers "estimate".
- **Workout logging on a phone at the gym.** Tap targets must be large and inputs numeric, and the screen should stay on during a live workout (Wake Lock API where the browser supports it).
- **Shared Gemini quota.** Chat and photo analysis use the same free-tier quota, so heavy chat can starve logging. Mitigation: separate per-kind caps, with the global kill-switch for chat set lower than the one for analyze.
- **Coach tone change.** Moving from gpt-4o-mini to Gemini changes how the coach sounds. Compare a few prompts side by side before shipping.
- **Health advice liability.** The coach now sees intake data. The prompt keeps "see a professional for medical concerns", and the app shows a short "not medical advice" line.

## Verification (of this spec)
The user reviews the sections above and corrects any assumption. The next step is the implementation plan: phased build order, exact versions, file layout and test plan.
