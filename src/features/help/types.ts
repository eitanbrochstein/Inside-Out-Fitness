import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

export type GroupId = 'basics' | 'training' | 'strength' | 'coaching' | 'account' | 'more'

export interface HelpSection {
  /** The anchor: /help/<topic>#<id>. */
  id: string
  title: string
  /** Extra words people might search for that aren't in the title. */
  keywords?: string
  body: ReactNode
}

/** A screenshot in src/assets/manual, as the capture script measured it. Marks are % of its width and height. */
export interface ShotInfo {
  src: string
  w: number
  h: number
  marks: readonly { x: number; y: number }[]
}

export interface Topic {
  id: string
  group: GroupId
  title: string
  /** One sentence, shown under the topic's title. */
  summary: string
  /** A few words for its tile on the index, which has room for about 20 characters. */
  tile: string
  icon: LucideIcon
  sections: HelpSection[]
}
