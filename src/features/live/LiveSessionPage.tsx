import { useMemo, useState } from 'react'
import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import { Check, ChevronRight, Ellipsis, Play, Radio, Timer, UserPlus } from 'lucide-react'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { useUserId } from '@/features/auth/AuthProvider'
import { ClientChecklist, firstName } from '@/features/coaching/pickers'
import { Elapsed } from '@/features/workout/TrainStrip'
import type { WorkoutDoc } from '@/data/types'
import { useClientMaxes, useClients, type Client } from '@/data/useCoaching'
import {
  liveErrorMessage,
  useAddLiveParticipants,
  useEndLiveSession,
  useLiveSession,
  useRemoveLiveParticipant,
  useStartLiveSession,
  type LiveSessionData,
} from '@/data/useLive'
import { isTimed } from '@/lib/blocks'
import { formatSetTime, plural } from '@/lib/format'
import { formatWeight, workoutFreezes } from '@/lib/load'
import { participantProgress } from '@/lib/session'
import { BottomBar } from '@/ui/BottomBar'
import { Button, ButtonLink } from '@/ui/Button'
import { Badge } from '@/ui/Chip'
import { EmptyState } from '@/ui/EmptyState'
import { IconButton } from '@/ui/IconButton'
import { Page } from '@/ui/Page'
import { PageHeader } from '@/ui/PageHeader'
import { ProgressRing } from '@/ui/charts/ProgressRing'
import { Sheet } from '@/ui/Sheet'
import { Skeleton } from '@/ui/Skeleton'

/** A coach's live session: everyone training in it, how far along each is, and starting and ending it. */
export function LiveSessionPage() {
  const { id } = useParams()
  const session = useLiveSession(id)
  if (session.isPending) {
    return (
      <Page>
        <PageHeader back title={<Skeleton className="h-8 w-56 rounded-lg" />} />
        <div className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[92px]" />
          ))}
        </div>
      </Page>
    )
  }
  if (!session.data) {
    return (
      <Page>
        <PageHeader back title="Session not found" />
        <EmptyState icon={<Radio />} title="Not found">
          This session doesn't exist, or it isn't yours.
        </EmptyState>
      </Page>
    )
  }
  return <SessionView data={session.data} />
}

type SheetType = 'add' | 'end' | null

