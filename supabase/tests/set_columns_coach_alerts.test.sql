-- Optional set columns: tempo and distance ride along on every copy, and a coach plans them but never
-- logs a distance. Coach alerts: a program ending in two weeks, a plan run out, missed workouts and a
-- client ending coaching reach the coach once, at 9:00 in their time zone, while they still coach them.
begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

-- C = coach (New York), A = C's client (Los Angeles), B = C's client with no device or settings.
insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', 'cccccccc-0000-4000-8000-0000000000c0', 'authenticated', 'authenticated', 'c@test.local'),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-0000000000a0', 'authenticated', 'authenticated', 'a@test.local'),
  ('00000000-0000-0000-0000-000000000000', 'bbbbbbbb-0000-4000-8000-0000000000b0', 'authenticated', 'authenticated', 'b@test.local');
update public.profiles set is_coach = true, display_name = 'Casey' where id = 'cccccccc-0000-4000-8000-0000000000c0';
update public.profiles set display_name = 'Alex' where id = 'aaaaaaaa-0000-4000-8000-0000000000a0';
update public.profiles set display_name = 'Bo' where id = 'bbbbbbbb-0000-4000-8000-0000000000b0';
insert into public.coach_clients (coach_id, client_id) values
  ('cccccccc-0000-4000-8000-0000000000c0', 'aaaaaaaa-0000-4000-8000-0000000000a0'),
  ('cccccccc-0000-4000-8000-0000000000c0', 'bbbbbbbb-0000-4000-8000-0000000000b0');

create function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.n_count(p uuid, p_category text default null) returns bigint
language sql security definer as $$
  select count(*) from public.notifications where user_id = p and (p_category is null or category = p_category)
$$;
create function pg_temp.n_key(p uuid, p_key text) returns text
language sql security definer as $$
  select string_agg((title, body, url)::text, ' | ' order by created_at, dedupe_key)
  from public.notifications where user_id = p and dedupe_key like p_key || '%'
$$;
-- A block's first set, read past RLS.
create function pg_temp.set_of(p_workout uuid) returns public.workout_sets
language sql security definer as $$
  select s.* from public.workout_sets s join public.workout_blocks b on b.id = s.block_id
  where b.workout_id = p_workout order by b.position, s.position limit 1
$$;

set local role authenticated;

-- ---------- set columns ----------

select pg_temp.as_user('cccccccc-0000-4000-8000-0000000000c0');
select lives_ok($$ select public.register_push_device('android', 'fcm-token-c', null, 'America/New_York') $$, 'the coach has a phone');
insert into public.workouts (id, kind, title) values ('c0000000-0000-4000-8000-00000000000f', 'template', 'Sled day');
insert into public.workout_blocks (id, workout_id, position, type, exercise_id, settings)
values ('c0000000-0000-4000-8000-0000000000b1', 'c0000000-0000-4000-8000-00000000000f', 0, 'exercise',
  (select id from public.exercises where owner_id is null order by name limit 1), '{"tempo": true, "distance": "yd", "percent": false}');
insert into public.workout_sets (block_id, position, target_tempo, target_distance_m, target_weight_kg)
values ('c0000000-0000-4000-8000-0000000000b1', 0, '31X1', 36.576, 90);

select lives_ok($$ select public.copy_workout('c0000000-0000-4000-8000-00000000000f', 'template', auth.uid(), null, 'c0000000-0000-4000-8000-0000000000f2') $$,
  'a template with tempo and distance is copied');
select is((select (s.target_tempo, s.target_distance_m)::text from pg_temp.set_of('c0000000-0000-4000-8000-0000000000f2') s), '(31X1,36.576)',
  'and the copy keeps both');
select is((select settings from public.workout_blocks where workout_id = 'c0000000-0000-4000-8000-0000000000f2'),
  '{"tempo": true, "distance": "yd", "percent": false}'::jsonb, 'and which columns show');
select lives_ok($$ select public.duplicate_block('c0000000-0000-4000-8000-0000000000b1') $$, 'a block is duplicated');
select is((select count(*) from public.workout_sets s join public.workout_blocks b on b.id = s.block_id
  where b.workout_id = 'c0000000-0000-4000-8000-00000000000f' and s.target_tempo = '31X1' and s.target_distance_m = 36.576), 2::bigint,
  'and the duplicate keeps them too');
