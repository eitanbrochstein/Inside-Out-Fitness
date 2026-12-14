// Live sessions: a coach trains clients at once, each on their own workout. The coach's session page
// follows every workout in the session; each workout page follows its own (useLiveWorkout).
import { useEffect, useId, useState } from 'react'
import { queryOptions, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useUserId } from '@/features/auth/AuthProvider'
import type { Freeze } from '@/lib/load'
import { NotUploadedError } from '@/lib/outbox'
import { must, supabase } from '@/lib/supabase'
import { keys } from './keys'
import { joinWorkout, withRemote } from './liveBus'
import type { LiveSession, WorkoutDoc } from './types'
import { DOC_SELECT } from './useWorkout'
import { normalize } from './workoutOps'
import { ensureSaved, outbox, withUnsaved } from './workoutQueue'

export interface LiveSessionData {
  session: LiveSession
  /** Everyone in it, in the order they joined. */
  participants: WorkoutDoc[]
}

/**
 * Each participant's workout also fills its own page's cache, so hopping from one person to the next is
 * instant. Never over a page's own unsaved edits, nor with something older than what's there.
 */
function seedWorkouts(qc: QueryClient, docs: WorkoutDoc[]) {
  for (const doc of docs) {
    if (outbox.has(doc.id)) continue
    const cached = qc.getQueryData<WorkoutDoc | null>(keys.workout(doc.id))
    if (!cached || cached.updated_at <= doc.updated_at) qc.setQueryData(keys.workout(doc.id), doc)
  }
}

export const liveSessionQuery = (qc: QueryClient, id: string) =>
  queryOptions({
    queryKey: keys.liveSession(id),
    queryFn: async (): Promise<LiveSessionData | null> => {
      const session = must(await supabase.from('live_sessions').select('*').eq('id', id).maybeSingle())
      if (!session) return null
      const rows = must(await supabase.from('workouts').select(DOC_SELECT).eq('live_session_id', id).order('created_at'))
      await outbox.ready
      const participants = (rows as WorkoutDoc[]).map((w) => withUnsaved(withRemote(normalize(w), w.id), w.id)!)
      seedWorkouts(qc, participants)
      return { session, participants }
    },
  })

/** A session and everyone's workout in it, kept live. Pass null to skip (someone who isn't its host). */
export function useLiveSession(id: string | null | undefined) {
  const qc = useQueryClient()
  const query = useQuery({ ...liveSessionQuery(qc, id ?? ''), enabled: !!id })
  useLiveSessionSync(id ?? null)
  useParticipantChannels(id ?? null, query.data?.participants)
  return query
}

/**
 * Hears every participant's edits the moment they're made, on each workout's own channel (liveBus.ts
 * lays them over the session at once). Once they're saved, the session is fetched again.
 */
function useParticipantChannels(id: string | null, participants: WorkoutDoc[] | undefined) {
  const qc = useQueryClient()
  // Only the people in it, not their sets: a logged set mustn't re-join every channel.
  const ids = (participants ?? []).filter((p) => p.status !== 'completed').map((p) => p.id).join(',')
  useEffect(() => {
    if (!id || !ids) return
    let timer: number | undefined
    const refresh = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        if (outbox.sending()) refresh()
        else void qc.invalidateQueries({ queryKey: keys.liveSession(id) })
      }, 300)
    }
    const leave = ids.split(',').map((w) => joinWorkout(w, { onSettled: refresh }))
    return () => {
      window.clearTimeout(timer)
      for (const l of leave) l()
    }
  }, [qc, id, ids])
}

/**
 * Follows a session through Realtime: its own row (started, ended, someone removed) and every workout in
 * it (sets logged, changes, people joining). Each change refetches the session, after a beat and once the
 * edits made here have gone out. Without a connection it polls instead.
 */
