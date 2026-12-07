-- Server-side functions and triggers.
-- Every function sets an empty search_path and fully qualifies names, so a
-- caller can't redirect it to lookalike objects. None is executable by clients.

-- ---------------------------------------------------------------------------
-- updated_at bookkeeping
-- ---------------------------------------------------------------------------
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger progress_set_updated_at
  before update on public.progress
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- formula_sex follows gender automatically for male and female. For
-- non-binary and "prefer not to say" the user picks it (the check constraint
-- on profiles requires one).
-- ---------------------------------------------------------------------------
create function public.profiles_sync_formula_sex()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.gender in ('male', 'female') then
    new.formula_sex := new.gender;
  end if;
  return new;
end;
$$;

create trigger profiles_sync_formula_sex
  before insert or update of gender, formula_sex on public.profiles
  for each row execute function public.profiles_sync_formula_sex();

-- ---------------------------------------------------------------------------
-- New auth user (guest or real): create their profile and progress rows.
-- ---------------------------------------------------------------------------
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, is_guest)
  values (new.id, coalesce(new.is_anonymous, false));

  insert into public.progress (user_id)
  values (new.id);

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Guest converts to a real account (linkIdentity or updateUser): the auth
-- user stops being anonymous, so the profile stops being a guest profile.
-- The same user id keeps all the guest's data.
-- ---------------------------------------------------------------------------
create function public.handle_user_converted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
  set is_guest = false
  where id = new.id;

  return new;
end;
$$;

create trigger on_auth_user_converted
  after update of is_anonymous on auth.users
  for each row
  when (old.is_anonymous is true and new.is_anonymous is false)
  execute function public.handle_user_converted();

-- ---------------------------------------------------------------------------
-- increment_ai_usage: atomically count one AI call against the user's daily
-- cap and the global daily cap for that kind, or refuse it.
--
-- * usage_date is computed here in America/New_York, so the caller can't pick
--   the day and changing the profile timezone can't open a fresh quota.
-- * Each counter is bumped with a conditional upsert, which takes a row lock,
--   so concurrent requests can't both slip under the cap.
-- * If the user is under their cap but the global cap is full, the user's
--   increment is undone and the call is refused.
--
-- Called only by server code with the service role.
-- ---------------------------------------------------------------------------
create function public.increment_ai_usage(
  p_user uuid,
  p_kind text,
  p_cap integer,
  p_global_cap integer
)
returns table (allowed boolean, user_count integer, global_count integer, reason text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'America/New_York')::date;
  v_user integer;
  v_global integer;
begin
  if p_user is null then
    raise exception 'increment_ai_usage: p_user is required';
  end if;
  if p_kind is null or p_kind not in ('analyze', 'chat') then
    raise exception 'increment_ai_usage: unknown kind %', p_kind;
  end if;
  if p_cap is null or p_global_cap is null or p_cap < 0 or p_global_cap < 0 then
    raise exception 'increment_ai_usage: caps must be non-negative';
  end if;

  -- A cap of 0 turns the feature off (e.g. the kill-switch).
  if p_global_cap = 0 then
    return query select false, null::integer, 0, 'global_cap';
    return;
  end if;
  if p_cap = 0 then
    return query select false, 0, null::integer, 'user_cap';
    return;
  end if;

  -- 1. The user's counter. The update only happens while under the cap, so
  --    "returning" gives null when the cap is already reached.
  insert into public.ai_usage as a (user_id, usage_date, kind, count)
  values (p_user, v_day, p_kind, 1)
  on conflict (user_id, usage_date, kind)
  do update set count = a.count + 1
  where a.count < p_cap
  returning a.count into v_user;

  if v_user is null then
    select a.count into v_user
    from public.ai_usage a
    where a.user_id = p_user and a.usage_date = v_day and a.kind = p_kind;
    return query select false, v_user, null::integer, 'user_cap';
    return;
  end if;

  -- 2. The global counter (user_id null; NULLS NOT DISTINCT keeps it unique).
  insert into public.ai_usage as a (user_id, usage_date, kind, count)
  values (null, v_day, p_kind, 1)
  on conflict (user_id, usage_date, kind)
  do update set count = a.count + 1
  where a.count < p_global_cap
  returning a.count into v_global;

  if v_global is null then
    -- Global cap reached: give the user's increment back.
    update public.ai_usage a
    set count = a.count - 1
    where a.user_id = p_user and a.usage_date = v_day and a.kind = p_kind;
    return query select false, v_user - 1, p_global_cap, 'global_cap';
    return;
  end if;

  return query select true, v_user, v_global, null::text;
end;
$$;

-- ---------------------------------------------------------------------------
-- Execute privileges: server only.
-- ---------------------------------------------------------------------------
revoke execute on function
  public.set_updated_at(),
  public.profiles_sync_formula_sex(),
  public.handle_new_user(),
  public.handle_user_converted(),
  public.increment_ai_usage(uuid, text, integer, integer)
from public, anon, authenticated;

grant execute on function public.increment_ai_usage(uuid, text, integer, integer) to service_role;
