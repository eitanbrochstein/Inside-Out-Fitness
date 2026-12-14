import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { useUserId } from '@/features/auth/AuthProvider'
import { useAssignTemplate } from '@/data/useCoaching'
import { useTemplates } from '@/data/useWorkouts'
import { useOpenBlank } from '@/features/workouts/useNewWorkout'
import { formatScheduled, lowerRelative } from '@/lib/dates'
import type { AddWorkoutSheetProps } from './AddWorkoutSheet'

/**
 * Adding a workout: a choice of saved workouts or a blank page. With nothing saved yet there's nothing
 * to choose, so a blank page opens straight away. `add` makes one with no date (it waits under
 * Unscheduled until one is picked); a day's + dates it. With a client's `ownerId` it goes on their
 * calendar, assigned. Render `<AddWorkoutSheet {...sheet} />`.
 */
export function useAddWorkout(ownerId?: string) {
  const uid = useUserId()
  const navigate = useNavigate()
  const saved = useTemplates()
  const openBlank = useOpenBlank()
  const assign = useAssignTemplate()
  const [open, setOpen] = useState(false)
  const [target, setTarget] = useState<{ date: string | null; openAfter: boolean }>({ date: null, openAfter: true })
  const client = ownerId && ownerId !== uid ? ownerId : null

  /** A day of the plan (or none): a saved workout lands there with a toast, `openAfter` opens it instead. */
  const addOn = (date: string | null, openAfter = false) => {
    if (!saved.data?.length) return openBlank({ scheduledFor: date ?? undefined, ownerId })
    setTarget({ date, openAfter })
    setOpen(true)
  }

  const day = target.date ? lowerRelative(formatScheduled(target.date)) : 'their workouts'
  const sheet: AddWorkoutSheetProps = {
    open,
    onOpenChange: setOpen,
    ...target,
    target: client
      ? {
          title: `Add to ${day}`,
          onBlank: () => openBlank({ scheduledFor: target.date ?? undefined, ownerId: client }),
          onSaved: (w) =>
            assign.mutate(
              { templateId: w.id, clientIds: [client], scheduledFor: target.date },
              {
                onSuccess: (ids) =>
                  toast(`Added ${w.title || 'workout'} to ${day}`, {
                    action: ids?.[0] ? { label: 'Open', onClick: () => navigate(`/w/${ids[0]}`, { viewTransition: true }) } : undefined,
                  }),
              },
            ),
        }
      : undefined,
  }
  return { add: () => addOn(null, true), addOn, sheet }
}