function SessionView({ data }: { data: LiveSessionData }) {
  const { session, participants } = data
  const navigate = useNavigate()
  const clients = useClients()
  const start = useStartLiveSession()
  const [sheet, setSheet] = useState<SheetType>(null)
  const [removing, setRemoving] = useState<WorkoutDoc | null>(null)
  const ended = !!session.ended_at
  const started = !!session.started_at

  const nameOf = (p: WorkoutDoc) => clients.byId.get(p.owner_id)?.name ?? 'Client'

  return (
    <>
      <Page className={ended ? undefined : 'pb-36'}>
        <PageHeader
          back
          eyebrow={ended ? 'Session ended' : started ? 'Live session · Under way' : 'Live session · Not started'}
          title={session.title || 'Live workout'}
          actions={
            // Before the start, ending is how to call it off: from here while people are in it, from the bottom bar once nobody is.
            !ended &&
            !started &&
            participants.length > 0 && (
              <Button size="sm" variant="secondary" onClick={() => setSheet('end')}>
                End
              </Button>
            )
          }
          subtitle={
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              {!ended && (
                <Badge tone="live" pulse>
                  Live
                </Badge>
              )}
              <Timer className="size-4" />
              {started && !ended ? (
                <Elapsed since={session.started_at!} />
              ) : started && ended ? (
                formatSetTime(Math.round((new Date(session.ended_at!).getTime() - new Date(session.started_at!).getTime()) / 1000))
              ) : (
                '0:00'
              )}
              <span className="text-faint">·</span>
              {plural(participants.length, 'person', 'people')}
            </span>
          }
        />

        {participants.length === 0 ? (
          <EmptyState icon={<UserPlus />} title={ended ? 'Nobody trained' : 'Nobody here yet'}>
            {ended ? 'No one logged a set in this session.' : 'Add the clients training with you now.'}
          </EmptyState>
        ) : (
          <div className="flex flex-col gap-3">
            {participants.map((p) => (
              <ParticipantCard
                key={p.id}
                doc={p}
                client={clients.byId.get(p.owner_id)}
                name={nameOf(p)}
                onOpen={() => navigate(`/w/${p.id}`, { viewTransition: true })}
                onMore={ended || p.status === 'completed' ? undefined : () => setRemoving(p)}
              />
            ))}
          </div>
        )}

        {!ended && (
          <p className="mt-5 px-1 text-footnote text-muted">
            Tap someone to train their workout with them. You and they can both log sets and change anything while the session's open.
          </p>
        )}

        {ended && (
          <ButtonLink to="/coach" replace size="lg" variant="secondary" block className="mt-6">
            Done
          </ButtonLink>
        )}
      </Page>

      {!ended && (
        <BottomBar>
          <Button variant="secondary" size="lg" className="flex-1 px-2" onClick={() => setSheet('add')}>
            <UserPlus className="size-[18px]" />
            Add
          </Button>
          {started || participants.length === 0 ? (
            <Button size="lg" variant={started ? undefined : 'secondary'} className="flex-[2]" onClick={() => setSheet('end')}>
              End session
            </Button>
          ) : (
            <Button
              size="lg"
              className="flex-[2]"
              onClick={() =>
                start.mutate(session.id, {
                  onError: (e: unknown) => toast.error(liveErrorMessage(e)),
                })
              }
            >
              <Play className="size-[18px] fill-current" />
              Start session
            </Button>
          )}
        </BottomBar>
      )}

      <AddPeopleSheet open={sheet === 'add'} onOpenChange={(o) => setSheet(o ? 'add' : null)} data={data} />
      <EndSessionSheet open={sheet === 'end'} onOpenChange={(o) => setSheet(o ? 'end' : null)} data={data} nameOf={nameOf} />
      <RemoveSheet doc={removing} name={removing ? nameOf(removing) : ''} onClose={() => setRemoving(null)} />
    </>
  )
}

function ParticipantCard({
  doc,
  client,
  name,
  onOpen,
  onMore,
}: {
  doc: WorkoutDoc
  client: Client | undefined
  name: string
  onOpen: () => void
  onMore?: () => void
}) {
  const { setsDone, setsTotal, current, last } = useMemo(() => participantProgress(doc.workout_blocks), [doc.workout_blocks])
  const finished = doc.status === 'completed'
  const unit = client?.unit ?? 'kg'
  // A timed set (a plank) shows its time, not reps it never had.
  const lastSet = last && [
    last.block.exercise?.name ?? 'Exercise',
    [
      last.set.actual_weight_kg != null ? formatWeight(last.set.actual_weight_kg, unit) : null,
      isTimed(last.block)
        ? last.set.actual_seconds != null
          ? formatSetTime(last.set.actual_seconds)
          : null
        : last.set.actual_reps != null
          ? `× ${last.set.actual_reps}`
          : null,
    ]
      .filter(Boolean)
      .join(' '),
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className="glass-card flex items-center gap-1 rounded-card pr-1">
      <button type="button" data-interactive onClick={onOpen} className="flex min-w-0 flex-1 select-none items-center gap-4 py-3.5 pl-4 text-left active:scale-[0.98]">
        <ProgressRing value={setsTotal ? setsDone / setsTotal : 0} size={52} stroke={5} label={`${name}: sets done`}>
          {finished ? <Check className="size-5 text-accent" strokeWidth={2.6} /> : <span className="text-footnote font-semibold tabular-nums">{setsDone}</span>}
        </ProgressRing>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-headline font-semibold">{name}</span>
            <Badge tone={finished ? 'success' : doc.status === 'in_progress' ? 'accent' : 'neutral'}>
              {finished ? 'Finished' : doc.status === 'in_progress' ? 'Training' : 'Not started'}
            </Badge>
          </span>
          <span className="mt-0.5 block truncate text-subhead text-muted">
            {finished
              ? `${setsDone} of ${setsTotal} sets`
              : current
                ? `On ${current.exercise?.name ?? 'the next exercise'} · ${setsDone}/${setsTotal} sets`
                : setsTotal
                  ? `All ${setsTotal} sets done`
                  : 'Nothing planned yet'}
          </span>
          {lastSet && <span className="block truncate text-footnote text-faint">Last: {lastSet}</span>}
        </span>
        <ChevronRight className="size-[18px] shrink-0 text-faint" />
      </button>
      {onMore && (
        <IconButton aria-label={`More for ${name}`} onClick={onMore}>
          <Ellipsis className="size-5" />
        </IconButton>
      )}
    </div>
  )
}

