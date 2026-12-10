-- Guest -> real account, extended.
--
-- When an anonymous user links Google (linkIdentity) or confirms an email
-- (updateUser), auth.users.is_anonymous flips to false and this trigger runs
-- once, in the same transaction. It now also:
--   * deletes the demo's seeded rows (is_sample), keeping everything the guest
--     logged themselves, and
--   * clears onboarded_at, so proxy.ts sends the new account through
--     onboarding to replace the sample profile.
-- Sample rows never have photos, so no storage cleanup is needed here.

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

  return new;
end;
$$;

-- create or replace keeps the existing privileges (none for clients), but
-- restate it so this file stands on its own.
revoke all on function public.handle_user_converted() from public, anon, authenticated;
