// The workout page: one nested query plus every block/set edit. An edit shows on the cached document at
// once and goes into the line that saves it (workoutQueue.ts), where it's safe until the server has it.
import { useEffect, useId, useRef, useState } from 'react'
import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query'
import { useUserId } from '@/features/auth/AuthProvider'
import { groupOf, withSettings } from '@/lib/blocks'
import { must, supabase } from '@/lib/supabase'
import { keys } from './keys'
import { joinWorkout, withRemote, type RemoteEdit } from './liveBus'
import type { BlockWithSets, WorkoutBlock, WorkoutDoc, WorkoutSet } from './types'
import { normalize, type OpKind, type VarsOf } from './workoutOps'
import { onLocked, outbox, saveEdit, withUnsaved } from './workoutQueue'

export const DOC_SELECT =
  '*, coach:profiles!workouts_assigned_by_fkey(display_name), workout_blocks(*, exercise:exercises(*), workout_sets(*))'

export const workoutQuery = (id: string) =>
  queryOptions({
    queryKey: keys.workout(id),
    queryFn: async () => {
      const doc = must(await supabase.from('workouts').select(DOC_SELECT).eq('id', id).maybeSingle())
      await outbox.ready
      return withUnsaved(withRemote(doc ? normalize(doc as WorkoutDoc) : null, id), id)
    },
  })

export const useWorkout = (id: string) => useQuery(workoutQuery(id))

/**
 * Keeps a workout two people share live on screen: a coach and the client training it, or a live
 * session's host and a participant. Each edit made on the other phone arrives over the workout's
 * channel and shows at once (liveBus.ts). The database stays the record: Realtime reports that the
 * workout row changed (anything beneath it touches its updated_at), and the page refetches once its own
 * edits have gone out, and again when edits it heard about are saved. Without a connection it polls.
 */