/** Active clients not already in the session. */
function AddPeopleSheet({ open, onOpenChange, data }: { open: boolean; onOpenChange: (open: boolean) => void; data: LiveSessionData }) {
  const clients = useClients()
  const add = useAddLiveParticipants()
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const inSession = new Set(data.participants.map((p) => p.owner_id))
  const available = (clients.data ?? []).filter((c) => !inSession.has(c.id))
  const chosen = available.filter((c) => selected.has(c.id))
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const change = (o: boolean) => {
    if (!o) setSelected(new Set())
    onOpenChange(o)
  }
  const submit = () =>
    add.mutate(
      { sessionId: data.session.id, clientIds: chosen.map((c) => c.id), templateId: data.session.source_template_id },
      {
        onSuccess: () => {
          toast.success(`${chosen.map(firstName).join(', ')} ${chosen.length === 1 ? 'is' : 'are'} in`, {
            description: data.session.started_at ? 'Their workout has started.' : "They've been invited to join.",
          })
          change(false)
        },
        onError: (e) => toast.error(liveErrorMessage(e)),
      },
    )

  return (
    <Sheet
      open={open}
      onOpenChange={change}
      title="Add people"
      description={data.session.source_template_id ? 'Each gets their own copy of the workout.' : 'Each gets a blank workout of their own.'}
      tall
      footer={
        available.length > 0 && (
          <Button size="lg" block disabled={chosen.length === 0} loading={add.isPending} onClick={submit}>
            {chosen.length > 1 ? `Add ${chosen.length} clients` : chosen.length === 1 ? `Add ${firstName(chosen[0])}` : 'Add'}
          </Button>
        )
      }
    >
      {available.length === 0 ? (
        <p className="pb-4 text-callout text-muted">Everyone you coach is already in this session.</p>
      ) : (
        <div className="-mt-6 pb-2">
          <ClientChecklist label="Clients" clients={available} selected={selected} toggle={toggle} />
        </div>
      )}
    </Sheet>
  )
}

/**
 * Ending: whoever logged nothing comes off the session, everyone else's workout is finished. Loads of
 * percent sets are frozen from each person's own max, in their unit and rounding, so the maxes are
 * fetched fresh first.
 */
