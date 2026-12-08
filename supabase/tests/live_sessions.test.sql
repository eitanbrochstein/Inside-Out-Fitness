-- Live sessions: a coach trains clients at once, each on their own copy of the session's workout. While
-- the session is open the coach and the client both change anything in it; who it belongs to and which
-- session it's in stay fixed. Ending it finishes whoever trained and takes the no-shows off it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(77);

-- C = coach; A, B, F = C's clients; D = A's other coach; S = a stranger.
insert into auth.users (instance_id, id, aud, role, email) values
  ('00000000-0000-0000-0000-000000000000', 'cccccccc-0000-4000-8000-0000000000c0', 'authenticated', 'authenticated', 'c@test.local'),
  ('00000000-0000-0000-0000-000000000000', 'aaaaaaaa-0000-4000-8000-0000000000a0', 'authenticated', 'authenticated', 'a@test.local'),
  ('00000000-0000-0000-0000-000000000000', 'bbbbbbbb-0000-4000-8000-0000000000b0', 'authenticated', 'authenticated', 'b@test.local'),
  ('00000000-0000-0000-0000-000000000000', 'ffffffff-0000-4000-8000-0000000000f0', 'authenticated', 'authenticated', 'f@test.local'),
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-0000-4000-8000-0000000000d0', 'authenticated', 'authenticated', 'd@test.local'),
  ('00000000-0000-0000-0000-000000000000', 'eeeeeeee-0000-4000-8000-0000000000e0', 'authenticated', 'authenticated', 's@test.local');
update public.profiles set is_coach = true, display_name = 'Casey' where id = 'cccccccc-0000-4000-8000-0000000000c0';
update public.profiles set is_coach = true, display_name = 'Dana' where id = 'dddddddd-0000-4000-8000-0000000000d0';
update public.profiles set display_name = 'Alex' where id = 'aaaaaaaa-0000-4000-8000-0000000000a0';
insert into public.coach_clients (coach_id, client_id) values
  ('cccccccc-0000-4000-8000-0000000000c0', 'aaaaaaaa-0000-4000-8000-0000000000a0'),
  ('cccccccc-0000-4000-8000-0000000000c0', 'bbbbbbbb-0000-4000-8000-0000000000b0'),
  ('cccccccc-0000-4000-8000-0000000000c0', 'ffffffff-0000-4000-8000-0000000000f0'),
  ('dddddddd-0000-4000-8000-0000000000d0', 'aaaaaaaa-0000-4000-8000-0000000000a0');

