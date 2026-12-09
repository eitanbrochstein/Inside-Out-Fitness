import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Outbox, type DeviceStore, type Edit, type OutboxDeps } from './outbox'

const memoryStore = (data = new Map<string, string>()) => {
  const store: DeviceStore = {
    load: async (prefix) => [...data].filter(([k]) => k.startsWith(prefix)),
    set: (k, v) => {
      data.set(k, v)
      return true
    },
    has: (k) => data.has(k),
    remove: (k) => void data.delete(k),
  }
  return { store, data }
}

// Edits here are { row, needs? }: what they change, and what they rely on.
interface Vars {
  row: string
  needs?: string[]
}
const OFFLINE = new Error('offline')
const REFUSED = new Error('refused')
const LOST = new Error('lost')

function setup(send: (row: string, edit: Edit) => void | Promise<void>, data?: Map<string, string>) {
  const { store, data: kept } = memoryStore(data)
  const sent: string[] = []
  const lost: string[] = []
  const deps: OutboxDeps = {
    store,
    send: async (edit) => {
      await send((edit.vars as Vars).row, edit)
      sent.push((edit.vars as Vars).row)
    },
    judge: (e) => (e === OFFLINE ? 'offline' : e === LOST ? 'lost' : 'refused'),
    links: ({ vars }) => ({ touches: [(vars as Vars).row], needs: [(vars as Vars).row, ...((vars as Vars).needs ?? [])] }),
    onSent: () => {},
    onLost: (edit) => lost.push((edit.vars as Vars).row),
  }
  const box = new Outbox(deps)
  const add = (row: string, needs?: string[], workoutId = 'w') => box.add({ kind: 'k', workoutId, ownerId: 'o', guarded: false, vars: { row, needs } })
  const waiting = () => box.getState().edits.map((e) => (e.vars as Vars).row)
  return { box, add, sent, lost, kept, waiting }
}

const settle = () => vi.advanceTimersByTimeAsync(0)

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

describe('Outbox', () => {
  it('sends edits one at a time, in the order they were made, and then forgets them', async () => {
    let active = 0
    const t = setup(async () => {
      expect(++active).toBe(1)
      await new Promise((r) => setTimeout(r, 10))
      active--
    })
    t.box.open('me')
    t.add('a')
    t.add('b')
    t.add('a')
    expect(t.kept.size).toBe(3)
    await vi.advanceTimersByTimeAsync(50)
    expect(t.sent).toEqual(['a', 'b', 'a'])
    expect(t.kept.size).toBe(0)
    expect(t.box.getState()).toMatchObject({ edits: [], offline: false })
  })

  it('keeps everything while offline and sends it in order once the connection is back', async () => {
    let online = false
    const t = setup(() => {
      if (!online) throw OFFLINE
    })
    t.box.open('me')
    t.add('a')
    t.add('b')
    await settle()
    expect(t.box.getState().offline).toBe(true)
    expect(t.waiting()).toEqual(['a', 'b'])
    expect(t.kept.size).toBe(2)
    expect(t.box.sending()).toBe(false)
    online = true
    t.box.retry()
    await settle()
    expect(t.sent).toEqual(['a', 'b'])
    expect(t.box.getState().offline).toBe(false)
  })

  it('tries again by itself', async () => {
    let online = false
    const t = setup(() => {
      if (!online) throw OFFLINE
    })
    t.box.open('me')
    t.add('a')
    await settle()
    online = true
    await vi.advanceTimersByTimeAsync(2000)
    expect(t.sent).toEqual(['a'])
  })

  it('picks up where a closed app left off, for the same person only', async () => {
    const data = new Map<string, string>()
    const first = setup(() => Promise.reject(OFFLINE), data)
    first.box.open('me')
    first.add('a')
    first.add('b')
    await settle()

    const other = setup(() => {}, data)
    other.box.open('someone else')
    await settle()
    expect(other.sent).toEqual([])

    const later = setup(() => {}, data)
    later.box.open('me')
    later.add('c')
    await settle()
    expect(later.sent).toEqual(['a', 'b', 'c'])
    expect(data.size).toBe(0)
  })

  it('holds a refused edit and what builds on it, and lets the rest through', async () => {
    let fixed = false
    const t = setup((row) => {
      if (row === 'exercise' && !fixed) throw REFUSED
    })
    t.box.open('me')
    t.add('exercise')
    t.add('block', ['exercise'])
    t.add('set', ['block'])
    t.add('other')
    await settle()
    expect(t.sent).toEqual(['other'])
    expect(t.waiting()).toEqual(['exercise', 'block', 'set'])
    expect(t.box.getState().stuck.size).toBe(3)

    // A later edit doesn't knock on the same closed door, and can't overtake one to the same row.
    t.add('block')
    await settle()
    expect(t.sent).toEqual(['other'])

    fixed = true
    t.box.retry()
    await settle()
    expect(t.sent).toEqual(['other', 'exercise', 'block', 'set', 'block'])
    expect(t.kept.size).toBe(0)
  })

  it('drops an edit that can no longer apply, says so, and goes on', async () => {
    const t = setup((row) => {
      if (row === 'a') throw LOST
    })
    t.box.open('me')
    t.add('a')
    t.add('b')
    await settle()
    expect(t.lost).toEqual(['a'])
    expect(t.sent).toEqual(['b'])
    expect(t.kept.size).toBe(0)
  })

  it("doesn't send what another tab already has", async () => {
    let online = false
    const t = setup(() => {
      if (!online) throw OFFLINE
    })
    t.box.open('me')
    t.add('a')
    t.add('b')
    await settle()
    for (const [k, v] of t.kept) if (v.includes('"row":"a"')) t.kept.delete(k)
    online = true
    t.box.retry()
    await settle()
    expect(t.sent).toEqual(['b'])
    expect(t.waiting()).toEqual([])
  })

  it('still saves when the device has no room', async () => {
    const t = setup(() => {})
    const { store } = memoryStore()
    Object.assign((t.box as unknown as { deps: OutboxDeps }).deps, { store: { ...store, set: () => false } })
    t.box.open('me')
    t.add('a')
    await settle()
    expect(t.sent).toEqual(['a'])
  })

  it('forgets a deleted workout, and points edits at another row when told', async () => {
    const t = setup(() => Promise.reject(OFFLINE))
    t.box.open('me')
    t.add('a', [], 'w1')
    t.add('b', ['old-id'], 'w2')
    await settle()
    t.box.forget('w1')
    expect(t.waiting()).toEqual(['b'])
    t.box.swapId('old-id', 'new-id')
    expect((t.box.getState().edits[0].vars as Vars).needs).toEqual(['new-id'])
    expect([...t.kept.values()].join()).toContain('new-id')
    expect([...t.kept.values()].join()).not.toContain('old-id')
  })
})
