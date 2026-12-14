import { CalendarDays, ChevronLeft, ChevronRight, Clock, Ellipsis, Plus, X } from 'lucide-react'
import { B, Bullets, Note, See, Shot, Step, Steps, Tip, Ui } from '../kit'
import type { Topic } from '../types'

export const planning: Topic = {
  id: 'planning',
  group: 'training',
  title: 'Planning your weeks',
  summary: 'The calendar in Workouts › Plan: what goes where, adding to a day, and moving things around.',
  tile: 'The weekly calendar',
  icon: CalendarDays,
  sections: [
    {
      id: 'week',
      title: 'The week',
      keywords: 'calendar plan week view dots previous next today',
      body: (
        <>
          <p>
            Open the <B>Workouts</B> tab, or the <B>Plan</B> tile on Home. The plan shows one week at a time, Monday to Sunday.
          </p>
          <Shot name="plan-week" alt="The plan for this week, with a strip of days and today's workout" />
          <Bullets>
            <li>
              <Ui icon={ChevronLeft} label="Previous week" /> and <Ui icon={ChevronRight} label="Next week" /> move a week at a time. When
              you're on another week, a <Ui>Today</Ui> button brings you back.
            </li>
            <li>
              Tap the dates (for example "Nov 30 – Dec 6") to see the whole month instead, and again to go back.
            </li>
            <li>
              The dots under each day, one per workout: a coloured ring is planned, a filled green dot is done, a filled coloured dot is under
              way, and a faint ring was missed.
            </li>
          </Bullets>
        </>
      ),
    },
    {
      id: 'days',
      title: 'Days',
      keywords: 'today rest missed move to today earlier unscheduled live done drag drop hold move day',
      body: (
        <>
          <p>Below the strip, each day lists its workouts, sorted by time.</p>
          <Bullets>
            <li>A finished workout gets a check, and one under way gets a Live badge.</li>
            <li>Past days with nothing on them say Rest.</li>
            <li>A finished workout sits on the day you finished it, even if it was planned for another day.</li>
            <li>
              A missed workout offers <Ui>Move to today</Ui>.
            </li>
            <li>
              On the current week, <B>Earlier</B> lists older missed workouts and <B>Unscheduled</B> lists ones without a date, so nothing
              gets lost. A workout only goes on a day when you pick one: a new workout, a repeat or a live session waits here until you do.
            </li>
          </Bullets>
          <Tip>
            To move a workout, press and hold it until it lifts, then drag it onto another day: the day below, or its date in the strip at
            the top. The page scrolls when you drag near the top or bottom. The message that follows has <Ui>Undo</Ui>. With a mouse, just
            drag.
          </Tip>
        </>
      ),
    },
    {
      id: 'row-menu',
      title: 'Changing a workout from the plan',
      keywords: 'remove exercise delete workout remove from plan move day reschedule calendar menu undo',
      body: (
        <>
          <p>
            The <Ui icon={Ellipsis} label="Actions" /> on a workout in the plan changes it without opening it:
          </p>
          <Bullets>
            <li>
              <B>Exercises</B>: tap <Ui icon={X} label="Remove" /> to take one out of a planned workout. It stays in the list, struck through,
              with <Ui>Undo</Ui> until you close the sheet. A workout from your coach keeps its exercises: they're your coach's to change.
            </li>
            <li>
              <B>Day</B>: move the workout to another day.
            </li>
            <li>
              <B>Remove from plan…</B> takes a planned workout off your plan. The saved workout or program it came from stays as it is. On a
              workout from your coach, your coach is told you skipped it. On a finished workout this is <B>Delete workout…</B>, which deletes
              what you logged too. Both ask first.
            </li>
          </Bullets>
          <Note>
            Coaches get the same menu on a client's plan, on the unstarted workouts they assigned: <B>Remove assignment…</B> takes one off the
            client's plan. Once the client starts a workout it stays on the plan, but the coach can still change anything in it, from the
            workout itself, until it's finished.
          </Note>
        </>
      ),
    },
    {
      id: 'adding',
      title: 'Adding to a day',
      keywords: 'add workout day plus blank saved',
      body: (
        <>
          <Steps>
            <Step>
              Tap the <Ui icon={Plus} label="Add" /> beside a day.
            </Step>
            <Step>
              Choose <B>Blank workout</B>, or one of your saved workouts to add a copy.
            </Step>
            <Step>
              A copy of a saved workout is added straight away. Tap <Ui>Open</Ui> on the message to go to it.
            </Step>
          </Steps>
          <p>
            Home's <Ui icon={Plus} label="New workout" /> makes one with no date. Pick its day from the date under its title, or drag it
            from <B>Unscheduled</B> onto a day.
          </p>
          <Tip>The week you're looking at is kept when you open a workout, so Back returns you to the same week.</Tip>
        </>
      ),
    },
    {
      id: 'month',
      title: 'The month',
      keywords: 'month view calendar overview',
      body: (
        <p>
          The month view shows every day of the month with its workouts. Tap a day to open its week. Tap the month's name to go back to the
          week view.
        </p>
      ),
    },
    {
      id: 'dates-times',
      title: 'Dates and times',
      keywords: 'reschedule move date time schedule any time reminder',
      body: (
        <>
          <Bullets>
            <li>
              To move a workout, drag it to another day on the plan, or open it and tap its date. <Ui icon={Clock}>Add time</Ui> gives it a
              time of day; a day's workouts then sort by time.
            </li>
            <li>
              A saved workout has <B>Schedule…</B> in its <Ui icon={Ellipsis} label="More actions" /> menu: pick a <B>Day</B> and a{' '}
              <B>Time</B> (or <B>Any time</B>), then <Ui>Add to plan</Ui>.
            </li>
            <li>
              A workout with a time can remind you before it starts.{' '}
              <See topic="notifications" section="reminders">
                Workout reminders
              </See>
            </li>
          </Bullets>
          <Note>Weeks start on Monday, here and in programs.</Note>
        </>
      ),
    },
    {
      id: 'programs-on-plan',
      title: 'Programs on your plan',
      keywords: 'program banner week of running stop save to library skip a day skip workout',
      body: (
        <>
          <p>
            A program you've started shows as a banner above the days, such as "Volume block · Week 2 of 4", or "Starts" and a date before it
            begins. One from your coach says so.
          </p>
          <p>
            Its <Ui icon={Ellipsis} label="actions" /> menu can save the program to your library or stop it.{' '}
            <See topic="saved-and-programs" section="start-stop">
              Starting and stopping programs
            </See>
          </p>
          <p>
            To miss just one day, <B>Skip a day…</B> in the same menu lists the program's workouts that week (or the next ones, if there are
            none). Tap <Ui>Skip</Ui> beside one, then <Ui>Skip workout</Ui>: that workout comes off your plan and the rest of the program
            carries on. If the program is from your coach, they're told.
          </p>
        </>
      ),
    },
  ],
}
