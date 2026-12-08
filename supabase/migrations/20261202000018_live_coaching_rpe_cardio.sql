-- An RPE column on sets, cardio exercises, a coach adjusting weights and reps while the client trains,
-- the client logging (not re-planning) a coach's workout, a coach hearing when a client skips a workout
-- or stops their program, and live updates through Realtime.
--
-- Older app versions keep working: they never write the new columns, and the only thing they lose is a
-- client changing a coach's plan, which is now refused (their generic error toast says so).

-- ---------- RPE on sets ----------

-- Rate of perceived exertion, 0–10 in half steps: planned by the coach ("3 × 5 @ 8") and logged by the
-- trainee. Shown when the exercise turns its RPE column on (workout_blocks.settings.rpe).
alter table public.workout_sets
  add column target_rpe numeric(3,1) check (target_rpe between 0 and 10), -- PLAN
  add column actual_rpe numeric(3,1) check (actual_rpe between 0 and 10); -- ACTUAL

-- Copies carry the planned RPE. Otherwise as in …_set_columns_coach_alerts.sql.
create or replace function public.copy_workout(
  p_source uuid,
  p_kind text default 'workout',
  p_owner uuid default auth.uid(),
  p_scheduled_for date default null,
  p_new_id uuid default gen_random_uuid()
) returns uuid
language plpgsql set search_path = '' as $$
declare
  w public.workouts;
  b public.workout_blocks;
  v_block uuid;
  v_subtitle text;
begin
  select * into w from public.workouts where id = p_source;
  if not found then
    raise exception 'workout % not found', p_source;
  end if;

  v_subtitle := w.subtitle;
  if p_kind = 'template' and w.program_run_id is not null then
    v_subtitle := public.strip_run_prefix(w.subtitle, (select r.title from public.program_runs r where r.id = w.program_run_id));
  end if;

  insert into public.workouts (id, owner_id, kind, title, subtitle, notes, scheduled_for, scheduled_time, source_workout_id)
  values (p_new_id, p_owner, p_kind, w.title, v_subtitle, w.notes, p_scheduled_for,
    case when p_kind = 'workout' and p_scheduled_for is not null then w.scheduled_time end, p_source);

  for b in select * from public.workout_blocks where workout_id = p_source order by position loop
    v_block := gen_random_uuid();
    insert into public.workout_blocks (id, workout_id, position, type, title, body, exercise_id, max_kind, notes, settings)
    values (v_block, p_new_id, b.position, b.type, b.title, b.body, b.exercise_id, b.max_kind, b.notes, b.settings);

    insert into public.workout_sets (block_id, position, target_reps, target_seconds, target_percent, target_weight_kg,
      target_tempo, target_distance_m, target_rpe)
    select v_block, s.position, s.target_reps, s.target_seconds, s.target_percent, s.target_weight_kg,
      s.target_tempo, s.target_distance_m, s.target_rpe
    from public.workout_sets s where s.block_id = b.id;
  end loop;

  return p_new_id;
end $$;

-- Duplicating a block carries it too. Otherwise as in …_set_columns_coach_alerts.sql.
create or replace function public.duplicate_block(
  p_block uuid,
  p_new_id uuid default gen_random_uuid(),
  p_set_ids uuid[] default null
) returns uuid
language plpgsql set search_path = '' as $$
declare
  b public.workout_blocks;
  v_settings jsonb;
begin
  select * into b from public.workout_blocks where id = p_block;
  if not found then
    raise exception 'block % not found', p_block;
  end if;

  v_settings := b.settings;
  if b.settings ? 'group' and not exists (
    select 1 from public.workout_blocks o
    where o.workout_id = b.workout_id and o.id <> b.id and o.settings -> 'group' = b.settings -> 'group'
  ) then
    v_settings := b.settings - 'group';
  end if;

  update public.workout_blocks set position = position + 1
  where workout_id = b.workout_id and position > b.position;

  insert into public.workout_blocks (id, workout_id, position, type, title, body, exercise_id, max_kind, notes, settings)
  values (p_new_id, b.workout_id, b.position + 1, b.type, b.title, b.body, b.exercise_id, b.max_kind, b.notes, v_settings);

  insert into public.workout_sets (id, block_id, position, target_reps, target_seconds, target_percent, target_weight_kg,
    target_tempo, target_distance_m, target_rpe)
  select coalesce(p_set_ids[s.ord], gen_random_uuid()), p_new_id, s.position, s.target_reps, s.target_seconds,
    s.target_percent, s.target_weight_kg, s.target_tempo, s.target_distance_m, s.target_rpe
  from (
    select ws.*, row_number() over (order by ws.position, ws.created_at) as ord
    from public.workout_sets ws where ws.block_id = p_block
  ) s;

  return p_new_id;
