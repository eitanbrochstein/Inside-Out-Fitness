import { describe, expect, it } from 'vitest'
import { fromDisplay, type LoadContext } from './load'
import { exerciseSummary, type SummarySet } from './summary'

const lb = (x: number) => fromDisplay(x, 'lb')
const ctx: LoadContext = { currentMaxKg: lb(225), unit: 'lb', rounding: { increment: 5, mode: 'nearest' } }

const set = (p: Partial<SummarySet>): SummarySet => ({
  target_reps: null,
  target_percent: null,
  target_weight_kg: null,
  basis_max_kg: null,
  prescribed_load_kg: null,
  actual_reps: null,
  actual_weight_kg: null,
  completed_at: null,
  ...p,
})

describe('exerciseSummary', () => {
  it('lists percents when every set is percent-based (wireframe 2)', () => {
    const sets = [set({ target_reps: 8, target_percent: 60 }), set({ target_reps: 5, target_percent: 75 }), set({ target_reps: 3, target_percent: 85 })]
    expect(exerciseSummary({ sets, mode: 'edit', ctx })).toBe('3 sets · 60% / 75% / 85%')
  })

  it('collapses identical sets', () => {
    const sets = Array.from({ length: 3 }, () => set({ target_reps: 10, target_weight_kg: lb(75) }))
    expect(exerciseSummary({ sets, mode: 'edit', ctx })).toBe('3 × 10 · 75 lb')
    const pct = Array.from({ length: 5 }, () => set({ target_reps: 5, target_percent: 80 }))
    expect(exerciseSummary({ sets: pct, mode: 'edit', ctx })).toBe('5 × 5 · 80%')
  })

  it('shows a weight range for varied manual sets', () => {
    const sets = [set({ target_reps: 5, target_weight_kg: lb(135) }), set({ target_reps: 5, target_weight_kg: lb(185) })]
    expect(exerciseSummary({ sets, mode: 'edit', ctx })).toBe('2 × 5 · 135–185 lb')
  })

  it('falls back to last performed when nothing is planned', () => {
    const sets = Array.from({ length: 3 }, () => set({ target_reps: 10 }))
    expect(exerciseSummary({ sets, mode: 'edit', ctx, lastPerformedKg: lb(75) })).toBe('3 × 10 · 75 lb last performed')
    expect(exerciseSummary({ sets, mode: 'edit', ctx })).toBe('3 × 10')
  })

  it('mixes percent and manual labels', () => {
    const sets = [set({ target_reps: 5, target_percent: 75 }), set({ target_reps: 8, target_weight_kg: lb(135) })]
    expect(exerciseSummary({ sets, mode: 'edit', ctx })).toBe('2 sets · 75% / 135 lb')
  })

  it('shows progress while training and the top set when done', () => {
    const sets = [
      set({ target_reps: 5, actual_reps: 5, actual_weight_kg: lb(170), completed_at: 'x' }),
      set({ target_reps: 3, actual_reps: 3, actual_weight_kg: lb(190), completed_at: 'x' }),
      set({ target_reps: 3 }),
    ]
    expect(exerciseSummary({ sets, mode: 'train', ctx })).toBe('2 of 3 sets')
    expect(exerciseSummary({ sets, mode: 'done', ctx })).toBe('2 sets · top 190 lb × 3')
  })

  it('counts time for a timed exercise', () => {
    const plank = Array.from({ length: 3 }, () => set({ target_seconds: 45 }))
    expect(exerciseSummary({ sets: plank, mode: 'edit', ctx, measure: 'sec' })).toBe('3 × 45 sec')
    const bike = [set({ target_seconds: 600 }), set({ target_seconds: 300 })]
    expect(exerciseSummary({ sets: bike, mode: 'edit', ctx, measure: 'min' })).toBe('2 sets')
    const carry = Array.from({ length: 2 }, () => set({ target_seconds: 90, target_weight_kg: lb(50) }))
    expect(exerciseSummary({ sets: carry, mode: 'edit', ctx, measure: 'sec' })).toBe('2 × 1:30 · 50 lb')
    // Reps planned before switching to time don't show.
    expect(exerciseSummary({ sets: [set({ target_reps: 8 })], mode: 'edit', ctx, measure: 'sec' })).toBe('1 set')
  })

  it('shows the longest timed set when done', () => {
    const sets = [
      set({ target_seconds: 45, actual_seconds: 45, completed_at: 'x' }),
      set({ target_seconds: 45, actual_seconds: 60, completed_at: 'x' }),
      set({ target_seconds: 45 }),
    ]
    expect(exerciseSummary({ sets, mode: 'done', ctx, measure: 'sec' })).toBe('2 sets · best 1 min')
    const carry = [set({ actual_seconds: 90, actual_weight_kg: lb(50), completed_at: 'x' })]
    expect(exerciseSummary({ sets: carry, mode: 'done', ctx, measure: 'sec' })).toBe('1 set · best 50 lb × 1:30')
    expect(exerciseSummary({ sets: [set({ target_seconds: 45 })], mode: 'done', ctx, measure: 'sec' })).toBe('Not logged')
  })

  it('handles empty blocks', () => {
    expect(exerciseSummary({ sets: [], mode: 'edit', ctx })).toBe('No sets yet')
    expect(exerciseSummary({ sets: [set({ target_reps: 5 })], mode: 'done', ctx })).toBe('Not logged')
  })

  it('reads distance without reps as the distance', () => {
    const sled = Array.from({ length: 4 }, () => set({ target_distance_m: 36.576, target_weight_kg: lb(90) }))
    expect(exerciseSummary({ sets: sled, mode: 'edit', ctx, distance: 'yd' })).toBe('4 × 40 yd · 90 lb')
    const strides = Array.from({ length: 3 }, () => set({ target_reps: 2, target_distance_m: 20 }))
    expect(exerciseSummary({ sets: strides, mode: 'edit', ctx, distance: 'm' })).toBe('3 × 2 · 20 m')
    // Without the column, distances don't show.
    expect(exerciseSummary({ sets: sled, mode: 'edit', ctx })).toBe('4 sets · 90 lb')
  })

  it('adds a planned RPE every set shares', () => {
    const sets = Array.from({ length: 3 }, () => set({ target_reps: 5, target_percent: 80, target_rpe: 8 }))
    expect(exerciseSummary({ sets, mode: 'edit', ctx, rpe: true })).toBe('3 × 5 · 80% @ RPE 8')
    // Not when the sets differ, nor when the column is off.
    const ramp = [set({ target_reps: 5, target_rpe: 7 }), set({ target_reps: 5, target_rpe: 8.5 })]
    expect(exerciseSummary({ sets: ramp, mode: 'edit', ctx, rpe: true })).toBe('2 × 5')
    expect(exerciseSummary({ sets, mode: 'edit', ctx })).toBe('3 × 5 · 80%')
  })

  it('sums up logged distance by the longest', () => {
    const done = [
      set({ target_distance_m: 20, actual_distance_m: 20, actual_weight_kg: lb(90), completed_at: 'x' }),
      set({ target_distance_m: 20, actual_distance_m: 25, actual_weight_kg: lb(90), completed_at: 'x' }),
    ]
    expect(exerciseSummary({ sets: done, mode: 'done', ctx, distance: 'm' })).toBe('2 sets · best 90 lb × 25 m')
    // Logged reps win: a distance column beside reps doesn't change the top set.
    const withReps = [set({ actual_reps: 5, actual_weight_kg: lb(135), actual_distance_m: 10, completed_at: 'x' })]
    expect(exerciseSummary({ sets: withReps, mode: 'done', ctx, distance: 'm' })).toBe('1 set · top 135 lb × 5')
  })
})
