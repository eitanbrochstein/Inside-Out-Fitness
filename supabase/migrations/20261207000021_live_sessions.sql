-- Live sessions: a coach trains one client or a group at once, at the gym. Each person trains their own
-- copy of the session's workout (a template's, loads from their own maxes, or a blank one), and while the
-- session is open the coach and that person can both change anything in it: the plan, the log, the notes.
-- Ending the session finishes everyone who trained and takes the no-shows off it; the usual rules
-- (a coach's plan is theirs, a client's log is theirs) apply again from then on.
--
-- Sessions are read by their host only. A participant's page knows it's live from its own workout row
-- (live_session_id, not yet completed, their coach still coaching them). Everything that changes a
-- session goes through the functions below.

-- ---------- sessions ----------

create table public.live_sessions (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null default '',
  source_template_id uuid references public.workouts (id) on delete set null,
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One open session per coach: Coach Home leads back to it, and forgotten ones don't pile up.
create unique index live_sessions_one_open on public.live_sessions (host_id) where ended_at is null;

create trigger live_sessions_updated_at before update on public.live_sessions
  for each row execute function public.set_updated_at();

alter table public.live_sessions enable row level security;
create policy "live_sessions: host reads" on public.live_sessions
  for select to authenticated using (host_id = (select auth.uid()));
revoke all on public.live_sessions from anon, authenticated;
grant select on public.live_sessions to authenticated;

-- Each participant's workout. Kept after the session ends, as a record that it was trained live.
alter table public.workouts add column live_session_id uuid references public.live_sessions (id) on delete set null;
create index workouts_live_session on public.workouts (live_session_id) where live_session_id is not null;

-- ---------- who may change a live workout ----------

-- A workout in an open session, not yet finished, whose host still coaches its owner: the host and the
-- owner both change anything in it. Security definer so policies on blocks and sets can ask without
-- recursing through RLS. Inside a statement it sees the row as it was, so finishing one passes.
create function public.live_edit_ok(p_workout uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workouts w
    join public.live_sessions s on s.id = w.live_session_id
    where w.id = p_workout and w.kind = 'workout' and w.status <> 'completed' and s.ended_at is null
      and w.assigned_by = s.host_id
      and public.coaches_actively(s.host_id, w.owner_id)
      and (select auth.uid()) in (s.host_id, w.owner_id)
  )
$$;

create function public.live_edit_ok_block(p_block uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.live_edit_ok((select workout_id from public.workout_blocks where id = p_block))
$$;

revoke execute on function public.live_edit_ok, public.live_edit_ok_block from anon, public;
grant execute on function public.live_edit_ok, public.live_edit_ok_block to authenticated;

-- The host's access, beside the owner's own. (The owner already has "owner all".)
create policy "workouts: host edits live workout" on public.workouts
  for update to authenticated using (public.live_edit_ok(id)) with check (public.live_edit_ok(id));

create policy "workout_blocks: host adds to live workout" on public.workout_blocks
  for insert to authenticated with check (public.live_edit_ok(workout_id));
create policy "workout_blocks: host edits live workout" on public.workout_blocks
  for update to authenticated using (public.live_edit_ok(workout_id)) with check (public.live_edit_ok(workout_id));
create policy "workout_blocks: host removes from live workout" on public.workout_blocks
  for delete to authenticated using (public.live_edit_ok(workout_id));

create policy "workout_sets: host adds to live workout" on public.workout_sets
  for insert to authenticated with check (public.live_edit_ok_block(block_id));
create policy "workout_sets: host edits live workout" on public.workout_sets
  for update to authenticated using (public.live_edit_ok_block(block_id)) with check (public.live_edit_ok_block(block_id));
create policy "workout_sets: host removes from live workout" on public.workout_sets
  for delete to authenticated using (public.live_edit_ok_block(block_id));

-- ---------- the guards step aside while live ----------

-- As in …_live_coaching_rpe_cardio.sql, and a live workout's plan is the client's to change too.
create or replace function public.coach_plan_locked(p_workout uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workouts w
    join public.coach_clients cc on cc.coach_id = w.assigned_by and cc.client_id = w.owner_id and cc.status = 'active'
    where w.id = p_workout and w.owner_id = auth.uid() and w.kind = 'workout' and w.assigned_by <> w.owner_id
  ) and not public.live_edit_ok(p_workout)
$$;

-- As in …_workout_notes_time.sql, and the host changes anything in a live workout.
create or replace function public.protect_client_workout() returns trigger
language plpgsql set search_path = '' as $$
declare
  keep text[] := array['title', 'subtitle', 'notes', 'scheduled_for', 'scheduled_time', 'updated_at'];
begin
  if current_user = 'authenticated' and old.owner_id is distinct from auth.uid()
     and (to_jsonb(new) - keep) is distinct from (to_jsonb(old) - keep)
     and not public.live_edit_ok(old.id) then
    raise exception 'coach_edits_plan_only' using errcode = '42501';
  end if;
  return new;
end $$;

-- As in …_live_coaching_rpe_cardio.sql, and the host logs, un-logs and freezes sets in a live workout.
create or replace function public.protect_client_sets() returns trigger
language plpgsql set search_path = '' as $$
declare
  plan_cols text[] := array['target_reps', 'target_seconds', 'target_percent', 'target_weight_kg', 'target_tempo',
    'target_distance_m', 'target_rpe', 'basis_max_kg', 'prescribed_load_kg', 'updated_at'];
  v_status text;
begin
  if current_user = 'authenticated' and new.owner_id is distinct from auth.uid()
     and not public.live_edit_ok_block(new.block_id) then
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

-- As in …_workout_notes_time.sql: the coach's notes are theirs, except in a live workout.
create or replace function public.protect_coach_workout_notes() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and old.owner_id = auth.uid()
     and old.assigned_by is not null and old.assigned_by <> old.owner_id
     and new.notes is distinct from old.notes
     and not public.live_edit_ok(old.id) then
    raise exception 'coach_note_locked' using errcode = '42501';
  end if;
  return new;
end $$;

create or replace function public.protect_coach_block_notes() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and new.notes is distinct from old.notes and exists (
    select 1 from public.workouts w
    where w.id = old.workout_id and w.owner_id = auth.uid()
      and w.assigned_by is not null and w.assigned_by <> w.owner_id
  ) and not public.live_edit_ok(old.workout_id) then
    raise exception 'coach_note_locked' using errcode = '42501';
  end if;
  return new;
end $$;

-- With the guards aside, what makes a workout live and whose it is stays fixed: the app never sets
-- live_session_id (only the functions below do), and while live neither side moves the workout to
-- someone else, makes it a template, or takes it off the coach or a program.
create function public.protect_live_workout() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' then
    if tg_op = 'INSERT' then
      if new.live_session_id is not null then
        raise exception 'live_session_locked' using errcode = '42501';
      end if;
    elsif new.live_session_id is distinct from old.live_session_id
       or ((new.owner_id, new.kind, new.assigned_by, new.assigned_at, new.program_id, new.program_day, new.program_run_id,
             new.source_workout_id)
           is distinct from (old.owner_id, old.kind, old.assigned_by, old.assigned_at, old.program_id, old.program_day,
             old.program_run_id, old.source_workout_id)
         and public.live_edit_ok(old.id)) then
      raise exception 'live_session_locked' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger workouts_protect_live before insert or update on public.workouts
  for each row execute function public.protect_live_workout();

-- ---------- notifications ----------

-- The live invite stands in for "assigned"; the coach ends the session, so "finished" would be noise;
-- leaving a session isn't skipping a workout. A participant taken off a session keeps it as an ordinary
-- assignment, and finishing that one tells the coach as usual.
drop trigger workouts_notify_assigned_insert on public.workouts;
create trigger workouts_notify_assigned_insert after insert on public.workouts
  for each row when (new.kind = 'workout' and new.assigned_by is not null and new.assigned_by <> new.owner_id
    and new.program_run_id is null and new.live_session_id is null)
  execute function public.notify_workout_assigned();

drop trigger workouts_notify_assigned_update on public.workouts;
create trigger workouts_notify_assigned_update after update of assigned_by on public.workouts
  for each row when (old.assigned_by is null and new.kind = 'workout' and new.assigned_by is not null
    and new.assigned_by <> new.owner_id and new.program_run_id is null and new.live_session_id is null)
  execute function public.notify_workout_assigned();

drop trigger workouts_notify_finished on public.workouts;
create trigger workouts_notify_finished after update of status on public.workouts
  for each row when (old.status <> 'completed' and new.status = 'completed' and new.kind = 'workout'
    and new.assigned_by is not null and new.assigned_by <> new.owner_id and new.live_session_id is null)
  execute function public.notify_workout_finished();

drop trigger workouts_notify_skipped on public.workouts;
create trigger workouts_notify_skipped after delete on public.workouts
  for each row when (current_user = 'authenticated' and old.kind = 'workout' and old.status = 'planned'
    and old.assigned_by is not null and old.assigned_by <> old.owner_id and old.live_session_id is null)
  execute function public.notify_workout_skipped();

-- ---------- live updates ----------

-- The host's session page follows its row and the workouts in it. Realtime can't filter delete events,
-- so a participant's workout going away touches the session instead. Once per statement, after the
-- foreign keys' own actions: per row, a second touch of the same session would re-check its template
-- reference while a template deleted in the same statement still awaits its "set null".
create function public.touch_live_session() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.live_sessions s set updated_at = now()
  where s.id in (select g.live_session_id from gone g where g.live_session_id is not null);
  return null;
end $$;

create trigger workouts_touch_live after delete on public.workouts
  referencing old table as gone
  for each statement execute function public.touch_live_session();

-- ---------- running a session ----------

-- Puts one client in a session: their copy of its workout (the template's, or a blank page with the
-- session's title), stamped the coach's and the session's in one update so the "assigned" notification
-- stays out of it, and started if the session already is. No time of day, so no reminder follows the
-- invite. A client already in the session is skipped (null). Called by the functions below only.
create function public.live_add(p_session uuid, p_client uuid, p_day date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  s public.live_sessions;
  v_id uuid;
begin
  select * into s from public.live_sessions where id = p_session;
  if exists (select 1 from public.workouts where live_session_id = s.id and owner_id = p_client) then
    return null;
  end if;

  if s.source_template_id is not null then
    v_id := public.copy_workout(s.source_template_id, 'workout', p_client, p_day);
  else
    v_id := gen_random_uuid();
    insert into public.workouts (id, owner_id, kind, title, scheduled_for) values (v_id, p_client, 'workout', '', p_day);
  end if;

  update public.workouts
  set assigned_by = s.host_id, assigned_at = now(), live_session_id = s.id, scheduled_time = null,
    title = coalesce(nullif(btrim(s.title), ''), title),
    status = case when s.started_at is not null then 'in_progress' else status end,
    started_at = case when s.started_at is not null then now() else started_at end
  where id = v_id;

  perform public.enqueue_notification(
    p_client,
    'coach_updates',
    public.person_name(s.host_id, 'Your coach') || ' started a live workout',
    'Tap to join' || coalesce(': ' || nullif(btrim(s.title), ''), '') || '.',
    '/w/' || v_id,
    'live:' || s.id,
    'live:' || v_id,
    now(),
    v_id
  );
  return v_id;
end $$;

-- A coach goes live with some of their clients, from one of their templates or a blank page (no
-- template). The day is the coach's today, from their device. The new id can come from the app, to open
-- the session at once.
create function public.create_live_session(
  p_client_ids uuid[],
  p_scheduled_for date,
  p_template uuid default null,
  p_title text default null,
  p_new_id uuid default gen_random_uuid()
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  c uuid;
  v_title text;
begin
  if not coalesce((select is_coach from public.profiles where id = auth.uid()), false) then
    raise exception 'not_a_coach';
  end if;
  if coalesce(cardinality(p_client_ids), 0) = 0 then
    raise exception 'no_participants';
  end if;
  if p_template is not null then
    select title into v_title from public.workouts where id = p_template and owner_id = auth.uid() and kind = 'template';
    if not found then
      raise exception 'template_not_found';
    end if;
  end if;
  foreach c in array p_client_ids loop
    if not public.is_coach_of(c) then
      raise exception 'not_your_client';
    end if;
  end loop;
  if exists (select 1 from public.live_sessions where host_id = auth.uid() and ended_at is null) then
    raise exception 'live_session_active';
  end if;

  insert into public.live_sessions (id, host_id, title, source_template_id)
  values (p_new_id, auth.uid(), coalesce(nullif(btrim(p_title), ''), nullif(btrim(v_title), ''), 'Live workout'), p_template);

  foreach c in array p_client_ids loop
    perform public.live_add(p_new_id, c, p_scheduled_for);
  end loop;
  return p_new_id;
end $$;

-- More people join an open session. Those already in it are skipped.
create function public.add_live_participants(p_session uuid, p_client_ids uuid[], p_scheduled_for date) returns setof uuid
language plpgsql security definer set search_path = '' as $$
declare
  s public.live_sessions;
  c uuid;
  v_id uuid;
begin
  select * into s from public.live_sessions where id = p_session and host_id = auth.uid() and ended_at is null for update;
  if not found then
    raise exception 'session_not_found';
  end if;
  foreach c in array coalesce(p_client_ids, '{}') loop
    if not public.is_coach_of(c) then
      raise exception 'not_your_client';
    end if;
    v_id := public.live_add(s.id, c, p_scheduled_for);
    if v_id is not null then
      return next v_id;
    end if;
  end loop;
  update public.live_sessions set updated_at = now() where id = s.id;
end $$;

-- Takes someone off an open session: the host, or the participant leaving. With nothing logged their
-- workout goes ('removed'); otherwise it stays theirs as an ordinary assignment ('detached').
create function public.remove_live_participant(p_workout uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  w public.workouts;
  s public.live_sessions;
begin
  select * into w from public.workouts where id = p_workout;
  if found and w.live_session_id is not null then
    select * into s from public.live_sessions where id = w.live_session_id for update;
  end if;
  if s.id is null or s.ended_at is not null
     or not (w.owner_id = auth.uid() or (s.host_id = auth.uid() and public.is_coach_of(w.owner_id))) then
    raise exception 'participant_not_found';
  end if;

  if w.status <> 'completed' and not exists (
    select 1 from public.workout_sets ws join public.workout_blocks b on b.id = ws.block_id
    where b.workout_id = w.id and ws.completed_at is not null
  ) then
    delete from public.workouts where id = w.id;
    return 'removed';
  end if;

  update public.workouts set live_session_id = null where id = w.id;
  update public.live_sessions set updated_at = now() where id = s.id;
  return 'detached';
end $$;

-- Everyone starts together: every participant's workout not yet started is under way from now.
create function public.start_live_session(p_session uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  s public.live_sessions;
begin
  select * into s from public.live_sessions where id = p_session and host_id = auth.uid() and ended_at is null for update;
  if not found then
    raise exception 'session_not_found';
  end if;
  update public.live_sessions set started_at = coalesce(started_at, now()) where id = s.id returning * into s;
  update public.workouts w set status = 'in_progress', started_at = now()
  where w.live_session_id = s.id and w.status = 'planned' and public.coaches_actively(s.host_id, w.owner_id);
  return s.started_at;
end $$;

-- The coach ends the session: whoever logged nothing comes off it (their workout goes), everyone else's
-- workout is finished as finish_workout does, freezing percent loads the app worked out for each person
-- from their own maxes. Workouts of anyone no longer coached are theirs, and left alone.
create function public.end_live_session(p_session uuid, p_freezes jsonb default '[]') returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.live_sessions;
  v_id uuid;
begin
  select * into s from public.live_sessions where id = p_session and host_id = auth.uid() and ended_at is null for update;
  if not found then
    raise exception 'session_not_found';
  end if;

  delete from public.workouts w
  where w.live_session_id = s.id and w.status <> 'completed' and public.coaches_actively(s.host_id, w.owner_id)
    and not exists (
      select 1 from public.workout_sets ws join public.workout_blocks b on b.id = ws.block_id
      where b.workout_id = w.id and ws.completed_at is not null
    );

  for v_id in
    select w.id from public.workouts w
    where w.live_session_id = s.id and w.status <> 'completed' and public.coaches_actively(s.host_id, w.owner_id)
  loop
    perform public.finish_workout(v_id, coalesce(p_freezes, '[]'::jsonb));
  end loop;

  update public.live_sessions set ended_at = now() where id = s.id;
end $$;

revoke execute on function public.create_live_session, public.add_live_participants, public.remove_live_participant,
  public.start_live_session, public.end_live_session from anon, public;
grant execute on function public.create_live_session, public.add_live_participants, public.remove_live_participant,
  public.start_live_session, public.end_live_session to authenticated;
revoke execute on function public.live_add, public.touch_live_session from public, anon, authenticated;

-- ---------- Realtime ----------

do $$
begin
  if not (select puballtables from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'live_sessions') then
    alter publication supabase_realtime add table public.live_sessions;
  end if;
end $$;