select throws_ok($$ update public.workout_sets set target_tempo = repeat('1', 17) where block_id = 'c0000000-0000-4000-8000-0000000000b1' $$,
  '23514', null, 'a tempo is short');
select throws_ok($$ update public.workout_sets set target_distance_m = -1 where block_id = 'c0000000-0000-4000-8000-0000000000b1' $$,
  '23514', null, 'and a distance isn''t negative');

-- Assigned: the client's copy has them, the coach can change the plan but not log a distance.
select set_config('test.w', (select public.assign_template('c0000000-0000-4000-8000-00000000000f',
  array['aaaaaaaa-0000-4000-8000-0000000000a0']::uuid[], '2026-11-20') limit 1)::text, true);
select is((select (s.target_tempo, s.target_distance_m)::text from pg_temp.set_of(current_setting('test.w')::uuid) s), '(31X1,36.576)',
  'an assigned copy carries tempo and distance');
select isnt_empty($$ update public.workout_sets set target_tempo = '2020', target_distance_m = 20
  where id = (select id from pg_temp.set_of(current_setting('test.w')::uuid)) returning id $$, 'the coach changes them before it''s started');
select throws_ok($$ update public.workout_sets set actual_distance_m = 20 where id = (select id from pg_temp.set_of(current_setting('test.w')::uuid)) $$,
  '42501', 'coach_edits_plan_only', 'but can''t log a distance');
select throws_ok($$ insert into public.workout_sets (block_id, target_distance_m, actual_distance_m)
  values ((select block_id from pg_temp.set_of(current_setting('test.w')::uuid)), 20, 20) $$,
  '42501', 'coach_edits_plan_only', 'or plant a logged one');
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-0000000000a0');
select isnt_empty($$ update public.workout_sets set actual_distance_m = 18.5 where id = (select id from pg_temp.set_of(current_setting('test.w')::uuid)) returning id $$,
  'the client logs the distance they did');

-- ---------- coach alerts ----------

select lives_ok($$ select public.register_push_device('ios', 'apns-token-a', null, 'America/Los_Angeles') $$, 'the client has a phone');
select throws_ok($$ select public.queue_coach_alerts() $$, '42501', null, 'nobody runs the alerts directly');

-- A four-week program for A and for B from Mon, Nov 2: its last day is Sun, Nov 29.
select pg_temp.as_user('cccccccc-0000-4000-8000-0000000000c0');
insert into public.programs (id, title, week_count) values ('c2000000-0000-4000-8000-000000000001', 'Strength block', 4);
insert into public.workouts (kind, title, program_id, program_day) values
  ('template', 'Day 1', 'c2000000-0000-4000-8000-000000000001', 0),
  ('template', 'Last day', 'c2000000-0000-4000-8000-000000000001', 27);
select is((select count(*) from public.start_program('c2000000-0000-4000-8000-000000000001', '2026-11-02',
  array['aaaaaaaa-0000-4000-8000-0000000000a0', 'bbbbbbbb-0000-4000-8000-0000000000b0']::uuid[])), 2::bigint,
  'the coach starts it for both clients');
-- B's next block is already on the calendar.
select is((select count(*) from public.assign_template('c0000000-0000-4000-8000-00000000000f',
  array['bbbbbbbb-0000-4000-8000-0000000000b0']::uuid[], '2026-12-01')), 1::bigint, 'and plans past the end for B');

reset role;
delete from public.notifications;
-- B starts their last day and the next block, so only Day 1 is ever missed.
update public.workouts set status = 'in_progress', started_at = now()
  where owner_id = 'bbbbbbbb-0000-4000-8000-0000000000b0' and scheduled_for in ('2026-11-29', '2026-12-01');