create function pg_temp.as_user(p uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.n_count(p uuid, p_key text) returns bigint
language sql security definer as $$
  select count(*) from public.notifications where user_id = p and dedupe_key like p_key || '%'
$$;
create function pg_temp.n_text(p uuid, p_key text) returns text
language sql security definer as $$
  select string_agg(title || ' | ' || body || ' | ' || url, ' / ' order by created_at, dedupe_key)
  from public.notifications where user_id = p and dedupe_key like p_key || '%'
$$;
create function pg_temp.bench() returns uuid language sql as $$
  select id from public.exercises where owner_id is null and name = 'Bench Press'
$$;
-- A workout of someone's in a session, by owner. Security definer so it finds them whoever is asking.
create function pg_temp.w_of(p_owner uuid, p_session uuid) returns uuid
language sql security definer as $$
  select id from public.workouts where owner_id = p_owner and live_session_id = p_session
$$;

set local role authenticated;

-- Everyone who should hear about things has a phone.
select pg_temp.as_user('cccccccc-0000-4000-8000-0000000000c0');
select public.register_push_device('android', 'fcm-token-c', null, 'America/New_York');
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-0000000000a0');
select public.register_push_device('android', 'fcm-token-a', null, 'America/New_York');
select pg_temp.as_user('bbbbbbbb-0000-4000-8000-0000000000b0');
select public.register_push_device('android', 'fcm-token-b', null, 'America/New_York');
select pg_temp.as_user('ffffffff-0000-4000-8000-0000000000f0');
select public.register_push_device('android', 'fcm-token-f', null, 'America/New_York');

-- C plans Push Day: bench at 80% and 85%.
select pg_temp.as_user('cccccccc-0000-4000-8000-0000000000c0');
insert into public.workouts (id, kind, title) values ('c0000000-0000-4000-8000-00000000000f', 'template', 'Push Day');
insert into public.workout_blocks (id, workout_id, position, type, exercise_id)
  values ('c0000000-0000-4000-8000-0000000000b1', 'c0000000-0000-4000-8000-00000000000f', 0, 'exercise', pg_temp.bench());
insert into public.workout_sets (block_id, position, target_reps, target_percent) values
  ('c0000000-0000-4000-8000-0000000000b1', 0, 5, 80),
  ('c0000000-0000-4000-8000-0000000000b1', 1, 5, 85);

-- ---------- going live ----------

select pg_temp.as_user('aaaaaaaa-0000-4000-8000-0000000000a0');
select throws_ok($$ select public.create_live_session(array['bbbbbbbb-0000-4000-8000-0000000000b0'::uuid], '2026-12-08') $$,
  'P0001', 'not_a_coach', 'only a coach goes live');

select pg_temp.as_user('cccccccc-0000-4000-8000-0000000000c0');
select throws_ok($$ select public.create_live_session(array['eeeeeeee-0000-4000-8000-0000000000e0'::uuid], '2026-12-08') $$,
  'P0001', 'not_your_client', 'with their own clients only');
select throws_ok($$ select public.create_live_session(array['aaaaaaaa-0000-4000-8000-0000000000a0'::uuid], '2026-12-08', gen_random_uuid()) $$,
  'P0001', 'template_not_found', 'from one of their own templates');
select throws_ok($$ select public.create_live_session('{}', '2026-12-08') $$, 'P0001', 'no_participants', 'and with someone');

select is(public.create_live_session(
    array['aaaaaaaa-0000-4000-8000-0000000000a0', 'bbbbbbbb-0000-4000-8000-0000000000b0']::uuid[], '2026-12-08',
    p_template => 'c0000000-0000-4000-8000-00000000000f', p_new_id => 'e0000000-0000-4000-8000-000000000001'),
  'e0000000-0000-4000-8000-000000000001'::uuid, 'the coach goes live with A and B from Push Day');
select throws_ok($$ select public.create_live_session(array['ffffffff-0000-4000-8000-0000000000f0'::uuid], '2026-12-08') $$,
  'P0001', 'live_session_active', 'one open session at a time');
select is((select title from public.live_sessions where id = 'e0000000-0000-4000-8000-000000000001'), 'Push Day', 'named after the template');

select set_config('test.s', 'e0000000-0000-4000-8000-000000000001', true);
select set_config('test.wa', pg_temp.w_of('aaaaaaaa-0000-4000-8000-0000000000a0', current_setting('test.s')::uuid)::text, true);
select set_config('test.wb', pg_temp.w_of('bbbbbbbb-0000-4000-8000-0000000000b0', current_setting('test.s')::uuid)::text, true);
select set_config('test.ba', (select id from public.workout_blocks where workout_id = current_setting('test.wa')::uuid)::text, true);
select set_config('test.sa1', (select id from public.workout_sets where block_id = current_setting('test.ba')::uuid and position = 0)::text, true);
select set_config('test.sa2', (select id from public.workout_sets where block_id = current_setting('test.ba')::uuid and position = 1)::text, true);

select is((select (title, status, scheduled_for, scheduled_time, assigned_by)::text from public.workouts where id = current_setting('test.wa')::uuid),
  '("Push Day",planned,2026-12-08,,cccccccc-0000-4000-8000-0000000000c0)', 'each gets their own copy: the coach''s, for today, unstarted');
select is((select array_agg(target_percent order by position) from public.workout_sets where block_id = current_setting('test.ba')::uuid),
  array[80, 85]::numeric[], 'with the template''s sets');
select is(pg_temp.n_text('aaaaaaaa-0000-4000-8000-0000000000a0', 'live:'),
  'Casey started a live workout | Tap to join: Push Day. | /w/' || current_setting('test.wa'), 'the client is invited to join');
select is(pg_temp.n_count('aaaaaaaa-0000-4000-8000-0000000000a0', 'assigned:'), 0::bigint, 'instead of being told it was assigned');

-- Participants know it's live from their own workout; the session is the coach's to read.
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-0000000000a0');
select is_empty($$ select id from public.live_sessions $$, 'a participant doesn''t read the session');
select is((select live_session_id::text from public.workouts where id = current_setting('test.wa')::uuid), current_setting('test.s'),
  'but sees their workout is in one');

-- ---------- both sides change anything ----------

select pg_temp.as_user('cccccccc-0000-4000-8000-0000000000c0');
select isnt_empty($$ update public.workouts set title = 'Push Day (heavy)', notes = 'Go slow on the way down'
                    where id = current_setting('test.wa')::uuid returning id $$, 'the coach renames it and writes a note');
select isnt_empty($$ insert into public.workout_blocks (id, workout_id, position, type, title)
                    values ('c0000000-0000-4000-8000-0000000000b9', current_setting('test.wa')::uuid, 1, 'text', 'Finisher') returning id $$,
  'adds a block');
select isnt_empty($$ insert into public.workout_sets (id, block_id, position, target_reps)
                    values ('c0000000-0000-4000-8000-0000000000e9', current_setting('test.ba')::uuid, 2, 8) returning id $$, 'adds a set');
select isnt_empty($$ delete from public.workout_sets where id = 'c0000000-0000-4000-8000-0000000000e9' returning id $$, 'and removes one');
select throws_ok($$ update public.workouts set owner_id = 'bbbbbbbb-0000-4000-8000-0000000000b0' where id = current_setting('test.wa')::uuid $$,
  '42501', 'live_session_locked', 'but never hands it to someone else');
select throws_ok($$ update public.workouts set kind = 'template' where id = current_setting('test.wa')::uuid $$,
  '42501', 'live_session_locked', 'or makes it a template');
select throws_ok($$ update public.workouts set live_session_id = null where id = current_setting('test.wa')::uuid $$,
  '42501', 'live_session_locked', 'or takes it out of the session');

select pg_temp.as_user('aaaaaaaa-0000-4000-8000-0000000000a0');
select isnt_empty($$ update public.workout_sets set target_reps = 3 where id = current_setting('test.sa2')::uuid returning id $$,
  'the client changes the coach''s plan');
select isnt_empty($$ insert into public.workout_blocks (workout_id, position, type, title)
                    values (current_setting('test.wa')::uuid, 2, 'text', 'Stretch') returning id $$, 'adds a block');
select isnt_empty($$ update public.workouts set notes = 'Shoulder is sore' where id = current_setting('test.wa')::uuid returning id $$,
  'and changes the coach''s note');
select isnt_empty($$ update public.workout_blocks set notes = 'Pause at the chest' where id = current_setting('test.ba')::uuid returning id $$,
  'and an exercise''s');
select throws_ok($$ update public.workouts set assigned_by = null where id = current_setting('test.wa')::uuid $$,
  '42501', 'live_session_locked', 'but doesn''t take it off the coach');
select throws_ok($$ update public.workouts set live_session_id = null where id = current_setting('test.wa')::uuid $$,
  '42501', 'live_session_locked', 'or out of the session');
select throws_ok($$ insert into public.workouts (kind, title, live_session_id) values ('workout', 'Mine', current_setting('test.s')::uuid) $$,
  '42501', 'live_session_locked', 'and puts no workout of their own into it');

-- Nobody else gets in: A's other coach, and a stranger.
select pg_temp.as_user('dddddddd-0000-4000-8000-0000000000d0');
select is_empty($$ update public.workouts set title = 'Mine now' where id = current_setting('test.wa')::uuid returning id $$,
  'another coach of the client changes nothing');
select is_empty($$ select id from public.live_sessions $$, 'nor reads the session');
select pg_temp.as_user('eeeeeeee-0000-4000-8000-0000000000e0');
select throws_ok($$ insert into public.workout_sets (block_id, position, target_reps) values (current_setting('test.ba')::uuid, 3, 5) $$,
  '42501', null, 'a stranger adds nothing');

-- ---------- starting together ----------

select pg_temp.as_user('aaaaaaaa-0000-4000-8000-0000000000a0');
select throws_ok($$ select public.start_live_session(current_setting('test.s')::uuid) $$, 'P0001', 'session_not_found',
  'only the coach starts the session');
select pg_temp.as_user('cccccccc-0000-4000-8000-0000000000c0');
select isnt(public.start_live_session(current_setting('test.s')::uuid), null, 'the coach starts it');
select is((select (count(*), count(distinct started_at))::text from public.workouts
           where live_session_id = current_setting('test.s')::uuid and status = 'in_progress'), '(2,1)',
  'and everyone''s under way from the same moment');

-- The coach logs a set for the client, freezing its load, and un-logs and re-logs it.
select isnt_empty($$ update public.workout_sets set actual_reps = 5, actual_weight_kg = 100, completed_at = now(),
                      basis_max_kg = 125, prescribed_load_kg = 100
                    where id = current_setting('test.sa1')::uuid returning id $$, 'the coach logs a set for the client');
select isnt_empty($$ update public.workout_sets set completed_at = null where id = current_setting('test.sa1')::uuid returning id $$,
  'un-logs it');
select isnt_empty($$ update public.workout_sets set completed_at = now() where id = current_setting('test.sa1')::uuid returning id $$,
  'and logs it again');

-- ---------- people come and go ----------

-- B never got going: taken off, their workout goes, and the coach's page hears about it.
reset role;
alter table public.live_sessions disable trigger live_sessions_updated_at;
update public.live_sessions set updated_at = '2000-01-01' where id = current_setting('test.s')::uuid;
alter table public.live_sessions enable trigger live_sessions_updated_at;
set local role authenticated;
select is(public.remove_live_participant(current_setting('test.wb')::uuid), 'removed', 'the coach takes B off, nothing logged');
select is_empty($$ select id from public.workouts where id = current_setting('test.wb')::uuid $$, 'and their workout goes');
select ok((select updated_at > '2000-01-02' from public.live_sessions where id = current_setting('test.s')::uuid),
  'which touches the session');

-- B and F join late: their workouts start at once. Someone already in is skipped.
select is((select count(*) from public.add_live_participants(current_setting('test.s')::uuid,
    array['bbbbbbbb-0000-4000-8000-0000000000b0', 'ffffffff-0000-4000-8000-0000000000f0']::uuid[], '2026-12-08')), 2::bigint,
  'B and F join');
select is((select count(*) from public.add_live_participants(current_setting('test.s')::uuid,
    array['aaaaaaaa-0000-4000-8000-0000000000a0']::uuid[], '2026-12-08')), 0::bigint, 'A is already in');
select throws_ok($$ select public.add_live_participants(current_setting('test.s')::uuid, array['eeeeeeee-0000-4000-8000-0000000000e0']::uuid[], '2026-12-08') $$,
  'P0001', 'not_your_client', 'a stranger can''t be added');
select set_config('test.wb2', pg_temp.w_of('bbbbbbbb-0000-4000-8000-0000000000b0', current_setting('test.s')::uuid)::text, true);
select set_config('test.wf', pg_temp.w_of('ffffffff-0000-4000-8000-0000000000f0', current_setting('test.s')::uuid)::text, true);
select is((select status from public.workouts where id = current_setting('test.wf')::uuid), 'in_progress', 'joining late, already started');

-- F trains and finishes early: the coach isn't told (they're right there), and it's F's again.
select pg_temp.as_user('ffffffff-0000-4000-8000-0000000000f0');
update public.workout_sets set actual_reps = 5, actual_weight_kg = 60, completed_at = now()
  where block_id = (select id from public.workout_blocks where workout_id = current_setting('test.wf')::uuid) and position = 0;
