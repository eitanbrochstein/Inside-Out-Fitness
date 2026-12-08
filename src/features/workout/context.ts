import { createContext, use } from 'react'
import type { BlockWithSets, ExerciseStats, MaxKind, WorkoutDoc } from '@/data/types'
import type { useCurrentMaxes } from '@/data/useMaxes'
import type { WorkoutActions } from '@/data/useWorkout'
import type { LoadContext, Rounding, Unit } from '@/lib/load'
import type { PriorBest } from '@/lib/session'
import type { SummaryMode } from '@/lib/summary'

export type Mode = 'edit' | 'train'

/**
 * How much of the plan you can change: all of it; only the targets of sets not yet logged (a coach while
 * the client trains); or none (a client on their coach's plan, or a coach reading).
 */
export type PlanAccess = 'full' | 'sets' | 'none'
/**
 * What you can log: everything; everything but a weight the coach set (a client on their coach's plan);
 * or nothing (a coach).
 */
export type LogAccess = 'full' | 'coach' | 'none'

export interface WorkoutPageState {
  doc: WorkoutDoc
  actions: WorkoutActions
  mode: Mode
  /** Someone else's workout that you only read, apart from what `plan` allows (a coach, mid-session). */
  readOnly: boolean
  plan: PlanAccess
  log: LogAccess
  /** Templates (saved workouts) have no owner max: percent sets resolve when a copy is started or assigned. */
  isTemplate: boolean
  /** Coaches call saved workouts templates and assign them to clients. */
  isCoach: boolean
  /** The owner reading a workout a coach assigned: its notes are the coach's, to read and not change. */
  notesLocked: boolean
  /** Who wrote the notes on this page, when it wasn't you: the coach, or the client on their own workout. */
  noteFrom: string | null
  /** The client's first name when you're coaching them, for prompts like "Cue for Alex". */
  clientFirstName: string | null
  statsHref: (exerciseId: string) => string
  summaryMode: SummaryMode
  units: { unit: Unit; rounding: Rounding }
  maxes: ReturnType<typeof useCurrentMaxes>
  stats: Map<string, ExerciseStats>
  expanded: Set<string>
  toggle: (blockId: string) => void
  openBlockActions: (block: BlockWithSets) => void
  openMaxSheet: (exerciseId: string, kind: MaxKind) => void
  /** An exercise's set columns: reps or time, and the optional % of max, tempo, time and distance. */
  openColumnsSheet: (block: BlockWithSets) => void
  /** Picks an exercise to pair with `block`: added below its superset, or making one with it. */
  addPaired: (block: BlockWithSets) => void
  deleteBlockWithUndo: (block: BlockWithSets) => void
  /** Starts a planned workout: its clock runs from now, and its sets can be checked off. */
  startWorkout: () => void
  /** A set's check tapped before the workout was started: points to the Start button. */
  promptStart: () => void
}

export const WorkoutPageContext = createContext<WorkoutPageState | null>(null)

export function useWorkoutPage() {
  const ctx = use(WorkoutPageContext)
  if (!ctx) throw new Error('useWorkoutPage outside WorkoutPageContext')
  return ctx
}

/** Load-math context for one exercise block. */
export function loadContextFor(state: Pick<WorkoutPageState, 'maxes' | 'units' | 'isTemplate'>, block: BlockWithSets): LoadContext {
  return {
    currentMaxKg: state.isTemplate ? null : (state.maxes.get(block.exercise_id, block.max_kind)?.value_kg ?? null),
    unit: state.units.unit,
    rounding: state.units.rounding,
  }
}

/** An exercise's best from earlier sessions, for spotting records as sets are logged. */
export function priorBest(state: Pick<WorkoutPageState, 'stats'>, exerciseId: string | null): PriorBest | undefined {
  const s = exerciseId ? state.stats.get(exerciseId) : undefined
  return s && { weightKg: s.best_weight_kg, e1rmKg: s.best_e1rm_kg, reps: s.best_reps }
}

/** Records show while training; a finished workout's come from its history instead. */
export const showsLiveRecords = (state: Pick<WorkoutPageState, 'doc' | 'isTemplate' | 'readOnly'>) =>
  state.doc.status !== 'completed' && !state.isTemplate && !state.readOnly
