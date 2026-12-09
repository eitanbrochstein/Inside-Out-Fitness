// Every edit to a workout: how it's written to the server, and how it shows on the page before that.
// Edits wait on the device until they're saved (src/data/workoutQueue.ts), so both halves must be safe to
// repeat: an edit is sent again when the answer got lost, and laid over each copy of the workout that
// arrives in the meantime. Their variables are stored as JSON.
import type { Database } from '@/lib/database.types'
import { exerciseNamed } from '@/lib/exercises'
import type { Freeze } from '@/lib/load'
import { must, mustWrite, supabase } from '@/lib/supabase'
import type { BlockWithSets, Exercise, WorkoutBlock, WorkoutDoc, WorkoutSet } from './types'

type Tables = Database['public']['Tables']
export type WorkoutPatch = Tables['workouts']['Update']
export type BlockPatch = Omit<Tables['workout_blocks']['Update'], 'id' | 'workout_id' | 'owner_id'>
export type SetPatch = Omit<Tables['workout_sets']['Update'], 'id' | 'block_id' | 'owner_id'>

type Doc = WorkoutDoc

export interface OpContext {
  /** Empty for an edit that belongs to no workout. */
  workoutId: string
  uid: string
  guarded: boolean
  at: string
  /** The exercise was already there under another id: use that one from here on. */
  swapExercise: (madeUp: string, existing: Exercise) => void
}

interface Op<V> {
  send: (vars: V, ctx: OpContext) => Promise<unknown>
  apply?: (doc: Doc, vars: V, at: string) => Doc
  /** The rows it changes. A later edit to the same rows waits for this one. */
  rows: (vars: V, workoutId: string) => string[]
  /** Rows it only relies on. */
  needs?: (vars: V) => string[]
  /** The server works out more than the page shows, so fetch the workout again afterwards. */
  refetch?: boolean
  /** Lists show something it changes. */
  lists?: boolean
  /** So do records and totals. */
  stats?: boolean
}

const op = <V>(o: Op<V>) => o

// ---------- the document ----------

export const byPosition = <T extends { position: number; created_at: string }>(a: T, b: T) =>
  a.position - b.position || a.created_at.localeCompare(b.created_at)

export function normalize(doc: WorkoutDoc): WorkoutDoc {
  return {
    ...doc,
    workout_blocks: [...doc.workout_blocks]
      .sort(byPosition)
      .map((b) => ({ ...b, workout_sets: [...b.workout_sets].sort(byPosition) })),
  }
}

const withBlocks = (doc: Doc, f: (blocks: BlockWithSets[]) => BlockWithSets[]): Doc => ({ ...doc, workout_blocks: f(doc.workout_blocks) })
const withBlock = (doc: Doc, blockId: string, f: (b: BlockWithSets) => BlockWithSets) =>
  withBlocks(doc, (bs) => bs.map((b) => (b.id === blockId ? f(b) : b)))
const withSet = (doc: Doc, setId: string, f: (s: WorkoutSet) => WorkoutSet) =>
  withBlocks(doc, (bs) =>
    bs.map((b) => (b.workout_sets.some((s) => s.id === setId) ? { ...b, workout_sets: b.workout_sets.map((s) => (s.id === setId ? f(s) : s)) } : b)),
  )

/** `row` added to `rows`, or put in place of itself. */
const put = <T extends { id: string }>(rows: T[], row: T) => [...rows.filter((r) => r.id !== row.id), row]

/** Blocks in the order of `ids`. Any it misses keep their place at the end. */
function inOrder(blocks: BlockWithSets[], ids: string[]): BlockWithSets[] {
  const placed = ids.flatMap((id) => blocks.find((b) => b.id === id) ?? [])
  return [...placed, ...blocks.filter((b) => !ids.includes(b.id))].map((b, position) => ({ ...b, position }))
}

// ---------- writing ----------

type Reply<T> = { data: T; error: { code?: string; message: string } | null }

/** An insert sent twice (the first answer never arrived) finds its own row there: that's a save. */
const once = <T>(reply: Reply<T>): Reply<T> =>
  reply.error?.code === '23505' && /_pkey"/.test(reply.error.message) ? { ...reply, error: null } : reply

