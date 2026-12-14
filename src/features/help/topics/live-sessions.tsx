import { Ellipsis, Radio } from 'lucide-react'
import { B, Bullets, Note, See, Step, Steps, Tip, Ui } from '../kit'
import type { Topic } from '../types'

export const liveSessions: Topic = {
  id: 'live-sessions',
  group: 'coaching',
  title: 'Live sessions',
  summary: 'Train one client or a group at once, in person: you and they both log and change their workouts as you go.',
  tile: 'Train clients live',
  icon: Radio,
  sections: [
    {
      id: 'go-live',
      title: 'Going live',
      keywords: 'live session start group class gym in person personal training together now host',
      body: (
        <>
          <p>For a session at the gym, with one client or several training at the same time.</p>
          <Steps>
            <Step>
              On Coaching, tap <Ui icon={Radio}>Go Live</Ui>. Or from a template's <Ui icon={Ellipsis} label="More" /> menu, <B>Go live with
              clients…</B>, or from a client's page, <B>Train live now…</B>
            </Step>
            <Step>
              Pick the <B>Workout</B>: one of your templates, or <B>Blank workout</B> to build it together as you go. Nothing is picked for
              you, and the exercises it will copy are listed under it, so you can check it's the one you mean.
            </Step>
            <Step>
              Give the session a name if you like. It only names the session: each client's workout keeps the template's name.
            </Step>
            <Step>
              Tick <B>Who's training</B>, then tap <Ui>Go live</Ui>.
            </Step>
          </Steps>
          <Bullets>
            <li>
              Each client gets their own copy of the workout, with percentage sets worked out from their own maxes, the same as assigning.{' '}
              <See topic="percentages-and-loads">Percentages</See>
            </li>
            <li>
              They get a notification to join, and the workout is on their Home screen with a Join button. It isn't put on a day of their
              plan; once it's done, it shows on the day they did it.
            </li>
            <li>
              If you've just changed the template and your phone hasn't uploaded the change yet, Go live waits for it. Offline, it asks you to
              connect first, so nobody gets an old copy.
            </li>
            <li>You can have one live session open at a time. Coaching shows it at the top until you end it.</li>
          </Bullets>
        </>
      ),
    },
    {
      id: 'during',
      title: 'Running the session',
      keywords: 'start session together clock switch between clients chips log for client change anything edit train',
      body: (
        <>
          <p>
            The session page shows everyone: how many sets they've done, the exercise they're on and the last set they logged. It updates as
            sets come in.
          </p>
          <Bullets>
            <li>
              <Ui>Start session</Ui> starts everyone's workout, and their clocks, at once. A client can also tap <Ui>Start workout</Ui> on
              their own.
            </li>
            <li>
              Tap someone to open their workout. The names along the top switch between people; <B>Session</B> goes back to the overview.
            </li>
            <li>
              While the session is open, you and the client can both change anything in their workout: log or un-log sets, change weights and
              reps, add or remove exercises and sets, and edit the notes. Each of you sees the other's changes the moment they're made.
            </li>
            <li>
              To switch an exercise between reps and time (a plank held for 30 sec, or done for reps), tap the <B>Reps</B> or <B>Sec</B>{' '}
              heading above its sets.
            </li>
            <li>
              Loads show in the client's unit and plate rounding, as they see them. <Ui>Finish for Alex</Ui> finishes one person's workout
              early.
            </li>
          </Bullets>
          <Tip>
            A client doesn't need their phone out: you can log every set for them. If they do have it, whoever taps first logs the set.
          </Tip>
        </>
      ),
    },
    {
      id: 'people',
      title: 'Adding and removing people',
      keywords: 'add client join late remove leave session',
      body: (
        <Bullets>
          <li>
            <Ui>Add</Ui> on the session page brings in more of your clients. Once the session has started, their workout starts as they join.
          </li>
          <li>
            A person's <Ui icon={Ellipsis} label="More" /> on the session page, or <B>Remove from session…</B> in their workout's menu, takes
            them off. If they haven't logged a set, their workout goes; otherwise it stays on their plan for them to finish.
          </li>
          <li>A client can leave the session the same way, from their workout's menu.</li>
        </Bullets>
      ),
    },
    {
      id: 'ending',
      title: 'Ending the session',
      keywords: 'end session finish everyone no show history',
      body: (
        <>
          <p>
            Tap <Ui>End session</Ui>. The sheet shows what happens to each person before you confirm:
          </p>
          <Bullets>
            <li>Anyone who logged a set has their workout finished and saved to their history, with today's loads kept.</li>
            <li>Anyone who logged nothing is taken off, and their empty workout is removed.</li>
            <li>
              To call a session off before it starts, tap <Ui>End</Ui> at the top of the session page: everyone in it is taken off.
            </li>
          </Bullets>
          <Note>
            Once it's over the usual rules are back: a finished workout is read-only to you, and the client can't change your plan. You
            aren't notified that each one finished, since you were there.
          </Note>
        </>
      ),
    },
  ],
}
