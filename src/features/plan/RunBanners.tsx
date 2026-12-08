import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { BookmarkPlus, CalendarRange, CalendarX2, Ellipsis } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { useUserId } from '@/features/auth/AuthProvider'
import { WorkoutActionsSheet } from '@/features/workout/Sheets'
import { keys } from '@/data/keys'
import type { ProgramRun, WorkoutListItem } from '@/data/types'
import { useProgramRuns, useSaveRun, useStopRun } from '@/data/usePrograms'
import { useWorkoutList } from '@/data/useWorkouts'
import { addDays, daysBetween, mondayOf } from '@/lib/calendar'
import { formatScheduled, lowerRelative } from '@/lib/dates'
import { plural } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import { Button } from '@/ui/Button'
import { IconButton } from '@/ui/IconButton'
import { SectionLabel } from '@/ui/SectionLabel'
import { Sheet } from '@/ui/Sheet'

/**
 * The programs running through the week on screen, and which week of each it is. This week also shows
 * the ones still to come. The trainee, or the coach who assigned it, can skip a day of one or stop it,
 * and the trainee can save one (a coach's too) as a program of their own.
 */
export function RunBanners({ owner, ownerName, monday, today }: { owner: string; ownerName?: string; monday: string; today: string }) {
  const uid = useUserId()
  const navigate = useNavigate()
  const runs = useProgramRuns(owner)
  const current = useWorkoutList('current', owner)
  const stop = useStopRun(owner)
  const saveRun = useSaveRun()
  const [stopping, setStopping] = useState<ProgramRun | null>(null)
  const [open, setOpen] = useState(false)
  const [skipOpen, setSkipOpen] = useState(false)

  const isThisWeek = monday === mondayOf(today)
  const shown = (runs.data ?? []).flatMap((run) => {
    const last = addDays(run.start_date, run.week_count * 7 - 1)
    if (run.start_date <= addDays(monday, 6) && last >= monday) {
      return [{ run, when: `Week ${Math.floor(daysBetween(run.start_date, monday) / 7) + 1} of ${run.week_count}` }]
    }
    if (isThisWeek && run.start_date > today) return [{ run, when: `Starts ${lowerRelative(formatScheduled(run.start_date))}` }]
    return []
  })
  if (!shown.length) return null

  const upcoming = stopping ? (current.data ?? []).filter((w) => w.program_run_id === stopping.id && w.status === 'planned').length : 0

  return (
    <>
      {shown.map(({ run, when }) => {
        const origin = run.assigned_by && run.assigned_by !== uid ? `From ${run.coach?.display_name || 'your coach'}` : null
        // Your own program opens; a coach's stays theirs.
        const href = run.program_id && run.owner_id === uid && !run.assigned_by ? `/programs/${run.program_id}` : null
        const body = (
          <>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-tile bg-accent-soft text-accent-text">
              <CalendarRange className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-body font-semibold">{run.title}</span>
              <span className="mt-0.5 block truncate text-footnote text-muted">{[origin, when].filter(Boolean).join(' · ')}</span>
            </span>
          </>
        )
        return (
          <div key={run.id} className="glass-card flex items-center rounded-card pr-2">
            {href ? (
              <Link to={href} viewTransition className="flex min-w-0 flex-1 select-none items-center gap-3 py-3 pl-4 active:opacity-70">
                {body}
              </Link>
            ) : (
              <div className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4">{body}</div>
            )}
            {(run.owner_id === uid || run.assigned_by === uid) && (
              <IconButton
                aria-label={`${run.title} actions`}
                onClick={() => {
                  setStopping(run)
                  setOpen(true)
                }}
              >
                <Ellipsis className="size-5" />
              </IconButton>
            )}
          </div>
        )
      })}
      <WorkoutActionsSheet
        open={open}
        onOpenChange={setOpen}
        title={stopping?.title ?? 'Program'}
        items={[
          {
            icon: <CalendarX2 />,
            label: 'Skip a day…',
            // After this sheet has gone, so the two don't overlap.
            onClick: () => window.setTimeout(() => setSkipOpen(true), 250),
          },
          ...(stopping?.owner_id === uid
            ? [
                {
                  icon: <BookmarkPlus />,
                  label: 'Save to my library',
                  onClick: () => {
                    const title = stopping.title
                    saveRun.mutate(stopping.id, {
                      onSuccess: (id) =>
                        toast(`Saved ${title} to your library`, {
                          description: 'Edit it or start it again any time.',
                          action: { label: 'Open', onClick: () => navigate(`/programs/${id}`, { viewTransition: true }) },
                        }),
                    })
                  },
                },
              ]
            : []),
        ]}
        destructive={{
          label: 'Stop program…',
          warning: `Takes its ${plural(upcoming, 'upcoming workout')} off the plan. Workouts already started or finished stay.`,
          confirm: 'Stop program',
          onConfirm: () => {
            setOpen(false)
            if (!stopping) return
            const title = stopping.title
            stop.mutate(stopping.id, {
              onSuccess: (n) => toast(`Stopped ${title}`, { description: `${plural(n ?? 0, 'planned workout')} removed.` }),
            })
          },
        }}
      />
      {stopping && (
        <SkipDaySheet
          key={stopping.id}
          run={stopping}
          owner={owner}
          ownerName={ownerName}
          workouts={current.data ?? []}
          monday={monday}
          today={today}
          open={skipOpen}
          onOpenChange={setSkipOpen}
        />
      )}
    </>
  )
}