function useLiveSessionSync(id: string | null) {
  const qc = useQueryClient()
  const instance = useId()
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    if (!id) return
    let timer: number | undefined
    const refresh = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        if (outbox.sending() || qc.isMutating({ mutationKey: ['live'] })) refresh()
        else void qc.invalidateQueries({ queryKey: keys.liveSession(id) })
      }, 300)
    }
    // A name of its own: two pages following the same session mustn't share (and close) one channel.
    const channel = supabase
      .channel(`live:${id}:${instance}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'workouts', filter: `live_session_id=eq.${id}` }, refresh)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'live_sessions', filter: `id=eq.${id}` }, refresh)
      .subscribe((status) => {
        setConnected(status === 'SUBSCRIBED')
        if (status === 'SUBSCRIBED') refresh()
      })
    return () => {
      window.clearTimeout(timer)
      setConnected(false)
      void supabase.removeChannel(channel)
    }
  }, [qc, id, instance])

  useEffect(() => {
    if (!id || connected) return
    const poll = window.setInterval(() => void qc.invalidateQueries({ queryKey: keys.liveSession(id) }), 10_000)
    return () => window.clearInterval(poll)
  }, [qc, id, connected])
}

/** The coach's open session, if any: Coach Home leads back to it. */
export function useActiveLiveSession() {
  const uid = useUserId()
  return useQuery({
    queryKey: keys.activeLive(uid),
    queryFn: async () => must(await supabase.from('live_sessions').select('*').eq('host_id', uid).is('ended_at', null).maybeSingle()),
  })
}

// ---------- running a session ----------

/** The database's refusals, in words. */
export function liveErrorMessage(error: unknown): string {
  if (error instanceof NotUploadedError) return `${error.message}. Connect, let it upload, and try again.`
  const message = (error as { message?: string } | null)?.message ?? ''
  if (message.includes('live_session_active')) return 'You already have a live session open. End it first.'
  if (message.includes('not_your_client')) return "One of them isn't your client any more."
  if (message.includes('template_not_found')) return 'That template is gone.'
  if (message.includes('session_not_found') || message.includes('participant_not_found')) return 'That session has already ended.'
  return "Couldn't reach the server. Try again."
}

function useLiveMutation<V, R>(mutationFn: (v: V) => Promise<R>, sessionOf: (v: V) => string | null) {
  const qc = useQueryClient()
  return useMutation({
    mutationKey: ['live'],
    mutationFn,
    // Every caller says what went wrong (liveErrorMessage).
    meta: { quiet: true },
    onSettled: (_data, _error, v) => {
      const id = sessionOf(v)
      if (id) void qc.invalidateQueries({ queryKey: keys.liveSession(id) })
      void qc.invalidateQueries({ queryKey: ['workouts'] })
      void qc.invalidateQueries({ queryKey: ['workout'] })
      void qc.invalidateQueries({ queryKey: ['coaching'] })
    },
  })
}

export function useCreateLiveSession() {
  return useLiveMutation(
    async (args: { id: string; clientIds: string[]; templateId: string | null; title: string }) => {
      // Everyone gets a copy of the template as the server has it, so it must have the latest.
      if (args.templateId) await ensureSaved([args.templateId])
      return must(
        await supabase.rpc('create_live_session', {
          p_client_ids: args.clientIds,
          // No date: only a date someone picks puts a workout on a calendar day. Once it's finished it
          // shows on the day it was done.
          p_scheduled_for: null as never,
          p_new_id: args.id,
          ...(args.templateId ? { p_template: args.templateId } : {}),
          ...(args.title.trim() ? { p_title: args.title.trim() } : {}),
        }),
      )
    },
    (args) => args.id,
  )
}

export function useAddLiveParticipants() {
  return useLiveMutation(
    async (args: { sessionId: string; clientIds: string[]; templateId: string | null }) => {
      if (args.templateId) await ensureSaved([args.templateId])
      return must(
        await supabase.rpc('add_live_participants', { p_session: args.sessionId, p_client_ids: args.clientIds, p_scheduled_for: null as never }),
      )
    },
    (args) => args.sessionId,
  )
}

/** Takes someone off a session (the coach), or leaves it (the participant): 'removed' or 'detached'. */
export function useRemoveLiveParticipant() {
  return useLiveMutation(
    async (args: { workoutId: string; sessionId: string | null }) =>
      must(await supabase.rpc('remove_live_participant', { p_workout: args.workoutId })) as 'removed' | 'detached',
    (args) => args.sessionId,
  )
}

/** Starts everyone at once. The page shows it right away; the database's clock is the one kept. */
export function useStartLiveSession() {
  const qc = useQueryClient()
  const start = useLiveMutation(
    async (sessionId: string) => must(await supabase.rpc('start_live_session', { p_session: sessionId })),
    (sessionId) => sessionId,
  )
  return {
    ...start,
    mutate: (sessionId: string, options?: Parameters<typeof start.mutate>[1]) => {
      const now = new Date().toISOString()
      qc.setQueryData<LiveSessionData | null>(keys.liveSession(sessionId), (data) =>
        data
          ? {
              session: { ...data.session, started_at: data.session.started_at ?? now },
              participants: data.participants.map((p) => (p.status === 'planned' ? { ...p, status: 'in_progress', started_at: now } : p)),
            }
          : data,
      )
      start.mutate(sessionId, options)
    },
  }
}

export function useEndLiveSession() {
  return useLiveMutation(
    async (args: { sessionId: string; freezes: Freeze[] }) =>
      must(await supabase.rpc('end_live_session', { p_session: args.sessionId, p_freezes: args.freezes })),
    (args) => args.sessionId,
  )
}
