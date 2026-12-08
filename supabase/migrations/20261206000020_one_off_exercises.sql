-- One-off exercises: one typed into a workout because the library doesn't have it, from the picker's
-- 'Add "…" as a one-off' or a text block's Add sets. It stays out of the Exercises list and the pickers,
-- but it is a real exercise, so its sets keep a Last/Best history and show in Progress. Typing the same
-- name again reuses it, and "Add to my exercises" on its page lists it like any custom exercise.
--
-- Older app versions don't know the column: they list one-offs among custom exercises, which is harmless.
alter table public.exercises add column one_off boolean not null default false;

-- A client's copy of their coach's one-off stays a one-off. Otherwise as in …_delete_account.sql.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  used record;
  v_copy uuid;
begin
  if me is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  for used in
    select owner_id, exercise_id from public.workout_blocks
    where owner_id <> me and exercise_id in (select id from public.exercises where owner_id = me)
    union
    select owner_id, exercise_id from public.training_maxes
    where owner_id <> me and exercise_id in (select id from public.exercises where owner_id = me)
  loop
    insert into public.exercises as x (owner_id, name, category, equipment, load_basis, archived_at, one_off)
    select used.owner_id, name, category, equipment, load_basis, archived_at, one_off
    from public.exercises where id = used.exercise_id
    on conflict (owner_id, lower(name)) do update set name = x.name
    returning id into v_copy;

    update public.workout_blocks set exercise_id = v_copy
    where owner_id = used.owner_id and exercise_id = used.exercise_id;
    update public.training_maxes set exercise_id = v_copy
    where owner_id = used.owner_id and exercise_id = used.exercise_id;
  end loop;

  -- Workouts go first: a block refuses to let its exercise be deleted (on delete restrict), and the
  -- cascade from auth.users reaches exercises before it reaches blocks.
  delete from public.workouts where owner_id = me;
  delete from auth.users where id = me;
end $$;
