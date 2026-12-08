import { useMemo, useState } from 'react'
import { PencilLine, Plus } from 'lucide-react'
import { useUserId } from '@/features/auth/AuthProvider'
import type { Exercise } from '@/data/types'
import { CATEGORIES, exerciseNamed, isListed, newExercise, useCreateExercise, useExercises, useUpdateExercise } from '@/data/useExercises'
import { cleanExerciseName } from '@/lib/exercises'
import { SearchField } from '@/ui/SearchField'
import { SectionLabel } from '@/ui/SectionLabel'
import { Sheet } from '@/ui/Sheet'
import { ExerciseRow } from './ExerciseRow'

export function ExercisePickerSheet({
  open,
  onOpenChange,
  onPick,
  onPickOneOff,
  onCreateExercise,
  title = 'Add exercise',
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onPick: (exercise: Exercise) => void
  /** Offers 'Add "…" as a one-off' for a name that isn't there: an exercise kept out of the lists. */
  onPickOneOff?: (name: string) => void
  /** Saves a new exercise from Create "…" (a workout queues it ahead of the block that uses it). */
  onCreateExercise?: (exercise: Exercise) => void
  title?: string
}) {
  const uid = useUserId()
  const { data } = useExercises()
  const create = useCreateExercise()
  const update = useUpdateExercise()
  const [q, setQ] = useState('')
  const query = q.trim().toLowerCase()
  const name = cleanExerciseName(q)

  const active = useMemo(() => (data ?? []).filter((e) => isListed(e, uid)), [data, uid])
  const matches = query ? active.filter((e) => e.name.toLowerCase().includes(query)) : active
  const exact = active.some((e) => e.name.toLowerCase() === query)

  const pick = (e: Exercise) => {
    onPick(e)
    onOpenChange(false)
    setQ('')
  }

  const createNew = () => {
    // You can only have one exercise by each name: one you made a one-off or archived comes back instead.
    const existing = exerciseNamed(data ?? [], uid, name)
    if (existing?.owner_id === uid && (existing.one_off || existing.archived_at)) {
      update.mutate({ id: existing.id, one_off: false, archived_at: null })
      pick({ ...existing, one_off: false, archived_at: null })
      return
    }
    if (existing) return pick(existing)
    const e = newExercise(uid, { name, category: 'Other', equipment: 'other', load_basis: 'total' })
    if (onCreateExercise) onCreateExercise(e)
    else create.mutate(e)
    pick(e)
  }

  const addOneOff = () => {
    onPickOneOff?.(name)
    onOpenChange(false)
    setQ('')
  }

  const groups = query
    ? [{ label: null, items: matches }]
    : [
        { label: 'Your exercises', items: active.filter((e) => e.owner_id) },
        ...CATEGORIES.map((c) => ({ label: c, items: active.filter((e) => !e.owner_id && e.category === c) })),
      ].filter((g) => g.items.length)

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={title} tall>
      <div className="sticky top-0 z-10 -mx-5 bg-(--glass-panel) px-5 pb-2">
        <SearchField value={q} onChange={setQ} placeholder="Search exercises" />
      </div>
      {query && !exact && (
        <button
          type="button"
          onClick={createNew}
          className="mt-1 flex min-h-14 w-full items-center gap-3 rounded-tile px-2 text-left font-semibold text-accent-text transition-colors active:bg-(--glass-press)"
        >
          <Plus className="size-5" strokeWidth={2.4} />
          Create “{name}”
        </button>
      )}
      {query && !exact && onPickOneOff && (
        <button
          type="button"
          onClick={addOneOff}
          className="flex min-h-14 w-full items-center gap-3 rounded-tile px-2 py-2 text-left transition-colors active:bg-(--glass-press)"
        >
          <PencilLine className="size-5 shrink-0 text-accent-text" strokeWidth={2.2} />
          <span className="min-w-0">
            <span className="block font-semibold text-accent-text">Add “{name}” as a one-off</span>
            <span className="block text-footnote text-muted">Not added to your exercises · its history is still kept</span>
          </span>
        </button>
      )}
      {groups.map((g) => (
        <section key={g.label ?? 'results'} className="mt-2">
          {g.label && <SectionLabel className="px-2 pt-3 pb-1">{g.label}</SectionLabel>}
          {g.items.map((e) => (
            <ExerciseRow key={e.id} exercise={e} onClick={() => pick(e)} className="rounded-tile px-2" />
          ))}
        </section>
      ))}
      {query && matches.length === 0 && <p className="px-2 py-6 text-center text-subhead text-muted">No matches.</p>}
      <div className="h-6 shrink-0" />
    </Sheet>
  )
}
