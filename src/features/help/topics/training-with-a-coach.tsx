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
          <li>Your workouts, maxes and progress, including how hard you rated each session.</li>
          <li>They can assign workouts and programs, record a max for you, and adjust a workout they sent until you start it.</li>
          <li>They can't change what you logged or your effort ratings, and your own workouts stay yours.</li>
        </Bullets>
      ),
    },
    {
      id: 'assigned-workouts',
      title: 'Workouts from your coach',
      keywords: 'assigned workout from coach program banner badge',
      body: (
        <>
          <p>
            Workouts your coach sends appear on your plan marked <B>From Coach Casey</B> (with your coach's name). Their loads come from your
            own maxes. Train them like any other workout.
          </p>
          <p>
            A program from your coach shows as a banner on your plan. Its menu lets you{' '}
            <Ui icon={BookmarkPlus}>Save to my library</Ui> or stop it.{' '}
            <See topic="planning" section="programs-on-plan">
              Programs on your plan
            </See>
          </p>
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
