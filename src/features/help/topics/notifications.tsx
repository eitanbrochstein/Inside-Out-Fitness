import { Bell } from 'lucide-react'
import { B, Bullets, Detail, Note, See, Step, Steps, Tip, Ui } from '../kit'
import type { Topic } from '../types'

export const notifications: Topic = {
  id: 'notifications',
  group: 'account',
  title: 'Notifications',
  summary: 'Reminders before workouts, a nudge when you have not trained, and updates from your coach or clients.',
  tile: 'Reminders, nudges',
  icon: Bell,
  sections: [
    {
      id: 'turn-on',
      title: 'Turning them on',
      keywords: 'enable notifications push permission allow device phone browser',
      body: (
        <>
          <p>Notifications arrive even when the app is closed. Nothing asks for permission until you turn them on:</p>
          <Steps>
            <Step>
              Open Settings › <B>Notifications</B>.
            </Step>
            <Step>
              Tap <Ui>Turn on</Ui> on <B>This phone</B> (in the app) or <B>This device</B> (on the website).
            </Step>
            <Step>Allow notifications when your phone or browser asks.</Step>
          </Steps>
          <Detail name="settings-notifications" alt="Notification settings: this device, workout reminders, nudges, coach and comments" />
          <Bullets>
            <li>
              If it says notifications are <B>Blocked</B>, allow them for Inside Out Training in your phone's or browser's settings.
            </li>
            <li>
              When you give a workout a time, the app may offer "Get a reminder before it starts?" with <Ui>Turn on</Ui>, a shortcut to the
              same switch.
            </li>
          </Bullets>
          <Note title="iPhone, website:">add Inside Out Training to your Home Screen first (Safari › Share › Add to Home Screen), then turn
            notifications on from there.</Note>
        </>
      ),
    },
    {
      id: 'reminders',
      title: 'Workout reminders',
      keywords: 'reminder before workout time lead remind me untimed morning',
      body: (
        <Bullets>
          <li>
            <B>Workout reminders</B>: for a workout with a time, a reminder before it starts. <B>Remind me</B> sets how long before: at the
            start, 10, 15 or 30 minutes (the default), or 1 or 2 hours.
          </li>
          <li>
            <B>Workouts without a time</B>: one reminder on the day, at the <B>Reminder time</B> you choose (8:00 AM to start with).
          </li>
          <li>
            Give a workout a time with <B>Add time</B> on its page.{' '}
            <See topic="planning" section="dates-times">
              Dates and times
            </See>
          </li>
        </Bullets>
      ),
    },
    {
      id: 'nudge',
      title: 'Nudges',
      keywords: 'nudge haven t trained reminder inactive days',
      body: (
        <p>
          <B>Nudge me when I haven't trained</B> sends one message at 10 AM when nothing's planned and you haven't trained or planned anything
          for a while: choose 3, 5 (the default), 7 or 14 days, or Off.
        </p>
      ),
    },
    {
      id: 'coaching',
      title: 'Coach and client updates',
      keywords: 'coach notifications comments client activity new workout program ending planning reminder missed workout ended coaching skipped stopped',
      body: (
        <Bullets>
          <li>
            <B>From your coach</B>: a new workout or program on your plan, and an invitation when they go live with you. A program sends
            one message, not one per workout.
          </li>
          <li>
            <B>Comments</B>: a reply on a workout from your coach (or, for coaches, from a client).
          </li>
          <li>
            <B>Client activity</B> (coaches only): a client finished or skipped a workout you assigned, stopped a program you started for
            them, joined with your invite, or ended coaching with you.
          </li>
          <li>
            <B>Planning reminders</B> (coaches only): two weeks before a program you started for a client ends, if nothing you planned comes
            after it yet (a shorter program is reminded the first morning it's within two weeks). And the morning after a client's plan from
            you runs out with nothing else on it. Sent at 9 AM your time.
          </li>
          <li>
            <B>Missed workouts</B> (coaches only): the morning after a client's day passes without them starting a workout you assigned, one
            message per client and day. Sent at 9 AM your time.
          </li>
        </Bullets>
      ),
    },
    {
      id: 'devices',
      title: 'Phones, browsers and signing out',
      keywords: 'devices multiple phones sign out turn off',
      body: (
        <>
          <p>
            What you get is the same on every device. Whether a device gets them is up to each one: turn them on on each phone or browser you
            want them on, and <Ui>Turn off</Ui> on any you don't.
          </p>
          <Tip>Signing out stops notifications on that device, so a shared or old phone won't keep getting yours.</Tip>
        </>
      ),
    },
  ],
}
