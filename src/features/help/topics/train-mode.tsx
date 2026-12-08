import { ArrowUp, Check, Dumbbell, Gauge, Repeat, Timer, Trophy } from 'lucide-react'
import { B, Bullets, Detail, K, M, Note, See, Shot, Step, Steps, Tip, Ui } from '../kit'
import type { Topic } from '../types'

export const trainMode: Topic = {
  id: 'train-mode',
  group: 'training',
  title: 'Training and logging',
  summary: 'Log your sets as you lift, spot records, finish the session and rate how hard it was.',
  tile: 'Log, finish, rate',
  icon: Dumbbell,
  sections: [
    {
      id: 'start-training',
      title: 'Starting a session',
      keywords: 'train mode begin start workout button lifting clock timer awake screen dimmed check not started',
      body: (
        <>
          <p>
            Open the workout and flip the switch at the top to <Ui>Train</Ui>. The first exercise you haven't finished opens by itself.
            When you're ready to begin, tap <Ui>Start workout</Ui> at the bottom <M n={5} />.
          </p>
          <Shot
            name="train-mode"
            alt="A workout in Train mode with the first exercise open and empty check buttons"
            caption={<><K n={1}>The plan</K>, <K n={2}>what you lifted</K>, <K n={3}>the check</K>, <K n={4}>the session</K>, <K n={5}>Start</K></>}
          />
          <Bullets>
            <li>
              Switching to Train doesn't record anything. The session starts, and its clock with it, when you tap <Ui>Start workout</Ui>.
              Until then the checks are dimmed, but you can fill in weights and reps ahead of time.
            </li>
            <li>
              <Ui>Start workout</Ui> on the Home screen opens the workout straight in Train.
            </li>
            <li>The screen stays on while you're training your own workout, so it won't lock between sets.</li>
          </Bullets>
        </>
      ),
    },
    {
      id: 'logging-sets',
      title: 'Logging sets',
      keywords: 'log set complete check weight reps target hint differs from plan amber dot undo distance time tempo rpe effort coach plan locked',
      body: (
        <>
          <Steps>
            <Step>
              <M n={1} /> <B>Target</B> is the plan for the set, such as "8 × 135".
            </Step>
            <Step>
              <M n={2} /> The weight and reps fields show the plan in faint text (or what you lifted last time). Type over them if you did
              something different.
            </Step>
            <Step>
              <M n={3} /> Tap the <Ui icon={Check} label="Complete set" /> check. It logs the set with what's in the fields, faint values
              included, so a set done exactly as planned is one tap.
            </Step>
          </Steps>
          <Bullets>
            <li>Tapping the check again un-logs the set.</li>
            <li>
              <M n={4} /> The strip above the button shows <Ui icon={Timer}>time</Ui> since you started, a progress bar and how many sets
              are done.
            </li>
            <li>A set you logged differently from the plan gets an amber dot, and its target turns amber.</li>
            <li>
              An exercise with a <B>Time</B>, <B>Distance</B> or <B>RPE</B> column logs those too, planned values in faint text like the rest.
              RPE is how hard the set felt, 0 to 10, and it's left for you to fill in. A <B>Tempo</B> shows under the target.{' '}
              <See topic="building-a-workout" section="columns">
                Columns
              </See>
            </li>
            <li>
              On a workout your coach planned, the weights are theirs: each set logs the weight they set, and you fill in the reps (and any
              time, distance or RPE). A set they left without a weight takes what you lifted. If they change a set while you train, your
              screen updates by itself.{' '}
              <See topic="training-with-a-coach">Training with a coach</See>
            </li>
          </Bullets>
          <Detail
            name="train-logging"
            alt="Bench Press with three logged sets: one short on reps, and a record on the last"
            caption="Set 2 was a rep short of the plan, so it's marked amber. Set 3 beat the best weight ever, so it gets a trophy."
          />
        </>
      ),
    },
    {
      id: 'records',
      title: 'Records',
      keywords: 'pr personal record trophy heaviest best estimated 1rm most reps',
      body: (
        <>
          <p>
            When a set beats your history for that exercise, a <Ui icon={Trophy} label="Trophy" /> takes the place of its number. There are
            three kinds of record:
          </p>
          <Bullets>
            <li>
              <B>Heaviest</B>: the most weight you've lifted.
            </li>
            <li>
              <B>Best estimated 1RM</B>: the strongest set once weight and reps are combined.
            </li>
            <li>
              <B>Most reps</B>: the most reps in a set.
            </li>
          </Bullets>
          <p>Trophies show while you train. Once a workout is finished, its records are listed at the top instead.</p>
        </>
      ),
    },
    {
      id: 'finish',
      title: 'Finishing',
      keywords: 'finish workout done complete rpe effort how hard summary keep training',
      body: (
        <>
          <p>
            When you're done, tap <Ui>Finish workout</Ui>, in the place of <Ui>Start workout</Ui>. A summary shows your time, sets, volume and any records:
          </p>
          <Detail name="finish-sheet" alt="The Finish workout sheet: 52 minutes, 9 of 9 sets, 6K lb and a Bench Press record" />
          <Bullets>
            <li>
              <Ui>Finish workout</Ui> ends the session. <Ui>Keep training</Ui> takes you back.
            </li>
            <li>If some sets aren't logged, it tells you. They stay in the plan but don't count toward your history.</li>
          </Bullets>
          <p>
            Then it asks <B>How hard was it?</B> Pick 1 to 10 (1 is very light, 10 is everything you had) and tap <Ui>Done</Ui>. Tap the
            number again to clear it, or skip it.
          </p>
          <Detail name="workout-complete" alt="Workout complete, with the effort picker set to 7, Hard" />
          <Note>
            Finishing locks in the loads of percentage sets. Changing your max later won't rewrite a finished workout.{' '}
            <See topic="percentages-and-loads" section="planned-vs-actual">
              Planned vs actual
            </See>
          </Note>
        </>
      ),
    },
    {
      id: 'after',
      title: 'Finished workouts',
      keywords: 'logged history rpe effort rate repeat workout session summary',
      body: (
        <>
          <Shot
            name="logged-workout"
            alt="A finished workout with its session summary, records and effort"
            caption={<><K n={1}>Logged</K>, <K n={2}>the session and its records</K>, <K n={3}>effort</K></>}
          />
          <Bullets>
            <li>
              <M n={1} /> The switch reads <Ui>Logged</Ui> instead of Train.
            </li>
            <li>
              <M n={2} /> <B>Session</B> shows the time, sets, volume and records.
            </li>
            <li>
              <M n={3} /> <Ui icon={Gauge}>Effort</Ui> shows your rating, such as "RPE 7 · Hard", or <Ui>Rate effort</Ui> if you skipped it.
              Tap it to change it.
            </li>
            <li>
              <Ui icon={Repeat}>Repeat workout</Ui> at the bottom makes a copy for today.
            </li>
          </Bullets>
          <Detail
            name="logged-bench"
            alt="A finished exercise with its 1RM used and three logged sets"
            caption="An open exercise shows what you lifted against the plan, and the 1RM its percentages used."
          />
          <p>
            The effort scale: 1–2 Very light, 3–4 Light, 5–6 Moderate, 7–8 Hard, 9 Very hard, 10 Max effort. History lists each workout with
            its date, exercises and effort.
          </p>
        </>
      ),
    },
    {
      id: 'comments',
      title: 'Comments',
      keywords: 'comment message coach reply thread chat',
      body: (
        <>
          <p>
            A workout your coach assigned has a <B>Comments</B> section at the bottom, shared by you and your coach. It's there before,
            during and after the session.
          </p>
          <Shot name="coach-review" alt="A finished workout with a comment thread between a client and their coach" />
          <Bullets>
            <li>
              Type in <B>Write a comment…</B> and tap <Ui icon={ArrowUp} label="Send comment" />.
            </li>
            <li>You can delete your own comments.</li>
          </Bullets>
          <Tip>
            Comments only appear on workouts from a coach.{' '}
            <See topic="training-with-a-coach" section="notes-comments">
              Notes and comments
            </See>
          </Tip>
        </>
      ),
    },
  ],
}
