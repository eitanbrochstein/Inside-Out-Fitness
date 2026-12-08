import type { Exercise } from '@/data/types'

type Listable = Pick<Exercise, 'owner_id' | 'archived_at' | 'one_off'>

/** The longest name an exercise can have (the database checks it too). */
export const EXERCISE_NAME_MAX = 80

/** Library + own exercises: what pickers and the Exercise Database can show. */
export const isOwnOrLibrary = (e: Pick<Exercise, 'owner_id'>, uid: string) => e.owner_id == null || e.owner_id === uid

/**
 * What the Exercises list, the pickers and the Home count show: the library and your own exercises,
 * minus archived ones and one-offs (typed into a workout, kept out of the lists, history still kept).
 */
export const isListed = (e: Listable, uid: string) => !e.archived_at && !e.one_off && isOwnOrLibrary(e, uid)

/** A name as an exercise takes it: trimmed, inner whitespace collapsed, at most EXERCISE_NAME_MAX long. */
export const cleanExerciseName = (name: string) => name.trim().replace(/\s+/g, ' ').slice(0, EXERCISE_NAME_MAX).trim()

/**
 * The exercise a typed name already means, or null. Your own exercise of that name comes first in any
 * state (listed, one-off or archived): you can only have one by each name. Then a library exercise.
 */
export function exerciseNamed<E extends Pick<Exercise, 'owner_id' | 'name'>>(list: readonly E[], uid: string, name: string): E | null {
  const key = cleanExerciseName(name).toLowerCase()
  if (!key) return null
  const same = (e: E) => e.name.trim().toLowerCase() === key
  return list.find((e) => e.owner_id === uid && same(e)) ?? list.find((e) => e.owner_id == null && same(e)) ?? null
}
