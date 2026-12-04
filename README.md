# Workout App

A mobile-first progressive web app that combines AI food logging, a workout tracker and an AI fitness coach, with XP and levels to keep you coming back.

> **Status: in development.** The scaffold and infrastructure are in place; features are being built phase by phase. See [docs/IMPLEMENTATION-PLAN.md](docs/IMPLEMENTATION-PLAN.md).

## Planned features
- **AI food logging.** Snap a photo, say what you ate or type it. Gemini estimates each item's calories and macros, and you review and edit before saving.
- **Workout tracker.** Sets, reps and weight with per-session tonnage, plus cardio with MET-based calorie burn.
- **AI coach.** A chat coach that knows today's food and training.
- **Personal targets.** Calorie and macro targets from your profile (metric or imperial), which you can override.
- **One-tap demo.** Try it as a guest with a sample week of data, then keep what you logged when you create an account.

## Tech stack
- [Next.js 16](https://nextjs.org) (App Router), React 19, TypeScript
- Tailwind CSS 4 and [shadcn/ui](https://ui.shadcn.com)
- [Supabase](https://supabase.com): Postgres with row-level security, auth (Google, email + password, anonymous guests) and storage
- Google Gemini for photo analysis and the coach
- Vitest and Playwright, with GitHub Actions CI
- Hosted on Vercel

## Running locally
Requires Node 24.

```bash
npm install
cp .env.example .env.local   # then fill in your Supabase and Gemini keys
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate Next.js route types, then `tsc --noEmit` |
| `npm test` | Unit tests (Vitest) |

## Docs
- [Product spec](docs/SPEC.md)
- [Implementation plan](docs/IMPLEMENTATION-PLAN.md)

---

Built by William Fiore.
