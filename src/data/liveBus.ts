// Instant updates between the phones on one workout. Each edit goes out over the workout's private
// Realtime channel ("workout:<id>") the moment it's made, before it's saved, and the other side lays it
// over its copy at once with the same applyEdit the sender used. The database stays the record: the
// sender says when the edit has settled (saved, or turned down), and the other side then refetches.
// Who may listen and send is the database's call (…_coach_in_workout.sql).
import type { RealtimeChannel } from '@supabase/supabase-js'
import type { Edit } from '@/lib/outbox'
import { queryClient as qc } from '@/lib/queryClient'
import { supabase } from '@/lib/supabase'
import { keys } from './keys'
import type { WorkoutDoc } from './types'
import type { LiveSessionData } from './useLive'
import { applyEdit } from './workoutOps'

/** An edit made on another phone, as it travels. */
export interface RemoteEdit {
  id: string
  kind: string
  vars: unknown
  at: string
  workoutId: string
  /** Who made it. */
  by: string
}

export interface RoomListener {
  /** An edit from another phone was just laid over this workout. */
  onEdit?: (edit: RemoteEdit) => void
  /** Edits heard earlier are saved (or turned down): time to fetch what the database has. */
  onSettled?: () => void
}

interface Room {
  channel: RealtimeChannel
  listeners: Set<RoomListener>
  joined: boolean
  /** Leaving waits a beat, so a page that remounts (or hands over to the next) keeps the channel. */
  closing?: number
}

/** How long an edit heard from another phone is kept over refetches if its "settled" never comes. */
const PENDING_MS = 15_000
const CLOSE_AFTER_MS = 1_000

const rooms = new Map<string, Room>()
const pending = new Map<string, Map<string, { edit: RemoteEdit; timer: number }>>()

/**
 * Follows a workout's channel until the returned function is called. One channel per workout, however
 * many pages follow it (the client library hands back the same channel for the same topic).
 */
export function joinWorkout(workoutId: string, listener: RoomListener = {}): () => void {
  let room = rooms.get(workoutId)
  if (room) {
    window.clearTimeout(room.closing)
    room.closing = undefined
  } else {
    room = open(workoutId)
  }
  const joined = room
  joined.listeners.add(listener)
  return () => {
    joined.listeners.delete(listener)
    if (joined.listeners.size > 0) return
    window.clearTimeout(joined.closing)
    joined.closing = window.setTimeout(() => close(workoutId, joined), CLOSE_AFTER_MS)
  }
}

function open(workoutId: string): Room {
  const channel = supabase.channel(`workout:${workoutId}`, { config: { private: true, broadcast: { self: false } } })
  const room: Room = { channel, listeners: new Set(), joined: false }
  rooms.set(workoutId, room)
  channel
    .on('broadcast', { event: 'edit' }, ({ payload }) => receive(workoutId, payload as RemoteEdit))
    .on('broadcast', { event: 'settled' }, ({ payload }) => settle(workoutId, (payload as { ids?: unknown }).ids))
  // Private channels are authorized with the signed-in person's token, so it must be in place first.
  void supabase.realtime
    .setAuth()
    .catch(() => {})
    .then(() => {
      if (rooms.get(workoutId) !== room) return
      channel.subscribe((status) => {
        room.joined = status === 'SUBSCRIBED'
      })
    })
  return room
}

function close(workoutId: string, room: Room) {
  if (rooms.get(workoutId) !== room || room.listeners.size > 0) return
  rooms.delete(workoutId)
  for (const { timer } of pending.get(workoutId)?.values() ?? []) window.clearTimeout(timer)
  pending.delete(workoutId)
  void supabase.removeChannel(room.channel)
}

// ---------- sending ----------

/** Tells the others on this workout about an edit just made here. Nobody's listening: nothing to do. */
export function publishEdit(edit: Edit, by: string) {
  const room = edit.workoutId ? rooms.get(edit.workoutId) : undefined
  if (!edit.workoutId || !room?.joined) return
  const payload: RemoteEdit = { id: edit.id, kind: edit.kind, vars: edit.vars, at: edit.at, workoutId: edit.workoutId, by }
  void room.channel.send({ type: 'broadcast', event: 'edit', payload }).catch(() => {})
}

/** Tells them an edit is through: saved, or turned down for good. Either way the database now knows best. */
export function publishSettled(edit: Edit) {
  const room = edit.workoutId ? rooms.get(edit.workoutId) : undefined
  if (!room?.joined) return
  void room.channel.send({ type: 'broadcast', event: 'settled', payload: { ids: [edit.id] } }).catch(() => {})
}

// ---------- receiving ----------

const isRemoteEdit = (e: unknown, workoutId: string): e is RemoteEdit =>
  !!e &&
  typeof e === 'object' &&
  (e as RemoteEdit).workoutId === workoutId &&
  typeof (e as RemoteEdit).id === 'string' &&
  typeof (e as RemoteEdit).kind === 'string' &&
  typeof (e as RemoteEdit).at === 'string' &&
  (e as RemoteEdit).kind !== 'createWorkout'

function receive(workoutId: string, edit: unknown) {
  if (!isRemoteEdit(edit, workoutId)) return
  const waiting = pending.get(workoutId) ?? new Map<string, { edit: RemoteEdit; timer: number }>()
  pending.set(workoutId, waiting)
  window.clearTimeout(waiting.get(edit.id)?.timer)
  waiting.set(edit.id, { edit, timer: window.setTimeout(() => settle(workoutId, [edit.id]), PENDING_MS) })
  layOver(workoutId, edit)
  for (const l of rooms.get(workoutId)?.listeners ?? []) l.onEdit?.(edit)
}

/** Shows an edit on every copy of the workout this phone has: its page, and any live session holding it. */
function layOver(workoutId: string, edit: RemoteEdit) {
  const apply = (doc: WorkoutDoc) => {
    try {
      return applyEdit(doc, edit) ?? doc
    } catch {
      // Something this version can't lay over (a newer app's edit): the refetch shows it.
      return doc
    }
  }
  qc.setQueryData<WorkoutDoc | null>(keys.workout(workoutId), (doc) => (doc ? apply(doc) : doc))
  for (const [key, data] of qc.getQueriesData<LiveSessionData | null>({ queryKey: ['live'] })) {
    if (!data?.participants.some((p) => p.id === workoutId)) continue
    qc.setQueryData<LiveSessionData>(key, { ...data, participants: data.participants.map((p) => (p.id === workoutId ? apply(p) : p)) })
  }
}

function settle(workoutId: string, ids: unknown) {
  const waiting = pending.get(workoutId)
  if (!waiting || !Array.isArray(ids)) return
  let any = false
  for (const id of ids) {
    const entry = typeof id === 'string' ? waiting.get(id) : undefined
    if (!entry) continue
    window.clearTimeout(entry.timer)
    waiting.delete(id)
    any = true
  }
  if (!waiting.size) pending.delete(workoutId)
  if (any) for (const l of rooms.get(workoutId)?.listeners ?? []) l.onSettled?.()
}

/** A workout as the server has it, with the edits heard from other phones that it hasn't got yet. */
export function withRemote(doc: WorkoutDoc | null, workoutId: string): WorkoutDoc | null {
  const waiting = pending.get(workoutId)
  if (!doc || !waiting?.size) return doc
  let out = doc
  for (const { edit } of waiting.values()) {
    try {
      out = applyEdit(out, edit) ?? out
    } catch {
      // As in layOver.
    }
  }
  return out
}
