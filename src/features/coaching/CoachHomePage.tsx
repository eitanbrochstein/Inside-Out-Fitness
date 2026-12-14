import { Activity, ChevronRight, CircleHelp, ClipboardList, Plus, Radio, Send, Users } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useNewWorkout } from '@/features/workouts/useNewWorkout'
import { Elapsed } from '@/features/workout/TrainStrip'
import { useClientActivity, useClients, useClientsTraining, type TrainingNow } from '@/data/useCoaching'
import { useActiveLiveSession } from '@/data/useLive'
import { usePrograms } from '@/data/usePrograms'
import { useTemplates } from '@/data/useWorkouts'
import { formatTimestamp, lowerRelative } from '@/lib/dates'
import { plural } from '@/lib/format'
import { startOfWeek } from '@/lib/progress'
import { Button } from '@/ui/Button'
import { Badge } from '@/ui/Chip'
import { IconButton } from '@/ui/IconButton'
import { NavTiles } from '@/ui/NavTiles'
import { Page } from '@/ui/Page'
import { PageHeader } from '@/ui/PageHeader'
import { ProgressRing } from '@/ui/charts/ProgressRing'
import { SectionLabel } from '@/ui/SectionLabel'
import { ModeSwitch } from './ModeSwitch'

export function CoachHomePage() {
  const clients = useClients()
  const templates = useTemplates()
  const programs = usePrograms()
  const clientIds = (clients.data ?? []).map((c) => c.id)
  const activity = useClientActivity(clientIds)
  const training = useClientsTraining(clientIds).data ?? []
  const newTemplate = useNewWorkout('template')
  const live = useActiveLiveSession().data
  const navigate = useNavigate()

  const weekStart = startOfWeek(new Date())
  const thisWeek = activity.data?.filter((w) => w.completed_at && new Date(w.completed_at) >= weekStart).length

  return (
    <Page>
      <PageHeader
        hero
        title="Coaching"
        subtitle={<ModeSwitch value="coaching" />}
        actions={
          <IconButton aria-label="How to use" onClick={() => navigate('/help', { viewTransition: true })}>
            <CircleHelp className="size-[22px]" />
          </IconButton>
        }
      />

      {live && (
        <button
          type="button"
          data-interactive
          onClick={() => navigate(`/coach/live/${live.id}`, { viewTransition: true })}
          className="glass-card mb-4 flex w-full select-none items-center gap-3 rounded-card px-4 py-3.5 text-left active:scale-[0.98]"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-tile glass-tint">
            <Radio className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <Badge tone="live" pulse>
              Live now
            </Badge>
            <span className="mt-1 block truncate text-headline font-semibold">{live.title || 'Live workout'}</span>
          </span>
          <ChevronRight className="size-[18px] shrink-0 text-faint" />
        </button>
      )}

      {training.length > 0 && (
        <section aria-label="Training now" className="mb-5">
          <SectionLabel className="mb-2 px-1">Training now</SectionLabel>
          <div className="flex flex-col gap-3">
            {training.map((w) => (
              <TrainingRow
                key={w.id}
                workout={w}
                name={clients.byId.get(w.owner_id)?.name ?? 'Client'}
                onOpen={() => navigate(`/w/${w.id}`, { viewTransition: true })}
              />
            ))}
          </div>
        </section>
      )}

      <NavTiles
        items={[
          {
            to: '/coach/clients',
            title: 'Clients',
            icon: Users,
            sub: clients.data && (clients.data.length ? plural(clients.data.length, 'active client') : 'Invite your first'),
          },
          {
            to: '/coach/templates',
            title: 'Templates',
            icon: ClipboardList,
            sub:
              templates.data &&
              programs.data &&
              (templates.data.length || programs.data.length
                ? [plural(templates.data.length, 'template'), programs.data.length ? plural(programs.data.length, 'program') : null].filter(Boolean).join(' · ')
                : 'Write once, reuse'),
          },
          { to: '/coach/assign', title: 'Assign', icon: Send, sub: 'Send to clients' },
          {
            to: '/coach/activity',
            title: 'Activity',
            icon: Activity,
            sub: clients.data?.length === 0 ? 'Sessions show up here' : thisWeek == null ? null : `${plural(thisWeek, 'session')} this week`,
          },
        ]}
      />

      <div className="mt-6 flex gap-3">
        <Button size="lg" variant={live ? undefined : 'secondary'} className="flex-1 px-2" onClick={newTemplate}>
          <Plus className="size-5" strokeWidth={2.4} />
          New Template
        </Button>
        {!live && (
          <Button size="lg" className="flex-1 px-2" onClick={() => navigate('/coach/live/new', { viewTransition: true })}>
            <Radio className="size-[18px]" />
            Go Live
          </Button>
        )}
      </div>
    </Page>
  )
}

/** A client mid-workout: how far along they are, and a way in to change anything with them. */
// Past this, a workout still under way was most likely left open rather than being trained right now.
const LEFT_OPEN_MS = 12 * 60 * 60 * 1000

function TrainingRow({ workout, name, onOpen }: { workout: TrainingNow; name: string; onOpen: () => void }) {
  const sets = workout.workout_blocks.filter((b) => b.type === 'exercise').flatMap((b) => b.workout_sets)
  const done = sets.filter((s) => s.completed_at).length
  const [now] = useState(() => Date.now())
  const leftOpen = !!workout.started_at && now - new Date(workout.started_at).getTime() > LEFT_OPEN_MS
  return (
    <button
      type="button"
      data-interactive
      onClick={onOpen}
      className="glass-card flex w-full select-none items-center gap-4 rounded-card px-4 py-3.5 text-left active:scale-[0.98]"
    >
      <ProgressRing value={sets.length ? done / sets.length : 0} size={44} stroke={4} label={`${name}: sets done`}>
        <span className="text-footnote font-semibold tabular-nums">{done}</span>
      </ProgressRing>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-headline font-semibold">{name}</span>
          {leftOpen ? (
            <Badge>Open</Badge>
          ) : (
            <Badge tone="live" pulse>
              {workout.live_session_id ? 'Live session' : 'Training'}
            </Badge>
          )}
        </span>
        <span className="mt-0.5 block truncate text-subhead text-muted tabular-nums">
          {[workout.title || 'Untitled workout', `${done}/${sets.length} sets`].join(' · ')}
          {workout.started_at && (
            <>
              {' · '}
              {leftOpen ? `started ${lowerRelative(formatTimestamp(workout.started_at))}` : <Elapsed since={workout.started_at} />}
            </>
          )}
        </span>
      </span>
      <ChevronRight className="size-[18px] shrink-0 text-faint" />
    </button>
  )
}
