import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, Trash2, Undo2, X } from 'lucide-react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { useUserId } from '@/features/auth/AuthProvider'
import { keys } from '@/data/keys'
import { useCoaches } from '@/data/useCoaching'
import type { BlockWithSets, WorkoutListItem } from '@/data/types'
import { useWorkoutActions, workoutQuery } from '@/data/useWorkout'
import { useReschedule } from '@/data/useWorkouts'
import { outbox } from '@/data/workoutQueue'
import { formatScheduled, lowerRelative } from '@/lib/dates'
import { formatTime, plural } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import { Button } from '@/ui/Button'
import { cn } from '@/ui/cn'
import { DatePill } from '@/ui/DatePill'
import { SectionLabel } from '@/ui/SectionLabel'
import { Sheet, SheetAction } from '@/ui/Sheet'
import { Skeleton } from '@/ui/Skeleton'

/**
 * A calendar row's ⋯: take exercises out of a planned workout, move it to another day, or take it off the
 * plan, without opening it. The trainee gets it on their own workouts; a coach on an unstarted one they
 * assigned (the database refuses anything else, as in the editor). On a coach's workout the trainee can
 * move it or skip it, but its exercises are the coach's.
 */
export function PlanRowSheet({
  workout: w,
  open,
  onOpenChange,
  clientName,
}: {
  workout: WorkoutListItem
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Whose calendar, when a coach is looking at a client's. */
  clientName?: string
}) {
  const uid = useUserId()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const isOwner = w.owner_id === uid
  const firstName = clientName?.split(/\s+/)[0] ?? 'Your client'
  const fromCoach = isOwner && !!w.assigned_by && w.assigned_by !== w.owner_id
  const coaches = useCoaches()
  const coachPlan = fromCoach && (coaches.data ? coaches.data.some((c) => c.id === w.assigned_by) : true)
  const coachName = w.coach?.display_name || 'Your coach'
  const [confirming, setConfirming] = useState(false)
  const doc = useQuery({ ...workoutQuery(w.id), enabled: open }).data
  const actions = useWorkoutActions(w.id, {
    ownerId: w.owner_id,
    guarded: !isOwner,
    onLocked: () => toast.error(`${firstName}'s workout just changed, so that didn't save. Open it to see where it's at.`, { id: `locked-${w.id}` }),
  })
  const reschedule = useReschedule(w.owner_id)

  const status = doc?.status ?? w.status
  const planned = status === 'planned'
  const day = doc?.scheduled_for ?? w.scheduled_for
  const time = doc?.scheduled_time ?? w.scheduled_time
  const refreshLists = () => qc.invalidateQueries({ queryKey: keys.workouts(w.owner_id) })

  // An exercise taken out stays listed, struck through, with its own Undo: the sheet is modal, so the
  // toast's Undo can't be reached until it closes. `pending` stops the two Undos restoring it twice.
  const [removed, setRemoved] = useState<Map<string, BlockWithSets>>(() => new Map())
  const pending = useRef(new Set<string>())
  const live = doc?.workout_blocks.filter((b) => b.type === 'exercise') ?? null
  const exercises =
    live && [...live, ...[...removed.values()].filter((r) => !live.some((b) => b.id === r.id))].sort((a, b) => a.position - b.position)

  const change = (o: boolean) => {
    if (!o) setConfirming(false)
    onOpenChange(o)
  }

  const restoreExercise = (block: BlockWithSets) => {
    if (!pending.current.delete(block.id)) return
    toast.dismiss(`removed-${block.id}`)
    setRemoved((m) => {
      const next = new Map(m)
      next.delete(block.id)
      return next
    })
    actions.restoreBlock.mutate(block)
  }

  const removeExercise = (block: BlockWithSets) => {
    pending.current.add(block.id)
    setRemoved((m) => new Map(m).set(block.id, block))
    actions.deleteBlock.mutate(block)
    toast(`${block.exercise?.name ?? 'Exercise'} removed`, {
      id: `removed-${block.id}`,
      action: { label: 'Undo', onClick: () => restoreExercise(block) },
      duration: 6000,
    })
  }

  // What taking it off the plan means, by whose it is and how far along.
  const removal = !isOwner
    ? {
        label: 'Remove assignment…',
        warning: `This removes the workout from ${firstName}'s journal. They haven't started it yet.`,
        confirm: 'Remove assignment',
        done: 'Assignment removed',
      }
    : planned
      ? {
          label: 'Remove from plan…',
          warning: coachPlan
            ? `Takes this workout off your plan. ${coachName} will be notified.`
            : w.program_run_id
              ? 'Takes this workout off your plan. The program itself stays as it is.'
              : 'Takes this workout off your plan. Saved workouts and programs it came from stay as they are.',
          confirm: 'Remove from plan',
          done: 'Removed from your plan',
        }
      : {
          label: 'Delete workout…',
          warning: "This removes the workout and every set logged in it. This can't be undone.",
          confirm: 'Delete workout',
          done: 'Workout deleted',
        }

  const remove = async () => {
    change(false)
    // A coach's delete matches nothing once the client has started, so count what went.
    const { data, error } = await supabase.from('workouts').delete().eq('id', w.id).select('id')
    if (error || !data?.length) {
      toast.error(isOwner ? "Couldn't remove that" : `${firstName} started this workout, so it stays.`)
    } else {
      toast(removal.done)
      outbox.forget(w.id)
      qc.removeQueries({ queryKey: keys.workout(w.id) })
    }
    refreshLists()
    qc.invalidateQueries({ queryKey: keys.stats(w.owner_id) })
    if (!isOwner) qc.invalidateQueries({ queryKey: ['coaching'] })
  }

  const when = [day ? formatScheduled(day) : 'No date', time ? formatTime(time) : null].filter(Boolean).join(' · ')

  return (
    <Sheet open={open} onOpenChange={change} title={w.title || 'Untitled workout'} description={confirming ? undefined : when}>
      {confirming ? (
        <div className="flex flex-col gap-2 pt-1 pb-2">
          <p className="pb-2 text-callout text-muted">{removal.warning}</p>
          <Button size="lg" variant="danger" block onClick={remove}>
            {removal.confirm}
          </Button>
          <Button size="lg" variant="ghost" block onClick={() => setConfirming(false)}>
            Cancel
          </Button>
        </div>
      ) : (
        <div className="flex flex-col pb-2">
          {planned && !coachPlan && (
            <section aria-label="Exercises" className="mb-3">
              <SectionLabel className="mb-1.5 px-1">Exercises</SectionLabel>
              {exercises == null ? (
                <div className="flex flex-col gap-2">
                  <Skeleton className="h-12" />
                  <Skeleton className="h-12" />
                </div>
              ) : exercises.length === 0 ? (
                <p className="px-1 py-2 text-subhead text-muted">No exercises in this workout.</p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {exercises.map((b) => {
                    const name = b.exercise?.name ?? 'Exercise'
                    const gone = removed.has(b.id)
                    return (
                      <li key={b.id} className="flex items-center gap-2 rounded-tile bg-(--glass-control) py-1.5 pr-1.5 pl-3.5">
                        <span className={cn('min-w-0 flex-1', gone && 'opacity-60')}>
                          <span className={cn('block truncate text-callout font-semibold', gone && 'line-through')}>{name}</span>
                          <span className="block text-footnote text-muted">
                            {gone ? 'Removed' : b.workout_sets.length ? plural(b.workout_sets.length, 'set') : 'No sets'}
                          </span>
                        </span>
                        {gone ? (
                          <button
                            type="button"
                            onClick={() => restoreExercise(b)}
                            className="flex h-10 shrink-0 select-none items-center gap-1.5 rounded-full px-3 text-subhead font-semibold text-accent-text active:scale-[0.96] active:bg-(--glass-press)"
                          >
                            <Undo2 className="size-4" /> Undo
                          </button>
                        ) : (
                          <button
                            type="button"
                            aria-label={`Remove ${name}`}
                            onClick={() => removeExercise(b)}
                            className="flex size-10 shrink-0 items-center justify-center rounded-full text-faint transition active:scale-90 active:bg-(--glass-press)"
                          >
                            <X className="size-[18px]" />
                          </button>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          )}
          {status !== 'completed' && (
            <div className="flex h-[52px] items-center justify-between px-3 text-body font-medium">
              <span>Day</span>
              <DatePill
                size="md"
                label="Move to another day"
                value={day}
                onChange={(d) => {
                  if (!d || d === day) return
                  reschedule.mutate({ id: w.id, date: d })
                  toast(`Moved to ${lowerRelative(formatScheduled(d))}`)
                }}
              />
            </div>
          )}
          <SheetAction
            icon={<ExternalLink />}
            onClick={() => {
              change(false)
              navigate(`/w/${w.id}`, { viewTransition: true })
            }}
          >
            Open workout
          </SheetAction>
          <SheetAction danger icon={<Trash2 />} onClick={() => setConfirming(true)}>
            {removal.label}
          </SheetAction>
        </div>
      )}
    </Sheet>
  )
}