select lives_ok($$ select public.finish_workout(current_setting('test.wf')::uuid) $$, 'F finishes early');
select is(pg_temp.n_count('cccccccc-0000-4000-8000-0000000000c0', 'finished:'), 0::bigint, 'and the coach isn''t notified');
select pg_temp.as_user('cccccccc-0000-4000-8000-0000000000c0');
select is_empty($$ update public.workouts set title = 'Late' where id = current_setting('test.wf')::uuid returning id $$,
  'a finished workout is out of the coach''s hands');

-- B logs a set and leaves: their workout stays theirs, an ordinary assignment again.
select pg_temp.as_user('bbbbbbbb-0000-4000-8000-0000000000b0');
select isnt_empty($$ update public.workout_sets set actual_reps = 5, completed_at = now()
                    where block_id = (select id from public.workout_blocks where workout_id = current_setting('test.wb2')::uuid) and position = 0
                    returning id $$, 'B logs a set');
select is(public.remove_live_participant(current_setting('test.wb2')::uuid), 'detached', 'and leaves the session');
select throws_ok($$ update public.workout_sets set target_reps = 1
                    where block_id = (select id from public.workout_blocks where workout_id = current_setting('test.wb2')::uuid) and position = 1 $$,
  '42501', 'coach_plan_locked', 'the plan is the coach''s again');

