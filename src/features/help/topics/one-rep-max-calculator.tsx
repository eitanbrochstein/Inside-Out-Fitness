import { Calculator, Save } from 'lucide-react'
import { B, Bullets, Note, See, Shot, Step, Steps, Ui } from '../kit'
import type { Topic } from '../types'

export const oneRepMaxCalculator: Topic = {
  id: 'one-rep-max-calculator',
  group: 'strength',
  title: '1RM calculator',
  summary: 'Estimate a one-rep max from any set, see the loads for each percentage, and save it as your max.',
  tile: 'Estimate your max',
  icon: Calculator,
  sections: [
    {
      id: 'open',
      title: 'Opening it',
      keywords: 'calculator open estimate from a set',
      body: (
        <Bullets>
          <li>
            From the exercise list: <Ui icon={Calculator} label="1RM calculator" /> at the top.
          </li>
          <li>
            From an exercise's page, or when updating a max: <Ui icon={Calculator}>Estimate from a set</Ui>. It fills in your heaviest recent
            set of that exercise.
          </li>
        </Bullets>
      ),
    },
    {
      id: 'estimate',
      title: 'The estimate',
      keywords: 'weight reps estimate average range',
      body: (
        <>
          <Shot name="one-rep-max" alt="The 1RM calculator: 190 lb for 3 reps estimates 207.1 lb" />
          <Steps>
            <Step>Enter the weight and the reps you did with it.</Step>
            <Step>
              Read the <B>Estimated 1RM</B>. By default it's the average of ten formulas, and the line below shows how far apart they are.
            </Step>
          </Steps>
          <Note>Estimates are best from sets of 10 reps or fewer. Above that the formulas disagree more, so treat the number as a rough guide.</Note>
        </>
      ),
    },
    {
      id: 'formulas',
      title: 'Formulas',
      keywords: 'epley brzycki lander oconner lombardi mayhew wathen adams baechle brown average',
      body: (
        <>
          <p>
            Under <B>Formulas</B>, each one shows its own estimate: Average, Epley, Brzycki, Lander, O'Conner, Lombardi, Mayhew, Wathen, Adams,
            Baechle and Brown. Tap one to use it for the estimate at the top. The calculator remembers your choice on this device.
          </p>
          <p>Records and progress charts always use Epley, so they stay comparable whatever you pick here.</p>
        </>
      ),
    },
    {
      id: 'percentages',
      title: 'Percentage table',
      keywords: 'percentages table 95 90 85 working weights',
      body: (
        <p>
          <B>Percentages</B> lists the loads from 95% down to 50% of the estimate, rounded to your plates as set in{' '}
          <See topic="percentages-and-loads" section="rounding-units">
            Settings
          </See>
          . Handy for working out warm-ups and working sets on the spot.
        </p>
      ),
    },
    {
      id: 'save',
      title: 'Saving it as your max',
      keywords: 'save as max record',
      body: (
        <>
          <p>
            <Ui icon={Save}>Save as max</Ui> opens the max sheet with the estimate filled in. If you opened the calculator from the exercise
            list, it asks which exercise first.
          </p>
          <p>The max is saved with a note of where it came from, such as "Est. from 190 lb × 3 (Average)", which shows in its max history.</p>
        </>
      ),
    },
  ],
}
