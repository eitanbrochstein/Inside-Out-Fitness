import { LineChart, Trophy } from 'lucide-react'
import { B, Bullets, Note, See, Shot, Tip, Ui } from '../kit'
import type { Topic } from '../types'

export const progress: Topic = {
  id: 'progress',
  group: 'strength',
  title: 'Progress',
  summary: 'Charts of your consistency, volume and strength, overall and exercise by exercise.',
  tile: 'Charts and records',
  icon: LineChart,
  sections: [
    {
      id: 'overview',
      title: 'The Progress tab',
      keywords: 'charts sessions average streak activity heatmap weekly volume muscle groups',
      body: (
        <>
          <p>
            The <B>Progress</B> tab covers your last 12 weeks.
          </p>
          <Shot name="progress" alt="The Progress tab with sessions, average per week, streak, an activity grid and weekly volume" />
          <Bullets>
            <li>
              <B>Sessions</B>, <B>Avg / week</B> and <B>Streak</B> at the top.
            </li>
            <li>
              <B>Activity</B>: a square for each day, shaded by how many sets you logged. Tap a square to see that day.
            </li>
            <li>
              <B>Weekly volume</B>: the weight you moved each week (weight × reps).
            </li>
            <li>
              <B>Muscle groups</B>: how your sets split across the body.
            </li>
          </Bullets>
          <Note>Until you've finished a workout there's nothing to chart, and the tab says so.</Note>
        </>
      ),
    },
    {
      id: 'records',
      title: 'Recent records',
      keywords: 'pr personal records heaviest estimated 1rm most reps',
      body: (
        <p>
          <Ui icon={Trophy}>Recent records</Ui> lists your latest bests: <B>Heaviest</B>, <B>Est. 1RM</B> and <B>Most reps</B>. Below it, every
          exercise you've trained opens its own page of charts.
        </p>
      ),
    },
    {
      id: 'exercise',
      title: 'One exercise',
      keywords: 'exercise chart strength per session estimated 1rm rep ranges sessions table',
      body: (
        <>
          <Shot name="exercise-progress" alt="Bench Press progress with a strength chart, rep ranges and a sessions table" />
          <Bullets>
            <li>
              <B>Strength per session</B>: your estimated 1RM from each session's best set, with your stored 1RM as a dashed line and records
              marked. Bodyweight exercises chart reps instead.
            </li>
            <li>
              <B>Rep ranges</B>: how many sets you've done at 1–3 reps, 4–6, 7–10 and so on.
            </li>
            <li>
              <B>Sessions</B>: each session's date, top set and estimated 1RM. Tap one to open that workout.
            </li>
          </Bullets>
          <Tip>
            Estimated 1RM uses the Epley formula throughout, so sessions with different reps can be compared.{' '}
            <See topic="one-rep-max-calculator" section="formulas">
              About the formulas
            </See>
          </Tip>
        </>
      ),
    },
    {
      id: 'client-progress',
      title: "A client's progress",
      keywords: 'coach client progress charts',
      body: (
        <p>
          Coaches see the same pages for each client: open the client and tap <Ui icon={LineChart}>Progress</Ui>.{' '}
          <See topic="clients-and-invites" section="client-page">
            A client's page
          </See>
        </p>
      ),
    },
  ],
}
