// Edits on their way to the server. Each one is written to the device before it's sent and stays there
// until the server has it, so a dead connection, a refusal or a closed app never loses one. They go in the
// order they were made. One the server turns down waits, along with whatever builds on it, and the rest
// carry on. What the edits are and how they're sent is src/data/workoutQueue.ts's business.

/**
 * The server can't copy a workout as it's shown here yet: edits to it are still on this device. Thrown
 * before anything the server makes from a workout (going live, assigning, scheduling a saved one).
 */
export class NotUploadedError extends Error {
  title: string
  constructor(title: string) {
    super(`${title} has changes that haven't uploaded yet`)
    this.title = title
  }
}

export interface Edit {
  id: string
  /** Its place in line. */
  seq: number
  kind: string
  /** The workout it belongs to; null for one that belongs to none (an exercise made on its own page). */
  workoutId: string | null
  /** Whose lists it changes. */
  ownerId: string
  /** The database may turn it down by rule (a coach on a client's workout): see LockedError. */
  guarded: boolean
  vars: unknown
  /** When it was made, which may be long before it's sent. */
  at: string
}

/** Where edits wait between visits. `set` says whether it was written: storage can be full or blocked. */
export interface DeviceStore {
  load: (prefix: string) => Promise<[key: string, value: string][]>
  set: (key: string, value: string) => boolean
  /** False once another tab has sent it: tabs share the storage, but each keeps its own line. */
  has: (key: string) => boolean
  remove: (key: string) => void
}

/** offline: it never got there, so stop and try again. lost: it can't apply any more. refused: keep it, try later. */
export type Verdict = 'offline' | 'lost' | 'refused'

export interface OutboxDeps {
  store: DeviceStore
  /** Writes one edit, or throws. It may run twice for the same edit, when the first answer never arrived. */
  send: (edit: Edit) => Promise<void>
  judge: (error: unknown) => Verdict
  /** What an edit changes, and what must be saved before it can be. */
  links: (edit: Edit) => { touches: string[]; needs: string[] }
  onSent: (edit: Edit) => void
  onLost: (edit: Edit, error: unknown) => void
}

export interface OutboxState {
  edits: readonly Edit[]
  /** The last try didn't reach the server. */
  offline: boolean
  /** Edits the server turned down, and those waiting for them. */
  stuck: ReadonlySet<string>
}

const EMPTY: OutboxState = { edits: [], offline: false, stuck: new Set() }

const OFFLINE_RETRY_S = [2, 4, 8, 15, 30, 60]
const STUCK_RETRY_S = 5 * 60

const prefixFor = (uid: string) => `unsaved:${uid}:`

export class Outbox {
  /** Resolves once what an earlier visit left behind is back in line. */
  ready: Promise<void> = Promise.resolve()
  private uid: string | null = null
  private edits: readonly Edit[] = []
  private stuck = new Set<string>()
  private stored = new Set<string>()
  private offline = false
  private running = false
  private again = false
  private failures = 0
  private lastSeq = 0
  private timer: ReturnType<typeof setTimeout> | undefined
  private listeners = new Set<() => void>()
  private state = EMPTY
  private deps: OutboxDeps

  constructor(deps: OutboxDeps) {
    this.deps = deps
  }

  /** Opens someone's line, with anything left from before, or none (signed out). What's on the device stays. */
  open(uid: string | null) {
    if (uid === this.uid) return
    clearTimeout(this.timer)
    this.uid = uid
    this.edits = []
    this.stuck = new Set()
    this.stored = new Set()
    this.offline = false
    this.failures = 0
    this.publish()
    this.ready = uid ? this.load(uid) : Promise.resolve()
  }

  private async load(uid: string) {
    const saved = await this.deps.store.load(prefixFor(uid)).catch(() => [])
    if (this.uid !== uid) return
    const earlier = saved.flatMap(([, value]) => {
      try {
        return [JSON.parse(value) as Edit]
      } catch {
        return []
      }
    })
    const made = this.edits
    const left = earlier.filter((e) => !made.some((m) => m.id === e.id)).sort((a, b) => a.seq - b.seq)
    for (const e of left) this.stored.add(e.id)
    this.lastSeq = Math.max(this.lastSeq, ...left.map((e) => e.seq))
    // Edits made while these were loading come after them, whatever the clock said.
    const after = made.map((e) => ({ ...e, seq: ++this.lastSeq }))
    for (const e of after) this.write(e)
    this.edits = [...left, ...after]
    this.publish()
    if (this.edits.length) this.flush()
  }

  add(fields: Omit<Edit, 'id' | 'seq' | 'at'>): Edit {
    const now = Date.now()
    // The clock keeps the order across visits; counting on from the last keeps it within a millisecond.
    this.lastSeq = Math.max(now, this.lastSeq + 1)
    const edit: Edit = { ...fields, id: crypto.randomUUID(), seq: this.lastSeq, at: new Date(now).toISOString() }
    this.edits = [...this.edits, edit]
    this.write(edit)
    this.publish()
    this.flush()
    return edit
  }

