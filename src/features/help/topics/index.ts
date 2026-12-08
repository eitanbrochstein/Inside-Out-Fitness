import type { GroupId, Topic } from '../types'
import { becomingACoach } from './becoming-a-coach'
import { buildingAWorkout } from './building-a-workout'
import { clientsAndInvites } from './clients-and-invites'
import { exercisesAndMaxes } from './exercises-and-maxes'
import { faq } from './faq'
import { gettingStarted } from './getting-started'
import { homeAndNavigation } from './home-and-navigation'
import { liveSessions } from './live-sessions'
import { notifications } from './notifications'
import { oneRepMaxCalculator } from './one-rep-max-calculator'
import { percentagesAndLoads } from './percentages-and-loads'
import { planning } from './planning'
import { progress } from './progress'
import { savedAndPrograms } from './saved-and-programs'
import { settingsAndAppearance } from './settings-and-appearance'
import { templatesAndAssigning } from './templates-and-assigning'
import { trainingWithACoach } from './training-with-a-coach'
import { trainMode } from './train-mode'

export const GROUPS: { id: GroupId; label: string }[] = [
  { id: 'basics', label: 'Basics' },
  { id: 'training', label: 'Training' },
  { id: 'strength', label: 'Strength & progress' },
  { id: 'coaching', label: 'Coaching' },
  { id: 'account', label: 'Account' },
  { id: 'more', label: 'More help' },
]

/** Reading order: Previous and Next follow it, so it runs group by group in GROUPS' order. */
export const TOPICS: Topic[] = [
  gettingStarted,
  homeAndNavigation,
  buildingAWorkout,
  trainMode,
  planning,
  savedAndPrograms,
  exercisesAndMaxes,
  percentagesAndLoads,
  progress,
  oneRepMaxCalculator,
  becomingACoach,
  clientsAndInvites,
  templatesAndAssigning,
  liveSessions,
  trainingWithACoach,
  notifications,
  settingsAndAppearance,
  faq,
]

export const topicById = (id: string) => TOPICS.find((t) => t.id === id)

export const groupLabel = (id: GroupId) => GROUPS.find((g) => g.id === id)?.label ?? ''

export function neighbors(id: string): { prev?: Topic; next?: Topic } {
  const i = TOPICS.findIndex((t) => t.id === id)
  if (i < 0) return {}
  return { prev: TOPICS[i - 1], next: TOPICS[i + 1] }
}
