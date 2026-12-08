import { Bookmark, Calendar, ChevronDown, ClipboardList, Clock, Ellipsis, Metronome, NotebookPen, Plus, StickyNote, X } from 'lucide-react'
import { B, Bullets, Detail, K, M, Note, See, Shot, Tip, Ui } from '../kit'
import type { Topic } from '../types'

export const buildingAWorkout: Topic = {
  id: 'building-a-workout',
  group: 'training',
  title: 'Building a workout',
  summary: 'Write a workout page: exercises, sets, percentages, notes, supersets, timed sets and extra columns.',
  tile: 'Exercises and sets',
  icon: NotebookPen,
  sections: [
    {
      id: 'start',
      title: 'Starting a workout',
      keywords: 'new create add blank saved plan',
      body: (
        <>
          <p>
            Tap <Ui icon={Plus} label="New workout" /> on Home or on the Workouts tab. If you have saved workouts, a sheet asks where to
            start:
          </p>
          <Shot name="new-workout-sheet" alt="The New workout sheet with Blank workout and a list of saved workouts" />
          <Bullets>
            <li>
              <Ui icon={Plus}>Blank workout</Ui> opens an empty page.
            </li>
            <li>
              Pick one of your <B>Saved workouts</B> to start from a copy of it.{' '}
              <See topic="saved-and-programs" section="saving">
                Saved workouts
              </See>
            </li>
          </Bullets>
          <p>
            To put a workout on a particular day, use the <Ui icon={Plus} label="Add" /> next to that day on the{' '}
            <See topic="planning" section="adding">
              plan
            </See>{' '}
            instead.
          </p>
          <Note>A brand-new page you leave without adding anything is thrown away, so you don't collect empty workouts.</Note>
        </>
      ),
    },
    {
      id: 'the-page',
      title: 'The workout page',
      keywords: 'title subtitle date time note edit train mode header',
      body: (
        <>
          <Shot
            name="workout-edit"
            alt="A planned workout in Edit mode with a warm-up block and Bench Press"
            caption={<><K n={1}>Title</K>, <K n={2}>Edit or Train</K>, <K n={3}>the page's menu</K>, <K n={4}>an exercise</K></>}
          />
          <Bullets>
            <li>
              <M n={1} /> Tap the title or the line under it to rename the workout or add a subtitle (a block name, a week number).
            </li>
            <li>
              <Ui icon={Calendar}>Today</Ui> is the workout's date: tap it to move the workout to another day.{' '}
              <Ui icon={Clock}>Add time</Ui> gives it a time of day, which is what{' '}
              <See topic="notifications" section="reminders">
                reminders
              </See>{' '}
              go by. The <Ui icon={X} label="Clear" /> on a pill clears it.
            </li>
            <li>
              <M n={2} /> <Ui>Edit</Ui> is for writing the plan; <Ui>Train</Ui> is for logging it.{' '}
              <See topic="train-mode">Training and logging</See>
            </li>
            <li>
              <M n={3} /> <Ui icon={Ellipsis} label="More actions" /> holds the page's actions.{' '}
              <See topic="building-a-workout" section="page-menu">
                The page's menu
              </See>
            </li>
            <li>
              The <B>Workout note</B> at the top is for the session as a whole: its focus, the warm-up, reminders to yourself.
            </li>
          </Bullets>
          <Tip>
            <Ui>Start workout</Ui> on Home opens the page in <B>Edit</B>, so you can look over the plan first. Switch to <B>Train</B> when
            you're ready to lift.
          </Tip>
        </>
      ),
    },
    {
      id: 'blocks',
      title: 'Text blocks and exercise blocks',
      keywords: 'add exercise block text block warm-up heading picker search create custom one-off one off missing add sets',
      body: (
        <>
          <p>
            A workout is a list of blocks. The bar at the bottom of the page adds them: <Ui icon={Plus}>Text Block</Ui> and{' '}
            <Ui icon={Plus}>Exercise Block</Ui>.
          </p>
          <Bullets>
            <li>
              A <B>text block</B> has a title and a body: a warm-up, cues, a finisher, anything. A title with no body works as a heading, such
              as "Strength" above the main lifts.
            </li>
            <li>
              An <B>exercise block</B> opens <B>Add exercise</B>. Search, or browse <B>Your exercises</B> and the categories. If what you type
              isn't there, <Ui>Create "…"</Ui> adds it as your own exercise.
            </li>
            <li>
              Or tap <Ui>Add "…" as a one-off</Ui> to use the name in this workout only. It gets sets like any exercise but stays out of
              your exercises. It still keeps its <B>Last</B> and <B>Best</B>, so typing the same name in a later workout carries them on.
              If it becomes a regular, <B>Add to my exercises</B> on its page lists it.
            </li>
            <li>
              A text block can become one too: give it a title, then <Ui icon={Ellipsis} label="Text block actions" /> › <B>Add sets</B>.
              The title becomes the exercise's name and the text becomes its note.
            </li>
            <li>Tap an exercise's name to open or close it. A closed exercise shows a summary of its sets.</li>
            <li>
              A closed exercise with a note shows a <Ui icon={StickyNote} label="Has a note" /> icon.
            </li>
          </Bullets>
        </>
      ),
    },
    {
      id: 'sets',
      title: 'Planning sets',
      keywords: 'reps percent 1rm load weight add set remove set note last best',
      body: (
        <>
          <Detail
            name="set-grid-edit"
            alt="Bench Press open in Edit mode with three sets planned at 60, 75 and 85 percent"
            caption="Each row is a set: reps, a percentage of your max, and the load it works out to."
          />
          <Bullets>
            <li>
              <B>Stored 1RM</B> is the max the percentages use. Tap it to change it, or tap <Ui>Set 1RM</Ui> if there isn't one yet.
            </li>
            <li>
              <B>Last</B> and <B>Best</B> show your most recent and best sets of this exercise. Tap them to open the exercise's page.
            </li>
            <li>The note field is for this exercise only: form cues, tempo, a reminder.</li>
            <li>
              In each set, fill in <B>Reps</B> and either a <B>% 1RM</B> (the load is worked out and rounded to your plates) or a load you
              type yourself.{' '}
              <See topic="percentages-and-loads">Percentages and loads</See>
            </li>
            <li>
              <Ui>Add Set</Ui> adds a set with the same plan as the last one. <Ui icon={X} label="Remove set" /> removes a set, with Undo.
            </li>
          </Bullets>
        </>
      ),
    },
    {
      id: 'columns',
      title: 'Columns: weight, tempo, time, distance, RPE and % 1RM',
      keywords:
        'columns tempo distance meters yards kilometers miles time seconds minutes hide percent 1rm accessory sled sprint carry hold rpe effort exertion weight cardio run row bike',
      body: (
        <>
          <p>
            Each exercise picks its own columns. Tap the <Ui icon={ChevronDown}>Reps</Ui> column heading (or{' '}
            <Ui icon={Ellipsis} label="Exercise actions" /> › <B>Columns…</B>) to open them:
          </p>
          <Bullets>
            <li>
              <B>Count sets in</B>: <B>Reps</B>, <B>Seconds</B> or <B>Minutes</B>. Time suits planks, holds and cardio.
            </li>
            <li>
              <B>Weight</B>: switch it off for cardio, holds and bodyweight work, so the sets are just reps, time or distance. The % of 1RM
              goes with it.
            </li>
            <li>
              <B>% of 1RM</B>: switch it off for accessories you load by weight or by feel. The column goes, and so does the{' '}
              <B>Set 1RM</B> line above the sets. Sets already planned as a percentage keep it until you type a load.
            </li>
            <li>
              <B>Tempo</B>: a tempo for each set, typed as you like, such as 3010 or 31X1. In Train it shows under the set's target with a{' '}
              <Ui icon={Metronome} label="Tempo" />.
            </li>
            <li>
              <B>Time</B>: seconds or minutes beside the reps, for a hold, a time cap or a rest.
            </li>
            <li>
              <B>Distance</B>: in meters, yards, kilometers or miles, for sleds, sprints, carries, runs and rows. A distance with no reps reads
              "4 × 40 yd" on the closed exercise.
            </li>
            <li>
              <B>RPE</B>: how hard each set should feel, from 0 to 10 (half steps like 7.5 are fine). Plan it beside the reps, such as 3 × 5 at
              RPE 8, and log how it actually felt in Train. When every set shares one, the closed exercise reads "3 × 5 · 80% @ RPE 8".
            </li>
          </Bullets>
          <p>
            <B>Cardio</B>: the library's Cardio exercises (Run, Rower, Bike, Ski Erg and more) start out counting <B>Minutes</B> with a{' '}
            <B>Distance</B> and no weight. Fill in a time, a distance or both for each set: "30 minutes", "5 km", or "500 m in 2 minutes".
          </p>
          <Note>
            Time, distance and RPE are logged in Train like weight and reps. Turning a column off only hides it: what was typed in it is
            kept, and comes back if you turn it on again. Columns come along when a workout is saved, repeated, assigned or put in a program.
          </Note>
        </>
      ),
    },
    {
      id: 'block-menu',
      title: 'Exercise menu, supersets and timed sets',
      keywords: 'superset pair duplicate reorder change exercise reps or time seconds minutes columns training max delete block',
      body: (
        <>
          <p>
            Open an exercise in Edit and tap its <Ui icon={Ellipsis} label="Exercise actions" /> for more:
          </p>
          <Detail name="block-actions" alt="The exercise menu: Duplicate, Reorder blocks, Change exercise, Columns, Add paired exercise and more" />
          <Bullets>
            <li>
              <B>Duplicate</B> copies the block, sets and all. <B>Reorder blocks</B> lets you drag blocks into a new order, then tap{' '}
              <Ui>Done</Ui>.
            </li>
            <li>
              <B>Change exercise</B> swaps the exercise and keeps the sets.
            </li>
            <li>
              <B>Columns…</B> counts the sets in <B>Reps</B>, <B>Seconds</B> or <B>Minutes</B>, and adds or hides the optional columns.
              Tapping the <B>Reps ▾</B> column heading does the same.{' '}
              <See topic="building-a-workout" section="columns">
                Columns
              </See>
            </li>
            <li>
              <B>Add paired exercise</B> or <B>Pair with next exercise</B> makes a <B>superset</B>: exercises done one set of each, then
              repeated. They share one card, tagged A1, A2…, and move together. <B>Remove from superset</B> splits one out again.
            </li>
            <li>
              <B>Base percentages on training max</B> makes this exercise's percentages use your training max instead of your 1RM.{' '}
              <See topic="exercises-and-maxes" section="training-max">
                Training max
              </See>
            </li>
            <li>
              <B>Delete block</B> removes it, with Undo.
            </li>
          </Bullets>
          <Note>The menu only appears while the exercise is open and you're in Edit.</Note>
        </>
      ),
    },
    {
      id: 'page-menu',
      title: "The page's menu",
      keywords: 'repeat save workout template add to program reorder delete workout',
      body: (
        <>
          <p>
            <Ui icon={Ellipsis} label="More actions" /> at the top right of a workout opens:
          </p>
          <Detail name="workout-menu" alt="The workout menu: Repeat as new workout, Save workout, Add to program, Reorder blocks, Delete workout" />
          <Bullets>
            <li>
              <B>Repeat as new workout</B>: a fresh copy, planned for today.
            </li>
            <li>
              <Ui icon={Bookmark}>Save workout</Ui>: keeps a copy in Workouts › Saved to reuse later. Coaches see{' '}
              <Ui icon={ClipboardList}>Save as template</Ui> instead.
            </li>
            <li>
              <B>Add to program…</B>: puts a copy on a day of a program.{' '}
              <See topic="saved-and-programs" section="add-to-program">
                Adding to a program
              </See>
            </li>
            <li>
              <B>Reorder blocks</B>: drag blocks into a new order.
            </li>
            <li>
              <B>Delete workout…</B>: removes the workout and every set logged in it. This one can't be undone, so it asks first.
            </li>
          </Bullets>
        </>
      ),
    },
  ],
}
