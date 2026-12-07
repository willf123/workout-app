-- WORKOUT-APP schema (docs/SPEC.md "Data model").
-- Values are stored in metric; the app converts for display.
-- Access rules live in 20261207000200_grants_and_rls.sql.

-- ---------------------------------------------------------------------------
-- profiles: one row per auth user, created by a trigger (see ..._functions.sql)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  is_guest boolean not null default false,
  gender text check (gender in ('male', 'female', 'non_binary', 'undisclosed')),
  -- Which Mifflin-St Jeor variant to use. Set automatically for male/female.
  formula_sex text check (formula_sex in ('male', 'female', 'average')),
  birth_year smallint check (birth_year between 1900 and 2100),
  height_cm numeric(5, 1) check (height_cm between 50 and 280),
  activity_level text check (
    activity_level in ('sedentary', 'light', 'moderate', 'active', 'very_active')
  ),
  goal text check (goal in ('lose', 'maintain', 'gain')),
  timezone text not null default 'America/New_York',
  target_kcal integer check (target_kcal between 0 and 10000),
  target_protein_g integer check (target_protein_g between 0 and 1000),
  target_carbs_g integer check (target_carbs_g between 0 and 2000),
  target_fat_g integer check (target_fat_g between 0 and 1000),
  targets_overridden boolean not null default false,
  units_pref text not null default 'metric' check (units_pref in ('metric', 'imperial')),
  exercise_eatback_pct smallint not null default 50 check (exercise_eatback_pct in (0, 50, 100)),
  -- Set when onboarding finishes. proxy.ts sends users without it to /onboarding.
  -- Cleared when a guest converts, so they replace the sample profile.
  onboarded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_formula_matches_gender check (
    gender is null
    or (gender = 'male' and formula_sex = 'male')
    or (gender = 'female' and formula_sex = 'female')
    or (gender in ('non_binary', 'undisclosed') and formula_sex is not null)
  )
);

-- ---------------------------------------------------------------------------
-- Food
-- ---------------------------------------------------------------------------
create table public.meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  local_date date not null,
  logged_at timestamptz not null default now(),
  meal_type text not null check (meal_type in ('breakfast', 'lunch', 'dinner', 'snack')),
  source text not null check (source in ('photo', 'voice', 'text', 'manual', 'favorite')),
  -- Storage path inside the meal-photos bucket; must sit in the owner's folder.
  photo_path text check (photo_path is null or photo_path like user_id::text || '/%'),
  ai_raw jsonb,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  -- Lets child tables use a composite FK so an item can't point at another user's meal.
  unique (id, user_id)
);
create index meals_user_date_idx on public.meals (user_id, local_date);

create table public.meal_items (
  id uuid primary key default gen_random_uuid(),
  meal_id uuid not null,
  user_id uuid not null default auth.uid(),
  name text not null check (char_length(name) between 1 and 200),
  quantity_text text check (char_length(quantity_text) <= 100),
  kcal numeric(6, 1) not null check (kcal between 0 and 3000),
  protein_g numeric(5, 1) not null default 0 check (protein_g between 0 and 500),
  carbs_g numeric(5, 1) not null default 0 check (carbs_g between 0 and 500),
  fat_g numeric(5, 1) not null default 0 check (fat_g between 0 and 500),
  ai_confidence real check (ai_confidence between 0 and 1),
  created_at timestamptz not null default now(),
  foreign key (meal_id, user_id) references public.meals (id, user_id) on delete cascade
);
create index meal_items_meal_idx on public.meal_items (meal_id);
create index meal_items_user_idx on public.meal_items (user_id);

create table public.favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  -- Snapshot of the meal's items, so re-logging needs no AI call.
  items jsonb not null check (jsonb_typeof(items) = 'array'),
  use_count integer not null default 0 check (use_count >= 0),
  created_at timestamptz not null default now()
);
create index favorites_user_idx on public.favorites (user_id);

-- ---------------------------------------------------------------------------
-- Body weight
-- ---------------------------------------------------------------------------
create table public.weight_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  local_date date not null,
  weight_kg numeric(5, 2) not null check (weight_kg between 20 and 400),
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, local_date)
);

-- ---------------------------------------------------------------------------
-- AI usage caps. Read-only to clients; written only by increment_ai_usage().
-- user_id null = the global counter for that day and kind.
-- ---------------------------------------------------------------------------
create table public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete cascade,
  -- Always computed on the server in America/New_York, never from the profile timezone.
  usage_date date not null,
  kind text not null check (kind in ('analyze', 'chat')),
  count integer not null default 0 check (count >= 0),
  constraint ai_usage_one_row_per_day unique nulls not distinct (user_id, usage_date, kind)
);

