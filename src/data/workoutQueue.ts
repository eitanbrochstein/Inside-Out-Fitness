// The line workout edits wait in until they're saved, wired to the server and the page cache. Saving an
// edit writes it to the device, shows it on the workout and sends it. Until it's through it's laid over
// every copy of the workout that arrives, so nothing typed is lost to a refetch, a refusal or a closed app.
import { toast } from 'sonner'
import { deviceStore } from '@/lib/deviceStore'
import { NotUploadedError, Outbox, type Edit } from '@/lib/outbox'
import { queryClient as qc } from '@/lib/queryClient'
import { LockedError, must, supabase } from '@/lib/supabase'
import { unreachable } from '@/lib/unreachable'
import { keys } from './keys'
import { publishEdit, publishSettled } from './liveBus'
import type { Exercise, WorkoutDoc } from './types'
import { applyEdit, linksOf, opOf, type OpKind, type VarsOf } from './workoutOps'

/** The sign-in couldn't be renewed. Sent anyway, the edit would go as a stranger's and be refused. */
class SignInPending extends Error {
  code = 'PGRST30'
}
/** The workout was deleted before this edit reached it. */
class WorkoutGone extends Error {}

const SIGN_IN_WAIT_MS = 3000

let uid: string | null = null
/** Workouts to fetch again once their edits are through. */
const stale = new Set<string>()
/** What the open page does when its workout's edit is refused by rule (a client started it, say). */
const lockedHandlers = new Map<string, () => void>()

export const outbox = new Outbox({
  store: deviceStore,
  send,
  judge: (error) => {
    if (error instanceof LockedError || error instanceof WorkoutGone) return 'lost'
    if (unreachable(error)) return 'offline'
    console.error(error)
    return 'refused'
  },
  links: linksOf,
  onSent,
  onLost,
})

async function send({ kind, vars, workoutId, guarded, at }: Edit) {
  // Without a connection, renewing an expired sign-in goes on for half a minute before it gives up.
  const signIn = await Promise.race([supabase.auth.getSession(), new Promise<null>((r) => setTimeout(r, SIGN_IN_WAIT_MS, null))])
  if (!uid || signIn?.data.session?.user.id !== uid) throw new SignInPending()
  const op = opOf(kind)
  if (!op) throw new Error(`Unknown edit: ${kind}`)
  try {
    await op.send(vars, { workoutId: workoutId ?? '', uid, guarded, at, swapExercise })
  } catch (error) {
    const refused = !(error instanceof LockedError) && !unreachable(error)
    if (refused && workoutId && kind !== 'createWorkout' && (await isGone(workoutId))) throw new WorkoutGone()
    throw error
  }
}

const isGone = async (workoutId: string) => !must(await supabase.from('workouts').select('id').eq('id', workoutId).maybeSingle())

function onSent(edit: Edit) {
  const { kind, workoutId, ownerId } = edit
  publishSettled(edit)
  const op = opOf(kind)
  if (workoutId) {
    // A fetch already under way may have read the workout before this was in it.
    if (op?.refetch || qc.isFetching({ queryKey: keys.workout(workoutId), exact: true })) stale.add(workoutId)
    if (stale.has(workoutId) && !outbox.sending(workoutId)) {
      stale.delete(workoutId)
      void qc.invalidateQueries({ queryKey: keys.workout(workoutId) })
    }
  }
  if (kind === 'createExercise' && uid) void qc.invalidateQueries({ queryKey: keys.exercises(uid) })
  if (op?.lists) void qc.invalidateQueries({ queryKey: keys.workouts(ownerId) })
  if (op?.stats) void qc.invalidateQueries({ queryKey: keys.stats(ownerId) })
}