// owner_id is sent but the database always re-derives it from the parent row.
const blockInsert = ({ exercise: _e, workout_sets: _s, ...row }: BlockWithSets) => row
// Only what's filled in: a set then still saves to a database that hasn't got the newest columns yet.
const setInsert = (row: WorkoutSet) => Object.fromEntries(Object.entries(row).filter(([, value]) => value !== null)) as WorkoutSet

async function insertBlock(block: BlockWithSets, guarded: boolean) {
  mustWrite(once(await supabase.from('workout_blocks').insert(blockInsert(block))), guarded)
  if (block.workout_sets.length) mustWrite(once(await supabase.from('workout_sets').insert(block.workout_sets.map(setInsert))), guarded)
}

/**
 * Inserts a custom exercise. You can only have one by each name, so when yours is already there (made on
 * another device, or before the list had loaded) that one is used: blocks pointing at a new exercise the
 * database never accepted could never be saved.
 */
async function insertExercise(exercise: Exercise, { uid, swapExercise }: OpContext) {
  const { id, name, category, equipment, load_basis, one_off } = exercise
  const reply = once(await supabase.from('exercises').insert({ id, name, category, equipment, load_basis, ...(one_off && { one_off }) }))
  if (reply.error?.code !== '23505') return must(reply)
  const existing = exerciseNamed((must(await supabase.from('exercises').select('*').eq('owner_id', uid)) ?? []) as Exercise[], uid, name)
  if (!existing) return must(reply)
  // Made for the lists, so one kept out of them comes back, as it does when the list is at hand.
  if (!one_off && (existing.one_off || existing.archived_at)) {
    must(await supabase.from('exercises').update({ one_off: false, archived_at: null }).eq('id', existing.id))
  }
  swapExercise(id, existing)
}

export interface TextToExercise {
  block: BlockWithSets
  exercise: Exercise
  settings: WorkoutBlock['settings']
  set: WorkoutSet
}

/** A text block made an exercise: its title named the exercise, and its text becomes the note. */
const textToExercisePatch = ({ block, exercise, settings }: TextToExercise) =>
  ({
    type: 'exercise',
    exercise_id: exercise.id,
    title: '',
    body: '',
    notes: block.body.trim() || block.notes,
    settings,
  }) satisfies BlockPatch

const blockRows = (b: BlockWithSets) => [b.id, ...b.workout_sets.map((s) => s.id)]
const exerciseOf = (b: BlockWithSets) => (b.exercise_id ? [b.exercise_id] : [])
const details = (workoutId: string) => `${workoutId}:details`
const order = (workoutId: string) => `${workoutId}:order`

/** Delayed past this, an edit's own time is kept rather than the time it reached the server. */
const LATE_MS = 60_000

const addBlock = op<BlockWithSets>({
  send: (block, { guarded }) => insertBlock(block, guarded),
  apply: (doc, block) => withBlocks(doc, (bs) => put(bs, block).sort(byPosition)),
  rows: blockRows,
  needs: exerciseOf,
  refetch: true,
  lists: true,
})

const addSet = op<WorkoutSet>({
  send: async (set, { guarded }) => mustWrite(once(await supabase.from('workout_sets').insert(setInsert(set))), guarded),
  apply: (doc, set) => withBlock(doc, set.block_id, (b) => ({ ...b, workout_sets: put(b.workout_sets, set).sort(byPosition) })),
  rows: (set) => [set.id],
  needs: (set) => [set.block_id],
})

