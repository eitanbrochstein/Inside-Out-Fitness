import { describe, expect, it } from 'vitest'
import { searchHelp } from './search'
import { GROUPS, neighbors, TOPICS, topicById } from './topics'

const slug = /^[a-z0-9]+(-[a-z0-9]+)*$/

describe('the manual', () => {
  it('has unique, URL-safe topic ids', () => {
    const ids = TOPICS.map((t) => t.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(slug)
  })

  it('has unique, URL-safe section ids within each topic', () => {
    for (const topic of TOPICS) {
      const ids = topic.sections.map((s) => s.id)
      expect(new Set(ids).size, topic.id).toBe(ids.length)
      for (const id of ids) expect(id, topic.id).toMatch(slug)
    }
  })

  it('reads group by group, in the order the index shows them', () => {
    const order = GROUPS.map((g) => g.id)
    const seen = TOPICS.map((t) => order.indexOf(t.group))
    expect(seen.every((g) => g >= 0)).toBe(true)
    expect([...seen].sort((a, b) => a - b)).toEqual(seen)
  })

  it('keeps tile text short enough for a tile', () => {
    for (const topic of TOPICS.filter((t) => t.group !== 'more')) expect(topic.tile.length, topic.id).toBeLessThanOrEqual(20)
  })

  it('finds topics by id', () => {
    expect(topicById('train-mode')?.title).toBe('Training and logging')
    expect(topicById('nope')).toBeUndefined()
  })

  it('links each topic to the ones either side', () => {
    const first = TOPICS[0]
    const last = TOPICS[TOPICS.length - 1]
    expect(neighbors(first.id)).toEqual({ prev: undefined, next: TOPICS[1] })
    expect(neighbors(last.id)).toEqual({ prev: TOPICS[TOPICS.length - 2], next: undefined })
    expect(neighbors(TOPICS[3].id)).toEqual({ prev: TOPICS[2], next: TOPICS[4] })
    expect(neighbors('nope')).toEqual({})
  })
})

describe('searchHelp', () => {
  it('finds nothing for an empty query', () => {
    expect(searchHelp('   ', TOPICS)).toEqual([])
  })

  it('finds sections by title, keyword and topic', () => {
    expect(searchHelp('superset', TOPICS).map((h) => h.sectionId)).toContain('block-menu')
    expect(searchHelp('RPE', TOPICS).some((h) => h.topic.id === 'train-mode')).toBe(true)
    expect(searchHelp('invite', TOPICS)[0]?.sectionId).toBe('invite')
  })

  it('needs every word to match, ignoring case and accents', () => {
    expect(searchHelp('INVITE code', TOPICS).length).toBeGreaterThan(0)
    expect(searchHelp('invite zzzz', TOPICS)).toEqual([])
    expect(searchHelp('rés', [TOPICS[0]])).toEqual(searchHelp('res', [TOPICS[0]]))
  })

  it('ranks a hit in the section title above one in its keywords', () => {
    const hits = searchHelp('records', TOPICS)
    expect(hits[0].title.toLowerCase()).toContain('records')
  })
})

describe('searchHelp word matching', () => {
  it('matches other forms of a word and half-typed words', () => {
    expect(searchHelp('inviting', TOPICS).length).toBeGreaterThan(0)
    expect(searchHelp('supers', TOPICS).map((h) => h.sectionId)).toContain('block-menu')
  })
})