function onLost(edit: Edit, error: unknown) {
  const { workoutId } = edit
  publishSettled(edit)
  if (!workoutId) return
  const handler = lockedHandlers.get(workoutId)
  if (error instanceof WorkoutGone) {
    outbox.forget(workoutId)
    toast.error('That workout was deleted', { id: `lost-${workoutId}`, description: "Changes to it that hadn't uploaded went with it." })
  } else if (handler) handler()
  else {
    toast.error("A change couldn't be kept", {
      id: `lost-${workoutId}`,
      description: 'The workout was started or changed by someone else in the meantime.',
    })
  }
  void qc.invalidateQueries({ queryKey: keys.workout(workoutId) })
}

/** You already had an exercise by that name: everything that used the new one uses yours. */
function swapExercise(madeUp: string, existing: Exercise) {
  outbox.swapId(madeUp, existing.id)
  for (const [key, doc] of qc.getQueriesData<WorkoutDoc | null>({ queryKey: ['workout'] })) {
    if (!doc?.workout_blocks.some((b) => b.exercise_id === madeUp)) continue
    qc.setQueryData<WorkoutDoc>(key, {
      ...doc,
      workout_blocks: doc.workout_blocks.map((b) => (b.exercise_id === madeUp ? { ...b, exercise_id: existing.id, exercise: existing } : b)),
    })
  }
}

// ---------- making an edit ----------

export function saveEdit<K extends OpKind>(
  kind: K,
  vars: VarsOf<K>,
  { workoutId, ownerId, guarded = false }: { workoutId: string | null; ownerId: string; guarded?: boolean },
) {
  // Deleting something the server wouldn't take: what's waiting for it goes too, or it would come back.
  if (kind === 'deleteBlock' || kind === 'deleteSet') {
    const rows = new Set(linksOf({ kind, vars, workoutId: null }).touches)
    outbox.forgetStuck((e) => opOf(e.kind)?.rows(e.vars, e.workoutId ?? '').some((row) => rows.has(row)) ?? false)
  }
  const edit = outbox.add({ kind, vars, workoutId, ownerId, guarded })
  if (workoutId) void show(workoutId, edit)
  // Anyone else on this workout sees it now, not once it's saved.
  if (uid) publishEdit(edit, uid)
}

async function show(workoutId: string, edit: Edit) {
  const queryKey = keys.workout(workoutId)
  if (!qc.isFetching({ queryKey, exact: true })) {
    qc.setQueryData<WorkoutDoc | null>(queryKey, (doc) => applyEdit(doc ?? null, edit) ?? doc)
    return
  }
  // A fetch under way started before this edit. Cancelling it puts back what was there when it began, so
  // everything still waiting goes on again.
  stale.add(workoutId)
  await qc.cancelQueries({ queryKey })
  qc.setQueryData<WorkoutDoc | null>(queryKey, (doc) => withUnsaved(doc ?? null, workoutId) ?? doc)
}

/** A workout as the server has it, with the edits it hasn't got yet. Wait for `outbox.ready` first. */
export const withUnsaved = (doc: WorkoutDoc | null, workoutId: string) =>
  outbox.getState().edits.reduce((d, e) => (e.workoutId === workoutId ? applyEdit(d, e) : d), doc)

/** The exercise list, with the new ones the server hasn't got yet. */
export function withUnsavedExercises(list: Exercise[]) {
  const made = outbox.getState().edits.flatMap((e) => (e.kind === 'createExercise' ? [e.vars as Exercise] : []))
  const extra = made.filter((e) => !list.some((x) => x.id === e.id))
  return extra.length ? [...list, ...extra].sort((a, b) => a.name.localeCompare(b.name)) : list
}

/** Hears about edits to a workout refused by rule, while its page is open. */
export function onLocked(workoutId: string, handler: () => void) {
  lockedHandlers.set(workoutId, handler)
  return () => {
    if (lockedHandlers.get(workoutId) === handler) lockedHandlers.delete(workoutId)
  }
}

/** Resolves when no edit to `workoutId` is on its way: they're saved, or waiting for a connection. */
export async function whenSettled(workoutId?: string) {
  while (outbox.sending(workoutId)) await new Promise((r) => setTimeout(r, 100))
}