-- B comes back and does nothing more: a no-show by the end.
select pg_temp.as_user('cccccccc-0000-4000-8000-0000000000c0');
select is((select count(*) from public.add_live_participants(current_setting('test.s')::uuid,
    array['bbbbbbbb-0000-4000-8000-0000000000b0']::uuid[], '2026-12-08')), 1::bigint, 'B is added back');
select set_config('test.wb3', pg_temp.w_of('bbbbbbbb-0000-4000-8000-0000000000b0', current_setting('test.s')::uuid)::text, true);

-- ---------- ending ----------

select pg_temp.as_user('aaaaaaaa-0000-4000-8000-0000000000a0');
select throws_ok($$ select public.end_live_session(current_setting('test.s')::uuid) $$, 'P0001', 'session_not_found',
  'only the coach ends the session');
select pg_temp.as_user('cccccccc-0000-4000-8000-0000000000c0');
select lives_ok($$ select public.end_live_session(current_setting('test.s')::uuid,
                    jsonb_build_array(jsonb_build_object('id', current_setting('test.sa2'), 'basis_max_kg', 125, 'prescribed_load_kg', 107.5))) $$,
  'the coach ends it');
select is((select (status, completed_at is not null)::text from public.workouts where id = current_setting('test.wa')::uuid), '(completed,t)',
  'A''s workout is finished');
