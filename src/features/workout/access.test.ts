import { describe, expect, test } from 'vitest'
import { workoutAccess, type AccessDoc } from './access'

const COACH = 'coach'
const CLIENT = 'client'
const doc = (over: Partial<AccessDoc>): AccessDoc => ({ owner_id: CLIENT, kind: 'workout', status: 'planned', assigned_by: null, ...over })
const pick = ({ plan, log, readOnly, planLocked, notesLocked, live }: ReturnType<typeof workoutAccess>) => ({
  plan,
  log,
  readOnly,
  planLocked,
  notesLocked,
  live,
})

describe('workoutAccess', () => {
  test('your own workout is all yours', () => {
    expect(pick(workoutAccess(doc({}), CLIENT, []))).toEqual({
      plan: 'full',
      log: 'full',
      readOnly: false,
      planLocked: false,
      notesLocked: false,
      live: false,
    })
  })

  test("a client on their coach's plan logs it; the plan and notes are the coach's", () => {
    const assigned = doc({ assigned_by: COACH, status: 'in_progress' })
    expect(pick(workoutAccess(assigned, CLIENT, [COACH]))).toMatchObject({ plan: 'none', log: 'coach', planLocked: true, notesLocked: true })
    // Until the coaches load it counts as theirs; once coaching ends, the plan is the client's.
    expect(workoutAccess(assigned, CLIENT, undefined).planLocked).toBe(true)
    expect(workoutAccess(assigned, CLIENT, []).plan).toBe('full')
  })

  test('a coach plans until the client starts, then can change anything while they train', () => {
    const assigned = doc({ assigned_by: COACH })
    expect(pick(workoutAccess(assigned, COACH, [], true))).toMatchObject({ plan: 'full', log: 'none', readOnly: false })
    expect(workoutAccess({ ...assigned, status: 'in_progress' }, COACH, [], true)).toMatchObject({
      coachIn: true,
      plan: 'full',
      log: 'full',
      readOnly: false,
    })
    expect(workoutAccess({ ...assigned, status: 'completed' }, COACH, [], true)).toMatchObject({ coachIn: false, plan: 'none', readOnly: true })
    // The client's rights don't change: they still log the coach's plan.
    expect(workoutAccess({ ...assigned, status: 'in_progress' }, CLIENT, [COACH])).toMatchObject({ plan: 'none', log: 'coach' })
  })

  test("a coach steps into a client's own workout while they train it, and only reads it otherwise", () => {
    const own = doc({})
    expect(workoutAccess(own, COACH, [], true)).toMatchObject({ coachIn: false, readOnly: true, plan: 'none' })
    expect(workoutAccess({ ...own, status: 'in_progress' }, COACH, [], true)).toMatchObject({
      coachIn: true,
      plan: 'full',
      log: 'full',
      readOnly: false,
    })
    expect(workoutAccess({ ...own, status: 'completed' }, COACH, [], true).readOnly).toBe(true)
    // Until your clients load, and for someone you don't coach, it's read-only.
    expect(workoutAccess({ ...own, status: 'in_progress' }, COACH, [], undefined).readOnly).toBe(true)
    expect(workoutAccess({ ...own, status: 'in_progress' }, COACH, [], false).readOnly).toBe(true)
    // The client's own rights are untouched.
    expect(pick(workoutAccess({ ...own, status: 'in_progress' }, CLIENT, [COACH]))).toMatchObject({ plan: 'full', log: 'full', readOnly: false })
  })

  test('in a live session the coach and the client both change anything', () => {
    const inSession = doc({ assigned_by: COACH, status: 'in_progress', live_session_id: 'session' })
    const both = { plan: 'full', log: 'full', readOnly: false, planLocked: false, notesLocked: false, live: true }
    expect(pick(workoutAccess(inSession, COACH, []))).toEqual(both)
    expect(workoutAccess(inSession, COACH, []).liveHost).toBe(true)
    expect(pick(workoutAccess(inSession, CLIENT, [COACH]))).toEqual(both)
    expect(pick(workoutAccess({ ...inSession, status: 'planned' }, CLIENT, [COACH]))).toEqual(both)
  })

  test('a live session ends with the workout, with coaching, and for anyone else', () => {
    const inSession = doc({ assigned_by: COACH, status: 'in_progress', live_session_id: 'session' })
    // Finished: the usual rules, read-only to the coach and the plan the coach's.
    expect(workoutAccess({ ...inSession, status: 'completed' }, COACH, [])).toMatchObject({ live: false, readOnly: true })
    expect(workoutAccess({ ...inSession, status: 'completed' }, CLIENT, [COACH])).toMatchObject({ live: false, planLocked: true })
    // Not coached any more: the workout is the client's own.
    expect(workoutAccess(inSession, CLIENT, [])).toMatchObject({ live: false, plan: 'full', planLocked: false })
    // Coaches still loading: locked, as any coach's plan.
    expect(workoutAccess(inSession, CLIENT, undefined)).toMatchObject({ live: false, planLocked: true })
    // Another coach of the client isn't in the session, but steps in like any coach of theirs while they train.
    expect(workoutAccess(inSession, 'other-coach', [])).toMatchObject({ live: false, readOnly: true, plan: 'none' })
    expect(workoutAccess(inSession, 'other-coach', [], true)).toMatchObject({ live: false, coachIn: true, plan: 'full' })
  })

  test('templates are never live', () => {
    expect(workoutAccess(doc({ kind: 'template', owner_id: COACH, live_session_id: 'x' }), COACH, []).live).toBe(false)
  })
})