-- Missed: A's Day 1 (Nov 2) wasn't started. 9:00 in New York on Nov 3 is 14:00 UTC; it's 6:00 in LA.
select public.queue_coach_alerts('2026-11-03 13:59:00+00');
select is(pg_temp.n_count('cccccccc-0000-4000-8000-0000000000c0', 'missed'), 0::bigint, 'missed workouts wait for 9:00');
select public.queue_coach_alerts('2026-11-03 14:01:00+00');
select is(pg_temp.n_key('cccccccc-0000-4000-8000-0000000000c0', 'missed:cccccccc-0000-4000-8000-0000000000c0:aaaaaaaa'),
  format('("Alex missed Day 1","Mon, Nov 2. It wasn''t started.",/w/%s)',
    (select id from public.workouts where owner_id = 'aaaaaaaa-0000-4000-8000-0000000000a0' and title = 'Day 1')),
  'then the coach hears a client missed one, and it opens it');
select is(pg_temp.n_count('cccccccc-0000-4000-8000-0000000000c0', 'missed'), 2::bigint, 'one for each client who missed one');
select public.queue_coach_alerts('2026-11-03 14:10:00+00');
select public.queue_coach_alerts('2026-11-04 14:01:00+00');
select is(pg_temp.n_count('cccccccc-0000-4000-8000-0000000000c0', 'missed'), 2::bigint, 'once, however often the job runs');

-- Program ending: 14 days before Nov 29 is Nov 15.
select public.queue_coach_alerts('2026-11-14 14:01:00+00');
select is(pg_temp.n_count('cccccccc-0000-4000-8000-0000000000c0', 'planning'), 0::bigint, 'no reminder more than two weeks out');
select public.queue_coach_alerts('2026-11-15 14:01:00+00');
select is(pg_temp.n_key('cccccccc-0000-4000-8000-0000000000c0', 'program_ending:'),
  '("Alex''s program ends in 2 weeks","Strength block · last day Sun, Nov 29. Time to plan what''s next.",/coach/clients/aaaaaaaa-0000-4000-8000-0000000000a0?week=2026-11-30)',
  'two weeks before, the coach is reminded, and it opens the week after');
select is(pg_temp.n_count('cccccccc-0000-4000-8000-0000000000c0', 'planning'), 1::bigint, 'not for a client whose next block is planned');
select public.queue_coach_alerts('2026-11-16 14:01:00+00');
select is(pg_temp.n_count('cccccccc-0000-4000-8000-0000000000c0', 'planning'), 1::bigint, 'and once per program');

-- A one-week program is reminded the first morning it's within two weeks, unless it was stopped.
select pg_temp.as_user('cccccccc-0000-4000-8000-0000000000c0');
set local role authenticated;
insert into public.programs (id, title, week_count) values ('c2000000-0000-4000-8000-000000000002', 'Deload', 1);
insert into public.workouts (kind, title, program_id, program_day) values ('template', 'Easy', 'c2000000-0000-4000-8000-000000000002', 6);
select set_config('test.short', (select public.start_program('c2000000-0000-4000-8000-000000000002', '2026-12-07',
  array['aaaaaaaa-0000-4000-8000-0000000000a0']::uuid[]) limit 1)::text, true);
select set_config('test.stopped', (select public.start_program('c2000000-0000-4000-8000-000000000002', '2026-12-07',
  array['bbbbbbbb-0000-4000-8000-0000000000b0']::uuid[]) limit 1)::text, true);
select is(public.stop_program_run(current_setting('test.stopped')::uuid), 1, 'the coach stops B''s copy of it');
reset role;
select public.queue_coach_alerts('2026-12-01 14:01:00+00');
select is(pg_temp.n_key('cccccccc-0000-4000-8000-0000000000c0', 'program_ending:' || current_setting('test.short')),
  '("Alex''s program ends in 12 days","Deload · last day Sun, Dec 13. Time to plan what''s next.",/coach/clients/aaaaaaaa-0000-4000-8000-0000000000a0?week=2026-12-14)',
  'a short program is reminded right away');
select is(pg_temp.n_count('cccccccc-0000-4000-8000-0000000000c0', 'planning'), 2::bigint, 'and a stopped one isn''t');

-- Plan run out: B's last workout from the coach is Dec 1. On Dec 2 B has nothing planned, A has the deload.
delete from public.workouts where owner_id = 'aaaaaaaa-0000-4000-8000-0000000000a0' and program_run_id = current_setting('test.short')::uuid;
select public.queue_coach_alerts('2026-11-30 14:01:00+00');
select is(pg_temp.n_key('cccccccc-0000-4000-8000-0000000000c0', 'plan_out:'),
  '("Alex has nothing planned","The plan you made ended yesterday. Tap to add what''s next.",/coach/clients/aaaaaaaa-0000-4000-8000-0000000000a0)',
  'the morning after a plan ends with nothing next, the coach hears');
