import { describe, expect, it } from 'vitest'
import type { Json } from './database.types'
import {
  blockSettings,
  cardioSettings,
  columnsOf,
  formatDistance,
  fromDistanceField,
  fromTimeField,
  groupBlocks,
  holdSettings,
  measureOf,
  normalizeRpe,
  normalizeTempo,
  orderWithAfter,
  supersetOf,
  toDistanceField,
  toTimeField,
  withSettings,
} from './blocks'

const block = (id: string, settings: Json = {}, type = 'exercise') => ({ id, type, settings })

describe('blockSettings', () => {
  it('reads groups and measures, ignoring anything malformed', () => {
    expect(blockSettings(block('a', { group: 'g', measure: 'sec' }))).toEqual({ group: 'g', measure: 'sec' })
    expect(blockSettings(block('a', { group: 3, measure: 'hours' }))).toEqual({ group: undefined, measure: undefined })
    expect(blockSettings(block('a', null))).toEqual({ group: undefined, measure: undefined })
    expect(blockSettings(block('a', ['x']))).toEqual({ group: undefined, measure: undefined })
    expect(measureOf(block('a'))).toBe('reps')
  })

  it('changes one key and keeps the rest', () => {
    const b = block('a', { group: 'g', timer: 90 })
    expect(withSettings(b, { measure: 'min' })).toEqual({ group: 'g', timer: 90, measure: 'min' })
    expect(withSettings(b, { group: null })).toEqual({ timer: 90 })
    // Reps is the default, so it isn't stored.
    expect(withSettings(block('a', { measure: 'sec' }), { measure: 'reps' })).toEqual({})
  })
})

const defaults = { measure: 'reps', load: true, percent: true, tempo: false, time: null, distance: null, rpe: false }

describe('columns', () => {
  it('shows reps, % and load by default', () => {
    expect(columnsOf(block('a'))).toEqual(defaults)
  })

  it('reads the optional columns, ignoring anything malformed', () => {
    const b = block('a', { percent: false, tempo: true, time: 'sec', distance: 'yd', rpe: true })
    expect(columnsOf(b)).toEqual({ ...defaults, percent: false, tempo: true, time: 'sec', distance: 'yd', rpe: true })
    expect(columnsOf(block('a', { distance: 'km' })).distance).toBe('km')
    const bad = block('a', { percent: 'no', load: 0, tempo: 1, time: 'hours', distance: 'miles', rpe: 'yes' })
    expect(columnsOf(bad)).toEqual(defaults)
  })

  it('hides the % of max along with the weight', () => {
    expect(columnsOf(block('a', { load: false }))).toEqual({ ...defaults, load: false, percent: false })
  })

  it('has no extra time column while the sets already count time', () => {
    expect(columnsOf(block('a', { measure: 'sec', time: 'min' })).time).toBeNull()
  })

  it('stores only what differs from the defaults', () => {
    const b = block('a', { group: 'g' })
    expect(withSettings(b, { percent: false, tempo: true, distance: 'm' })).toEqual({ group: 'g', percent: false, tempo: true, distance: 'm' })
    const on = block('a', { group: 'g', percent: false, load: false, tempo: true, time: 'sec', distance: 'm', rpe: true })
    expect(withSettings(on, { percent: true, load: true, tempo: false, time: null, distance: null, rpe: false })).toEqual({ group: 'g' })
  })
})

describe('cardio', () => {
  it('counts minutes and a distance, without a weight', () => {
    expect(cardioSettings('Run', 'lb')).toEqual({ measure: 'min', load: false, distance: 'mi' })
    expect(cardioSettings('Run', 'kg')).toEqual({ measure: 'min', load: false, distance: 'km' })
    expect(columnsOf(block('a', cardioSettings('Bike', 'kg')))).toEqual({ ...defaults, measure: 'min', load: false, percent: false, distance: 'km' })
  })

  it('reads ergs in meters, sleds and pools by unit, and ropes by time alone', () => {
    expect(cardioSettings('Rower', 'lb').distance).toBe('m')
    expect(cardioSettings('Ski Erg', 'lb').distance).toBe('m')
    expect(cardioSettings('Sled Push', 'lb').distance).toBe('yd')
    expect(cardioSettings('Swim', 'kg').distance).toBe('m')
    expect(cardioSettings('Jump Rope', 'kg')).toEqual({ measure: 'min', load: false })
  })
})

describe('holds', () => {
  it('count seconds, without a weight when done with bodyweight', () => {
    expect(holdSettings('Plank', 'bodyweight')).toEqual({ measure: 'sec', load: false })
    expect(holdSettings('Side Plank', 'bodyweight')).toEqual({ measure: 'sec', load: false })
    expect(holdSettings('Weighted plank', 'other')).toEqual({ measure: 'sec' })
    expect(holdSettings('Wall Sit', null)).toEqual({ measure: 'sec' })
    expect(holdSettings('Dead hang', 'bodyweight')).toEqual({ measure: 'sec', load: false })
    expect(holdSettings('L-sit', 'bodyweight')).toEqual({ measure: 'sec', load: false })
    expect(holdSettings('Hollow body hold', 'bodyweight')).toEqual({ measure: 'sec', load: false })
  })

  it('leaves everything else alone', () => {
    expect(holdSettings('Bench Press', 'barbell')).toBeNull()
    expect(holdSettings('Hanging Leg Raise', 'bodyweight')).toBeNull()
    expect(holdSettings("Farmer's Carry", 'dumbbell')).toBeNull()
    expect(holdSettings('Holdsworth Row', 'cable')).toBeNull()
  })

  it('leaves a movement done from a hold in reps', () => {
    expect(holdSettings('Plank Jacks', 'bodyweight')).toBeNull()
    expect(holdSettings('Plank shoulder taps', 'bodyweight')).toBeNull()
    expect(holdSettings('Plank up-downs', 'bodyweight')).toBeNull()
    expect(holdSettings('Hollow rocks', 'bodyweight')).toBeNull()
    expect(holdSettings('Side plank hip dips', 'bodyweight')).toBeNull()
    expect(holdSettings('Plank row', 'dumbbell')).toBeNull()
    expect(holdSettings('Dead hang pull-up', 'bodyweight')).toBeNull()
  })
})

