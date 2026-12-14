-- A coach in a client's workout: while the client trains (their own workout, or one the coach assigned),
-- an active coach changes anything in it, as a live session's host does. The client's rights don't
-- change. Each workout's private Realtime channel is heard by whoever follows it and written to by whoever
-- can change it. And a live session copies the template it was started from, timed sets and all.
begin;
create extension if not exists pgtap with schema extensions;
select plan(51);

-- C = coach of A; X = A's former coach; S = a stranger.
insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', 'cccccccc-0000-4000-8000-0000000000c0', 'authenticated', 'authenticated', 'c@test.local'),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-0000000000a0', 'authenticated', 'authenticated', 'a@test.local'),
  ('00000000-0000-0000-0000-000000000000', '99999999-0000-4000-8000-000000000090', 'authenticated', 'authenticated', 'x@test.local'),
  ('00000000-0000-0000-0000-000000000000', 'eeeeeeee-0000-4000-8000-0000000000e0', 'authenticated', 'authenticated', 's@test.local');
update public.profiles set is_coach = true, display_name = 'Casey' where id = 'cccccccc-0000-4000-8000-0000000000c0';
update public.profiles set is_coach = true, display_name = 'Xan' where id = '99999999-0000-4000-8000-000000000090';
update public.profiles set display_name = 'Alex' where id = 'aaaaaaaa-0000-4000-8000-0000000000a0';
insert into public.coach_clients (coach_id, client_id, status) values
  ('cccccccc-0000-4000-8000-0000000000c0', 'aaaaaaaa-0000-4000-8000-0000000000a0', 'active'),
  ('99999999-0000-4000-8000-000000000090', 'aaaaaaaa-0000-4000-8000-0000000000a0', 'ended');

create function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.ex(p_name text) returns uuid language sql as $$
  select id from public.exercises where owner_id is null and name = p_name
$$;
create function pg_temp.n_count(p uuid, p_key text) returns bigint
language sql security definer as $$
  select count(*) from public.notifications where user_id = p and dedupe_key like p_key || '%'
$$;
-- What a channel's policies say: listening (select) and sending a broadcast (insert), for one topic.
create function pg_temp.hears(p_topic text) returns boolean language plpgsql as $$
begin
  perform set_config('realtime.topic', p_topic, true);
  return exists (select 1 from realtime.messages where topic = p_topic);
end $$;
create function pg_temp.sends(p_topic text) returns boolean language plpgsql as $$
begin
  perform set_config('realtime.topic', p_topic, true);
  insert into realtime.messages (topic, extension, event, payload, private) values (p_topic, 'broadcast', 'edit', '{}', true);
  return true;
exception when insufficient_privilege then
  return false;
end $$;

set local role authenticated;

select pg_temp.as_user('cccccccc-0000-4000-8000-0000000000c0');
select lives_ok($$ select public.register_push_device('android', 'fcm-token-c', null, 'America/New_York') $$, 'the coach has a phone');

-- A's own workout: bench, two sets.
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-0000000000a0');
insert into public.workouts (id, title, scheduled_for) values ('a1000000-0000-4000-8000-000000000001', 'Solo push', '2026-12-14');
insert into public.workout_blocks (id, workout_id, position, type, exercise_id)
  values ('a1000000-0000-4000-8000-0000000000b1', 'a1000000-0000-4000-8000-000000000001', 0, 'exercise', pg_temp.ex('Bench Press'));
insert into public.workout_sets (id, block_id, position, target_reps, target_weight_kg) values
  ('a1000000-0000-4000-8000-0000000000e1', 'a1000000-0000-4000-8000-0000000000b1', 0, 5, 80),
  ('a1000000-0000-4000-8000-0000000000e2', 'a1000000-0000-4000-8000-0000000000b1', 1, 5, 80);

-- A message on its channel, as the Realtime service would store one.
reset role;
insert into realtime.messages (topic, extension, event, payload, private)
  values ('workout:a1000000-0000-4000-8000-000000000001', 'broadcast', 'edit', '{}', true);
set local role authenticated;

-- ---------- before A starts: C reads, doesn't change ----------

select pg_temp.as_user('cccccccc-0000-4000-8000-0000000000c0');
select ok(public.can_follow_workout('a1000000-0000-4000-8000-000000000001'), 'the coach follows a client''s own workout');
select ok(not public.can_edit_workout('a1000000-0000-4000-8000-000000000001'), 'but can''t change it before it''s started');
select is_empty($$ update public.workout_sets set target_reps = 3 where id = 'a1000000-0000-4000-8000-0000000000e1' returning id $$,
  'so a set of it stays as it is');
