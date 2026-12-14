import { BookmarkPlus, Handshake } from 'lucide-react'
import { B, Bullets, Detail, Note, See, Shot, Step, Steps, Ui } from '../kit'
import type { Topic } from '../types'

export const trainingWithACoach: Topic = {
  id: 'training-with-a-coach',
  group: 'coaching',
  title: 'Training with a coach',
  summary: 'For clients: joining a coach, what they can see, and working from the workouts they send.',
  tile: 'For clients',
  icon: Handshake,
  sections: [
    {
      id: 'join',
      title: 'Joining a coach',
      keywords: 'join invite accept code link',
      body: (
        <>
          <p>Your coach sends you an invite link, or a code.</p>
          <Shot name="join" alt="A coaching invite: Coach Casey wants to coach you, with Accept invite and Not now" />
          <Steps>
            <Step>
              Open the link. If you don't have an account yet, create one and you'll come back to the invite.
            </Step>
            <Step>Read what your coach will be able to see and do.</Step>
            <Step>
              Tap <Ui>Accept invite</Ui>, or <Ui>Not now</Ui>.
            </Step>
          </Steps>
          <p>
            With a code instead: Settings › <B>Join a coach with a code</B>, enter the <B>Invite code</B> and tap <Ui>Continue</Ui>.
          </p>
          <Note>
            An invite works once and lasts 14 days. If it says it's been used or has expired, ask your coach for a new one.
          </Note>
        </>
      ),
    },
    {
      id: 'what-coach-sees',
      title: 'What your coach sees',
      keywords: 'privacy coach access see data',
      body: (
        <Bullets>
          <li>Your workouts, maxes and progress, including how hard you rated each session and each set.</li>
          <li>They can assign workouts and programs and record a max for you, and change a workout they sent until you finish it.</li>
          <li>
            While you're training, whether it's their workout or one of your own, they can watch your sets come in and change anything in
            it: exercises, sets, weights, notes, even a set you've logged. You see each change as they make it, and a message says when
            they're updating your workout.
          </li>
          <li>In a live session with them, they can do the same and log sets for you, until the session ends.</li>
          <li>
            Before you start, your own workouts are yours alone. Once you finish, what you logged stays as you logged it, and they can never
            delete one of your workouts.
          </li>
        </Bullets>
      ),
    },
    {
      id: 'live',
      title: 'Training live with your coach',
      keywords: 'live session join gym in person group class together coach logs for me leave',
      body: (
        <>
          <p>
            When your coach goes live with you, you get a notification, and Home shows the workout with a <Ui>Join</Ui> button. It opens in
            Train.
          </p>
          <Bullets>
            <li>
              Your coach usually starts everyone together. To start on your own, tap <Ui>Start workout</Ui>.
            </li>
            <li>
              While the session is open, you and your coach can both change anything in your workout: the sets, the weights, the exercises,
              the notes. Either of you can log a set, and each sees the other's changes as they happen.
            </li>
            <li>
              When your coach ends the session, your workout is finished and saved to your history. You can finish it sooner yourself.
            </li>
            <li>
              To leave, open the workout's menu and tap <B>Leave session…</B> If you've logged a set, the workout stays on your plan.
            </li>
          </Bullets>
        </>
      ),
    },
    {
      id: 'assigned-workouts',
      title: 'Workouts from your coach',
      keywords: 'assigned workout from coach program banner badge plan locked skip remove change weight reps',
      body: (
        <>
          <p>
            Workouts your coach sends appear on your plan marked <B>From Coach Casey</B> (with your coach's name). Their loads come from your
            own maxes.
          </p>
          <p>
            The plan is your coach's: they choose the exercises, sets and weights, and you log it. A workout from them opens straight in
            Train, where you fill in the reps you did (and any time, distance or RPE), and each set logs the weight they set. You can still
            move it to another day.{' '}
            <See topic="train-mode" section="logging-sets">
              Logging sets
            </See>
          </p>
          <p>
            Can't make one? Its <B>Remove from plan…</B> takes it off your plan, and your coach is told you skipped it. A program from your
            coach shows as a banner on your plan. Its menu lets you <B>Skip a day…</B> of it, <Ui icon={BookmarkPlus}>Save to my library</Ui>{' '}
            or stop it, and your coach hears about a skip or a stop too.{' '}
            <See topic="planning" section="programs-on-plan">
              Programs on your plan
            </See>
          </p>
          <Note>If you leave your coach, the workouts they planned become yours to change.</Note>
        </>
      ),
    },
    {
      id: 'notes-comments',
      title: 'Notes and comments',
      keywords: 'note from coach cue comment reply read only',
      body: (
        <>
          <p>
            Your coach's notes show as <B>Note from Coach Casey</B>: one for the whole session, and cues on single exercises. You can't edit
            them; reply in the comments instead.
          </p>
          <Shot name="client-assigned" alt="A workout from a coach with a note for the session and a cue on Back Squat" />
          <p>
            At the bottom of every workout from your coach there's a <B>Comments</B> thread you share with them.{' '}
            <See topic="train-mode" section="comments">
              Comments
            </See>
          </p>
        </>
      ),
    },
    {
      id: 'leave',
      title: 'Leaving a coach',
      keywords: 'leave coach stop end coaching',
      body: (
        <>
          <p>
            Settings › <B>Your coach</B> shows who coaches you. Tap <Ui>Leave</Ui>, then <Ui>Confirm</Ui>.
          </p>
          <Detail name="settings-coaching" alt="Settings showing Your coach, Coach Casey, with a Leave button" />
          <p>Workouts they already assigned stay in your journal.</p>
        </>
      ),
    },
  ],
}