/** The longest a copy waits for the workout's edits to go out before giving up. */
const UPLOAD_WAIT_MS = 20_000

/**
 * Before the server copies workouts (going live, assigning, scheduling or starting a saved workout, a
 * program), their edits must be there: the server copies what it has, not what this phone shows. Tries
 * to send what's waiting, and throws NotUploadedError when some can't go yet (no connection, or refused).
 */
export async function ensureSaved(workoutIds: Iterable<string>) {
  const ids = [...new Set(workoutIds)]
  const waiting = () => ids.filter((id) => outbox.has(id))
  if (!waiting().length) return
  outbox.retry()
  const deadline = Date.now() + UPLOAD_WAIT_MS
  while (outbox.busy && waiting().length && Date.now() < deadline) await new Promise((r) => setTimeout(r, 100))
  const left = waiting()
  if (left.length) throw new NotUploadedError(qc.getQueryData<WorkoutDoc | null>(keys.workout(left[0]))?.title?.trim() || 'This workout')
}

/** Whether a workout only exists on this device so far. */
export const isUnsent = (workoutId: string) =>
  outbox.getState().edits.some((e) => e.kind === 'createWorkout' && e.workoutId === workoutId)

// ---------- opening the app with work still waiting ----------

// A workout with unsaved edits is kept whole while there's trouble, so it opens without a connection too.
const pagePrefix = (id: string) => `unsaved-page:${id}:`
const keptPages = new Set<string>()

function keepPages() {
  if (!uid) return
  const { edits, offline, stuck } = outbox.getState()
  const waiting = new Set(offline || stuck.size ? edits.flatMap((e) => e.workoutId ?? []) : [])
  for (const id of waiting) {
    const doc = qc.getQueryData<WorkoutDoc | null>(keys.workout(id))
    if (doc) {
      keptPages.add(id)
      deviceStore.set(pagePrefix(uid) + id, JSON.stringify(doc))
    }
  }
  for (const id of keptPages) {
    if (edits.some((e) => e.workoutId === id)) continue
    keptPages.delete(id)
    deviceStore.remove(pagePrefix(uid) + id)
  }
}

async function restorePages(forUid: string) {
  const saved = await deviceStore.load(pagePrefix(forUid)).catch(() => [])
  await outbox.ready
  if (uid !== forUid) return
  for (const [key, value] of saved) {
    const id = key.slice(pagePrefix(forUid).length)
    keptPages.add(id)
    if (!value || !outbox.has(id) || qc.getQueryData(keys.workout(id))) continue
    // Old on purpose, so opening it fetches the latest.
    qc.setQueryData(keys.workout(id), withUnsaved(JSON.parse(value) as WorkoutDoc, id), { updatedAt: 1 })
  }
  keepPages()
}

/** Opens the signed-in person's line of edits, or closes it. What's on the device waits for them. */
export function openOutbox(nextUid: string | null) {
  if (nextUid === uid) return
  uid = nextUid
  stale.clear()
  keptPages.clear()
  outbox.open(nextUid)
  if (nextUid) void restorePages(nextUid)
}

/** Keeps the line moving: a connection that's back, or an app that's reopened, tries again at once. */
export function watchConnection() {
  let timer: number | undefined
  const unsubscribe = outbox.subscribe(() => {
    // After the edit has been shown, so the page kept has it.
    window.clearTimeout(timer)
    timer = window.setTimeout(keepPages, 50)
  })
  const retry = () => outbox.retry()
  const onVisible = () => document.visibilityState === 'visible' && retry()
  window.addEventListener('online', retry)
  document.addEventListener('visibilitychange', onVisible)
  return () => {
    unsubscribe()
    window.clearTimeout(timer)
    window.removeEventListener('online', retry)
    document.removeEventListener('visibilitychange', onVisible)
  }
}