select is((select (basis_max_kg, prescribed_load_kg)::text from public.workout_sets where id = current_setting('test.sa2')::uuid), '(125,107.5)',
  'with the loads worked out from A''s max frozen');
select is((select (basis_max_kg, prescribed_load_kg)::text from public.workout_sets where id = current_setting('test.sa1')::uuid), '(125,100)',
  'and what was frozen as it was logged kept');
select is_empty($$ select id from public.workouts where id = current_setting('test.wb3')::uuid $$, 'B, who logged nothing, is taken off');
select is((select status from public.workouts where id = current_setting('test.wb2')::uuid), 'in_progress',
  'the workout B left with stays theirs to finish');
select isnt((select ended_at from public.live_sessions where id = current_setting('test.s')::uuid), null, 'the session is over');
select is(pg_temp.n_count('cccccccc-0000-4000-8000-0000000000c0', 'finished:'), 0::bigint, 'and nobody''s told what they just saw');

-- The usual rules again.
select is_empty($$ update public.workouts set title = 'After' where id = current_setting('test.wa')::uuid returning id $$,
  'the coach can''t change it now');
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-0000000000a0');
select throws_ok($$ update public.workout_sets set target_reps = 1 where id = current_setting('test.sa2')::uuid $$,
  '42501', 'coach_plan_locked', 'and the plan is the coach''s again');
select throws_ok($$ select public.remove_live_participant(current_setting('test.wa')::uuid) $$, 'P0001', 'participant_not_found',
  'nobody leaves a session that''s over');

-- ---------- a blank session, and a client who stops being coached ----------

select pg_temp.as_user('cccccccc-0000-4000-8000-0000000000c0');
select is(public.create_live_session(array['aaaaaaaa-0000-4000-8000-0000000000a0']::uuid[], '2026-12-09',
    p_title => 'Open gym', p_new_id => 'e0000000-0000-4000-8000-000000000002'),
  'e0000000-0000-4000-8000-000000000002'::uuid, 'once it''s over the coach can go live again, with a blank page');
