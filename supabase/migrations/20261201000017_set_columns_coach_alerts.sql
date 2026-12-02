-- Optional set columns (tempo, distance), and notifications for coaches: a client's program ending in
-- two weeks, a plan that has run out, missed workouts, and a client ending coaching. Purely additive:
-- older app versions never write the new columns and never see the new preferences.

-- ---------- optional set columns ----------

-- Which columns an exercise shows lives in workout_blocks.settings (tempo, time, distance, percent), next
-- to measure and group, so every copy carries it. Distance is stored in meters, like weights in kg, and
-- shown in meters or yards. Tempo is plan only ("3010", "31X1"); distance is planned and logged.
alter table public.workout_sets
  add column target_tempo text check (char_length(target_tempo) <= 16), -- PLAN
  add column target_distance_m numeric check (target_distance_m >= 0), -- PLAN
  add column actual_distance_m numeric check (actual_distance_m >= 0); -- ACTUAL

-- Copies carry the new plan columns. Otherwise as in …_workout_notes_time.sql.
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
      target_tempo, target_distance_m)
    select v_block, s.position, s.target_reps, s.target_seconds, s.target_percent, s.target_weight_kg,
      s.target_tempo, s.target_distance_m
    from public.workout_sets s where s.block_id = b.id;
  end loop;

  return p_new_id;
end $$;

-- Duplicating a block carries them too. Otherwise as in …_time_sets_rpe.sql.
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
    target_tempo, target_distance_m)
  select coalesce(p_set_ids[s.ord], gen_random_uuid()), p_new_id, s.position, s.target_reps, s.target_seconds,
    s.target_percent, s.target_weight_kg, s.target_tempo, s.target_distance_m
  from (
    select ws.*, row_number() over (order by ws.position, ws.created_at) as ord
    from public.workout_sets ws where ws.block_id = p_block
  ) s;

  return p_new_id;
end $$;

-- On someone else's sets, nothing logged or frozen is written: the logged distance joins the guarded columns.
create or replace function public.protect_client_sets() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and new.owner_id is distinct from auth.uid() then
    if (tg_op = 'INSERT' and num_nonnulls(new.actual_reps, new.actual_seconds, new.actual_distance_m, new.actual_weight_kg,
          new.completed_at, new.basis_max_kg, new.prescribed_load_kg) > 0)
       or (tg_op = 'UPDATE' and (new.actual_reps, new.actual_seconds, new.actual_distance_m, new.actual_weight_kg, new.completed_at,
             new.basis_max_kg, new.prescribed_load_kg)
           is distinct from (old.actual_reps, old.actual_seconds, old.actual_distance_m, old.actual_weight_kg, old.completed_at,
             old.basis_max_kg, old.prescribed_load_kg)) then
      raise exception 'coach_edits_plan_only' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

-- ---------- coach notifications ----------

-- Two new kinds, each with its own switch: planning reminders (a program ending, a plan run out) and
-- missed workouts. A client ending coaching is client activity, like joining.
alter table public.notification_prefs
  add column planning_reminders boolean not null default true,
  add column missed_workouts boolean not null default true;

alter table public.notifications drop constraint notifications_category_check;
alter table public.notifications add constraint notifications_category_check
  check (category in ('reminder', 'nudge', 'coach_updates', 'comments', 'client_activity', 'planning', 'missed'));

create or replace function public.wants_notification(p_user uuid, p_category text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case p_category
      when 'reminder' then p.reminders
      when 'nudge' then p.nudge_after_days is not null
      when 'coach_updates' then p.coach_updates
      when 'comments' then p.comments
      when 'client_activity' then p.client_activity
      when 'planning' then p.planning_reminders
      when 'missed' then p.missed_workouts
      else true
    end
    from public.notification_prefs p where p.user_id = p_user
  ), true)
$$;

-- The Monday of a date's week, for links that open a calendar on it.
create function public.monday_of(p_day date) returns date
language sql immutable set search_path = '' as $$ select p_day - (extract(isodow from p_day)::int - 1) $$;