select ok(pg_temp.hears('workout:a1000000-0000-4000-8000-000000000001'), 'the coach hears its channel');
select ok(not pg_temp.sends('workout:a1000000-0000-4000-8000-000000000001'), 'but can''t send on it yet');

-- ---------- A starts: C steps in ----------

select pg_temp.as_user('aaaaaaaa-0000-4000-8000-0000000000a0');
select isnt_empty($$ update public.workouts set status = 'in_progress', started_at = now()
                    where id = 'a1000000-0000-4000-8000-000000000001' returning id $$, 'A starts their own workout');
select isnt_empty($$ update public.workout_sets set actual_reps = 5, actual_weight_kg = 80, completed_at = now()
                    where id = 'a1000000-0000-4000-8000-0000000000e1' returning id $$, 'and logs a set');

select pg_temp.as_user('cccccccc-0000-4000-8000-0000000000c0');
select ok(public.can_edit_workout('a1000000-0000-4000-8000-000000000001'), 'now the coach can change it');
select ok(pg_temp.sends('workout:a1000000-0000-4000-8000-000000000001'), 'and send edits on its channel');
select isnt_empty($$ update public.workout_sets set target_reps = 3, target_weight_kg = 85 where id = 'a1000000-0000-4000-8000-0000000000e2' returning id $$,
  'the coach re-plans the next set');
select isnt_empty($$ update public.workout_sets set target_weight_kg = 82.5, actual_weight_kg = 82.5 where id = 'a1000000-0000-4000-8000-0000000000e1' returning id $$,
  'changes the set A logged, plan and log');
select isnt_empty($$ update public.workout_sets set actual_reps = 3, completed_at = now(), basis_max_kg = 100, prescribed_load_kg = 85
                    where id = 'a1000000-0000-4000-8000-0000000000e2' returning id $$, 'logs a set for A, freezing its load');
select isnt_empty($$ update public.workout_sets set completed_at = null where id = 'a1000000-0000-4000-8000-0000000000e2' returning id $$,
  'and un-logs it');
select lives_ok($$ insert into public.workout_sets (id, block_id, position, target_reps)
                   values ('c1000000-0000-4000-8000-0000000000e3', 'a1000000-0000-4000-8000-0000000000b1', 2, 8) $$, 'adds a set');
select is((select owner_id::text from public.workout_sets where id = 'c1000000-0000-4000-8000-0000000000e3'), 'aaaaaaaa-0000-4000-8000-0000000000a0',
  'which is A''s, like the workout');
select isnt_empty($$ delete from public.workout_sets where id = 'c1000000-0000-4000-8000-0000000000e3' returning id $$, 'removes a set');
select lives_ok($$ insert into public.workout_blocks (id, workout_id, position, type, exercise_id, settings)
                   values ('c1000000-0000-4000-8000-0000000000b2', 'a1000000-0000-4000-8000-000000000001', 1, 'exercise',
                     pg_temp.ex('Plank'), '{"measure": "sec"}') $$, 'adds a timed plank');
select lives_ok($$ insert into public.workout_sets (block_id, position, target_seconds)
                   values ('c1000000-0000-4000-8000-0000000000b2', 0, 30) $$, 'for 30 seconds');
select isnt_empty($$ update public.workout_blocks set settings = '{}', notes = 'Count reps instead'
                    where id = 'c1000000-0000-4000-8000-0000000000b2' returning id $$, 'switches it to reps, with a cue');
select isnt_empty($$ update public.workouts set title = 'Push (with Casey)', notes = 'Go heavy today'
                    where id = 'a1000000-0000-4000-8000-000000000001' returning id $$, 'renames the workout and writes its note');
select isnt_empty($$ delete from public.workout_blocks where id = 'c1000000-0000-4000-8000-0000000000b2' returning id $$, 'removes a block');

-- What makes it A's stays fixed.
select throws_ok($$ update public.workouts set owner_id = 'cccccccc-0000-4000-8000-0000000000c0' where id = 'a1000000-0000-4000-8000-000000000001' $$,
  '42501', 'live_session_locked', 'the coach can''t take the workout');
