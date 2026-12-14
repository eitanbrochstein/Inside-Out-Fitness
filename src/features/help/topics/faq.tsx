import { LifeBuoy } from 'lucide-react'
import { B, See, Ui } from '../kit'
import type { Topic } from '../types'

export const faq: Topic = {
  id: 'faq',
  group: 'more',
  title: 'Tips and troubleshooting',
  summary: 'Quick answers to the questions that come up most.',
  tile: 'Common questions, quick answers',
  icon: LifeBuoy,
  sections: [
    {
      id: 'no-code',
      title: "My sign-in code didn't arrive",
      keywords: 'email code missing spam sign in login too many',
      body: (
        <p>
          Check your spam folder first. After a minute you can tap <Ui>Resend code</Ui>; each code lasts 10 minutes. If it says no account uses
          your email, check the address for typos, or switch to <B>Create account</B> if you're new. "Too many codes sent" means waiting a few
          minutes before trying again.
        </p>
      ),
    },
    {
      id: 'dash-load',
      title: 'A load shows "—"',
      keywords: 'dash empty load missing max percentage',
      body: (
        <p>
          The set is a percentage and there's no max to take it from. Set a 1RM for that exercise, or a training max if the exercise is set to
          use one.{' '}
          <See topic="exercises-and-maxes" section="maxes">
            Setting a max
          </See>
        </p>
      ),
    },
    {
      id: 'old-workout',
      title: "I updated my max, but an old workout didn't change",
      keywords: 'max update finished workout frozen locked',
      body: (
        <p>
          That's on purpose. Finished workouts keep the loads you actually lifted; only planned ones follow your new max.{' '}
          <See topic="percentages-and-loads" section="planned-vs-actual">
            Planned vs actual
          </See>
        </p>
      ),
    },
    {
      id: 'cant-edit-note',
      title: "I can't edit a note",
      keywords: 'note locked coach read only cue',
      body: <p>It's from your coach. Their notes and cues are read-only for you; reply in the workout's comments instead.</p>,
    },
    {
      id: 'read-only',
      title: 'Coaches: "…finished this workout" or "That just changed on …\'s phone"',
      keywords: 'coach edit assigned read only started finished logged set changed phone',
      body: (
        <p>
          You can change a client's workout until they finish it, but your change reached it a moment too late: they had just finished it,
          or changed the same thing on their phone. The page shows the latest now. Comment on a finished workout instead, or adjust their
          next one.{' '}
          <See topic="templates-and-assigning" section="edit-until-started">
            Editing what you assigned
          </See>
        </p>
      ),
    },
    {
      id: 'coach-plan',
      title: "Clients: why can't I change the weight?",
      keywords: 'client coach plan locked weight sets exercises edit',
      body: (
        <p>
          On a workout from your coach, the plan is theirs: you log the reps, and each set logs the weight they set. Ask in the comments if
          something needs changing. You can still move it to another day or skip it.{' '}
          <See topic="training-with-a-coach" section="assigned-workouts">
            Workouts from your coach
          </See>
        </p>
      ),
    },
    {
      id: 'undo',
      title: 'What can be undone?',
      keywords: 'undo delete restore mistake',
      body: (
        <p>
          Deleting a block, a set or a max shows <Ui>Undo</Ui> for a few seconds. Deleting a whole workout, program or week asks first instead,
          because it can't be undone.
        </p>
      ),
    },
    {
      id: 'offline',
      title: '"Saved on this device"',
      keywords: "offline connection error save failed internet couldn't save upload sync",
      body: (
        <>
          <p>
            The app couldn't upload some changes to a workout, usually because there's no connection. They're kept on your device, even if you
            close the app, and upload by themselves when you're back online. Keep training as normal.
          </p>
          <p>
            Don't delete the app or sign in somewhere else to find them: until they upload, they're only on this device. Maxes, programs,
            comments and settings aren't kept this way. If one of those shows "Couldn't save that change", make it again.
          </p>
        </>
      ),
    },
    {
      id: 'update',
      title: '"Update available"',
      keywords: 'update new version reload website',
      body: (
        <p>
          On the website, a new version is ready. Tap <Ui>Reload</Ui> when it suits you; it waits, so you won't lose a set. The phone apps
          update through the App Store and Google Play instead.
        </p>
      ),
    },
    {
      id: 'iphone-notifications',
      title: "Notifications won't turn on on my iPhone",
      keywords: 'iphone notifications website home screen safari',
      body: (
        <p>
          On the website, iPhones only allow notifications from a Home Screen app. Add Inside Out Training to your Home Screen from Safari's
          Share menu, open it from there, and turn them on.{' '}
          <See topic="notifications" section="turn-on">
            Turning them on
          </See>
        </p>
      ),
    },
    {
      id: 'invite-website',
      title: 'An invite link opened the website',
      keywords: 'invite link app website join code',
      body: (
        <p>
          Invite links open the website. Accept there and you're connected everywhere, or enter the invite's code in the app under Settings ›{' '}
          <B>Join a coach with a code</B>.
        </p>
      ),
    },
    {
      id: 'monday',
      title: 'Why do weeks start on Monday?',
      keywords: 'week start monday sunday calendar program',
      body: <p>Weeks run Monday to Sunday everywhere: the plan, the weekly goal and programs, which always start on a Monday.</p>,
    },
    {
      id: 'vanished',
      title: 'A new workout disappeared',
      keywords: 'empty workout missing vanished discarded',
      body: <p>A brand-new workout you leave without adding anything is discarded, so empty pages don't pile up. Add a block and it stays.</p>,
    },
  ],
}
