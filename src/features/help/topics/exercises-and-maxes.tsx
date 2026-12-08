import { Archive, Calculator, Dumbbell, Plus, X } from 'lucide-react'
import { B, Bullets, Detail, K, M, Note, See, Shot, Step, Steps, Ui } from '../kit'
import type { Topic } from '../types'

export const exercisesAndMaxes: Topic = {
  id: 'exercises-and-maxes',
  group: 'strength',
  title: 'Exercises and maxes',
  summary: 'The exercise list, your own exercises, and the 1RMs and training maxes your percentages come from.',
  tile: 'Library, 1RMs, TMs',
  icon: Dumbbell,
  sections: [
    {
      id: 'library',
      title: 'The exercise list',
      keywords: 'exercise database search categories legs chest back shoulders arms core',
      body: (
        <>
          <p>
            Open it from the <B>Exercises</B> tile on Home. It lists every exercise you can use, with its equipment and your 1RM if you have
            one.
          </p>
          <Shot
            name="exercises"
            alt="The exercise list with a search field and category chips"
            caption={<><K n={1}>The 1RM calculator</K> and <K n={2}>New exercise</K></>}
          />
          <Bullets>
            <li>
              Search by name, or narrow it with the category chips: <B>All</B>, Legs, Chest, Back, Shoulders, Arms, Core, Full body, Cardio
              and Other. A Cardio exercise added to a workout counts minutes and distance instead of reps and weight.
            </li>
            <li>
              <M n={1} /> <Ui icon={Calculator} label="1RM calculator" /> opens the{' '}
              <See topic="one-rep-max-calculator">1RM calculator</See>.
            </li>
          </Bullets>
        </>
      ),
    },
    {
      id: 'custom',
      title: 'Your own exercises',
      keywords: 'new exercise custom create equipment per hand dumbbell kettlebell archive',
      body: (
        <>
          <Steps>
            <Step>
              <M n={2} /> Tap <Ui icon={Plus} label="New exercise" />.
            </Step>
            <Step>
              Give it a name, a category and its equipment: Barbell, Dumbbell, Kettlebell, Machine, Cable, Bodyweight or Other.
            </Step>
            <Step>
              Tap <Ui>Create exercise</Ui>.
            </Step>
          </Steps>
          <Bullets>
            <li>
              For dumbbells and kettlebells, turn on <B>Log weight per hand</B> to log the weight of one bell rather than the total.
            </li>
            <li>
              You can also create an exercise while adding one to a workout: type its name and choose <Ui>Create "…"</Ui>.
            </li>
            <li>
              Your own exercises can be put away with <Ui icon={Archive}>Archive exercise</Ui> on their page. Their history is kept.
            </li>
          </Bullets>
        </>
      ),
    },
    {
      id: 'exercise-page',
      title: "An exercise's page",
      keywords: 'exercise detail trend records history rep ranges max history',
      body: (
        <>
          <p>Tap an exercise to see everything about it:</p>
          <Shot name="exercise-detail" alt="Bench Press with its stored 1RM, training max, trend chart and records" />
          <Bullets>
            <li>
              <B>Stored 1RM</B> and <B>Training max</B>: the maxes your percentage sets use.
            </li>
            <li>
              <B>Trend</B>: your estimated 1RM session by session, with your stored 1RM as a dashed line and records as dots.
            </li>
            <li>
              <B>Records</B>: when you last did it, the heaviest weight, and how many sessions. <Ui>View progress</Ui> opens the full charts.
            </li>
            <li>
              <B>Rep ranges</B>, your <B>History</B> of sessions, and <B>Max history</B>: every max you've saved. <Ui icon={X} label="Remove this max" />{' '}
              removes one, with Undo.
            </li>
          </Bullets>
        </>
      ),
    },
    {
      id: 'maxes',
      title: 'Setting and updating a max',
      keywords: '1rm one rep max update set record max estimate',
      body: (
        <>
          <Steps>
            <Step>
              Tap the <B>Stored 1RM</B> card (or <Ui icon={Plus}>Set</Ui> if it's empty).
            </Step>
            <Step>
              Choose <Ui>1RM</Ui> or <Ui>Training max</Ui>, type the new value and tap <Ui>Save 1RM</Ui> (or <Ui>Save Training max</Ui>).
            </Step>
          </Steps>
          <Detail name="max-sheet" alt="The max sheet for Bench Press with the current 1RM and a field for a new one" />
          <Bullets>
            <li>Planned workouts use the new value straight away. Finished workouts keep the loads you lifted.</li>
            <li>
              Not sure of your max? <Ui icon={Calculator}>Estimate from a set</Ui> works it out from a recent set.{' '}
              <See topic="one-rep-max-calculator">1RM calculator</See>
            </li>
            <li>You can also change a max from an exercise in a workout: tap its Stored 1RM.</li>
          </Bullets>
        </>
      ),
    },
    {
      id: 'training-max',
      title: 'Training max',
      keywords: 'tm training max percentage of training max 90 percent',
      body: (
        <>
          <p>
            A <B>training max</B> is a working number, often a little under your true 1RM, that some programs base their percentages on.
            Set one on an exercise's page next to its 1RM.
          </p>
          <p>
            To use it, open the exercise in a workout and choose <B>Base percentages on training max</B> from its menu. The column then reads{' '}
            <B>% TM</B>. It's chosen per exercise in each workout, so the rest keep using your 1RM.
          </p>
          <Note>
            Percentages need a max. Without one, the load shows "—" until you set it.{' '}
            <See topic="percentages-and-loads">Percentages and loads</See>
          </Note>
        </>
      ),
    },
  ],
}
