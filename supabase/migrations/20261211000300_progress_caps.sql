-- Daily XP caps and the demo's sample progress.
--
-- * progress.today_counts: events of each kind that earned XP on today_day
--   ({"meal": 4, "workout": 1}), so the engine can cap XP per kind per day
--   (logging and deleting meals can't farm XP). Written only by awardXp.
-- * Converting a guest now also resets progress: the demo's progress is built
--   from the sample week, which the trigger deletes, and the two can't be told
--   apart, so the new account starts fresh along with onboarding.

alter table public.progress
  add column today_counts jsonb not null default '{}'
    check (jsonb_typeof(today_counts) = 'object');

create or replace function public.handle_user_converted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
  set is_guest = false,
      onboarded_at = null
  where id = new.id;

  delete from public.meals where user_id = new.id and is_sample;
  delete from public.weight_entries where user_id = new.id and is_sample;
  delete from public.workouts where user_id = new.id and is_sample;

  update public.progress
  set xp = 0,
      total_events = 0,
      last_xp_at = null,
      streak = 0,
      best_streak = 0,
      last_active_day = null,
      active_days = '{}',
      today_day = null,
      today_count = 0,
      today_counts = '{}',
      goals_hit = 0,
      badges = '{}'
  where user_id = new.id;

  return new;
end;
$$;

revoke all on function public.handle_user_converted() from public, anon, authenticated;
