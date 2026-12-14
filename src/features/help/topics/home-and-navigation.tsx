import { CalendarDays, CircleHelp, Dumbbell, Flame, History, House, LineChart, Play, Plus, Settings } from 'lucide-react'
import { B, Bullets, Detail, K, M, Note, See, Shot, Tip, Ui } from '../kit'
import type { Topic } from '../types'

export const homeAndNavigation: Topic = {
  id: 'home-and-navigation',
  group: 'basics',
  title: 'Home and getting around',
  summary: 'What Home shows you, how the tab bar works, and how saving works everywhere in the app.',
  tile: 'Home, tabs, saving',
  icon: House,
  sections: [
    {
      id: 'home-screen',
      title: 'Home at a glance',
      keywords: 'dashboard main screen start workout up next missed live continue nothing planned',
      body: (
        <>
          <p>Home is where the app opens. It shows what's next, how your week is going, and the way into everything else.</p>
          <Shot
            name="home"
            alt="Home with the next workout, weekly goal, streak and volume"
            caption={<><K n={1}>New workout</K>, <K n={2}>this guide</K>, <K n={3}>Settings</K>, <K n={4}>what's next</K>, <K n={5}>your week</K>, <K n={6}>volume</K>, <K n={7}>the tab bar</K></>}
          />
          <Bullets>
            <li>
              <M n={1} /> <Ui icon={Plus} label="New workout" /> starts a new workout. It has no date until you pick one.
            </li>
            <li>
              <M n={2} /> <Ui icon={CircleHelp} label="How to use" /> opens this guide.
            </li>
            <li>
              <M n={3} /> <Ui icon={Settings} label="Settings" /> opens Settings.
            </li>
          </Bullets>
          <p>
            The big card <M n={4} /> always shows the one thing to do next:
          </p>
          <Bullets>
            <li>
              <B>Up next</B>: your next planned workout, with <Ui icon={Play}>Start workout</Ui>.
            </li>
            <li>
              <B>Missed</B>: a planned workout whose day has passed. <Ui icon={Play}>Start workout</Ui> still opens it, or move it to today
              from the{' '}
              <See topic="planning" section="days">
                plan
              </See>
              .
            </li>
            <li>
              <B>Live</B>: a workout you've started but not finished, with how many sets are done and <Ui icon={Play}>Continue</Ui>.
            </li>
            <li>
              <B>Nothing planned</B>: there's nothing on your calendar. Tap <Ui>New Workout</Ui> to plan one.
            </li>
          </Bullets>
          <Detail name="home-live" alt="The Live card on Home with 3 of 9 sets done and a Continue button" caption="A workout in progress waits for you on Home." />
        </>
      ),
    },
    {
      id: 'stats',
      title: 'Your week in numbers',
      keywords: 'weekly goal ring streak volume sparkline stats',
      body: (
        <>
          <Bullets>
            <li>
              <M n={5} /> <B>This week</B>: a ring of sessions done against your weekly goal, with how many are left or "Goal met". Change the
              goal in{' '}
              <See topic="settings-and-appearance" section="profile-training">
                Settings
              </See>
              .
            </li>
            <li>
              <Ui icon={Flame}>Streak</Ui>: how many weeks in a row you've met your goal. The current week only adds to it once you've met
              the goal, and never breaks it while the week is still going.
            </li>
            <li>
              <M n={6} /> <B>Volume this week</B>: the total weight you've moved (weight × reps), with the last 8 weeks as a line and the
              change from last week. Until you log something this week, it shows last week's total instead.
            </li>
          </Bullets>
        </>
      ),
    },
    {
      id: 'your-training',
      title: 'Your training',
      keywords: 'tiles plan history exercises progress shortcuts',
      body: (
        <>
          <p>At the bottom of Home, four tiles take you to the main areas:</p>
          <Detail name="home-tiles" alt="The Plan, History, Exercises and Progress tiles" />
          <Bullets>
            <li>
              <Ui icon={CalendarDays}>Plan</Ui>: your calendar.{' '}
              <See topic="planning">Planning your weeks</See>
            </li>
            <li>
              <Ui icon={History}>History</Ui>: every workout you've finished, newest first.
            </li>
            <li>
              <Ui icon={Dumbbell}>Exercises</Ui>: the exercise list, your maxes and records.{' '}
              <See topic="exercises-and-maxes">Exercises and maxes</See>
            </li>
            <li>
              <Ui icon={LineChart}>Progress</Ui>: charts of your training.{' '}
              <See topic="progress">Progress</See>
            </li>
          </Bullets>
          <Tip>The Exercises tile is the only way to the exercise list, so it's worth remembering.</Tip>
        </>
      ),
    },
    {
      id: 'tab-bar',
      title: 'The tab bar',
      keywords: 'tabs navigation bottom bar back button workouts plan history saved',
      body: (
        <>
          <p>
            The bar at the bottom <M n={7} /> switches between <B>Home</B>, <B>Workouts</B> and <B>Progress</B>. Tap a tab, or press the
            highlight and slide it along the bar.
          </p>
          <Bullets>
            <li>Tapping the tab you're already on takes you back to the top of that tab.</li>
            <li>
              <B>Workouts</B> has three parts along the top: <Ui>Plan</Ui>, <Ui>History</Ui> and <Ui>Saved</Ui>.
            </li>
            <li>
              Pages you open from a tab, such as a workout or an exercise, replace the tab bar with a <Ui>Back</Ui> button at the top.
            </li>
          </Bullets>
          <Note title="Android:">the phone's back button closes an open sheet first, then goes back a page.</Note>
        </>
      ),
    },
    {
      id: 'modes',
      title: 'Personal and Coaching modes',
      keywords: 'coach mode switch personal coaching tabs',
      body: (
        <>
          <p>
            If you've turned on coaching tools, Home shows a <Ui>Personal</Ui> | <Ui>Coaching</Ui> switch under the title, and the tab bar
            changes with it: <B>Coaching</B>, <B>Clients</B> and <B>Templates</B> in Coaching mode.
          </p>
          <Bullets>
            <li>Personal mode is your own training, exactly as it is without coaching.</li>
            <li>Settings opens from Personal mode, so switch back to Personal to change your preferences.</li>
          </Bullets>
          <p>
            Without coaching tools the switch reads "Personal mode".{' '}
            <See topic="becoming-a-coach">Becoming a coach</See>
          </p>
        </>
      ),
    },
    {
      id: 'saving',
      title: 'Saving and undo',
      keywords: 'save autosave undo delete offline sync',
      body: (
        <>
          <p>There's no Save button anywhere. Every change shows straight away and saves in the background.</p>
          <Bullets>
            <li>Text saves about half a second after you stop typing.</li>
            <li>
              Deleting a block, a set or a max shows a message with <Ui>Undo</Ui> for a few seconds.
            </li>
            <li>
              With no connection, what you do in a workout is kept on your device and uploads by itself when you're back online. A note at
              the top of the workout and on Home shows what's still waiting.
            </li>
          </Bullets>
        </>
      ),
    },
  ],
}