export function useLiveWorkout(workoutId: string, enabled: boolean, onRemoteEdit?: (edit: RemoteEdit) => void) {
  const qc = useQueryClient()
  const instance = useId()
  const [connected, setConnected] = useState(false)
  const remote = useRef(onRemoteEdit)
  useEffect(() => {
    remote.current = onRemoteEdit
  })

  useEffect(() => {
    if (!enabled) return
    let timer: number | undefined
    const refresh = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        if (outbox.sending(workoutId)) refresh()
        else void qc.invalidateQueries({ queryKey: keys.workout(workoutId) })
      }, 300)
    }
    const leave = joinWorkout(workoutId, { onEdit: (edit) => remote.current?.(edit), onSettled: refresh })
    // A topic of its own: "workout:<id>" is the private channel above, and the client library hands back
    // the channel already open for a topic.
    const channel = supabase
      .channel(`workout-db:${workoutId}:${instance}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'workouts', filter: `id=eq.${workoutId}` }, refresh)
      .subscribe((status) => {
        setConnected(status === 'SUBSCRIBED')
        // Catch up on anything missed while the connection was down.
        if (status === 'SUBSCRIBED') refresh()
      })
    return () => {
      window.clearTimeout(timer)
      setConnected(false)
      leave()
      void supabase.removeChannel(channel)
    }
  }, [qc, workoutId, enabled, instance])

  useEffect(() => {
    if (!enabled || connected) return
    const poll = window.setInterval(() => {
      if (!outbox.sending(workoutId)) void qc.invalidateQueries({ queryKey: keys.workout(workoutId) })
    }, 10_000)
    return () => window.clearInterval(poll)
  }, [qc, workoutId, enabled, connected])

  return { connected }
}

// ---------- optimistic row builders ----------

const now = () => new Date().toISOString()

export function newBlockRow(fields: Pick<WorkoutBlock, 'workout_id' | 'owner_id' | 'position' | 'type'> & Partial<WorkoutBlock>): WorkoutBlock {
  return {
    id: crypto.randomUUID(),
    title: '',
    body: '',
    exercise_id: null,
    max_kind: 'one_rm',
    notes: '',
    settings: {},
    created_at: now(),
    updated_at: now(),
    ...fields,
  }
}

export function newSetRow(fields: Pick<WorkoutSet, 'block_id' | 'owner_id' | 'position'> & Partial<WorkoutSet>): WorkoutSet {
  return {
    id: crypto.randomUUID(),
    target_reps: null,
    target_seconds: null,
    target_percent: null,
    target_weight_kg: null,
    target_tempo: null,
    target_distance_m: null,
    target_rpe: null,
    basis_max_kg: null,
    prescribed_load_kg: null,
    actual_reps: null,
    actual_seconds: null,
    actual_distance_m: null,
    actual_weight_kg: null,
    actual_rpe: null,
    completed_at: null,
    created_at: now(),
    updated_at: now(),
    ...fields,
  }
}

/** A copy of a set's plan, for "+ Add Set". */
export const copyPlan = (s: WorkoutSet) => ({
  target_reps: s.target_reps,
  target_seconds: s.target_seconds,
  target_percent: s.target_percent,
  target_weight_kg: s.target_weight_kg,
  target_tempo: s.target_tempo,
  target_distance_m: s.target_distance_m,
  target_rpe: s.target_rpe,
})

export const allSets = (doc: WorkoutDoc) => doc.workout_blocks.flatMap((b) => b.workout_sets)

// ---------- edits ----------

/**
 * Every edit to one workout (workoutOps.ts has what each does). `ownerId` is whose lists refresh after a
 * change. `guarded` is for writes the database may refuse: a coach editing a client's workout (once it's
 * started only unlogged sets change), or a client on their coach's plan. `onLocked` hears it.
 */
export function useWorkoutActions(workoutId: string, opts: { ownerId?: string; guarded?: boolean; onLocked?: () => void } = {}) {
  const uid = useUserId()
  const to = { workoutId, ownerId: opts.ownerId ?? uid, guarded: !!opts.guarded }

  const locked = useRef(opts.onLocked)
  useEffect(() => {
    locked.current = opts.onLocked
  })
  useEffect(() => onLocked(workoutId, () => locked.current?.()), [workoutId])

  const edit = <K extends OpKind>(kind: K) => ({ mutate: (vars: VarsOf<K>) => saveEdit(kind, vars, to) })

  return {
    updateWorkout: edit('updateWorkout'),
    addBlock: edit('addBlock'),
    insertBlockAfter: edit('insertBlockAfter'),
    updateBlock: edit('updateBlock'),
    changeExercise: edit('changeExercise'),
    textToExercise: edit('textToExercise'),
    deleteBlock: edit('deleteBlock'),
    restoreBlock: edit('restoreBlock'),
    duplicateBlock: edit('duplicateBlock'),
    reorderBlocks: edit('reorderBlocks'),
    addSet: edit('addSet'),
    updateSet: edit('updateSet'),
    deleteSet: edit('deleteSet'),
    restoreSet: edit('restoreSet'),
    finishWorkout: edit('finishWorkout'),
    uid,
  }
}

export type WorkoutActions = ReturnType<typeof useWorkoutActions>

/**
 * A copy of a block with fresh ids, placed directly below it. Inside a superset the copy joins it; a
 * group id no other block shares is left behind (duplicate_block does the same).
 */
export function duplicateOf(block: BlockWithSets, blocks: BlockWithSets[]): BlockWithSets {
  const id = crypto.randomUUID()
  const group = groupOf(block)
  const leftover = group != null && !blocks.some((b) => b.id !== block.id && groupOf(b) === group)
  return {
    ...newBlockRow({ ...block, id, position: block.position + 1, settings: leftover ? withSettings(block, { group: null }) : block.settings }),
    exercise: block.exercise,
    workout_sets: block.workout_sets.map((s) =>
      newSetRow({ block_id: id, owner_id: s.owner_id, position: s.position, ...copyPlan(s) }),
    ),
  }
}
