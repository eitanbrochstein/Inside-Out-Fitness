import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ChevronRight, CloudOff } from 'lucide-react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { keys } from '@/data/keys'
import type { WorkoutDoc } from '@/data/types'
import { useUnsaved } from '@/data/useUnsaved'
import { outbox } from '@/data/workoutQueue'
import { plural } from '@/lib/format'
import { Button } from '@/ui/Button'
import { cn } from '@/ui/cn'

/** Says that edits are safe on this device but not uploaded yet: one workout's, or (on Home) everyone's, with links. */
export function UnsavedNotice({ workoutId, className }: { workoutId?: string; className?: string }) {
  const qc = useQueryClient()
  const { edits, problem } = useUnsaved(workoutId)
  if (!problem) return null
  const workouts = workoutId ? [] : [...new Set(edits.flatMap((e) => e.workoutId ?? []))]

  return (
    <section role="status" className={cn('glass-card rounded-card p-4', className)}>
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-tile bg-warn-soft text-warn">
          <CloudOff className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-callout font-semibold">Saved on this device</p>
          <p className="mt-0.5 text-footnote text-muted">
            {problem === 'offline'
              ? `${plural(edits.length, 'change')} will upload when you're back online.`
              : `The server hasn't accepted ${plural(edits.length, 'change')} yet. The app keeps trying.`}
          </p>
        </div>
        <Button size="sm" variant="secondary" onClick={() => outbox.retry()}>
          Retry
        </Button>
      </div>
      {workouts.length > 0 && (
        <ul className="mt-2 divide-y divide-border">
          {workouts.map((id) => (
            <li key={id}>
              <Link to={`/w/${id}`} viewTransition className="flex min-h-11 items-center gap-2 text-callout active:opacity-60">
                <span className="min-w-0 flex-1 truncate">{qc.getQueryData<WorkoutDoc | null>(keys.workout(id))?.title || 'Untitled workout'}</span>
                <ChevronRight className="size-4 shrink-0 text-faint" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** A word when saving starts to wait, wherever you are on the page, and when it has caught up. */
export function UnsavedToasts() {
  const { problem } = useUnsaved()
  const told = useRef(false)
  useEffect(() => {
    if (problem && !told.current) {
      told.current = true
      toast('Saved on this device', {
        id: 'unsaved',
        description: problem === 'offline' ? "No connection. It'll upload when you're back online." : "The server hasn't accepted it yet. The app keeps trying.",
      })
    } else if (!problem && told.current) {
      told.current = false
      if (!outbox.getState().edits.length) toast.success('Everything is uploaded', { id: 'unsaved', description: undefined })
    }
  }, [problem])
  return null
}
