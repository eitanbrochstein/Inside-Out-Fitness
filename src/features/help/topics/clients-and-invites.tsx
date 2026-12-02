import { Copy, Ellipsis, LineChart, Plus, Send, Share, UserPlus, Users, X } from 'lucide-react'
import { B, Bullets, Detail, K, M, Note, See, Shot, Step, Steps, Ui } from '../kit'
import type { Topic } from '../types'

export const clientsAndInvites: Topic = {
  id: 'clients-and-invites',
  group: 'coaching',
  title: 'Clients and invites',
  summary: 'Invite clients with a link or code, then plan, review and record maxes for each of them.',
  tile: 'Invite and manage',
  icon: Users,
  sections: [
    {
      id: 'invite',
      title: 'Inviting a client',
      keywords: 'invite link code share copy revoke pending join',
      body: (
        <>
          <Shot name="clients" alt="The Clients tab with four clients and a pending invite" caption={<><K n={1}>Invite a client</K></>} />
          <Steps>
            <Step>
              On the Clients tab, tap <Ui icon={UserPlus} label="Invite a client" /> <M n={1} />.
            </Step>
            <Step>
              Optionally note who it's for, then tap <Ui>Create invite link</Ui>.
            </Step>
            <Step>
              Send the link however you like: <Ui icon={Copy}>Copy link</Ui>, or <Ui icon={Share}>Share</Ui> on devices that can share.
            </Step>
          </Steps>
          <Detail name="invite-ready" alt="Invite ready: a link and a code to send to a client" />
          <Bullets>
            <li>Each link works once and expires after 14 days.</li>
            <li>
              It comes with a code too. In the app, a client can enter it under Settings › <B>Join a coach with a code</B>.
            </li>
            <li>
              Unused invites are listed under <B>Pending invites</B>, where you can copy the link again or{' '}
              <Ui icon={X} label="Revoke invite" /> revoke it.
            </li>
          </Bullets>
          <p>
            What your client sees when they open it:{' '}
            <See topic="training-with-a-coach" section="join">
              Joining a coach
            </See>
          </p>
        </>
      ),
    },
    {
      id: 'list',
      title: 'The client list',
      keywords: 'clients list last trained',
      body: <p>The Clients tab lists everyone you coach, by name, with when they last trained. Tap a client to open their page.</p>,
    },
    {
      id: 'client-page',
      title: "A client's page",
      keywords: 'client page plan calendar history maxes record a max assign progress',
      body: (
        <>
          <Shot name="client-page" alt="Alex Morgan's page with Assign and Progress buttons and their plan for the week" />
          <Bullets>
            <li>
              <Ui icon={Send}>Assign</Ui> sends them a workout or program. <Ui icon={LineChart}>Progress</Ui> opens their charts.
            </li>
            <li>
              <B>Plan</B> is their calendar. Each day's <Ui icon={Plus} label="Add" /> adds a template or a blank workout to it, already
              assigned.{' '}
              <See topic="templates-and-assigning" section="plan-for-client">
                Planning a client's week
              </See>
            </li>
            <li>
              <B>History</B> lists their finished workouts.
            </li>
            <li>
              <B>Maxes</B> shows their current maxes. <Ui>Record a max</Ui> saves one for them, after a test day for example. It updates their
              future workouts, not finished ones.
            </li>
          </Bullets>
        </>
      ),
    },
    {
      id: 'reviewing',
      title: 'Reviewing a workout',
      keywords: 'review finished workout rpe comments read only',
      body: (
        <>
          <p>
            Open any finished workout from the client's History or from Activity. You see what they logged, the session summary, their effort
            rating if they gave one, and the comments.
          </p>
          <Shot name="coach-review" alt="A client's finished workout with a session summary, effort and comments" />
          <Note>Their log is theirs: you can read it and comment, but not change what they lifted or how they rated it.</Note>
        </>
      ),
    },
    {
      id: 'remove',
      title: 'Removing a client',
      keywords: 'remove client stop coaching end',
      body: (
        <p>
          On their page, tap <Ui icon={Ellipsis} label="Client actions" /> → <B>Remove client…</B> and confirm. You lose access to their
          training; workouts you've assigned stay with them. A client can also leave on their side.
        </p>
      ),
    },
  ],
}