end $$;

-- ---------- cardio ----------

-- Cardio exercises count time and distance rather than reps and weight. The app sets their columns up
-- that way when one is added (Min and Distance, no Weight); every column can still be changed.
alter table public.exercises drop constraint exercises_category_check;
alter table public.exercises add constraint exercises_category_check
  check (category in ('Legs', 'Chest', 'Back', 'Shoulders', 'Arms', 'Core', 'Full body', 'Cardio', 'Other'));

insert into public.exercises (owner_id, name, category, equipment, load_basis) values
  (null, 'Run', 'Cardio', 'bodyweight', 'total'),
  (null, 'Treadmill Run', 'Cardio', 'machine', 'total'),
  (null, 'Walk', 'Cardio', 'bodyweight', 'total'),
  (null, 'Rower', 'Cardio', 'machine', 'total'),
  (null, 'Bike', 'Cardio', 'machine', 'total'),
  (null, 'Assault Bike', 'Cardio', 'machine', 'total'),
  (null, 'Ski Erg', 'Cardio', 'machine', 'total'),
  (null, 'Stair Climber', 'Cardio', 'machine', 'total'),
  (null, 'Swim', 'Cardio', 'bodyweight', 'total'),
  (null, 'Jump Rope', 'Cardio', 'other', 'total'),
  (null, 'Sled Push', 'Cardio', 'other', 'total')
on conflict (owner_id, lower(name)) do nothing;

-- ---------- a coach adjusts sets while the client trains ----------

-- A workout you assigned to someone you still coach, before it's finished: planned, or being trained.
create function public.coach_can_edit_sets(p_block uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workout_blocks b
    join public.workouts w on w.id = b.workout_id
    where b.id = p_block and w.kind = 'workout' and w.status in ('planned', 'in_progress')
      and w.assigned_by = auth.uid() and w.owner_id in (select public.my_client_ids())
  )
$$;

-- Adding and removing sets stays as it was (until the client starts); changing them lasts until they finish.
drop policy "workout_sets: coach edits unstarted assignment" on public.workout_sets;
create policy "workout_sets: coach edits unfinished assignment" on public.workout_sets
  for update to authenticated using (public.coach_can_edit_sets(block_id)) with check (public.coach_can_edit_sets(block_id));