describe('normalizeRpe', () => {
  it('keeps 0–10 in half steps', () => {
    expect(normalizeRpe(8)).toBe(8)
    expect(normalizeRpe(7.3)).toBe(7.5)
    expect(normalizeRpe(12)).toBe(10)
    expect(normalizeRpe(-1)).toBe(0)
    expect(normalizeRpe(null)).toBeNull()
  })
})

describe('distance fields', () => {
  it('stores meters and shows the column unit', () => {
    expect(fromDistanceField(20, 'm')).toBe(20)
    expect(fromDistanceField(40, 'yd')).toBe(36.576)
    expect(toDistanceField(36.576, 'yd')).toBe(40)
    expect(toDistanceField(100, 'yd')).toBe(109.36)
    expect(toDistanceField(null, 'm')).toBeNull()
    expect(fromDistanceField(-5, 'm')).toBe(0)
    expect(fromDistanceField(5, 'km')).toBe(5000)
    expect(fromDistanceField(1, 'mi')).toBe(1609.344)
    expect(toDistanceField(5000, 'mi')).toBe(3.11)
  })

  it('formats with its unit', () => {
    expect(formatDistance(36.576, 'yd')).toBe('40 yd')
    expect(formatDistance(400, 'm')).toBe('400 m')
  })
})

describe('normalizeTempo', () => {
  it('tidies what was typed', () => {
    expect(normalizeTempo(' 31x1 ')).toBe('31X1')
    expect(normalizeTempo('3-1-1-0')).toBe('3-1-1-0')
    expect(normalizeTempo('   ')).toBeNull()
    expect(normalizeTempo('1234567890123456789')).toHaveLength(16)
  })
})

describe('time fields', () => {
  it('shows seconds as typed, or minutes to two decimals', () => {
    expect(toTimeField(45, 'sec')).toBe(45)
    expect(toTimeField(90, 'min')).toBe(1.5)
    expect(toTimeField(100, 'min')).toBe(1.67)
    expect(toTimeField(null, 'min')).toBeNull()
  })

  it('stores whole seconds', () => {
    expect(fromTimeField(1.5, 'min')).toBe(90)
    expect(fromTimeField(1.67, 'min')).toBe(100)
    expect(fromTimeField(45.4, 'sec')).toBe(45)
    expect(fromTimeField(null, 'sec')).toBeNull()
  })
})

describe('groupBlocks', () => {
  it('pairs consecutive exercises sharing a group', () => {
    const units = groupBlocks([block('a', { group: 'g' }), block('b', { group: 'g' }), block('c')])
    expect(units.map((u) => (u.kind === 'group' ? u.blocks.map((b) => b.id) : u.block.id))).toEqual([['a', 'b'], 'c'])
  })

  it('treats a group left on one block as a single block', () => {
    const units = groupBlocks([block('a', { group: 'g' }), block('b'), block('c', { group: 'h' })])
    expect(units.every((u) => u.kind === 'single')).toBe(true)
  })

  it('splits a group at anything between, and never groups text', () => {
    const units = groupBlocks([
      block('a', { group: 'g' }),
      block('t', { group: 'g' }, 'text'),
      block('b', { group: 'g' }),
      block('c', { group: 'g' }),
    ])
    expect(units.map((u) => u.kind)).toEqual(['single', 'single', 'group'])
    // The same group showing twice still gets distinct keys.
    const twice = groupBlocks([block('a', { group: 'g' }), block('b', { group: 'g' }), block('x'), block('c', { group: 'g' }), block('d', { group: 'g' })])
    expect(new Set(twice.map((u) => u.key)).size).toBe(twice.length)
  })

  it('finds the superset a block is in', () => {
    const blocks = [block('a', { group: 'g' }), block('b', { group: 'g' }), block('c', { group: 'g' }), block('d')]
    expect(supersetOf(blocks, 'b')?.map((b) => b.id)).toEqual(['a', 'b', 'c'])
    expect(supersetOf(blocks, 'd')).toBeNull()
  })
})

describe('orderWithAfter', () => {
  it('moves or adds an id directly after another', () => {
    expect(orderWithAfter(['a', 'b', 'c'], 'x', 'a')).toEqual(['a', 'x', 'b', 'c'])
    expect(orderWithAfter(['a', 'b', 'c'], 'a', 'c')).toEqual(['b', 'c', 'a'])
    expect(orderWithAfter(['a', 'b'], 'x', 'missing')).toEqual(['a', 'b', 'x'])
  })
})