function EndSessionSheet({
  open,
  onOpenChange,
  data,
  nameOf,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  data: LiveSessionData
  nameOf: (p: WorkoutDoc) => string
}) {
  const uid = useUserId()
  const qc = useQueryClient()
  const clients = useClients()
  const end = useEndLiveSession()
  const ownerIds = useMemo(() => data.participants.map((p) => p.owner_id), [data.participants])
  const maxOf = useClientMaxes(ownerIds)
  const fetchingMaxes = useIsFetching({ queryKey: ['coaching', uid, 'maxes'] }) > 0

  const change = (o: boolean) => {
    if (o) void qc.invalidateQueries({ queryKey: ['coaching', uid, 'maxes'] })
    onOpenChange(o)
  }

  const outcomes = data.participants.map((p) => {
    const { setsDone, setsTotal } = participantProgress(p.workout_blocks)
    const outcome = p.status === 'completed' ? 'finished' : setsDone > 0 ? 'finish' : 'remove'
    return { p, setsDone, setsTotal, outcome }
  })

  const trained = outcomes.some((o) => o.outcome !== 'remove')
  const description = trained
    ? "Workouts are finished as they stand. Unlogged sets won't count toward history."
    : data.participants.length
      ? "Nobody has logged a set, so everyone's workout is removed."
      : "Nobody's in this session, so there's nothing to save."

  const submit = () => {
    const freezes = outcomes.flatMap(({ p, outcome }) => {
      const client = clients.byId.get(p.owner_id)
      if (outcome !== 'finish' || !client) return []
      return workoutFreezes(p.workout_blocks, (b) => ({
        currentMaxKg: b.exercise_id ? (maxOf(p.owner_id, b.exercise_id, b.max_kind)?.value_kg ?? null) : null,
        unit: client.unit,
        rounding: client.rounding,
      }))
    })
    end.mutate(
      { sessionId: data.session.id, freezes },
      {
        onSuccess: () => {
          onOpenChange(false)
          toast.success('Session ended', trained ? { description: 'Everyone who trained has it in their history.' } : undefined)
        },
        onError: (e) => toast.error(liveErrorMessage(e)),
      },
    )
  }

  return (
    <Sheet open={open} onOpenChange={change} title="End the session?" description={description}>
      <div className="flex flex-col gap-4 pt-1 pb-2">
        {outcomes.length > 0 && (
        <ul className="flex flex-col gap-2">
          {outcomes.map(({ p, setsDone, setsTotal, outcome }) => (
            <li key={p.id} className="flex items-center justify-between gap-3 rounded-tile bg-(--glass-control) px-3.5 py-2.5">
              <span className="min-w-0 truncate text-callout font-semibold">{nameOf(p)}</span>
              <span className={outcome === 'remove' ? 'shrink-0 text-footnote text-warn' : 'shrink-0 text-footnote text-muted tabular-nums'}>
                {outcome === 'finished'
                  ? 'Already finished'
                  : outcome === 'finish'
                    ? `${setsDone}/${setsTotal} sets · will be finished`
                    : 'Nothing logged · taken off'}
              </span>
            </li>
          ))}
        </ul>
        )}
        <div className="flex flex-col gap-2">
          <Button size="lg" block loading={end.isPending || fetchingMaxes} onClick={submit}>
            End session
          </Button>
          <Button size="lg" variant="ghost" block onClick={() => onOpenChange(false)}>
            Keep going
          </Button>
        </div>
      </div>
    </Sheet>
  )
}

function RemoveSheet({ doc, name, onClose }: { doc: WorkoutDoc | null; name: string; onClose: () => void }) {
  const remove = useRemoveLiveParticipant()
  const logged = doc ? participantProgress(doc.workout_blocks).setsDone > 0 : false
  const first = name.split(/\s+/)[0]
  return (
    <Sheet open={!!doc} onOpenChange={(o) => !o && onClose()} title={`Remove ${first}?`}>
      <div className="flex flex-col gap-2 pt-1 pb-2">
        <p className="pb-2 text-callout text-muted">
          {logged
            ? `${first} has logged sets, so the workout stays on their plan for them to finish. It just leaves the session.`
            : `${first} hasn't logged anything, so their workout is removed.`}
        </p>
        <Button
          size="lg"
          variant="danger"
          block
          loading={remove.isPending}
          onClick={() =>
            doc &&
            remove.mutate(
              { workoutId: doc.id, sessionId: doc.live_session_id },
              {
                onSuccess: () => {
                  toast(`${first} is off the session`)
                  onClose()
                },
                onError: (e) => toast.error(liveErrorMessage(e)),
              },
            )
          }
        >
          Remove from session
        </Button>
        <Button size="lg" variant="ghost" block onClick={onClose}>
          Cancel
        </Button>
      </div>
    </Sheet>
  )
}