export const OPS = {
  /** A new, empty workout. Its variables are the page it opens as; a coach's, on a client's calendar, is assigned. */
  createWorkout: op<WorkoutDoc>({
    send: async ({ id, kind, owner_id, assigned_by, scheduled_for, program_id, program_day }) =>
      assigned_by
        ? must(once(await supabase.rpc('assign_blank_workout', { p_client: owner_id, p_scheduled_for: scheduled_for ?? undefined, p_new_id: id })))
        : must(once(await supabase.from('workouts').insert({ id, kind, scheduled_for, program_id, program_day }))),
    rows: (doc) => [doc.id],
    lists: true,
  }),

  updateWorkout: op<WorkoutPatch>({
    send: async (patch, { workoutId, guarded }) =>
      mustWrite(await supabase.from('workouts').update(patch).eq('id', workoutId).select('id'), guarded),
    apply: (doc, patch) => ({ ...doc, ...patch }),
    rows: (_patch, workoutId) => [details(workoutId)],
    lists: true,
  }),

  addBlock,
  /** Re-inserts a deleted block with its original ids, position and sets. */
  restoreBlock: addBlock,

  updateBlock: op<{ id: string; patch: BlockPatch }>({
    send: async ({ id, patch }, { guarded }) =>
      mustWrite(await supabase.from('workout_blocks').update(patch).eq('id', id).select('id'), guarded),
    apply: (doc, { id, patch }) => withBlock(doc, id, (b) => ({ ...b, ...patch })),
    rows: ({ id }) => [id],
  }),

  /** A new custom exercise. It goes in line with the rest, so a block that uses it can't be sent first. */
  createExercise: op<Exercise>({
    send: insertExercise,
    rows: (exercise) => [exercise.id],
  }),

  /** Turns a text block into an exercise block with one set: its title named the exercise, its text becomes the note. */
  textToExercise: op<TextToExercise>({
    send: async (vars, { guarded }) => {
      mustWrite(await supabase.from('workout_blocks').update(textToExercisePatch(vars)).eq('id', vars.block.id).select('id'), guarded)
      mustWrite(once(await supabase.from('workout_sets').insert(setInsert(vars.set))), guarded)
    },
    apply: (doc, vars) =>
      withBlock(doc, vars.block.id, (b) => ({ ...b, ...textToExercisePatch(vars), exercise: vars.exercise, workout_sets: [vars.set] })),
    rows: ({ block, set }) => [...blockRows(block), set.id],
    needs: ({ exercise }) => [exercise.id],
    refetch: true,
  }),

  changeExercise: op<{ id: string; exercise: Exercise }>({
    send: async ({ id, exercise }, { guarded }) =>
      mustWrite(await supabase.from('workout_blocks').update({ exercise_id: exercise.id }).eq('id', id).select('id'), guarded),
    apply: (doc, { id, exercise }) => withBlock(doc, id, (b) => ({ ...b, exercise_id: exercise.id, exercise })),
    rows: ({ id }) => [id],
    needs: ({ exercise }) => [exercise.id],
  }),

  /**
   * Adds a block directly below another (a superset's next exercise): inserted, then put in place.
   * `order` is every block id in the new order, the new one included.
   */
  insertBlockAfter: op<{ block: BlockWithSets; order: string[] }>({
    send: async ({ block, order }, { workoutId, guarded }) => {
      await insertBlock(block, guarded)
      must(await supabase.rpc('reorder_blocks', { p_workout: workoutId, p_ids: order }))
    },
    apply: (doc, { block, order }) => withBlocks(doc, (bs) => inOrder(put(bs, block), order)),
    rows: ({ block }, workoutId) => [...blockRows(block), order(workoutId)],
    needs: ({ block, order }) => [...exerciseOf(block), ...order],
    refetch: true,
    lists: true,
  }),

  deleteBlock: op<BlockWithSets>({
    send: async (block, { guarded }) => mustWrite(await supabase.from('workout_blocks').delete().eq('id', block.id).select('id'), guarded),
    apply: (doc, block) => withBlocks(doc, (bs) => bs.filter((b) => b.id !== block.id)),
    rows: blockRows,
    lists: true,
  }),

  duplicateBlock: op<{ source: BlockWithSets; copy: BlockWithSets }>({
    send: async ({ source, copy }, { guarded }) =>
      mustWrite(
        once(
          await supabase.rpc('duplicate_block', {
            p_block: source.id,
            p_new_id: copy.id,
            p_set_ids: copy.workout_sets.map((s) => s.id),
          }),
        ),
        guarded,
      ),
    apply: (doc, { source, copy }) =>
      withBlocks(doc, (bs) =>
        bs.some((b) => b.id === copy.id)
          ? bs
          : [...bs.map((b) => (b.position > source.position ? { ...b, position: b.position + 1 } : b)), copy].sort(byPosition),
      ),
    rows: ({ copy }, workoutId) => [...blockRows(copy), order(workoutId)],
    needs: ({ source }) => blockRows(source),
    refetch: true,
    lists: true,
  }),

  reorderBlocks: op<string[]>({
    send: async (ids, { workoutId }) => must(await supabase.rpc('reorder_blocks', { p_workout: workoutId, p_ids: ids })),
    apply: (doc, ids) => withBlocks(doc, (bs) => inOrder(bs, ids)),
    rows: (_ids, workoutId) => [order(workoutId)],
    needs: (ids) => ids,
  }),

  addSet,
  restoreSet: addSet,

  updateSet: op<{ id: string; patch: SetPatch }>({
    send: async ({ id, patch }, { guarded }) =>
      mustWrite(await supabase.from('workout_sets').update(patch).eq('id', id).select('id'), guarded),
    apply: (doc, { id, patch }) => withSet(doc, id, (s) => ({ ...s, ...patch })),
    rows: ({ id }) => [id],
  }),

  deleteSet: op<WorkoutSet>({
    send: async (set, { guarded }) => mustWrite(await supabase.from('workout_sets').delete().eq('id', set.id).select('id'), guarded),
    apply: (doc, set) => withBlock(doc, set.block_id, (b) => ({ ...b, workout_sets: b.workout_sets.filter((s) => s.id !== set.id) })),
    rows: (set) => [set.id],
  }),

  finishWorkout: op<Freeze[]>({
    send: async (freezes, { workoutId, at }) => {
      // Finished offline a while ago: it ended then, not when the connection came back. finish_workout
      // keeps a time that's already there.
      if (Date.now() - Date.parse(at) > LATE_MS) {
        must(await supabase.from('workouts').update({ completed_at: at }).eq('id', workoutId).is('completed_at', null))
      }
      must(await supabase.rpc('finish_workout', { p_workout: workoutId, p_freezes: freezes as never }))
    },
    apply: (doc, freezes, at) => {
      const frozen = new Map(freezes.map((f) => [f.id, f]))
      const patched = withBlocks(doc, (bs) =>
        bs.map((b) => ({ ...b, workout_sets: b.workout_sets.map((s) => ({ ...s, ...frozen.get(s.id) })) })),
      )
      return { ...patched, status: 'completed', completed_at: doc.completed_at ?? at, started_at: doc.started_at ?? at }
    },
    rows: (_freezes, workoutId) => [details(workoutId)],
    refetch: true,
    lists: true,
    stats: true,
  }),
}

