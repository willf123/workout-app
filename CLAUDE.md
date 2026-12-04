# WORKOUT-APP

A mobile-first PWA that combines AI food logging (photo, voice, text), an exercise tracker, an AI fitness coach and gamification. It's a public portfolio project by William Fiore.

## Status
Phase 1 (scaffold) is in progress as of 2026-12-04. The local code is done: Next.js 16.5, shadcn (radix-nova), Supabase SSR helpers, `proxy.ts`, Vitest, ESLint and CI. Still to do: Supabase auth settings, Vercel project and env vars, and the first push to GitHub.

## Commands
- `npm run dev` / `npm run build`
- `npm run lint`, `npm run typecheck` (runs `next typegen` first so the global `LayoutProps`/`PageProps` types exist), `npm test` (Vitest, `tests/unit/`)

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
