-- Grants and row-level security.
--
-- Model: clients (role `authenticated`, which includes anonymous guests) see and
-- change only their own rows. `anon` (no session) gets nothing. `progress` and
-- `ai_usage` are SELECT-only for clients; only the server writes them, with the
-- service role or with security definer functions.
--
-- Grants are explicit so this holds whatever the project's "auto-grant new
-- tables" setting is. RLS is the second, independent layer.

-- ---------------------------------------------------------------------------
-- Closed by default from here on: future tables and functions in `public`
-- get no client privileges until a migration grants them.
-- ---------------------------------------------------------------------------
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Table privileges
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- Own-data tables: full CRUD, narrowed to the user's rows by RLS below.
grant select, insert, update, delete on
  public.meals,
  public.meal_items,
  public.favorites,
  public.weight_entries,
  public.chat_messages,
  public.exercises,
  public.workouts,
  public.workout_sets,
  public.cardio_entries
to authenticated;

-- profiles: rows are created by a trigger and removed with the auth user, so
-- clients may only read and edit the profile fields. id, is_guest and the
-- timestamps are not client-editable.
grant select on public.profiles to authenticated;
grant update (
  gender, formula_sex, birth_year, height_cm, activity_level, goal, timezone,
  target_kcal, target_protein_g, target_carbs_g, target_fat_g, targets_overridden,
  units_pref, exercise_eatback_pct, onboarded_at
) on public.profiles to authenticated;

-- Server-written tables: read-only to clients.
grant select on public.progress, public.ai_usage to authenticated;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.meals enable row level security;
alter table public.meal_items enable row level security;
alter table public.favorites enable row level security;
alter table public.weight_entries enable row level security;
alter table public.ai_usage enable row level security;
alter table public.progress enable row level security;
alter table public.chat_messages enable row level security;
alter table public.exercises enable row level security;
alter table public.workouts enable row level security;
alter table public.workout_sets enable row level security;
alter table public.cardio_entries enable row level security;

-- (select auth.uid()) is evaluated once per statement instead of once per row.

-- profiles
create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profiles: update own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Read-only tables: a SELECT policy and nothing else.
create policy "progress: read own" on public.progress
  for select to authenticated using (user_id = (select auth.uid()));
-- The global counter (user_id null) is never visible to clients.
create policy "ai_usage: read own" on public.ai_usage
  for select to authenticated using (user_id = (select auth.uid()));

-- Plain own-row tables.
create policy "meals: own rows" on public.meals
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "meal_items: own rows" on public.meal_items
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "favorites: own rows" on public.favorites
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "weight_entries: own rows" on public.weight_entries
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "chat_messages: own rows" on public.chat_messages
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "workouts: own rows" on public.workouts
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- exercises: built-ins (user_id null) are readable by everyone signed in and
-- writable by no client; custom exercises belong to their creator.
create policy "exercises: read built-in and own" on public.exercises
  for select to authenticated
  using (user_id is null or user_id = (select auth.uid()));
create policy "exercises: insert own" on public.exercises
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "exercises: update own" on public.exercises
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "exercises: delete own" on public.exercises
  for delete to authenticated using (user_id = (select auth.uid()));

-- Sets and cardio entries: own rows, and the exercise must be one the user
-- can see (a built-in or their own), so nobody logs against another user's
-- custom exercise. The composite FK already ties the row to the user's workout.
create policy "workout_sets: own rows" on public.workout_sets
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.exercises e
      where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid()))
    )
  );
create policy "cardio_entries: own rows" on public.cardio_entries
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.exercises e
      where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid()))
    )
  );