  /** Sends what's waiting, apart from what the server already turned down. */
  flush() {
    if (this.running || !this.uid) return
    this.running = true
    void this.run()
  }

  /** Tries everything again, what was turned down included. */
  retry() {
    if (!this.edits.length) return
    this.stuck = new Set()
    if (this.running) this.again = true
    else this.flush()
  }

  /** Drops a workout's edits: the workout itself is gone. */
  forget(workoutId: string) {
    this.drop(this.edits.filter((e) => e.workoutId === workoutId))
  }

  /** Drops the edits `match` picks out of those the server turned down. */
  forgetStuck(match: (edit: Edit) => boolean) {
    this.drop(this.edits.filter((e) => this.stuck.has(e.id) && match(e)))
  }

  /** Drops everything, on the device too: the account is gone. */
  clear() {
    this.drop(this.edits)
  }

  /** Points every waiting edit at another row: the server already had one under a different id. */
  swapId(from: string, to: string) {
    this.edits = this.edits.map((e) => {
      const json = JSON.stringify(e)
      if (!json.includes(from)) return e
      const next = JSON.parse(json.replaceAll(from, to)) as Edit
      this.write(next)
      return next
    })
    this.publish()
  }

  has(workoutId: string) {
    return this.edits.some((e) => e.workoutId === workoutId)
  }

  /** A pass through the line is under way (sending, or finding out it can't). */
  get busy() {
    return this.running
  }

  /** Whether edits (to one workout, or any) are going out now, rather than waiting for something. */
  sending(workoutId?: string) {
    return (
      this.running && !this.offline && this.edits.some((e) => (!workoutId || e.workoutId === workoutId) && !this.stuck.has(e.id))
    )
  }

  getState = () => this.state

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private async run() {
    clearTimeout(this.timer)
    await this.ready
    const uid = this.uid
    const tried = new Set<string>()
    const held = new Set<string>()
    let unreachable = false
    while (this.uid === uid && !unreachable) {
      // Looked up each time: edits made meanwhile join the end of the line.
      const edit = this.edits.find((e) => !tried.has(e.id))
      if (!edit) break
      tried.add(edit.id)
      const { touches, needs } = this.deps.links(edit)
      const hold = () => {
        this.stuck.add(edit.id)
        for (const t of touches) held.add(t)
      }
      if (this.stuck.has(edit.id) || needs.some((n) => held.has(n))) {
        hold()
        continue
      }
      try {
        if (!this.sentElsewhere(edit)) await this.deps.send(edit)
        if (this.uid !== uid) break
        this.offline = false
        this.failures = 0
        this.drop([edit])
        this.deps.onSent(edit)
      } catch (error) {
        if (this.uid !== uid) break
        if (!this.edits.some((e) => e.id === edit.id)) continue // dropped while it was on its way
        const verdict = this.deps.judge(error)
        if (verdict === 'offline') unreachable = true
        else if (verdict === 'refused') hold()
        else {
          this.drop([edit])
          this.deps.onLost(edit, error)
        }
      }
    }
    this.running = false
    if (this.uid !== uid) return this.flush()
    this.offline = unreachable
    if (this.again && !unreachable) {
      this.again = false
      return this.flush()
    }
    this.again = false
    this.publish()
    this.schedule()
  }

  private schedule() {
    if (!this.edits.length) return
    const seconds = this.offline ? OFFLINE_RETRY_S[Math.min(this.failures++, OFFLINE_RETRY_S.length - 1)] : STUCK_RETRY_S
    this.timer = setTimeout(() => this.retry(), seconds * 1000)
  }

  private sentElsewhere = (edit: Edit) => this.stored.has(edit.id) && !this.deps.store.has(this.keyOf(edit))

  private keyOf = (edit: Edit) => prefixFor(this.uid!) + edit.id

  private write(edit: Edit) {
    if (this.deps.store.set(this.keyOf(edit), JSON.stringify(edit))) this.stored.add(edit.id)
  }

  private drop(edits: readonly Edit[]) {
    if (!edits.length) return
    const ids = new Set(edits.map((e) => e.id))
    for (const e of edits) {
      this.deps.store.remove(this.keyOf(e))
      this.stored.delete(e.id)
      this.stuck.delete(e.id)
    }
    this.edits = this.edits.filter((e) => !ids.has(e.id))
    // What was waiting for these may be free to go now; until a pass says so, it keeps its place.
    this.publish()
  }

  private publish() {
    // While a pass runs, trouble it hasn't got past yet still shows, so a retry doesn't blink it away.
    const waiting = new Set(this.edits.map((e) => e.id))
    const stuck = this.running ? new Set([...this.state.stuck, ...this.stuck]) : this.stuck
    this.state = this.edits.length
      ? { edits: this.edits, offline: this.offline, stuck: new Set([...stuck].filter((id) => waiting.has(id))) }
      : EMPTY
    for (const l of this.listeners) l()
  }
}
