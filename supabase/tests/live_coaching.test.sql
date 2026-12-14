-- A coach's workout while the client trains it: the client logs it (reps, RPE) but the plan is the
-- coach's, and the coach can step in and change anything in it. Skipping a coach's workout or stopping their
-- program tells the coach. Changes beneath a workout touch it, for Realtime. Planned RPE is copied.
begin;
create extension if not exists pgtap with schema extensions;
select plan(36);

-- C = coach, A = C's client.
insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', 'cccccccc-0000-4000-8000-0000000000c0', 'authenticated', 'authenticated', 'c@test.local'),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-0000000000a0', 'authenticated', 'authenticated', 'a@test.local');
update public.profiles set is_coach = true, display_name = 'Casey' where id = 'cccccccc-0000-4000-8000-0000000000c0';
update public.profiles set display_name = 'Alex' where id = 'aaaaaaaa-0000-4000-8000-0000000000a0';
insert into public.coach_clients (coach_id, client_id) values ('cccccccc-0000-4000-8000-0000000000c0', 'aaaaaaaa-0000-4000-8000-0000000000a0');

create function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.n_count(p uuid, p_category text) returns bigint
language sql security definer as $$
  select count(*) from public.notifications where user_id = p and category = p_category
$$;
create function pg_temp.n_key(p uuid, p_key text) returns text
language sql security definer as $$
  select string_agg((title, body, url)::text, ' | ' order by created_at, dedupe_key)
  from public.notifications where user_id = p and dedupe_key like p_key || '%'
$$;
create function pg_temp.bench() returns uuid language sql as $$
  select id from public.exercises where owner_id is null and name = 'Bench Press'
$$;

set local role authenticated;

-- C plans Lower A with an RPE column and assigns it to A for Tue, Dec 8.
select pg_temp.as_user('cccccccc-0000-4000-8000-0000000000c0');
select lives_ok($$ select public.register_push_device('android', 'fcm-token-c', null, 'America/New_York') $$, 'the coach has a phone');
insert into public.workouts (id, kind, title) values ('c0000000-0000-4000-8000-00000000000f', 'template', 'Lower A');
insert into public.workout_blocks (id, workout_id, position, type, exercise_id, settings)
  values ('c0000000-0000-4000-8000-0000000000b1', 'c0000000-0000-4000-8000-00000000000f', 0, 'exercise', pg_temp.bench(), '{"rpe": true}');
insert into public.workout_sets (block_id, position, target_reps, target_weight_kg, target_rpe) values
  ('c0000000-0000-4000-8000-0000000000b1', 0, 5, 100, 8),
  ('c0000000-0000-4000-8000-0000000000b1', 1, 5, 100, 8.5);
select is((select count(*) from public.assign_template('c0000000-0000-4000-8000-00000000000f',
  array['aaaaaaaa-0000-4000-8000-0000000000a0'::uuid], '2026-12-08')), 1::bigint, 'the coach assigns it');
select set_config('test.w', (select id from public.workouts where owner_id = 'aaaaaaaa-0000-4000-8000-0000000000a0' and scheduled_for = '2026-12-08')::text, true);
select set_config('test.b', (select id from public.workout_blocks where workout_id = current_setting('test.w')::uuid)::text, true);
select set_config('test.s1', (select id from public.workout_sets where block_id = current_setting('test.b')::uuid and position = 0)::text, true);
select set_config('test.s2', (select id from public.workout_sets where block_id = current_setting('test.b')::uuid and position = 1)::text, true);

select is((select array_agg(target_rpe order by position) from public.workout_sets where block_id = current_setting('test.b')::uuid),
  array[8, 8.5]::numeric[], 'the copy keeps the planned RPE');
select throws_ok($$ update public.workout_sets set target_rpe = 11 where id = current_setting('test.s1')::uuid $$, '23514', null,
  'RPE runs from 0 to 10');
select throws_ok($$ update public.workout_sets set actual_rpe = 7 where id = current_setting('test.s1')::uuid $$, '42501', 'coach_edits_plan_only',
  'the coach can''t log an RPE');