select set_config('test.wa2', pg_temp.w_of('aaaaaaaa-0000-4000-8000-0000000000a0', 'e0000000-0000-4000-8000-000000000002')::text, true);
select is((select (title, (select count(*) from public.workout_blocks where workout_id = w.id))::text from public.workouts w
           where id = current_setting('test.wa2')::uuid), '("Open gym",0)', 'named after the session, empty');
select is(pg_temp.n_count('aaaaaaaa-0000-4000-8000-0000000000a0', 'assigned:'), 0::bigint, 'still no "assigned" notification');

-- The coach builds B's workout as they go and finishes it for them.
select is((select count(*) from public.add_live_participants('e0000000-0000-4000-8000-000000000002',
    array['bbbbbbbb-0000-4000-8000-0000000000b0']::uuid[], '2026-12-09')), 1::bigint, 'B joins the open gym');
select set_config('test.wb4', pg_temp.w_of('bbbbbbbb-0000-4000-8000-0000000000b0', 'e0000000-0000-4000-8000-000000000002')::text, true);
insert into public.workout_blocks (id, workout_id, position, type, exercise_id)
  values ('c0000000-0000-4000-8000-0000000000ba', current_setting('test.wb4')::uuid, 0, 'exercise', pg_temp.bench());
insert into public.workout_sets (block_id, position, target_reps, actual_reps, completed_at)
  values ('c0000000-0000-4000-8000-0000000000ba', 0, 10, 10, now());
select lives_ok($$ select public.finish_workout(current_setting('test.wb4')::uuid) $$, 'the coach finishes B''s workout for them');
select is((select status from public.workouts where id = current_setting('test.wb4')::uuid), 'completed', 'and it''s done');
select is(pg_temp.n_count('cccccccc-0000-4000-8000-0000000000c0', 'finished:'), 0::bigint, 'with nobody notified');

select pg_temp.as_user('aaaaaaaa-0000-4000-8000-0000000000a0');
select isnt_empty($$ update public.coach_clients set status = 'ended' where coach_id = 'cccccccc-0000-4000-8000-0000000000c0'
                      and client_id = auth.uid() returning 1 $$, 'A stops being coached by C mid-session');
select pg_temp.as_user('cccccccc-0000-4000-8000-0000000000c0');
select throws_ok($$ insert into public.workout_blocks (workout_id, position, type) values (current_setting('test.wa2')::uuid, 0, 'text') $$,
  '42501', null, 'and the coach is out of it');
select lives_ok($$ select public.end_live_session('e0000000-0000-4000-8000-000000000002') $$, 'the coach ends the session');
select pg_temp.as_user('aaaaaaaa-0000-4000-8000-0000000000a0');
select is((select status from public.workouts where id = current_setting('test.wa2')::uuid), 'planned', 'which leaves A''s workout to A');

-- ---------- one statement taking a template and its session's workouts ----------

-- Each removal touches the session; with the template going in the same statement, that mustn't
-- trip over the template reference before its "set null" has happened.
select pg_temp.as_user('cccccccc-0000-4000-8000-0000000000c0');
select lives_ok($$ select public.create_live_session(array['bbbbbbbb-0000-4000-8000-0000000000b0', 'ffffffff-0000-4000-8000-0000000000f0']::uuid[],
    '2026-12-10', p_template => 'c0000000-0000-4000-8000-00000000000f', p_new_id => 'e0000000-0000-4000-8000-000000000003') $$,
  'the coach goes live with B and F from Push Day');
reset role;
select lives_ok($$ delete from public.workouts where id = 'c0000000-0000-4000-8000-00000000000f'
                     or live_session_id = 'e0000000-0000-4000-8000-000000000003' $$,
  'one statement can take the template and both workouts in its session');
select is((select source_template_id from public.live_sessions where id = 'e0000000-0000-4000-8000-000000000003'), null::uuid,
  'the session forgets its template');
set local role authenticated;

-- ---------- Realtime ----------

select ok(exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'live_sessions'),
  'the coach''s page follows the session through Realtime');

select * from finish();
rollback;