-- Queues what falls due for coaches by p_now, at 9:00 in the coach's time zone (a 15-minute window, like
-- the nudges, so a late run still sends; dedupe keys so overlapping runs don't send twice). Only while
-- the coach still coaches the client.
--  * Program ending: a program the coach started for a client ends in two weeks, and nothing the coach
--    planned comes after it yet. A program shorter than that is reminded the first morning it's within
--    two weeks. Once per run.
--  * Plan run out: the last workout the coach put on the client's calendar was yesterday, and nothing at
--    all is planned from today. Once per plan end, so extending the plan resets it.
--  * Missed: a workout the coach assigned (one of a program included) whose day has passed in the
--    client's time zone without being started. One notification per client and day, at most two days
--    late, so nothing older is dug up.
create function public.queue_coach_alerts(p_now timestamptz default now()) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_left int;
begin
  for r in
    select cc.coach_id, cc.client_id, run.id as run_id, run.title, l.today,
      run.start_date + run.week_count * 7 - 1 as last_day
    from public.coach_clients cc
    join public.notification_prefs p on p.user_id = cc.coach_id
    cross join lateral (select (p_now at time zone p.timezone)::date as today, (p_now at time zone p.timezone)::time as now_local) l
    join public.program_runs run on run.owner_id = cc.client_id and run.assigned_by = cc.coach_id and run.ended_at is null
    where cc.status = 'active' and p.planning_reminders
      and l.now_local - time '09:00' >= interval '0' and l.now_local - time '09:00' < interval '15 minutes'
      and (run.start_date + run.week_count * 7 - 1) - l.today between 1 and 14
      and exists (select 1 from public.push_devices d where d.user_id = cc.coach_id)
      and not exists (
        select 1 from public.workouts w
        where w.owner_id = cc.client_id and w.kind = 'workout' and w.assigned_by = cc.coach_id
          and w.scheduled_for > run.start_date + run.week_count * 7 - 1
      )
  loop
    v_left := r.last_day - r.today;
    perform public.enqueue_notification(r.coach_id, 'planning',
      public.person_name(r.client_id, 'Your client') || '''s program ends in '
        || case when v_left = 14 then '2 weeks' when v_left = 7 then '1 week' when v_left = 1 then '1 day' else v_left || ' days' end,
      r.title || ' · last day ' || public.short_day(r.last_day) || '. Time to plan what''s next.',
      '/coach/clients/' || r.client_id || '?week=' || (r.last_day + 1),
      'plan:' || r.client_id, 'program_ending:' || r.run_id, p_now);
  end loop;

  for r in
    select cc.coach_id, cc.client_id, pe.last_day
    from public.coach_clients cc
    join public.notification_prefs p on p.user_id = cc.coach_id
    cross join lateral (select (p_now at time zone p.timezone)::date as today, (p_now at time zone p.timezone)::time as now_local) l
    cross join lateral (
      select max(w.scheduled_for) as last_day from public.workouts w
      where w.owner_id = cc.client_id and w.kind = 'workout' and w.assigned_by = cc.coach_id
    ) pe
    where cc.status = 'active' and p.planning_reminders
      and l.now_local - time '09:00' >= interval '0' and l.now_local - time '09:00' < interval '15 minutes'
      and pe.last_day = l.today - 1
      and exists (select 1 from public.push_devices d where d.user_id = cc.coach_id)
      and not exists (
        select 1 from public.workouts w
        where w.owner_id = cc.client_id and w.kind = 'workout' and w.status in ('planned', 'in_progress') and w.scheduled_for >= l.today
      )
  loop
    perform public.enqueue_notification(r.coach_id, 'planning',
      public.person_name(r.client_id, 'Your client') || ' has nothing planned',
      'The plan you made ended yesterday. Tap to add what''s next.',
      '/coach/clients/' || r.client_id,
      'plan:' || r.client_id, 'plan_out:' || r.coach_id || ':' || r.client_id || ':' || r.last_day, p_now);
  end loop;

  for r in
    select cc.coach_id, cc.client_id, w.scheduled_for as day, count(*) as n,
      (array_agg(w.id order by w.scheduled_time nulls last, w.created_at, w.id))[1] as first_id,
      array_agg(public.workout_title(w.title) order by w.scheduled_time nulls last, w.created_at, w.id) as titles
    from public.coach_clients cc
    join public.notification_prefs p on p.user_id = cc.coach_id
    left join public.notification_prefs cp on cp.user_id = cc.client_id
    cross join lateral (
      select (p_now at time zone p.timezone)::date as today, (p_now at time zone p.timezone)::time as now_local,
        (p_now at time zone coalesce(cp.timezone, p.timezone))::date as client_today
    ) l
    join public.workouts w on w.owner_id = cc.client_id and w.kind = 'workout' and w.assigned_by = cc.coach_id
      and w.status = 'planned' and w.scheduled_for between l.today - 2 and l.today - 1 and w.scheduled_for < l.client_today
    where cc.status = 'active' and p.missed_workouts
      and l.now_local - time '09:00' >= interval '0' and l.now_local - time '09:00' < interval '15 minutes'
      and exists (select 1 from public.push_devices d where d.user_id = cc.coach_id)
    group by cc.coach_id, cc.client_id, w.scheduled_for
  loop
    perform public.enqueue_notification(r.coach_id, 'missed',
      public.person_name(r.client_id, 'Your client') || ' missed '
        || case when r.n = 1 then r.titles[1] else r.n || ' workouts' end,
      public.short_day(r.day) || case when r.n = 1 then '. It wasn''t started.' else ' · ' || array_to_string(r.titles, ', ') end,
      case when r.n = 1 then '/w/' || r.first_id else '/coach/clients/' || r.client_id || '?week=' || public.monday_of(r.day) end,
      'missed:' || r.client_id, 'missed:' || r.coach_id || ':' || r.client_id || ':' || r.day, p_now,
      case when r.n = 1 then r.first_id end);
  end loop;
end $$;

-- A client ended coaching (the coach ending it needs no telling).
create function public.notify_coaching_ended() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() = new.client_id then
    perform public.enqueue_notification(
      new.coach_id,
      'client_activity',
      public.person_name(new.client_id, 'A client') || ' ended coaching with you',
      'You can''t see their journal anymore. Workouts you assigned stay with them.',
      '/coach/clients'
    );
  end if;
  return null;
end $$;

create trigger coach_clients_notify_ended after update of status on public.coach_clients
  for each row when (old.status = 'active' and new.status = 'ended')
  execute function public.notify_coaching_ended();

-- Every minute: as before, plus the coaches' alerts.
create or replace function public.run_push_jobs() returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_secret text;
begin
  perform public.queue_due_reminders(now());
  perform public.queue_coach_alerts(now());
  delete from public.notifications where created_at < now() - interval '30 days';

  if not exists (
    select 1 from public.notifications
    where sent_at is null and send_after <= now() and (claimed_at is null or claimed_at < now() - interval '5 minutes')
  ) then
    return;
  end if;

  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'push_dispatch_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_dispatch_secret';
  if v_url is null or v_secret is null then
    return;
  end if;

  perform net.http_post(
    url := v_url,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret),
    timeout_milliseconds := 30000
  );
end $$;

revoke execute on function public.monday_of, public.queue_coach_alerts, public.notify_coaching_ended
  from public, anon, authenticated;