insert into public.workouts (owner_id, title, scheduled_for) values ('bbbbbbbb-0000-4000-8000-0000000000b0', 'My own run', '2026-12-03');
select public.queue_coach_alerts('2026-12-02 14:01:00+00');
select is(pg_temp.n_count('cccccccc-0000-4000-8000-0000000000c0', 'planning'), 3::bigint, 'but not when the client planned something themselves');
select is(pg_temp.n_count('cccccccc-0000-4000-8000-0000000000c0', 'missed'), 3::bigint,
  'A''s missed last day is told once; B''s, started, isn''t');

-- The client's own day counts: with the coach in Tokyo and A in LA, A's Dec 9 isn't missed until it's Dec 10 in LA.
update public.notification_prefs set timezone = 'Asia/Tokyo' where user_id = 'cccccccc-0000-4000-8000-0000000000c0';
insert into public.workouts (owner_id, title, scheduled_for, assigned_by)
values ('aaaaaaaa-0000-4000-8000-0000000000a0', 'Tuesday', '2026-12-09', 'cccccccc-0000-4000-8000-0000000000c0');
select public.queue_coach_alerts('2026-12-10 00:01:00+00');
select is(pg_temp.n_count('cccccccc-0000-4000-8000-0000000000c0', 'missed'), 3::bigint, 'not while it''s still that day for the client');
select public.queue_coach_alerts('2026-12-11 00:01:00+00');
select is(pg_temp.n_count('cccccccc-0000-4000-8000-0000000000c0', 'missed'), 4::bigint, 'but the morning after it is');
update public.notification_prefs set missed_workouts = false where user_id = 'cccccccc-0000-4000-8000-0000000000c0';
insert into public.workouts (owner_id, title, scheduled_for, assigned_by)
values ('aaaaaaaa-0000-4000-8000-0000000000a0', 'Thursday', '2026-12-11', 'cccccccc-0000-4000-8000-0000000000c0');
select public.queue_coach_alerts('2026-12-13 00:01:00+00');
select is(pg_temp.n_count('cccccccc-0000-4000-8000-0000000000c0', 'missed'), 4::bigint, 'and not for a coach who turned them off');

-- ---------- coaching ended ----------

set local role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-0000000000a0');
select isnt_empty($$ update public.coach_clients set status = 'ended' where client_id = auth.uid() returning 1 $$, 'the client ends coaching');
reset role;
select is((select (title, body, url)::text from public.notifications where user_id = 'cccccccc-0000-4000-8000-0000000000c0' and category = 'client_activity'),
  '("Alex ended coaching with you","You can''t see their journal anymore. Workouts you assigned stay with them.",/coach/clients)',
  'and the coach hears about it');
set local role authenticated;
select pg_temp.as_user('cccccccc-0000-4000-8000-0000000000c0');
select isnt_empty($$ update public.coach_clients set status = 'ended' where client_id = 'bbbbbbbb-0000-4000-8000-0000000000b0' returning 1 $$,
  'the coach ends coaching with B');
reset role;
select is(pg_temp.n_count('cccccccc-0000-4000-8000-0000000000c0', 'client_activity'), 1::bigint, 'and isn''t told what they did themselves');

-- Former clients bring no more alerts.
update public.notification_prefs set missed_workouts = true where user_id = 'cccccccc-0000-4000-8000-0000000000c0';
insert into public.workouts (owner_id, title, scheduled_for, assigned_by)
values ('aaaaaaaa-0000-4000-8000-0000000000a0', 'Saturday', '2026-12-12', 'cccccccc-0000-4000-8000-0000000000c0');
select public.queue_coach_alerts('2026-12-14 00:01:00+00');
select is(pg_temp.n_count('cccccccc-0000-4000-8000-0000000000c0', 'missed'), 4::bigint, 'a former client''s missed workout isn''t told');

select * from finish();
rollback;
