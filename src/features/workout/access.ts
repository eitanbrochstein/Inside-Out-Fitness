// Who may do what on a workout page, from whose workout it is and where it stands.
import type { LogAccess, PlanAccess } from './context'

export interface AccessDoc {
  owner_id: string
  kind: string
  status: string
  assigned_by: string | null
  live_session_id?: string | null
}

export interface WorkoutAccess {
  isOwner: boolean
  isTemplate: boolean
  /** A workout this coach assigned that the client hasn't started: theirs to plan. */
  coachEdit: boolean
  /** A workout this coach assigned that the client is training: they adjust the sets not yet logged. */
  coachLive: boolean
  /** In a live session the coach is running: the coach and the client both change anything. */
  live: boolean
  /** The coach, on a participant's workout in their live session. */
  liveHost: boolean
  /** The owner's workout came from a coach. */
  fromCoach: boolean
  /** A coach's plan the owner logs but doesn't change. */
  planLocked: boolean
  /** Someone else's workout that you only read, apart from what `plan` allows. */
  readOnly: boolean
  plan: PlanAccess
  log: LogAccess
  /** The coach's notes, to read and not change. */
  notesLocked: boolean
}

/**
 * `coachIds` are the coaches who coach you now (undefined while they load). Until they've loaded, a
 * coach's workout counts as theirs, so nothing offers an edit the database would refuse.
 */
export function workoutAccess(doc: AccessDoc, uid: string, coachIds: readonly string[] | undefined): WorkoutAccess {
  const isOwner = doc.owner_id === uid
  const isTemplate = doc.kind === 'template'
  const fromCoach = isOwner && !isTemplate && !!doc.assigned_by && doc.assigned_by !== doc.owner_id
  const coachActive = coachIds && doc.assigned_by ? coachIds.includes(doc.assigned_by) : undefined

  // A live session lasts until the coach ends it (which finishes or removes every workout in it), the
  // workout is finished, or coaching ends.
  const inSession = !isTemplate && !!doc.live_session_id && doc.status !== 'completed'
  const liveHost = inSession && !isOwner && doc.assigned_by === uid
  const liveOwner = inSession && fromCoach && coachActive === true
  const live = liveHost || liveOwner

  // A coach changes a workout they assigned until the client starts it; while the client trains it, the
  // weights and reps of the sets not yet logged. Anything else of a client's is read-only.
  const coachEdit = !live && !isOwner && !isTemplate && doc.assigned_by === uid && doc.status === 'planned'
  const coachLive = !live && !isOwner && !isTemplate && doc.assigned_by === uid && doc.status === 'in_progress'
  const planLocked = !live && fromCoach && (coachActive ?? true)
  const plan: PlanAccess = live || (isOwner && !planLocked) || coachEdit ? 'full' : coachLive ? 'sets' : 'none'
  const log: LogAccess = live ? 'full' : !isOwner ? 'none' : planLocked ? 'coach' : 'full'

  return {
    isOwner,
    isTemplate,
    coachEdit,
    coachLive,
    live,
    liveHost,
    fromCoach,
    planLocked,
    readOnly: !isOwner && !coachEdit && !live,
    plan,
    log,
    notesLocked: !live && isOwner && !!doc.assigned_by && doc.assigned_by !== doc.owner_id,
  }
}