-- A logs it, but its plan is the coach's.
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-0000000000a0');
select throws_ok($$ update public.workout_sets set target_weight_kg = 90 where id = current_setting('test.s1')::uuid $$, '42501', 'coach_plan_locked',
  'the client can''t change a planned weight');
select throws_ok($$ insert into public.workout_sets (block_id, position, target_reps) values (current_setting('test.b')::uuid, 2, 5) $$,
  '42501', 'coach_plan_locked', 'or add a set');
select throws_ok($$ delete from public.workout_sets where id = current_setting('test.s2')::uuid $$, '42501', 'coach_plan_locked',
  'or remove one');
select throws_ok($$ insert into public.workout_blocks (workout_id, position, type) values (current_setting('test.w')::uuid, 1, 'text') $$,
  '42501', 'coach_plan_locked', 'or add a block');
select throws_ok($$ delete from public.workout_blocks where id = current_setting('test.b')::uuid $$, '42501', 'coach_plan_locked',
  'or take an exercise out');
select throws_ok($$ update public.workouts set assigned_by = null where id = current_setting('test.w')::uuid $$, '42501', 'coach_plan_locked',
  'or make it their own');
select isnt_empty($$ update public.workouts set scheduled_for = '2026-12-09' where id = current_setting('test.w')::uuid returning id $$,
  'the client moves it to another day');
select isnt_empty($$ update public.workouts set status = 'in_progress', started_at = now() where id = current_setting('test.w')::uuid returning id $$,
  'starts it');
select isnt_empty($$ update public.workout_sets set actual_reps = 5, actual_weight_kg = 100, actual_rpe = 8.5, completed_at = now()
                    where id = current_setting('test.s1')::uuid returning id $$, 'and logs reps and RPE');

-- While A trains, C can step in and change anything (coach_in_workout.test.sql has the rest): the next set,
-- the one A logged, the log, the shape. Whose workout it is stays fixed.
select pg_temp.as_user('cccccccc-0000-4000-8000-0000000000c0');
select isnt_empty($$ update public.workout_sets set target_weight_kg = 95, target_reps = 6 where id = current_setting('test.s2')::uuid returning id $$,
  'the coach changes the weight and reps of the next set mid-session');
select isnt_empty($$ update public.workout_sets set target_weight_kg = 90 where id = current_setting('test.s1')::uuid returning id $$,
  'and of a set already logged');
select isnt_empty($$ update public.workout_sets set actual_reps = 6 where id = current_setting('test.s1')::uuid returning id $$,
  'and the log');
select lives_ok($$ insert into public.workout_sets (id, block_id, position, target_reps)
                   values ('c5000000-0000-4000-8000-000000000001', current_setting('test.b')::uuid, 2, 5) $$,
  'adds sets once it''s started');
select isnt_empty($$ delete from public.workout_sets where id = 'c5000000-0000-4000-8000-000000000001' returning id $$, 'removes them');
select lives_ok($$ insert into public.workout_blocks (workout_id, position, type) values (current_setting('test.w')::uuid, 1, 'text') $$,
  'and adds blocks');

