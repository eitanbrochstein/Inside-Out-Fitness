import { Ellipsis, Plus, Send } from 'lucide-react'
import { B, Bullets, Note, See, Shot, Step, Steps, Tip, Ui } from '../kit'
import type { Topic } from '../types'

export const templatesAndAssigning: Topic = {
  id: 'templates-and-assigning',
  group: 'coaching',
  title: 'Templates and assigning',
  summary: "Write a workout or program once and send it to any client, with loads from each client's own maxes.",
  tile: 'Write once, send',
  icon: Send,
  sections: [
    {
      id: 'templates',
      title: 'Templates',
      keywords: 'template new program library auto note cue',
      body: (
        <>
          <p>
            A template is a workout with no date and no maxes of its own. The Templates tab holds your templates and programs; tap{' '}
            <Ui icon={Plus} label="New template or program" /> to make a <B>Template</B> or a <B>Program</B>.
          </p>
          <Shot name="template" alt="A template's menu: Assign to clients, Start now, Schedule, Duplicate, Add to program, Reorder, Delete" />
          <Bullets>
            <li>
              Write it like any workout.{' '}
              <See topic="building-a-workout">Building a workout</See>
            </li>
            <li>Percentage loads read "auto": each client's own max fills them in when you assign it.</li>
            <li>The workout note and each exercise's note are for your clients. They see them labelled with your name.</li>
            <li>
              Its <Ui icon={Ellipsis} label="More actions" /> menu starts with <Ui icon={Send}>Assign to clients</Ui>.
            </li>
          </Bullets>
        </>
      ),
    },
    {
      id: 'assign-workout',
      title: 'Assigning a workout',
      keywords: 'assign workout clients personalization preview date time',
      body: (
        <>
          <Steps>
            <Step>
              Tap <B>Assign</B> on Coaching home (or <Ui icon={Send}>Assign</Ui> on a client's page) and keep it on <Ui>Workout</Ui>.
            </Step>
            <Step>
              Choose the <B>Workout template</B>, then a date and, if you like, a time.
            </Step>
            <Step>
              Tick the clients under <B>Select clients</B>. Each shows their max for the main lift, or warns if they don't have one.
            </Step>
            <Step>
              Check <B>Automatic personalization</B>: the load each client will get, worked out from their own max and rounding.
            </Step>
            <Step>
              Tap <Ui>Assign to 3 clients</Ui> (or however many you picked). It's on their plans straight away.
            </Step>
          </Steps>
          <Shot name="assign-workout" alt="Assigning Upper Body A to three clients, with each client's load worked out" />
          <Note>Each client gets their own copy. Changing the template later doesn't change copies already assigned.</Note>
        </>
      ),
    },
    {
      id: 'assign-program',
      title: 'Assigning a program',
      keywords: 'assign program clients start monday weeks',
      body: (
        <>
          <p>
            Switch the Assign page to <Ui>Program</Ui>, pick the <B>Program</B>, its first week, and the clients. It starts for each of them
            from that Monday, a week at a time. You can also use <B>Assign to clients…</B> from a program's own menu.
          </p>
          <p>You can stop a program you assigned from the client's plan; the workouts they haven't started come off it.</p>
        </>
      ),
    },
    {
      id: 'plan-for-client',
      title: "Planning a client's week",
      keywords: 'client calendar plan add day blank template',
      body: (
        <p>
          On a client's page, each day of their <B>Plan</B> has a <Ui icon={Plus} label="Add" />. Add a template or a blank workout and it's
          assigned to them on that day. Open it to adjust it for them.
        </p>
      ),
    },
    {
      id: 'edit-until-started',
      title: 'Editing what you assigned',
      keywords: 'edit assigned workout read only started remove assignment live in progress change weight reps while training watch',
      body: (
        <>
          <p>
            A workout you assigned stays yours to change, including its title, date, notes, exercises and sets, until the client finishes
            it. The page says so: "You can change this until Alex finishes it."
          </p>
          <Shot name="coach-edit-assigned" alt="An assigned workout the client hasn't started, still editable by the coach" />
          <Bullets>
            <li>
              Notes here are addressed to the client: "A note for Alex…", "Cue for Alex…".
            </li>
            <li>
              <B>Remove assignment…</B> in its menu takes it back, as long as they haven't started.
            </li>
            <li>
              The client logs it: they fill in reps, and each set logs the weight you set. They can move it to another day or skip it, but
              not change its exercises, sets or weights.
            </li>
          </Bullets>
          <p>
            <B>While they train it</B>, open it to watch their sets come in live, and change anything: add or remove exercises and sets,
            switch an exercise between reps and time, edit the notes, or log and correct a set for them. Their screen updates the moment you
            make each change. The same goes for a workout of their own they're training: it's under <B>Training now</B> on Coaching.
          </p>
          <Note>Once they finish, the workout is read-only for you. Comment on it, or adjust their next one.</Note>
          <Tip>
            Plan ahead with templates and{' '}
            <See topic="saved-and-programs" section="programs">
              programs
            </See>
            , then make client-specific tweaks on their copy before they start.
          </Tip>
        </>
      ),
    },
  ],
}
