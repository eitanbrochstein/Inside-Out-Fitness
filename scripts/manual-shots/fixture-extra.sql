-- What the manual shows that supabase/seed.sql doesn't have, added to the tour accounts only.
-- Run as postgres, so the guards that keep clients off a coach's notes (they check for the
-- authenticated role) don't apply.

do $$
declare
  sam constant uuid := 'a0000000-0000-4000-8000-000000000001';
  coach constant uuid := 'a0000000-0000-4000-8000-000000000002';
  alex constant uuid := 'a0000000-0000-4000-8000-000000000031';
  w uuid;
begin
  -- Two sessions a week, so Home shows a goal met and a streak rather than "1 to go" and 0.
  update public.profiles set weekly_goal = 2 where id = sam;

  -- This week's lower-body day comes from the coach, with a note for the session and a cue on the squat.
  update public.workouts
  set assigned_by = coach, assigned_at = now() - interval '2 days',
      notes = 'Stay tight through every rep. Stop a set early if your form slips.'
  where owner_id = sam and title = 'Lower Body — Day 2'
  returning id into w;
  update public.workout_blocks b set notes = 'Brace first, then sit between your heels.'
  from public.exercises e
  where b.workout_id = w and b.exercise_id = e.id and e.name = 'Back Squat';

  -- Last week's lower-body day: assigned, rated, and talked about.
  select id into w from public.workouts
  where owner_id = sam and title = 'Lower Body A' and status = 'completed'
  order by completed_at desc limit 1;
  update public.workouts set assigned_by = coach, assigned_at = completed_at - interval '3 days', rpe = 7 where id = w;
  insert into public.workout_comments (workout_id, author_id, body, created_at)
  select w, coach, 'Squats looked fast today. We''ll add 5 lb next week.', completed_at + interval '2 hours'
  from public.workouts where id = w;
  insert into public.workout_comments (workout_id, author_id, body, created_at)
  select w, sam, 'Felt good. The last set of RDLs was tough.', completed_at + interval '3 hours'
  from public.workouts where id = w;

  -- Alex's latest session, as the coach reviews it.
  select id into w from public.workouts
  where owner_id = alex and status = 'completed'
  order by completed_at desc limit 1;
  update public.workouts set rpe = 8 where id = w;
  insert into public.workout_comments (workout_id, author_id, body, created_at)
  select w, alex, 'Bench moved well. Rows felt heavy.', completed_at + interval '1 hour'
  from public.workouts where id = w;
  insert into public.workout_comments (workout_id, author_id, body, created_at)
  select w, coach, 'Nice work. Keep the same row weight next time and own every rep.', completed_at + interval '4 hours'
  from public.workouts where id = w;
end $$;