-- A set logged and then undone keeps what it froze; re-planning it clears that, and the coach can freeze a
-- load too (logging for the client, as the client's app would).
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-0000000000a0');
update public.workout_sets set completed_at = now(), basis_max_kg = 120, prescribed_load_kg = 95 where id = current_setting('test.s2')::uuid;
update public.workout_sets set completed_at = null where id = current_setting('test.s2')::uuid;
select pg_temp.as_user('cccccccc-0000-4000-8000-0000000000c0');
select isnt_empty($$ update public.workout_sets set target_percent = 80, target_weight_kg = null, basis_max_kg = null, prescribed_load_kg = null
                    where id = current_setting('test.s2')::uuid returning id $$, 'an undone set is re-planned, clearing what it had frozen');
select isnt_empty($$ update public.workout_sets set prescribed_load_kg = 90 where id = current_setting('test.s2')::uuid returning id $$,
  'and the coach may freeze a load');
select throws_ok($$ update public.workouts set assigned_by = null where id = current_setting('test.w')::uuid $$, '42501', 'live_session_locked',
  'but never takes the workout off the coach');

-- Realtime follows the workout row: a change beneath it touches its updated_at.
reset role;
alter table public.workouts disable trigger workouts_updated_at;
update public.workouts set updated_at = '2000-01-01' where id = current_setting('test.w')::uuid;
alter table public.workouts enable trigger workouts_updated_at;
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-0000000000a0');
update public.workout_sets set actual_reps = 4 where id = current_setting('test.s1')::uuid;
select ok((select updated_at > '2000-01-02' from public.workouts where id = current_setting('test.w')::uuid), 'logging a set touches its workout');

-- Skipping: A takes an unstarted workout of C's off the plan, and C hears about it.
select pg_temp.as_user('cccccccc-0000-4000-8000-0000000000c0');
select is((select count(*) from public.assign_template('c0000000-0000-4000-8000-00000000000f',
  array['aaaaaaaa-0000-4000-8000-0000000000a0'::uuid], '2026-12-10')), 1::bigint, 'the coach assigns another');
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-0000000000a0');
select isnt_empty($$ delete from public.workouts where owner_id = auth.uid() and scheduled_for = '2026-12-10' returning id $$,
  'the client skips it, exercises and sets and all');
select is(pg_temp.n_key('cccccccc-0000-4000-8000-0000000000c0', 'skipped:'),
  '("Alex skipped Lower A","It was planned for Thu, Dec 10.",/coach/clients/aaaaaaaa-0000-4000-8000-0000000000a0?week=2026-12-07)',
  'and the coach hears about it');
select pg_temp.as_user('cccccccc-0000-4000-8000-0000000000c0');
select is((select count(*) from public.assign_template('c0000000-0000-4000-8000-00000000000f',
  array['aaaaaaaa-0000-4000-8000-0000000000a0'::uuid], '2026-12-11')), 1::bigint, 'the coach assigns one more');
select isnt_empty($$ delete from public.workouts where owner_id = 'aaaaaaaa-0000-4000-8000-0000000000a0' and scheduled_for = '2026-12-11' returning id $$,
  'and takes it back');
select is(pg_temp.n_count('cccccccc-0000-4000-8000-0000000000c0', 'client_activity'), 1::bigint, 'which tells nobody');

-- Stopping a program: the coach hears once, not once per workout.
insert into public.programs (id, title, week_count) values ('c2000000-0000-4000-8000-000000000001', 'Strength block', 1);
insert into public.workouts (kind, title, program_id, program_day) values
  ('template', 'Day 1', 'c2000000-0000-4000-8000-000000000001', 0),
  ('template', 'Day 2', 'c2000000-0000-4000-8000-000000000001', 2);
select set_config('test.run', (select r from public.start_program('c2000000-0000-4000-8000-000000000001', '2026-12-14',
  array['aaaaaaaa-0000-4000-8000-0000000000a0']::uuid[]) r limit 1)::text, true);
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-0000000000a0');
select is(public.stop_program_run(current_setting('test.run')::uuid), 2, 'the client stops the coach''s program');
select is(pg_temp.n_key('cccccccc-0000-4000-8000-0000000000c0', 'run_stopped:'),
  '("Alex stopped Strength block","2 upcoming workouts came off their plan.",/coach/clients/aaaaaaaa-0000-4000-8000-0000000000a0)',
  'and the coach hears about it');
select is(pg_temp.n_count('cccccccc-0000-4000-8000-0000000000c0', 'client_activity'), 2::bigint, 'once');

-- Ending coaching hands the plan back.
select isnt_empty($$ update public.coach_clients set status = 'ended' where client_id = auth.uid() returning 1 $$, 'the client ends coaching');
select isnt_empty($$ update public.workout_sets set target_weight_kg = 90 where id = current_setting('test.s1')::uuid returning id $$,
  'and the plan is theirs to change');

-- Cardio.
select is((select count(*) from public.exercises where owner_id is null and category = 'Cardio'), 11::bigint, 'the library has cardio exercises');

select * from finish();
rollback;
