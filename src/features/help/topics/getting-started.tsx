import { CircleHelp, Plus, Rocket, Settings } from 'lucide-react'
import { B, Bullets, K, Note, See, Shot, Step, Steps, Tip, Ui } from '../kit'
import type { Topic } from '../types'

export const gettingStarted: Topic = {
  id: 'getting-started',
  group: 'basics',
  title: 'Getting started',
  summary: 'What the app does, how to sign in, and the few things worth setting up first.',
  tile: 'Sign in and set up',
  icon: Rocket,
  sections: [
    {
      id: 'what-it-is',
      title: 'What Inside Out Training does',
      keywords: 'about overview journal intro',
      body: (
        <>
          <p>
            Inside Out Training is a strength journal. You plan workouts, lift, and log what you actually did, and the app keeps your
            history, records and progress for you.
          </p>
          <Bullets>
            <li>
              A <B>workout</B> is a page of exercise blocks (sets, reps and loads) and text blocks (warm-ups, cues, anything).
            </li>
            <li>
              Sets can be planned as a <B>percentage of your max</B>, so the weights work themselves out from your 1RM.
            </li>
            <li>
              When you train, you log what you lifted. The plan stays as it was written, so you can always compare the two.
            </li>
            <li>Workouts sit on a weekly calendar, and you can save the ones you like and build multi-week programs.</li>
            <li>Coaching is optional: a coach can plan for you, or you can coach others from the same app.</li>
          </Bullets>
        </>
      ),
    },
    {
      id: 'sign-in',
      title: 'Signing in with a code',
      keywords: 'login log in account create register password email code otp verify',
      body: (
        <>
          <p>There are no passwords. Each time you sign in, the app emails you a 6-digit code.</p>
          <Shot name="sign-in" alt="The sign-in screen with an email field" caption={<><K n={1}>Sign in or Create account</K>, <K n={2}>your email</K>, <K n={3}>send the code</K></>} />
          <Steps>
            <Step>
              Pick <Ui>Sign in</Ui> if you already have an account, or <Ui>Create account</Ui> if you're new.
            </Step>
            <Step>
              Type your email and tap <Ui>Email me a code</Ui>.
            </Step>
            <Step>
              Open the email and type the 6 digits. The app signs you in as soon as the last digit is in; there's nothing else to tap.
            </Step>
          </Steps>
          <Shot name="sign-in-code" alt="The code screen with a 6-digit code field" caption={<><K n={1}>The code</K> and <K n={2}>Resend code</K></>} />
          <Bullets>
            <li>
              A code lasts 10 minutes. If it doesn't arrive, check your spam folder, then use <Ui>Resend code</Ui>, which unlocks after a
              minute.
            </li>
            <li>
              <B>Sign in</B> never creates an account. If you mistype your address you'll see "No account uses that email" rather than ending
              up with a second, empty account.
            </li>
            <li>
              <Ui>Use a different email</Ui> takes you back to change the address.
            </li>
          </Bullets>
          <Tip>On a phone, the keyboard usually offers the code from your Mail app, so you can fill it in with one tap.</Tip>
        </>
      ),
    },
    {
      id: 'install',
      title: 'The app and the website',
      keywords: 'install home screen iphone android pwa safari update download',
      body: (
        <>
          <p>
            Inside Out Training runs as an iPhone and Android app, and as a website. Your account and training are the same everywhere; sign
            in on each device you use.
          </p>
          <Bullets>
            <li>
              On an iPhone you can also add the website to your Home Screen: open it in Safari, tap <B>Share</B>, then{' '}
              <B>Add to Home Screen</B>. It then opens like an app and keeps its own sign-in.
            </li>
            <li>
              The website updates itself. When a new version is ready you'll see <B>Update available</B> with a <Ui>Reload</Ui> button; it
              waits for you, so you never lose a set mid-workout.
            </li>
            <li>The phone apps update through the App Store and Google Play.</li>
          </Bullets>
        </>
      ),
    },
    {
      id: 'first-steps',
      title: 'First-time setup',
      keywords: 'setup onboarding checklist start begin new',
      body: (
        <>
          <p>After signing in for the first time you land on Home. A few minutes here makes everything else work better:</p>
          <Steps>
            <Step>
              Tap the <Ui icon={Settings} label="Settings" /> gear on Home and add your <B>Name</B>. Coaches and clients see it.
            </Step>
            <Step>
              Set your <B>Weekly goal</B>, the number of sessions you aim for each week. It starts at 3.
            </Step>
            <Step>
              Under <B>Loading</B>, pick pounds or kilograms and the smallest plate jump you can make.{' '}
              <See topic="percentages-and-loads" section="rounding-units">
                Units and rounding
              </See>
            </Step>
            <Step>
              Add a 1RM for your main lifts from Home › <B>Exercises</B>. Percentage sets need one.{' '}
              <See topic="exercises-and-maxes" section="maxes">
                Updating a max
              </See>
            </Step>
            <Step>
              Plan your first session with <Ui icon={Plus} label="New workout" /> on Home.{' '}
              <See topic="building-a-workout" section="start">
                Building a workout
              </See>
            </Step>
          </Steps>
          <Note title="Nothing planned yet?">
            Home shows <B>Nothing planned</B> and a <Ui>New Workout</Ui> button until there's a workout on your calendar.
          </Note>
          <p>
            You can come back to this guide any time from the <Ui icon={CircleHelp} label="How to use" /> button on Home, or from Settings ›{' '}
            <B>How to use</B>.
          </p>
        </>
      ),
    },
  ],
}