select throws_ok($$ update public.workouts set kind = 'template' where id = 'a1000000-0000-4000-8000-000000000001' $$,
  '42501', 'live_session_locked', 'or make it a template');
select is_empty($$ delete from public.workouts where id = 'a1000000-0000-4000-8000-000000000001' returning id $$, 'or delete it');

-- A former coach and a stranger: nothing.
select pg_temp.as_user('99999999-0000-4000-8000-000000000090');
select ok(not public.can_follow_workout('a1000000-0000-4000-8000-000000000001'), 'a former coach doesn''t follow it');
select is_empty($$ update public.workout_sets set target_reps = 1 where id = 'a1000000-0000-4000-8000-0000000000e2' returning id $$,
  'or change it');
select ok(not pg_temp.hears('workout:a1000000-0000-4000-8000-000000000001'), 'or hear its channel');
select pg_temp.as_user('eeeeeeee-0000-4000-8000-0000000000e0');
select ok(not public.can_follow_workout('a1000000-0000-4000-8000-000000000001') and not public.can_edit_workout('a1000000-0000-4000-8000-000000000001'),
  'a stranger neither follows nor changes it');
select ok(not pg_temp.sends('workout:a1000000-0000-4000-8000-000000000001'), 'nor sends on its channel');
select ok(not pg_temp.hears('workout:not-a-workout'), 'and other topics are closed');

-- A keeps every right on their own workout.
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-0000000000a0');
select ok(public.can_edit_workout('a1000000-0000-4000-8000-000000000001') and pg_temp.hears('workout:a1000000-0000-4000-8000-000000000001'),
  'A follows and changes their workout');
select isnt_empty($$ update public.workout_sets set target_reps = 4 where id = 'a1000000-0000-4000-8000-0000000000e2' returning id $$,
  'A still re-plans it too');

-- C finishes it for A; then it's A's history, read-only to the coach.
select pg_temp.as_user('cccccccc-0000-4000-8000-0000000000c0');
select lives_ok($$ select public.finish_workout('a1000000-0000-4000-8000-000000000001') $$, 'the coach finishes it for A');
select is((select status from public.workouts where id = 'a1000000-0000-4000-8000-000000000001'), 'completed', 'it''s finished');
select ok(not public.can_edit_workout('a1000000-0000-4000-8000-000000000001'), 'and the coach can''t change it any more');
select is_empty($$ update public.workout_sets set target_reps = 9 where id = 'a1000000-0000-4000-8000-0000000000e2' returning id $$,
  'not a set of it');

-- ---------- a workout C assigned: the client still only logs it ----------

insert into public.workouts (id, kind, title) values ('c2000000-0000-4000-8000-00000000000f', 'template', 'Lower');
insert into public.workout_blocks (id, workout_id, position, type, exercise_id)
  values ('c2000000-0000-4000-8000-0000000000b1', 'c2000000-0000-4000-8000-00000000000f', 0, 'exercise', pg_temp.ex('Back Squat'));
insert into public.workout_sets (block_id, position, target_reps, target_weight_kg) values
  ('c2000000-0000-4000-8000-0000000000b1', 0, 5, 100),
  ('c2000000-0000-4000-8000-0000000000b1', 1, 5, 100);
select set_config('test.w', (select x::text from public.assign_template('c2000000-0000-4000-8000-00000000000f',
  array['aaaaaaaa-0000-4000-8000-0000000000a0']::uuid[], '2026-12-14') x), true);
select set_config('test.s2', (select s.id::text from public.workout_sets s join public.workout_blocks b on b.id = s.block_id
  where b.workout_id = current_setting('test.w')::uuid and s.position = 1), true);

select pg_temp.as_user('aaaaaaaa-0000-4000-8000-0000000000a0');
select isnt_empty($$ update public.workouts set status = 'in_progress', started_at = now() where id = current_setting('test.w')::uuid returning id $$,
  'A starts the assignment');
select throws_ok($$ update public.workout_sets set target_weight_kg = 90 where id = current_setting('test.s2')::uuid $$, '42501', 'coach_plan_locked',
  'A logs it but can''t re-plan it, as before');

select pg_temp.as_user('cccccccc-0000-4000-8000-0000000000c0');
select isnt_empty($$ update public.workout_sets set actual_reps = 5, completed_at = now() where id = current_setting('test.s2')::uuid returning id $$,
  'the coach logs a set of it');
select isnt_empty($$ delete from public.workout_sets where id = current_setting('test.s2')::uuid returning id $$, 'and removes one');

