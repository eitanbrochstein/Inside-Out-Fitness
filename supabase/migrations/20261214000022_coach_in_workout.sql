-- A coach steps into a workout their client is training: one the coach assigned, or one of the client's
-- own. While it's under way the coach changes anything in it, as the host of a live session does: the
-- plan, the log, the notes, finishing it. The client's own rights don't change. And the phones on one
-- workout hear each other's edits at once, over a private Realtime channel per workout.
--
-- Older app versions keep working: this only lets a coach do more, and keeps every function's arguments.

-- ---------- a coach in a client's workout ----------

-- As in …_live_sessions.sql, and an active coach of the owner while the workout is under way. Every
-- host policy and guard asks this, so the coach gets the host's rights (and the guards step aside for
-- them) while what makes the workout whose stays fixed (protect_live_workout). The owner's own access is
-- untouched: the new branch is for someone else's workout only, so coach_plan_locked and the notes
-- guards still apply to a client on their coach's plan.
create or replace function public.live_edit_ok(p_workout uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workouts w
    join public.live_sessions s on s.id = w.live_session_id
    where w.id = p_workout and w.kind = 'workout' and w.status <> 'completed' and s.ended_at is null
      and w.assigned_by = s.host_id
      and public.coaches_actively(s.host_id, w.owner_id)
      and (select auth.uid()) in (s.host_id, w.owner_id)
  ) or exists (
    select 1 from public.workouts w
    where w.id = p_workout and w.kind = 'workout' and w.status = 'in_progress'
      and w.owner_id <> (select auth.uid())
      and public.coaches_actively((select auth.uid()), w.owner_id)
  )
$$;

-- The coach who assigned a workout doesn't need telling it's finished when they finished it themselves.
-- Otherwise as in …_live_sessions.sql.
drop trigger workouts_notify_finished on public.workouts;
create trigger workouts_notify_finished after update of status on public.workouts
  for each row when (old.status <> 'completed' and new.status = 'completed' and new.kind = 'workout'
    and new.assigned_by is not null and new.assigned_by <> new.owner_id and new.live_session_id is null
    and auth.uid() is distinct from new.assigned_by)
  execute function public.notify_workout_finished();

-- ---------- a live copy keeps its template's name ----------

-- As in …_live_sessions.sql, but a copy of a template keeps the template's title: the session's name
-- names the session only, so a workout's name always matches what's in it. A blank page still takes the
-- session's name.
create or replace function public.live_add(p_session uuid, p_client uuid, p_day date) returns uuid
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
    title = case when s.source_template_id is null then coalesce(nullif(btrim(s.title), ''), title) else title end,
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

-- ---------- private channels: one per workout ----------

-- A workout's channel is "workout:<id>". Whoever can see the workout as it changes listens to it (its
-- owner, or an active coach of theirs); whoever can change it right now sends edits on it. The database
-- stays the record: a page refetches once an edit it heard about is saved.

-- The workout a channel is about, or null for any other topic.
create function public.workout_topic_id(p_topic text) returns uuid
language sql immutable set search_path = '' as $$
  select case when p_topic ~* '^workout:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then substr(p_topic, 9)::uuid end
$$;

create function public.can_follow_workout(p_workout uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workouts w
    where w.id = p_workout
      and (w.owner_id = (select auth.uid()) or public.coaches_actively((select auth.uid()), w.owner_id))
  )
$$;

create function public.can_edit_workout(p_workout uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workouts w where w.id = p_workout and w.owner_id = (select auth.uid()))
    or public.coach_can_edit(p_workout)
    or public.live_edit_ok(p_workout)
$$;

revoke execute on function public.workout_topic_id, public.can_follow_workout, public.can_edit_workout from anon, public;
grant execute on function public.workout_topic_id, public.can_follow_workout, public.can_edit_workout to authenticated;

create policy "workout channels: followers listen" on realtime.messages
  for select to authenticated using (
    realtime.messages.extension in ('broadcast', 'presence')
    and public.can_follow_workout(public.workout_topic_id((select realtime.topic())))
  );

create policy "workout channels: editors send" on realtime.messages
  for insert to authenticated with check (
    realtime.messages.extension = 'broadcast'
    and public.can_edit_workout(public.workout_topic_id((select realtime.topic())))
  );
