-- Meal edits and favorite re-logs as single transactions.
--
-- Both functions are SECURITY INVOKER: they run as the calling user, so the
-- row-level security on meals, meal_items and favorites applies exactly as it
-- does to direct table access. They add atomicity, not privileges: a client
-- could already make each of these writes one statement at a time.
-- The table CHECK constraints validate every value.

-- ---------------------------------------------------------------------------
-- update_meal: change the meal type and replace all items in one go, so a
-- failed edit never leaves a meal with half its items.
-- ---------------------------------------------------------------------------
create function public.update_meal(p_meal_id uuid, p_meal_type text, p_items jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if jsonb_typeof(p_items) is distinct from 'array'
     or jsonb_array_length(p_items) not between 1 and 15 then
    raise exception 'a meal needs 1 to 15 items' using errcode = '22023';
  end if;

  -- RLS hides other users' meals, so "not found" covers both cases.
  update public.meals set meal_type = p_meal_type where id = p_meal_id;
  if not found then
    raise exception 'meal not found' using errcode = 'P0002';
  end if;

  delete from public.meal_items where meal_id = p_meal_id;

  insert into public.meal_items (meal_id, name, quantity_text, kcal, protein_g, carbs_g, fat_g, ai_confidence)
  select p_meal_id, x.name, x.quantity_text, x.kcal, coalesce(x.protein_g, 0), coalesce(x.carbs_g, 0),
         coalesce(x.fat_g, 0), x.ai_confidence
  from jsonb_to_recordset(p_items) as x(
    name text, quantity_text text, kcal numeric, protein_g numeric, carbs_g numeric, fat_g numeric,
    ai_confidence real
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- log_favorite: copy a favorite's item snapshot into a new meal (no AI call)
-- and bump its use_count. The caller passes the local date, computed on the
-- server from the profile timezone, as the save action does for other meals.
-- ---------------------------------------------------------------------------
create function public.log_favorite(p_favorite_id uuid, p_meal_type text, p_local_date date)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_items jsonb;
  v_meal_id uuid;
begin
  update public.favorites set use_count = use_count + 1
  where id = p_favorite_id
  returning items into v_items;
  if not found then
    raise exception 'favorite not found' using errcode = 'P0002';
  end if;
  if jsonb_array_length(v_items) not between 1 and 15 then
    raise exception 'a meal needs 1 to 15 items' using errcode = '22023';
  end if;

  insert into public.meals (local_date, meal_type, source)
  values (p_local_date, p_meal_type, 'favorite')
  returning id into v_meal_id;

  insert into public.meal_items (meal_id, name, quantity_text, kcal, protein_g, carbs_g, fat_g)
  select v_meal_id, x.name, x.quantity_text, x.kcal, coalesce(x.protein_g, 0), coalesce(x.carbs_g, 0),
         coalesce(x.fat_g, 0)
  from jsonb_to_recordset(v_items) as x(
    name text, quantity_text text, kcal numeric, protein_g numeric, carbs_g numeric, fat_g numeric
  );

  return v_meal_id;
end;
$$;

-- Default privileges give new functions to no one. Signed-in users (guests
-- included) may call these; `anon` may not.
revoke all on function public.update_meal(uuid, text, jsonb) from public, anon;
revoke all on function public.log_favorite(uuid, text, date) from public, anon;
grant execute on function public.update_meal(uuid, text, jsonb) to authenticated;
grant execute on function public.log_favorite(uuid, text, date) to authenticated;
