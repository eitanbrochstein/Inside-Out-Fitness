import { Bookmark, BookmarkPlus, CalendarPlus, Copy, Ellipsis, Eraser, Layers, Play, Plus } from 'lucide-react'
import { B, Bullets, Detail, Note, See, Shot, Step, Steps, Tip, Ui } from '../kit'
import type { Topic } from '../types'

export const savedAndPrograms: Topic = {
  id: 'saved-and-programs',
  group: 'training',
  title: 'Saved workouts and programs',
  summary: 'Keep workouts to reuse, build programs week by week, and put them on your plan.',
  tile: 'Reuse and programs',
  icon: Layers,
  sections: [
    {
      id: 'library',
      title: 'Workouts › Saved',
      keywords: 'library saved templates programs list new',
      body: (
        <>
          <p>
            The <Ui>Saved</Ui> part of the Workouts tab is your library: <B>Programs</B> at the top, single <B>Workouts</B> below.
          </p>
          <Shot name="saved" alt="The Saved tab with a Volume block program and two saved workouts" />
          <Bullets>
            <li>A program shows its length, its number of workouts, and whether it's up next or which week it's on.</li>
            <li>
              <Ui icon={Plus} label="New saved workout or program" /> at the top makes a new <B>Saved workout</B> or <B>Program</B>.
            </li>
          </Bullets>
          <Note title="Coaches:">this same library is the Templates tab, and saved workouts are called templates.</Note>
        </>
      ),
    },
    {
      id: 'saving',
      title: 'Saved workouts',
      keywords: 'save workout reuse copy start now schedule duplicate auto',
      body: (
        <>
          <p>
            Any workout's <Ui icon={Ellipsis} label="More actions" /> menu has <Ui icon={Bookmark}>Save workout</Ui>, which keeps a copy in
            the library. A saved workout has no date, and its percentage loads read "auto": they're worked out from your 1RM when you use it.
          </p>
          <p>
            A saved workout's own <Ui icon={Ellipsis} label="More actions" /> menu:
          </p>
          <Bullets>
            <li>
              <Ui icon={Play}>Start now</Ui>: a copy for today.
            </li>
            <li>
              <Ui icon={CalendarPlus}>Schedule…</Ui>: a copy on the day and time you pick.
            </li>
            <li>
              <Ui icon={Copy}>Duplicate</Ui>: another saved copy to change.
            </li>
            <li>
              <B>Add to program…</B>, <B>Reorder blocks</B> and <B>Delete saved workout…</B>
            </li>
          </Bullets>
          <Tip>You can also start from a saved workout with the + on Home or on any day of the plan.</Tip>
        </>
      ),
    },
    {
      id: 'programs',
      title: 'Building a program',
      keywords: 'program weeks days add week duplicate clear delete week progression',
      body: (
        <>
          <p>A program is a set of weeks, and each day of a week can hold workouts.</p>
          <Shot name="program" alt="A 4-week program with Upper Body on Monday and Lower Body on Thursday of week 1" />
          <Bullets>
            <li>Tap the title or description to edit them.</li>
            <li>
              The week chips switch weeks. <Ui icon={Plus}>Week</Ui> adds a week as a copy of the last one, so progressing is a matter of
              nudging the numbers up.
            </li>
            <li>
              Each day's <Ui icon={Plus} label="Add" /> adds a blank workout or a copy of a saved one.
            </li>
            <li>
              A week's <Ui icon={Ellipsis} label="Week actions" /> menu has <B>Duplicate week</B>, <Ui icon={Eraser}>Clear week</Ui> and{' '}
              <B>Delete week…</B> (later weeks move up).
            </li>
            <li>Open a day's workout to edit it like any other workout. Each week is its own copy, so changing one leaves the others alone.</li>
          </Bullets>
        </>
      ),
    },
    {
      id: 'start-stop',
      title: 'Starting and stopping a program',
      keywords: 'start program begin monday stop program run calendar',
      body: (
        <>
          <p>
            Tap <Ui icon={Play}>Start program</Ui> at the bottom of a program. It puts every workout on your plan, a week at a time, from the
            Monday you pick.
          </p>
          <Detail name="start-program" alt="The Start program sheet with This week, Next week and a date" />
          <Steps>
            <Step>
              Pick <Ui>This week</Ui>, <Ui>Next week</Ui>, or a date for the first week. It always starts on a Monday.
            </Step>
            <Step>Check the dates it shows. If the first week is already partly past, it tells you how many workouts it will leave out.</Step>
            <Step>
              Tap <Ui>Start program</Ui>.
            </Step>
          </Steps>
          <Bullets>
            <li>
              To stop it, use the program's banner on the plan: <Ui icon={Ellipsis} label="actions" /> → <B>Stop program…</B>. It takes the
              workouts you haven't started off the plan and keeps the ones you've done.
            </li>
            <li>
              To miss a single day instead, the same menu's <B>Skip a day…</B> takes one of the program's workouts off the plan and leaves the
              rest running.
            </li>
            <li>Deleting a program doesn't touch the workouts it already put on your plan.</li>
          </Bullets>
        </>
      ),
    },
    {
      id: 'save-weeks',
      title: 'Saving weeks as a program',
      keywords: 'save weeks as program copy plan library',
      body: (
        <>
          <p>Had a good few weeks? Turn them into a program you can run again.</p>
          <Detail name="save-weeks" alt="The Save as program sheet with a name, first week and number of weeks" />
          <Steps>
            <Step>
              On the plan, tap <Ui icon={Ellipsis} label="Plan actions" /> → <B>Save weeks as program…</B>
            </Step>
            <Step>
              Give it a <B>Program name</B>, choose the <B>First week</B> and how many <B>Weeks</B> (up to 12).
            </Step>
            <Step>
              Tap <Ui>Save program</Ui>. Each workout lands on its weekday, and your plan stays as it is.
            </Step>
          </Steps>
          <p>
            A program on your plan, including one from a coach, can be copied whole with <Ui icon={BookmarkPlus}>Save to my library</Ui> in
            its banner's menu. Only the plans are copied, not what you logged.
          </p>
        </>
      ),
    },
    {
      id: 'add-to-program',
      title: 'Adding a workout to a program',
      keywords: 'add to program copy workout week day new program',
      body: (
        <>
          <Detail name="add-to-program" alt="Choosing week 1, Monday of the Volume block program" />
          <Steps>
            <Step>
              From a workout's <Ui icon={Ellipsis} label="More actions" /> menu, tap <B>Add to program…</B>
            </Step>
            <Step>
              Pick a program, or <B>New program</B>.
            </Step>
            <Step>
              Choose a <B>Week</B> (or <Ui icon={Plus}>New week</Ui>) and a <B>Day</B>, then tap the button, such as "Add to week 1, Mon".
            </Step>
          </Steps>
          <p>
            A copy goes on that day; the workout itself doesn't change.{' '}
            <See topic="building-a-workout" section="page-menu">
              The page's menu
            </See>
          </p>
        </>
      ),
    },
  ],
}