-- ---------------------------------------------------------------------------
-- Gamification. Same shape as fitness-coach's Progress type.
-- Read-only to clients; written only by the server's awardXp().
-- ---------------------------------------------------------------------------
create table public.progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  xp integer not null default 0 check (xp >= 0),
  total_events integer not null default 0 check (total_events >= 0),
  last_xp_at timestamptz,
  streak integer not null default 0 check (streak >= 0),
  best_streak integer not null default 0 check (best_streak >= 0),
  last_active_day date,
  active_days date[] not null default '{}', -- most recent last, capped at 60 by the engine
  today_day date,
  today_count integer not null default 0 check (today_count >= 0),
  goals_hit integer not null default 0 check (goals_hit >= 0),
  badges jsonb not null default '{}' check (jsonb_typeof(badges) = 'object'), -- badge id -> unlock ms
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Coach chat
-- ---------------------------------------------------------------------------
create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 20000),
  created_at timestamptz not null default now()
);
create index chat_messages_user_created_idx on public.chat_messages (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Exercise tracker
-- ---------------------------------------------------------------------------
create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  -- null = built-in (readable by everyone, editable by no one)
  user_id uuid default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  kind text not null check (kind in ('strength', 'cardio')),
  muscle_group text check (char_length(muscle_group) <= 50),
  met numeric(4, 1) check (met between 0 and 30),
  -- cardio only: [{ "speed_kmh": n, "met": n }, ...] for interpolation
  met_by_speed jsonb check (met_by_speed is null or jsonb_typeof(met_by_speed) = 'array'),
  created_at timestamptz not null default now(),
  constraint exercises_speed_table_cardio_only check (met_by_speed is null or kind = 'cardio')
);
-- One name per user, case-insensitive; NULLS NOT DISTINCT also blocks duplicate built-ins.
create unique index exercises_user_name_key on public.exercises (user_id, lower(name)) nulls not distinct;

create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  local_date date not null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  duration_min numeric(6, 1) check (duration_min between 0 and 1440),
  status text not null default 'active' check (status in ('active', 'done')),
  kcal_burned numeric(6, 1) check (kcal_burned between 0 and 10000),
  kcal_override numeric(6, 1) check (kcal_override between 0 and 10000),
  notes text check (char_length(notes) <= 2000),
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  constraint workouts_end_after_start check (ended_at is null or ended_at >= started_at),
  constraint workouts_done_has_end check (status = 'active' or ended_at is not null)
);
create index workouts_user_date_idx on public.workouts (user_id, local_date);
-- At most one live workout per user (the Workout tab offers Resume / Finish).
create unique index workouts_one_active_per_user on public.workouts (user_id) where status = 'active';

create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid not null,
  user_id uuid not null default auth.uid(),
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  position smallint not null check (position >= 0), -- order of the exercise in the session
  set_no smallint not null check (set_no >= 1),
  reps smallint not null default 0 check (reps between 0 and 1000),
  weight_kg numeric(6, 2) not null default 0 check (weight_kg between 0 and 1000),
  done boolean not null default false,
  created_at timestamptz not null default now(),
  foreign key (workout_id, user_id) references public.workouts (id, user_id) on delete cascade
);
create index workout_sets_workout_idx on public.workout_sets (workout_id);
create index workout_sets_user_exercise_idx on public.workout_sets (user_id, exercise_id);
create index workout_sets_exercise_idx on public.workout_sets (exercise_id);

create table public.cardio_entries (
  id uuid primary key default gen_random_uuid(),
  workout_id uuid not null,
  user_id uuid not null default auth.uid(),
  exercise_id uuid not null references public.exercises (id) on delete restrict,
  duration_min numeric(6, 1) check (duration_min > 0 and duration_min <= 1440),
  distance_km numeric(6, 2) check (distance_km > 0 and distance_km <= 1000),
  speed_kmh numeric(5, 2) check (speed_kmh > 0 and speed_kmh <= 100),
  kcal_burned numeric(6, 1) check (kcal_burned between 0 and 10000),
  kcal_override numeric(6, 1) check (kcal_override between 0 and 10000),
  created_at timestamptz not null default now(),
  foreign key (workout_id, user_id) references public.workouts (id, user_id) on delete cascade,
  -- Any two of duration, distance and speed determine the third.
  constraint cardio_two_of_three check (num_nonnulls(duration_min, distance_km, speed_kmh) >= 2)
);
create index cardio_entries_workout_idx on public.cardio_entries (workout_id);
create index cardio_entries_user_idx on public.cardio_entries (user_id);
create index cardio_entries_exercise_idx on public.cardio_entries (exercise_id);