/**
 * Takes one day of a program off the plan and leaves the rest running: the program's workouts in the
 * week on screen, or the next ones when there are none this week. Skipping a workout a coach planned
 * tells the coach (the database queues that).
 */
function SkipDaySheet({
  run,
  owner,
  ownerName,
  workouts,
  monday,
  today,
  open,
  onOpenChange,
}: {
  run: ProgramRun
  owner: string
  ownerName?: string
  workouts: WorkoutListItem[]
  monday: string
  today: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const uid = useUserId()
  const qc = useQueryClient()
  const [confirming, setConfirming] = useState<WorkoutListItem | null>(null)
  const isOwner = owner === uid
  const firstName = ownerName?.split(/\s+/)[0] ?? 'Your client'
  const fromCoach = isOwner && !!run.assigned_by && run.assigned_by !== uid
  const coachName = run.coach?.display_name || 'Your coach'

  const planned = workouts
    .filter((w) => w.program_run_id === run.id && w.status === 'planned' && w.scheduled_for)
    .sort((a, b) => a.scheduled_for!.localeCompare(b.scheduled_for!))
  const inWeek = planned.filter((w) => w.scheduled_for! >= monday && w.scheduled_for! <= addDays(monday, 6))
  const list = inWeek.length ? inWeek : planned.filter((w) => w.scheduled_for! >= today).slice(0, 7)

  const change = (o: boolean) => {
    if (!o) setConfirming(null)
    onOpenChange(o)
  }

  const skip = async (w: WorkoutListItem) => {
    change(false)
    const title = w.title || 'Untitled workout'
    // A coach's delete matches nothing once the client has started, so count what went.
    const { data, error } = await supabase.from('workouts').delete().eq('id', w.id).select('id')
    if (error || !data?.length) {
      toast.error(isOwner ? "Couldn't skip that" : `${firstName} started ${title}, so it stays.`)
    } else {
      toast(`Skipped ${title}`, { description: `${formatScheduled(w.scheduled_for!)} is off the plan. The rest of ${run.title} stays.` })
      qc.removeQueries({ queryKey: keys.workout(w.id) })
    }
    qc.invalidateQueries({ queryKey: keys.workouts(owner) })
    if (!isOwner) qc.invalidateQueries({ queryKey: ['coaching'] })
  }

  return (
    <Sheet
      open={open}
      onOpenChange={change}
      title={confirming ? `Skip ${confirming.title || 'this workout'}?` : 'Skip a day'}
      description={confirming ? formatScheduled(confirming.scheduled_for!) : run.title}
    >
      {confirming ? (
        <div className="flex flex-col gap-2 pt-1 pb-2">
          <p className="pb-2 text-callout text-muted">
            {isOwner
              ? `Takes this workout off your plan. The rest of the program stays.${fromCoach ? ` ${coachName} will be notified.` : ''}`
              : `Takes this workout off ${firstName}'s plan. The rest of the program stays.`}
          </p>
          <Button size="lg" variant="danger" block onClick={() => skip(confirming)}>
            Skip workout
          </Button>
          <Button size="lg" variant="ghost" block onClick={() => setConfirming(null)}>
            Cancel
          </Button>
        </div>
      ) : list.length === 0 ? (
        <p className="px-1 pt-1 pb-4 text-callout text-muted">Nothing from this program is left to skip.</p>
      ) : (
        <section aria-label="Program workouts" className="pb-3">
          <SectionLabel className="mb-1.5 px-1">{inWeek.length ? 'This week' : 'Coming up'}</SectionLabel>
          <ul className="flex flex-col gap-1.5">
            {list.map((w) => (
              <li key={w.id} className="flex items-center gap-2 rounded-tile bg-(--glass-control) py-1.5 pr-1.5 pl-3.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-callout font-semibold">{w.title || 'Untitled workout'}</span>
                  <span className="block text-footnote text-muted">{formatScheduled(w.scheduled_for!)}</span>
                </span>
                <Button size="sm" variant="secondary" onClick={() => setConfirming(w)}>
                  Skip
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Sheet>
  )
}
