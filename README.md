# Workout App

A mobile-first progressive web app for food and training. Snap, say or type a meal and Gemini estimates its calories and macros. Track strength sessions and cardio, ask an AI coach that sees your day, and earn XP for showing up.

**Live demo:** https://workout-app-livid-xi.vercel.app. Tap **Try the demo** to get a guest account with a sample week. No sign-up needed.

<p>
  <img src="docs/screenshots/diary.png" alt="Diary: remaining calories, macros and today's meals" width="200">
  <img src="docs/screenshots/workout.png" alt="Workout tab: start a session, log cardio, recent workouts" width="200">
  <img src="docs/screenshots/session.png" alt="A live strength session with sets pre-filled from last time" width="200">
  <img src="docs/screenshots/trends.png" alt="Trends: calories each day against the target" width="200">
</p>

## Features
- **AI food logging.** Take a photo, dictate or type what you ate. Gemini lists each food with calories and macros on a review card you can edit before saving. If the AI is busy or unsure, a manual form takes over. Save favorites, and log to past days.
- **Diary.** Shows Goal − Food + Exercise = Remaining for any day, with macro bars against your targets. You choose how much exercise you can eat back (0, 50 or 100%).
- **Exercise guides.** Every exercise has a How to sheet: a front-and-back muscle map, form cues, common mistakes and a link to a demo video.
- **Workouts.** Live strength sessions with a timer, sets pre-filled from last time, autosave, a screen wake lock and tonnage. Cardio burn is estimated from MET values in the 2024 Adult Compendium of Physical Activities. You can log workouts after the fact and edit them later.
- **AI coach.** A chat coach that gets a numbers-only summary of your day and week (no food names) along with the last ten messages.
- **Gamification.** XP for meals, weigh-ins, workouts and coach chats. Levels, streaks, a daily goal and badges, with daily limits so XP can't be farmed. All XP is computed on the server.
- **Trends and weight.** Daily calories against your target, your average macro split, weekly volume and cardio minutes, and a weight chart over 30, 90 or 365 days.
- **Personal targets.** Calculated with Mifflin-St Jeor × activity level and your goal, in metric or imperial. You can override any target.
- **Guest demo.** One tap signs you in as an anonymous user with a seeded sample week. If you create an account, everything you logged is kept and the sample rows are removed.

## Architecture

```mermaid
flowchart LR
  subgraph Phone["Phone (PWA)"]
    UI["Next.js client components<br/>diary · log · workout · coach · trends"]
  end

  subgraph Vercel["Vercel (iad1)"]
    Proxy["proxy.ts<br/>session refresh, onboarding redirect"]
    RSC["Server components<br/>and server actions"]
    Analyze["/api/analyze"]
    Chat["/api/chat"]
    Cron["/api/cron/nightly<br/>(Vercel Cron)"]
  end

  subgraph Supabase["Supabase (us-east-1)"]
    Auth["Auth<br/>Google · email · anonymous"]
    DB[("Postgres + RLS")]
    Storage[("Storage<br/>meal photos")]
  end

  Gemini["Google Gemini<br/>flash-lite, with a fallback model"]

  UI --> Proxy --> RSC
  UI --> Analyze
  UI --> Chat
  RSC -- "user session (RLS applies)" --> DB
  RSC --> Storage
  Analyze -- "per-user and global caps" --> DB
  Analyze --> Gemini
  Chat --> Gemini
  Chat -- "history + diary summary" --> DB
  RSC -. "service role: XP only" .-> DB
  Cron -. "service role: delete old guests,<br/>close stale workouts" .-> DB
  UI --> Auth
```

- **Reads and writes run as the user.** Server components and server actions use the user's session, so Postgres row-level security decides what each request can touch. Multi-row edits (meal updates, favorite re-logs) are `security invoker` functions, so RLS still applies.
- **Clients can't write their own score or quota.** XP (`progress`) and AI usage (`ai_usage`) are read-only to clients. They're written only on the server, after the save they reward has succeeded, using compare-and-swap with retries.
- **The free AI tier is treated as unreliable.** Each request tries Gemini flash-lite first, falls back once to a second model, and has a hard time budget. Calls are capped per user and globally to stay inside the free tier's daily quota, and every failure ends in the manual form, never a dead end.
- **Guests are real users.** "Try the demo" signs in anonymously and seeds the sample week with the guest's own session. Converting to a full account fires a database trigger that deletes the sample rows. A nightly cron deletes guests older than 7 days.

## Tech stack
- [Next.js 16](https://nextjs.org) (App Router, Cache Components), React 19, TypeScript
- Tailwind CSS 4 and [shadcn/ui](https://ui.shadcn.com), Recharts
- [Supabase](https://supabase.com): Postgres with row-level security, auth and storage
- Google Gemini (`@google/genai`) for photo and text analysis and the coach
- Vitest (unit tests and live database security tests) and Playwright (end-to-end), with GitHub Actions CI
- Hosted on Vercel, with Vercel Cron

## Running locally
Requires Node 24, a Supabase project and a Gemini API key.

```bash
npm install
cp .env.example .env.local   # fill in your Supabase and Gemini keys
npm run db:push              # apply the migrations in supabase/migrations
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate Next.js route types, then `tsc --noEmit` |
| `npm test` | Unit tests (Vitest, offline; run in CI) |
| `npm run test:db` | Row-level security tests against your Supabase project (creates and deletes throwaway guests) |
| `npm run test:ai` | Live Gemini tests (uses your quota) |
| `npm run test:e2e` | Playwright happy path on a phone-sized viewport. Starts `next dev` on port 3002 (or `E2E_PORT`), stubs both AI routes, and deletes its guest afterwards |

## Credits
- Muscle map drawing in the exercise guides: [MoveKit muscle-map](https://github.com/movekit-dev/muscle-map) (MIT). The path data is copied into `lib/exercise/muscle-map-paths.ts`, with its licence.
- Cardio MET values: the 2024 Adult Compendium of Physical Activities.

## Docs
- [Product spec](docs/SPEC.md)
- [Implementation plan](docs/IMPLEMENTATION-PLAN.md)

---

Designed and built by **William Fiore**.