-- On someone else's sets, nothing logged or frozen is written, and the RPE they logged joins the guarded
-- columns. Once the client has started, a coach changes only the plan of a set not yet logged, and may
-- clear what an undone set had frozen (so the new plan is what gets frozen when it's logged).
create or replace function public.protect_client_sets() returns trigger
language plpgsql set search_path = '' as $$
declare
  plan_cols text[] := array['target_reps', 'target_seconds', 'target_percent', 'target_weight_kg', 'target_tempo',
    'target_distance_m', 'target_rpe', 'basis_max_kg', 'prescribed_load_kg', 'updated_at'];
  v_status text;
begin
  if current_user = 'authenticated' and new.owner_id is distinct from auth.uid() then
    select w.status into v_status
    from public.workout_blocks b join public.workouts w on w.id = b.workout_id
    where b.id = new.block_id;

    if tg_op = 'UPDATE' and v_status = 'in_progress' then
      if old.completed_at is not null then
        raise exception 'set_already_logged' using errcode = '42501';
      end if;
      if (to_jsonb(new) - plan_cols) is distinct from (to_jsonb(old) - plan_cols)
         or (new.basis_max_kg is not null and new.basis_max_kg is distinct from old.basis_max_kg)
         or (new.prescribed_load_kg is not null and new.prescribed_load_kg is distinct from old.prescribed_load_kg) then
        raise exception 'coach_edits_plan_only' using errcode = '42501';
      end if;
    elsif (tg_op = 'INSERT' and num_nonnulls(new.actual_reps, new.actual_seconds, new.actual_distance_m, new.actual_weight_kg,
             new.actual_rpe, new.completed_at, new.basis_max_kg, new.prescribed_load_kg) > 0)
       or (tg_op = 'UPDATE' and (new.actual_reps, new.actual_seconds, new.actual_distance_m, new.actual_weight_kg, new.actual_rpe,
             new.completed_at, new.basis_max_kg, new.prescribed_load_kg)
           is distinct from (old.actual_reps, old.actual_seconds, old.actual_distance_m, old.actual_weight_kg, old.actual_rpe,
             old.completed_at, old.basis_max_kg, old.prescribed_load_kg)) then
      raise exception 'coach_edits_plan_only' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- ---------- the client logs a coach's workout, the coach plans it ----------

-- A workout of yours that a coach you still have assigned: its plan is theirs. You log it (reps, time,
-- distance, RPE, the weight when they left it blank), move it to another day, finish it or skip it, but
-- its exercises, sets and targets are the coach's to change. Ending coaching hands the plan back.
create function public.coach_plan_locked(p_workout uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workouts w
    join public.coach_clients cc on cc.coach_id = w.assigned_by and cc.client_id = w.owner_id and cc.status = 'active'
    where w.id = p_workout and w.owner_id = auth.uid() and w.kind = 'workout' and w.assigned_by <> w.owner_id
  )
$$;

-- The guards act on writes from the app only, like the others: security definer functions (finishing,
-- assigning, starting and stopping programs, deleting an account) run as their owner and pass. Deleting
-- the whole workout is allowed, and by the time its blocks and sets go with it the workout is gone, so
-- the lookups find nothing to protect.
create function public.protect_coach_plan_workout() returns trigger
language plpgsql set search_path = '' as $$
declare
  keep text[] := array['status', 'started_at', 'completed_at', 'rpe', 'scheduled_for', 'scheduled_time', 'updated_at'];
begin
  if current_user = 'authenticated' and old.owner_id = auth.uid() and old.assigned_by is not null
     and (to_jsonb(new) - keep) is distinct from (to_jsonb(old) - keep)
     and public.coach_plan_locked(old.id) then
    raise exception 'coach_plan_locked' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger workouts_protect_plan before update on public.workouts
  for each row execute function public.protect_coach_plan_workout();

create function public.protect_coach_plan_blocks() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated'
     and ((tg_op <> 'DELETE' and public.coach_plan_locked(new.workout_id))
       or (tg_op <> 'INSERT' and public.coach_plan_locked(old.workout_id))) then
    raise exception 'coach_plan_locked' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create trigger workout_blocks_protect_plan before insert or update or delete on public.workout_blocks
  for each row execute function public.protect_coach_plan_blocks();

create function public.protect_coach_plan_sets() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' then
    if tg_op = 'INSERT' then
      if public.coach_plan_locked((select workout_id from public.workout_blocks where id = new.block_id)) then
        raise exception 'coach_plan_locked' using errcode = '42501';
      end if;
    elsif tg_op = 'DELETE' then
      if public.coach_plan_locked((select workout_id from public.workout_blocks where id = old.block_id)) then
        raise exception 'coach_plan_locked' using errcode = '42501';
      end if;
    elsif (new.block_id, new.position, new.target_reps, new.target_seconds, new.target_percent, new.target_weight_kg,
             new.target_tempo, new.target_distance_m, new.target_rpe)
          is distinct from (old.block_id, old.position, old.target_reps, old.target_seconds, old.target_percent,
             old.target_weight_kg, old.target_tempo, old.target_distance_m, old.target_rpe)
       and public.coach_plan_locked((select workout_id from public.workout_blocks where id = old.block_id)) then
      raise exception 'coach_plan_locked' using errcode = '42501';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create trigger workout_sets_protect_plan before insert or update or delete on public.workout_sets
  for each row execute function public.protect_coach_plan_sets();

-- ---------- the coach hears about a skipped workout or a stopped program ----------

-- A client took a workout their coach planned off their calendar before starting it: from the plan's ⋯,
-- Skip a day on a program, or the workout's own menu. The workout is gone, so the notification links to
-- the client's week instead of to it. The trigger's condition keeps out deletes made inside security
-- definer functions (stopping a program says so once, below; deleting an account says nothing).
create function public.notify_workout_skipped() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() = old.owner_id and public.coaches_actively(old.assigned_by, old.owner_id) then
    perform public.enqueue_notification(
      old.assigned_by,
      'client_activity',
      public.person_name(old.owner_id, 'Your client') || ' skipped ' || public.workout_title(old.title),
      case when old.scheduled_for is null then 'It''s off their plan.'
        else 'It was planned for ' || public.short_day(old.scheduled_for) || '.' end,
      '/coach/clients/' || old.owner_id || coalesce('?week=' || public.monday_of(old.scheduled_for), ''),
      'skipped:' || old.owner_id,
      'skipped:' || old.id
    );
  end if;
  return null;
end $$;

create trigger workouts_notify_skipped after delete on public.workouts
  for each row when (current_user = 'authenticated' and old.kind = 'workout' and old.status = 'planned'
    and old.assigned_by is not null and old.assigned_by <> old.owner_id)
  execute function public.notify_workout_skipped();

-- Stopping a run, as in …_programs.sql, and when the client stops one their coach started, the coach hears.
create or replace function public.stop_program_run(p_run uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  r public.program_runs;
  n int;
begin
  select * into r from public.program_runs where id = p_run for update;
  if not found or not (r.owner_id = auth.uid() or (r.assigned_by = auth.uid() and public.is_coach_of(r.owner_id))) then
    raise exception 'run_not_found';
  end if;

  delete from public.workouts where program_run_id = r.id and owner_id = r.owner_id and status = 'planned';
  get diagnostics n = row_count;
  update public.program_runs set ended_at = coalesce(ended_at, now()) where id = r.id;

  if auth.uid() = r.owner_id and r.assigned_by is not null and r.assigned_by <> r.owner_id
     and public.coaches_actively(r.assigned_by, r.owner_id) then
    perform public.enqueue_notification(
      r.assigned_by,
      'client_activity',
      public.person_name(r.owner_id, 'Your client') || ' stopped ' || r.title,
      case when n = 0 then 'Nothing was left to do on it.'
        when n = 1 then '1 upcoming workout came off their plan.'
        else n || ' upcoming workouts came off their plan.' end,
      '/coach/clients/' || r.owner_id,
      null,
      'run_stopped:' || r.id
    );
  end if;
  return n;
end $$;

revoke execute on function public.coach_can_edit_sets, public.coach_plan_locked from anon, public;
grant execute on function public.coach_can_edit_sets, public.coach_plan_locked to authenticated;
revoke execute on function public.notify_workout_skipped from public, anon, authenticated;

-- ---------- live updates ----------

-- A coach watching a client train, and the client seeing the coach's changes, through Realtime. A page
-- follows one row, its workout: any change to the workout's blocks or sets touches the workout's
-- updated_at (once per statement), so a single filtered subscription hears every insert, change and
-- delete beneath it. (Realtime can't filter delete events, so following the children directly would
-- miss those.) Templates aren't touched, so the library keeps its order. Postgres_changes events pass
-- through the same row-level security as reads.
create function public.touch_workouts_from_blocks() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.workouts set updated_at = now()
  where kind = 'workout' and id in (select workout_id from changed);
  return null;
end $$;

create function public.touch_workouts_from_sets() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.workouts set updated_at = now()
  where kind = 'workout' and id in (select b.workout_id from changed c join public.workout_blocks b on b.id = c.block_id);
  return null;
end $$;

create trigger workout_blocks_touch_insert after insert on public.workout_blocks
  referencing new table as changed for each statement execute function public.touch_workouts_from_blocks();
create trigger workout_blocks_touch_update after update on public.workout_blocks
  referencing new table as changed for each statement execute function public.touch_workouts_from_blocks();
create trigger workout_blocks_touch_delete after delete on public.workout_blocks
  referencing old table as changed for each statement execute function public.touch_workouts_from_blocks();
create trigger workout_sets_touch_insert after insert on public.workout_sets
  referencing new table as changed for each statement execute function public.touch_workouts_from_sets();
create trigger workout_sets_touch_update after update on public.workout_sets
  referencing new table as changed for each statement execute function public.touch_workouts_from_sets();
create trigger workout_sets_touch_delete after delete on public.workout_sets
  referencing old table as changed for each statement execute function public.touch_workouts_from_sets();

revoke execute on function public.touch_workouts_from_blocks, public.touch_workouts_from_sets from public, anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  if not (select puballtables from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'workouts') then
    alter publication supabase_realtime add table public.workouts;
  end if;
end $$;
