import { describe, expect, it } from 'vitest'
import type { Json } from './database.types'
import {
  blockSettings,
  columnsOf,
  formatDistance,
  fromDistanceField,
  fromTimeField,
  groupBlocks,
  measureOf,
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

describe('columns', () => {
  it('shows reps, % and load by default', () => {
    expect(columnsOf(block('a'))).toEqual({ measure: 'reps', percent: true, tempo: false, time: null, distance: null })
  })

  it('reads the optional columns, ignoring anything malformed', () => {
    const b = block('a', { percent: false, tempo: true, time: 'sec', distance: 'yd' })
    expect(columnsOf(b)).toEqual({ measure: 'reps', percent: false, tempo: true, time: 'sec', distance: 'yd' })
    const bad = block('a', { percent: 'no', tempo: 1, time: 'hours', distance: 'miles' })
    expect(columnsOf(bad)).toEqual({ measure: 'reps', percent: true, tempo: false, time: null, distance: null })
  })

  it('has no extra time column while the sets already count time', () => {
    expect(columnsOf(block('a', { measure: 'sec', time: 'min' })).time).toBeNull()
  })

  it('stores only what differs from the defaults', () => {
    const b = block('a', { group: 'g' })
    expect(withSettings(b, { percent: false, tempo: true, distance: 'm' })).toEqual({ group: 'g', percent: false, tempo: true, distance: 'm' })
    const on = block('a', { group: 'g', percent: false, tempo: true, time: 'sec', distance: 'm' })
    expect(withSettings(on, { percent: true, tempo: false, time: null, distance: null })).toEqual({ group: 'g' })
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