-- Finishing: the coach isn't told about a workout they finished themselves; A finishing tells them.
select lives_ok($$ select public.finish_workout(current_setting('test.w')::uuid) $$, 'the coach finishes the assignment');
select is(pg_temp.n_count('cccccccc-0000-4000-8000-0000000000c0', 'finished:'), 0::bigint, 'and isn''t told they did');
select set_config('test.w2', (select x::text from public.assign_template('c2000000-0000-4000-8000-00000000000f',
  array['aaaaaaaa-0000-4000-8000-0000000000a0']::uuid[], '2026-12-15') x), true);
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-0000000000a0');
select lives_ok($$ select public.finish_workout(current_setting('test.w2')::uuid) $$, 'A finishes the next one');
select is(pg_temp.n_count('cccccccc-0000-4000-8000-0000000000c0', 'finished:'), 1::bigint, 'and the coach hears about that');

-- ---------- going live copies the template chosen ----------

-- Strength Day 1 and Day 2: different exercises, Day 2 with a 30-second plank and percent squats.
select pg_temp.as_user('cccccccc-0000-4000-8000-0000000000c0');
insert into public.workouts (id, kind, title) values
  ('d1000000-0000-4000-8000-00000000000f', 'template', 'Strength Day 1'),
  ('d2000000-0000-4000-8000-00000000000f', 'template', 'Strength Day 2');
insert into public.workout_blocks (id, workout_id, position, type, exercise_id, settings) values
  ('d1000000-0000-4000-8000-0000000000b1', 'd1000000-0000-4000-8000-00000000000f', 0, 'exercise', pg_temp.ex('Bench Press'), '{}'),
  ('d2000000-0000-4000-8000-0000000000b1', 'd2000000-0000-4000-8000-00000000000f', 0, 'exercise', pg_temp.ex('Back Squat'), '{}'),
  ('d2000000-0000-4000-8000-0000000000b2', 'd2000000-0000-4000-8000-00000000000f', 1, 'exercise', pg_temp.ex('Plank'), '{"measure": "sec"}');
insert into public.workout_sets (block_id, position, target_reps, target_percent, target_seconds) values
  ('d1000000-0000-4000-8000-0000000000b1', 0, 5, 80, null),
  ('d2000000-0000-4000-8000-0000000000b1', 0, 3, 75, null),
  ('d2000000-0000-4000-8000-0000000000b2', 0, null, null, 30);
-- Day 1 was edited last, so it would top the template list.
update public.workouts set title = 'Strength Day 1' where id = 'd1000000-0000-4000-8000-00000000000f';

select is(public.create_live_session(array['aaaaaaaa-0000-4000-8000-0000000000a0']::uuid[], null,
    p_template => 'd2000000-0000-4000-8000-00000000000f', p_title => 'Tuesday group', p_new_id => 'e2000000-0000-4000-8000-000000000001'),
  'e2000000-0000-4000-8000-000000000001'::uuid, 'the coach goes live from Strength Day 2, naming the session');
select is((select title from public.live_sessions where id = 'e2000000-0000-4000-8000-000000000001'), 'Tuesday group', 'the session has its name');
select set_config('test.live', (select id::text from public.workouts where live_session_id = 'e2000000-0000-4000-8000-000000000001'), true);
select is((select (title, scheduled_for, source_workout_id)::text from public.workouts where id = current_setting('test.live')::uuid),
  '("Strength Day 2",,d2000000-0000-4000-8000-00000000000f)', 'A''s copy is Day 2''s, under its own name and with no date');
select is((select array_agg(e.name order by b.position) from public.workout_blocks b join public.exercises e on e.id = b.exercise_id
           where b.workout_id = current_setting('test.live')::uuid),
  array['Back Squat', 'Plank'], 'with Day 2''s exercises');
select is((select (b.settings ->> 'measure', s.target_seconds, s.target_reps)::text from public.workout_blocks b
           join public.workout_sets s on s.block_id = b.id
           where b.workout_id = current_setting('test.live')::uuid and b.position = 1),
  '(sec,30,)', 'its plank still timed, 30 seconds');
select is((select s.target_percent from public.workout_blocks b join public.workout_sets s on s.block_id = b.id
           where b.workout_id = current_setting('test.live')::uuid and b.position = 0),
  75::numeric, 'and its squats at 75%');

select * from finish();
rollback;
