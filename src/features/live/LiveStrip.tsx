import { Check, Radio, Users } from 'lucide-react'
import { useNavigate } from 'react-router'
import type { WorkoutDoc } from '@/data/types'
import { useClients } from '@/data/useCoaching'
import { useLiveSession } from '@/data/useLive'
import { sessionTotals } from '@/lib/session'
import { Chip } from '@/ui/Chip'
import { cn } from '@/ui/cn'

/**
 * At the top of a workout in a live session. The coach gets everyone in the session, to hop from one
 * person's workout to the next; the client is told the coach is with them.
 */
export function LiveStrip({ doc, host, coachName }: { doc: WorkoutDoc; host: boolean; coachName: string }) {
  if (host) return <HostStrip doc={doc} />
  return (
    <div className="-mt-1 mb-4 flex items-start gap-3 rounded-tile bg-accent-soft px-3.5 py-3">
      <Radio aria-hidden className="mt-0.5 size-[18px] shrink-0 text-accent-text" />
      <p className="min-w-0 text-footnote">
        <span className="block font-semibold text-accent-text">Training live with {coachName}</span>
        <span className="block text-muted">
          {doc.status === 'planned'
            ? `${coachName} starts everyone together, or tap Start workout when you're ready.`
            : `${coachName} can see and change this workout as you train, and so can you.`}
        </span>
      </p>
    </div>
  )
}

function HostStrip({ doc }: { doc: WorkoutDoc }) {
  const navigate = useNavigate()
  const session = useLiveSession(doc.live_session_id)
  const clients = useClients()
  // Until the session loads, at least the person on screen.
  const people = session.data?.participants ?? [doc]

  return (
    <nav aria-label="People in this session" className="-mx-5 -mt-1 mb-4 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
      <Chip
        selected={false}
        icon={<Users className="size-4" />}
        onClick={() => navigate(`/coach/live/${doc.live_session_id}`, { viewTransition: true })}
      >
        Session
      </Chip>
      {people.map((p) => {
        const name = clients.byId.get(p.owner_id)?.name.split(/\s+/)[0] ?? 'Client'
        const { setsDone, setsTotal } = sessionTotals(p.workout_blocks)
        const current = p.id === doc.id
        const finished = p.status === 'completed'
        return (
          <Chip
            key={p.id}
            selected={current}
            icon={finished ? <Check className="size-4" strokeWidth={2.6} /> : undefined}
            onClick={() => !current && navigate(`/w/${p.id}`, { replace: true })}
            className={cn(p.status === 'planned' && !current && 'opacity-70')}
          >
            {name}
            <span className="font-medium tabular-nums opacity-70">
              {setsDone}/{setsTotal}
            </span>
          </Chip>
        )
      })}
    </nav>
  )
}
