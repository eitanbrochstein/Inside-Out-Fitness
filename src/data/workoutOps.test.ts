import { describe, expect, it, vi } from 'vitest'
import type { BlockWithSets, Exercise, WorkoutDoc, WorkoutSet } from './types'

vi.mock('@/lib/supabase', () => ({ supabase: {}, must: vi.fn(), mustWrite: vi.fn() }))
const { applyEdit, linksOf } = await import('./workoutOps')

const at = '2026-12-09T18:00:00.000Z'
const exercise = (id: string) => ({ id, name: id }) as Exercise
const set = (id: string, block_id: string, position = 0) => ({ id, block_id, position, created_at: at, completed_at: null }) as WorkoutSet
const block = (id: string, position: number, sets = [set(`${id}-s1`, id)]) =>
  ({ id, workout_id: 'w', position, type: 'exercise', exercise_id: `ex-${id}`, created_at: at, settings: {}, workout_sets: sets }) as unknown as BlockWithSets
const doc = (...blocks: BlockWithSets[]) => ({ id: 'w', title: '', status: 'planned', started_at: null, completed_at: null, workout_blocks: blocks }) as unknown as WorkoutDoc

const ids = (d: WorkoutDoc | null) => d?.workout_blocks.map((b) => b.id)

describe('applyEdit', () => {
  // Laid over a copy that may already have it, each edit must come out the same as applying it once.
  const edits: [string, unknown][] = [
    ['updateWorkout', { title: 'Legs' }],
    ['addBlock', block('c', 2)],
    ['updateBlock', { id: 'a', patch: { notes: 'Slow' } }],
    ['changeExercise', { id: 'a', exercise: exercise('new') }],
    ['textToExercise', { block: { ...block('a', 0), body: 'cue' }, exercise: exercise('new'), settings: {}, set: set('n1', 'a') }],
    ['insertBlockAfter', { block: block('c', 1), order: ['a', 'c', 'b'] }],
    ['deleteBlock', block('a', 0)],
    ['duplicateBlock', { source: block('a', 0), copy: block('c', 1) }],
    ['reorderBlocks', ['b', 'a']],
    ['addSet', set('a-s2', 'a', 1)],
    ['updateSet', { id: 'a-s1', patch: { target_reps: 8 } }],
    ['deleteSet', set('a-s1', 'a')],
    ['finishWorkout', [{ id: 'a-s1', basis_max_kg: 100, prescribed_load_kg: 70 }]],
  ]
  it.each(edits)('%s changes the page, and the same way twice over', (kind, vars) => {
    const start = doc(block('a', 0), block('b', 1))
    const once = applyEdit(start, { kind, vars, at })
    expect(once).not.toEqual(start)
    expect(applyEdit(once, { kind, vars, at })).toEqual(once)
  })

  it('puts a paired block in place, and keeps one added elsewhere meanwhile', () => {
    const d = doc(block('a', 0), block('b', 1), block('elsewhere', 2))
    expect(ids(applyEdit(d, { kind: 'insertBlockAfter', vars: { block: block('c', 1), order: ['a', 'c', 'b'] }, at }))).toEqual(['a', 'c', 'b', 'elsewhere'])
    expect(ids(applyEdit(d, { kind: 'reorderBlocks', vars: ['b', 'a'], at }))).toEqual(['b', 'a', 'elsewhere'])
  })

  it('finishes at the time it was pressed', () => {
    expect(applyEdit(doc(), { kind: 'finishWorkout', vars: [], at })).toMatchObject({ status: 'completed', completed_at: at, started_at: at })
  })

  it('opens a workout the server has yet to hear of, and leaves a deleted one alone', () => {
    const made = doc()
    expect(applyEdit(null, { kind: 'createWorkout', vars: made, at })).toBe(made)
    expect(applyEdit(null, { kind: 'updateWorkout', vars: { title: 'x' }, at })).toBeNull()
  })

  it('ignores an edit this version does not know', () => {
    const d = doc(block('a', 0))
    expect(applyEdit(d, { kind: 'fromTheFuture', vars: {}, at })).toBe(d)
    expect(linksOf({ kind: 'fromTheFuture', vars: {}, workoutId: 'w' })).toEqual({ touches: [], needs: [] })
  })
})

describe('linksOf', () => {
  const waitsFor = (later: [string, unknown], earlier: [string, unknown]) => {
    const held = new Set(linksOf({ kind: earlier[0], vars: earlier[1], workoutId: 'w' }).touches)
    return linksOf({ kind: later[0], vars: later[1], workoutId: 'w' }).needs.some((n) => held.has(n))
  }
  const added: [string, unknown] = ['addBlock', block('a', 0)]

  it('makes a block wait for its exercise, and its sets for the block', () => {
    expect(waitsFor(added, ['createExercise', exercise('ex-a')])).toBe(true)
    expect(waitsFor(['addSet', set('x', 'a')], added)).toBe(true)
    expect(waitsFor(['updateSet', { id: 'a-s1', patch: {} }], added)).toBe(true)
  })

  it('keeps edits to the same thing in order', () => {
    expect(waitsFor(['updateSet', { id: 's', patch: {} }], ['updateSet', { id: 's', patch: {} }])).toBe(true)
    expect(waitsFor(['updateWorkout', { title: 'b' }], ['updateWorkout', { title: 'a' }])).toBe(true)
  })

  it("doesn't hold up another block", () => {
    expect(waitsFor(['addBlock', block('b', 1)], added)).toBe(false)
    expect(waitsFor(['updateSet', { id: 'b-s1', patch: {} }], added)).toBe(false)
  })

  it('saves nothing to a workout before the workout, and finishes it last', () => {
    expect(waitsFor(['updateSet', { id: 'z', patch: {} }], ['createWorkout', doc()])).toBe(true)
    expect(waitsFor(['finishWorkout', []], added)).toBe(true)
  })
})
