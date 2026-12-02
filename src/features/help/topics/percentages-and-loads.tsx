import { Percent } from 'lucide-react'
import { B, Bullets, Detail, Note, See, Tip } from '../kit'
import type { Topic } from '../types'

export const percentagesAndLoads: Topic = {
  id: 'percentages-and-loads',
  group: 'strength',
  title: 'Percentages and loads',
  summary: 'How a percentage turns into a weight on the bar, and why finished workouts never change.',
  tile: '% of max, rounding',
  icon: Percent,
  sections: [
    {
      id: 'percent-sets',
      title: 'Percentage sets',
      keywords: 'percent 1rm load weight calculate auto round',
      body: (
        <>
          <p>
            Plan a set as a percentage and the app works out the weight: <B>your max × the percentage</B>, rounded to the plates you have.
          </p>
          <Detail name="set-grid-edit" alt="Three Bench Press sets at 60, 75 and 85 percent of a 225 lb 1RM: 135, 170 and 190 lb" />
          <Bullets>
            <li>With a 225 lb 1RM, 75% is 168.75 lb, which rounds to 170 lb on 5 lb jumps.</li>
            <li>
              With no max, the load shows "—" and the exercise offers <B>Set 1RM</B>.{' '}
              <See topic="exercises-and-maxes" section="maxes">
                Setting a max
              </See>
            </li>
            <li>A load you type yourself is used exactly as typed, never rounded.</li>
            <li>Clearing a set's percentage keeps the weight it had worked out, as a typed load.</li>
          </Bullets>
        </>
      ),
    },
    {
      id: '1rm-vs-tm',
      title: 'Which max is used',
      keywords: 'training max 1rm tm auto template client',
      body: (
        <>
          <Bullets>
            <li>
              By default percentages use your <B>1RM</B>. An exercise can use your <B>training max</B> instead, from its menu.{' '}
              <See topic="exercises-and-maxes" section="training-max">
                Training max
              </See>
            </li>
            <li>
              Saved workouts, templates and program days have no max of their own, so their loads read "auto" until they're on someone's
              plan.
            </li>
            <li>When a coach assigns a workout, every client's loads come from that client's own maxes.</li>
          </Bullets>
        </>
      ),
    },
    {
      id: 'rounding-units',
      title: 'Units and rounding',
      keywords: 'pounds kilograms lb kg rounding increment plates nearest round down',
      body: (
        <>
          <p>
            Set these in Settings › <B>Loading</B>:
          </p>
          <Detail name="settings-loading" alt="Loading settings: units, rounding increment and rounding mode" />
          <Bullets>
            <li>
              <B>Units</B>: <B>Pounds (lb)</B> or <B>Kilograms (kg)</B>. Weights are stored precisely, so you can switch whenever you like.
              Switching resets the rounding to 5 lb or 2.5 kg.
            </li>
            <li>
              <B>Round percentage loads to</B>: the smallest jump you can make with your plates, from 1 lb or 0.5 kg up.
            </li>
            <li>
              <B>Rounding</B>: <B>Nearest</B> rounds to the closest jump; <B>Round down</B> never rounds up.
            </li>
          </Bullets>
          <Tip>If your gym has 1.25 kg plates, choose 2.5 kg: one plate on each side.</Tip>
        </>
      ),
    },
    {
      id: 'planned-vs-actual',
      title: 'Planned vs actual',
      keywords: 'frozen locked history change max finished workout 1rm used',
      body: (
        <>
          <p>Each set keeps the plan and what you actually did, side by side.</p>
          <Bullets>
            <li>When you log a percentage set, the max it used is locked in. Finishing the workout locks in the rest.</li>
            <li>
              Changing a max later updates every planned workout, but never a finished one: it keeps the loads you lifted, and shows the{' '}
              <B>1RM used</B>.
            </li>
          </Bullets>
          <Detail name="logged-bench" alt="A finished Bench Press showing 1RM used: 225 lb" />
          <Note>So raising your 1RM after a good session won't make your old workouts look easier than they were.</Note>
        </>
      ),
    },
  ],
}
