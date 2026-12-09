import { useSyncExternalStore } from 'react'
import { outbox } from './workoutQueue'

/**
 * Edits that aren't on the server yet, to one workout or any. `problem` is null while they're simply on
 * their way: offline when the server can't be reached, refused when it turned some of them down.
 */
export function useUnsaved(workoutId?: string) {
  const state = useSyncExternalStore(outbox.subscribe, outbox.getState)
  const edits = workoutId ? state.edits.filter((e) => e.workoutId === workoutId) : state.edits
  const problem = !edits.length ? null : state.offline ? 'offline' : edits.some((e) => state.stuck.has(e.id)) ? 'refused' : null
  return { edits, problem } as const
}
