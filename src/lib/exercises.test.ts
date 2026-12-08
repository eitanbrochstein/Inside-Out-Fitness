import { describe, expect, it } from 'vitest'
import { cleanExerciseName, EXERCISE_NAME_MAX, exerciseNamed, isListed, isOwnOrLibrary } from './exercises'

const me = 'me'
const ex = (name: string, owner_id: string | null, extra: { archived_at?: string | null; one_off?: boolean } = {}) => ({
  name,
  owner_id,
  archived_at: extra.archived_at ?? null,
  one_off: extra.one_off ?? false,
})

describe('isListed', () => {
  it('shows the library and your own exercises', () => {
    expect(isListed(ex('Back Squat', null), me)).toBe(true)
    expect(isListed(ex('Zercher Squat', me), me)).toBe(true)
  })

  it("hides archived exercises, one-offs and other people's", () => {
    expect(isListed(ex('Old', me, { archived_at: '2026-11-01T00:00:00Z' }), me)).toBe(false)
    expect(isListed(ex('Banded face pull', me, { one_off: true }), me)).toBe(false)
    expect(isListed(ex("Coach's lift", 'coach'), me)).toBe(false)
    expect(isOwnOrLibrary(ex("Coach's lift", 'coach'), me)).toBe(false)
  })
})

describe('cleanExerciseName', () => {
  it('trims, collapses spaces and caps the length', () => {
    expect(cleanExerciseName('  Banded   face pull ')).toBe('Banded face pull')
    expect(cleanExerciseName('x'.repeat(100))).toHaveLength(EXERCISE_NAME_MAX)
    expect(cleanExerciseName('   ')).toBe('')
  })
})

describe('exerciseNamed', () => {
  const list = [
    ex('Bench Press', null),
    ex('Sled Drag', 'coach'),
    ex('Banded Face Pull', me, { one_off: true }),
    ex('Old Lift', me, { archived_at: '2026-11-01T00:00:00Z' }),
    ex('Bench press', me),
  ]

  it('matches regardless of case and spacing', () => {
    expect(exerciseNamed(list, me, '  banded  FACE pull ')?.name).toBe('Banded Face Pull')
  })

  it('finds your own one-offs and archived exercises, since a name can only be used once', () => {
    expect(exerciseNamed(list, me, 'banded face pull')?.one_off).toBe(true)
    expect(exerciseNamed(list, me, 'old lift')?.archived_at).not.toBeNull()
  })

  it('prefers your own exercise over the library one of the same name', () => {
    expect(exerciseNamed(list, me, 'bench press')?.owner_id).toBe(me)
    expect(exerciseNamed([ex('Bench Press', null)], me, 'bench press')?.owner_id).toBeNull()
  })

  it("ignores other people's exercises and blank names", () => {
    expect(exerciseNamed(list, me, 'sled drag')).toBeNull()
    expect(exerciseNamed(list, me, '   ')).toBeNull()
    expect(exerciseNamed(list, me, 'Nothing like it')).toBeNull()
  })
})
