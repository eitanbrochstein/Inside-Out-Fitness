import type { Topic } from './types'

export interface SearchHit {
  topic: Topic
  sectionId: string
  title: string
}

/** Lowercase, no accents, and a rough English stem, so "inviting", "invites" and "invite" all meet at "invit". */
const stem = (word: string) => (word.length > 4 ? word.replace(/(ing|ed|es|s|e)$/, '') : word)

const words = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map(stem)

/** A query word matches the start of a word in the text, so half-typed words find things too. */
const has = (text: string[], word: string) => text.some((t) => t.startsWith(word))

/**
 * Finds the sections a query is about. Every word must appear in the section's title, its keywords or
 * its topic's title; a section whose own title matches ranks first, then one whose topic does.
 */
export function searchHelp(query: string, topics: Topic[]): SearchHit[] {
  const q = words(query)
  if (!q.length) return []

  const scored: { hit: SearchHit; score: number; order: number }[] = []
  for (const topic of topics) {
    const topicWords = words(topic.title)
    for (const section of topic.sections) {
      const title = words(section.title)
      const keywords = words(section.keywords ?? '')
      if (!q.every((w) => has(title, w) || has(keywords, w) || has(topicWords, w))) continue
      const score = q.reduce((n, w) => n + (has(title, w) ? 3 : 0) + (has(topicWords, w) ? 1 : 0), 0)
      scored.push({ hit: { topic, sectionId: section.id, title: section.title }, score, order: scored.length })
    }
  }
  return scored.sort((a, b) => b.score - a.score || a.order - b.order).map((s) => s.hit)
}
