import { Activity, ChevronRight, CircleHelp, ClipboardList, Plus, Radio, Send, Users } from 'lucide-react'
import { useNavigate } from 'react-router'
import { useNewWorkout } from '@/features/workouts/useNewWorkout'
import { useClientActivity, useClients } from '@/data/useCoaching'
import { useActiveLiveSession } from '@/data/useLive'
import { usePrograms } from '@/data/usePrograms'
import { useTemplates } from '@/data/useWorkouts'
import { plural } from '@/lib/format'
import { startOfWeek } from '@/lib/progress'
import { Button } from '@/ui/Button'
import { Badge } from '@/ui/Chip'
import { IconButton } from '@/ui/IconButton'
import { NavTiles } from '@/ui/NavTiles'
import { Page } from '@/ui/Page'
import { PageHeader } from '@/ui/PageHeader'
import { ModeSwitch } from './ModeSwitch'

export function CoachHomePage() {
  const clients = useClients()
  const templates = useTemplates()
  const programs = usePrograms()
  const activity = useClientActivity((clients.data ?? []).map((c) => c.id))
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
