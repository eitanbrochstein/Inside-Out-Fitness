import { Activity, ClipboardList, Megaphone, Plus, Send, Users } from 'lucide-react'
import { B, Bullets, Detail, K, M, Note, See, Shot, Step, Steps, Ui } from '../kit'
import type { Topic } from '../types'

export const becomingACoach: Topic = {
  id: 'becoming-a-coach',
  group: 'coaching',
  title: 'Becoming a coach',
  summary: 'Turn on coaching tools, find your way around Coaching mode, and keep an eye on client activity.',
  tile: 'Coaching mode',
  icon: Megaphone,
  sections: [
    {
      id: 'turn-on',
      title: 'Turning on coaching tools',
      keywords: 'enable coaching coach mode settings switch',
      body: (
        <>
          <Steps>
            <Step>
              Open Settings and find <B>Coaching</B>.
            </Step>
            <Step>
              Turn on <B>Coaching tools</B>.
            </Step>
            <Step>
              Home now has a <Ui>Personal</Ui> | <Ui>Coaching</Ui> switch. Tap <Ui>Coaching</Ui>, or <B>Open coaching</B> in Settings.
            </Step>
          </Steps>
          <Detail name="settings-coaching" alt="The Coaching settings: the Coaching tools switch and Join a coach with a code" />
          <Note>Turning coaching tools off later hides Coaching mode. Your clients and templates stay as they are.</Note>
        </>
      ),
    },
    {
      id: 'coaching-home',
      title: 'Coaching mode',
      keywords: 'coaching home tiles clients templates assign activity tabs',
      body: (
        <>
          <Shot
            name="coach-home"
            alt="Coaching home with Clients, Templates, Assign and Activity tiles"
            caption={<><K n={1}>The mode switch</K>, <K n={2}>the four areas</K>, <K n={3}>the coaching tabs</K></>}
          />
          <Bullets>
            <li>
              <M n={1} /> The switch takes you back to Personal mode at any time.
            </li>
            <li>
              <M n={2} /> <Ui icon={Users}>Clients</Ui>, <Ui icon={ClipboardList}>Templates</Ui>, <Ui icon={Send}>Assign</Ui> (send a workout or
              program to clients) and <Ui icon={Activity}>Activity</Ui>.
            </li>
            <li>
              <Ui icon={Plus}>New Template</Ui> starts a workout to assign.
            </li>
            <li>
              <M n={3} /> The tab bar becomes <B>Coaching</B>, <B>Clients</B> and <B>Templates</B>.
            </li>
          </Bullets>
        </>
      ),
    },
    {
      id: 'personal-stays',
      title: 'Your own training',
      keywords: 'personal mode templates saved workouts library',
      body: (
        <>
          <p>
            Personal mode doesn't change: your own plan, history and progress are exactly where they were. Settings is reached from Personal
            mode.
          </p>
          <p>
            Your saved workouts and templates are one library. In Coaching mode it's the Templates tab, and "Save workout" becomes "Save as
            template".{' '}
            <See topic="templates-and-assigning">Templates and assigning</See>
          </p>
        </>
      ),
    },
    {
      id: 'activity',
      title: 'Client activity',
      keywords: 'activity recent sessions completed feed',
      body: (
        <p>
          <Ui icon={Activity}>Activity</Ui> lists your clients' recently completed sessions, newest first. Tap one to review it. You can also
          get a notification when a client finishes a workout you assigned.{' '}
          <See topic="notifications" section="coaching">
            Coaching notifications
          </See>
        </p>
      ),
    },
  ],
}