export type OpKind = keyof typeof OPS
export type VarsOf<K extends OpKind> = (typeof OPS)[K] extends Op<infer V> ? V : never

/** An op by name, its variables unchecked: they come from the device. Undefined for one this version doesn't know. */
export const opOf = (kind: string) => (OPS as Record<string, Op<never>>)[kind] as Op<unknown> | undefined

/** What an edit changes and relies on, for the line it waits in. */
export function linksOf({ kind, vars, workoutId }: { kind: string; vars: unknown; workoutId: string | null }) {
  const o = opOf(kind)
  if (!o) return { touches: [], needs: [] }
  const w = workoutId ?? ''
  const rows = o.rows(vars, w)
  const anything = `${w}:anything`
  return {
    touches: w ? [...rows, anything] : rows,
    needs: [
      ...rows,
      ...(o.needs?.(vars) ?? []),
      // Nothing can be saved to a workout that isn't there yet, and one is finished last.
      ...(w && kind !== 'createWorkout' ? [w] : []),
      ...(kind === 'finishWorkout' ? [anything] : []),
    ],
  }
}

/** A workout with an unsaved edit laid over it. `doc` is null when the server doesn't have the workout (yet). */
export function applyEdit(doc: WorkoutDoc | null, { kind, vars, at }: { kind: string; vars: unknown; at: string }): WorkoutDoc | null {
  if (kind === 'createWorkout') return doc ?? (vars as WorkoutDoc)
  return doc && (opOf(kind)?.apply?.(doc, vars, at) ?? doc)
}
