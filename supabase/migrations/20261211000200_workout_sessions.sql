-- Live strength sessions (Day 10) and duration-only cardio.

-- ---------------------------------------------------------------------------
-- Cardio: duration alone is enough. Elliptical, stair climber, jump rope,
-- HIIT, yoga and the like have no distance or speed. Otherwise any two of
-- duration, distance and speed still give the third.
-- ---------------------------------------------------------------------------
alter table public.cardio_entries drop constraint cardio_two_of_three;
alter table public.cardio_entries add constraint cardio_duration_or_two check (
  duration_min is not null or (distance_km is not null and speed_kmh is not null)
);

-- ---------------------------------------------------------------------------
-- workout_sets.done_at: when a set was ticked. Stamped by the database, never
-- taken from the client, so the auto-close below can cap a forgotten
-- session's duration at its last completed set (spec).
-- ---------------------------------------------------------------------------
alter table public.workout_sets add column done_at timestamptz;

create function public.workout_sets_stamp_done()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not new.done then
    new.done_at := null;
  elsif tg_op = 'INSERT' or not old.done then
    new.done_at := now();
  else
    new.done_at := old.done_at;
  end if;
  return new;
end;
$$;

create trigger workout_sets_stamp_done
  before insert or update on public.workout_sets
  for each row execute function public.workout_sets_stamp_done();

-- ---------------------------------------------------------------------------
-- auto_close_workouts: closes workouts still active 12 hours after they
-- started. The session ends at its last completed set (or at its start when
-- no set was ticked, so no calories are invented), and kcal uses the strength
-- MET 5.0 (lib/exercise/met.ts STRENGTH_MET) × the latest weigh-in.
--
-- SECURITY INVOKER: a signed-in user (the Workout tab's check) closes only
-- their own workouts through RLS; the nightly cron's service role closes
-- everyone's. Returns the number closed.
-- ---------------------------------------------------------------------------
create function public.auto_close_workouts()
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  closed_count integer;
begin
  with stale as (
    select
      w.id,
      w.started_at,
      least(
        greatest(
          w.started_at,
          coalesce(
            (select max(s.done_at) from public.workout_sets s where s.workout_id = w.id and s.done),
            w.started_at
          )
        ),
        w.started_at + interval '24 hours'
      ) as ended_at,
      (select we.weight_kg from public.weight_entries we
        where we.user_id = w.user_id order by we.local_date desc limit 1) as weight_kg
    from public.workouts w
    where w.status = 'active' and w.started_at < now() - interval '12 hours'
  ),
  closed as (
    update public.workouts w
    set status = 'done',
        ended_at = s.ended_at,
        duration_min = round(extract(epoch from s.ended_at - s.started_at) / 60.0, 1),
        kcal_burned = case when s.weight_kg is null then null else least(
          10000,
          round(5.0 * s.weight_kg * extract(epoch from s.ended_at - s.started_at) / 3600.0)
        ) end
    from stale s
    where w.id = s.id and w.status = 'active'
    returning 1
  )
  select count(*) into closed_count from closed;
  return closed_count;
end;
$$;

revoke all on function public.auto_close_workouts() from public, anon;
grant execute on function public.auto_close_workouts() to authenticated, service_role;
