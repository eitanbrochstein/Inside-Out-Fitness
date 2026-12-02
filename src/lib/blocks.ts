// What an exercise block keeps in workout_blocks.settings: the superset it belongs to, how its sets are
// measured, and which optional columns it shows. All of it rides along wherever a block is copied
// (saved, repeated, assigned, programs).
import type { Json } from './database.types'

/** Reps (the default), or time shown in seconds or minutes. Time is always stored in seconds. */
export type Measure = 'reps' | 'sec' | 'min'

export const MEASURES: Measure[] = ['reps', 'sec', 'min']
export const MEASURE_HEAD: Record<Measure, string> = { reps: 'Reps', sec: 'Sec', min: 'Min' }
export const MEASURE_NAME: Record<Measure, string> = { reps: 'Reps', sec: 'Seconds', min: 'Minutes' }

/** A distance column's unit. Distance is always stored in meters, like weights in kg. */
export type DistanceUnit = 'm' | 'yd'
export const DISTANCE_HEAD: Record<DistanceUnit, string> = { m: 'm', yd: 'yd' }
export const DISTANCE_NAME: Record<DistanceUnit, string> = { m: 'Meters', yd: 'Yards' }

export interface BlockSettings {
  /** Consecutive exercise blocks sharing a group are a superset. */
  group?: string
  measure?: Measure
  /** false hides the % of max column (accessories loaded by weight or feel). Shown when absent. */
  percent?: false
  /** A tempo column: plan only, text like "3010". */
  tempo?: true
  /** A time column beside the reps, in seconds or minutes. Only while the sets count reps. */
  time?: 'sec' | 'min'
  /** A distance column, planned and logged. */
  distance?: DistanceUnit
}

interface HasSettings {
  settings: Json
}

type JsonObject = { [key: string]: Json | undefined }
const isObject = (v: Json): v is JsonObject => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Reads settings defensively: anything unknown or malformed is ignored. */
export function blockSettings(b: HasSettings): BlockSettings {
  const s = isObject(b.settings) ? b.settings : {}
  return {
    group: typeof s.group === 'string' && s.group ? s.group : undefined,
    measure: s.measure === 'sec' || s.measure === 'min' ? s.measure : undefined,
    percent: s.percent === false ? false : undefined,
    tempo: s.tempo === true ? true : undefined,
    time: s.time === 'sec' || s.time === 'min' ? s.time : undefined,
    distance: s.distance === 'm' || s.distance === 'yd' ? s.distance : undefined,
  }
}

export const measureOf = (b: HasSettings): Measure => blockSettings(b).measure ?? 'reps'
export const isTimed = (b: HasSettings) => measureOf(b) !== 'reps'
export const groupOf = (b: HasSettings) => blockSettings(b).group ?? null

/** The columns an exercise's sets show, besides the set number and the load, which are always there. */
export interface SetColumns {
  measure: Measure
  /** The % of max column. */
  percent: boolean
  tempo: boolean
  /** The extra time column beside reps, or null. Never shown when the sets already count time. */
  time: 'sec' | 'min' | null
  distance: DistanceUnit | null
}

export function columnsOf(b: HasSettings): SetColumns {
  const s = blockSettings(b)
  const measure = s.measure ?? 'reps'
  return {
    measure,
    percent: s.percent !== false,
    tempo: !!s.tempo,
    time: measure === 'reps' ? (s.time ?? null) : null,
    distance: s.distance ?? null,
  }
}

export interface SettingsPatch {
  group?: string | null
  measure?: Measure | null
  percent?: boolean | null
  tempo?: boolean | null
  time?: 'sec' | 'min' | null
  distance?: DistanceUnit | null
}

/** The block's settings with a change applied. `null` (or a default) removes a key; other keys are kept. */
export function withSettings(b: HasSettings, patch: SettingsPatch): JsonObject {
  const next: JsonObject = { ...(isObject(b.settings) ? b.settings : {}) }
  for (const [key, value] of Object.entries(patch)) {
    const isDefault =
      value == null || (key === 'measure' && value === 'reps') || (key === 'percent' && value === true) || (key === 'tempo' && value === false)
    if (isDefault) delete next[key]
    else next[key] = value
  }
  return next
}

/** A time as typed in a set field: whole seconds, or minutes to two decimals. */
export const toTimeField = (seconds: number | null, measure: Measure) =>
  seconds == null ? null : measure === 'min' ? Math.round((seconds / 60) * 100) / 100 : seconds

/** A typed time back to seconds. */
export const fromTimeField = (value: number | null, measure: Measure) =>
  value == null ? null : Math.max(0, Math.round(measure === 'min' ? value * 60 : value))

const METERS_PER_YARD = 0.9144

/** A stored distance (meters) in the column's unit, to two decimals. */
export const toDistanceField = (meters: number | null, unit: DistanceUnit) =>
  meters == null ? null : Math.round((unit === 'yd' ? meters / METERS_PER_YARD : meters) * 100) / 100

/** A typed distance back to meters. */
export const fromDistanceField = (value: number | null, unit: DistanceUnit) =>
  value == null ? null : Math.max(0, Math.round((unit === 'yd' ? value * METERS_PER_YARD : value) * 10000) / 10000)

/** "20 yd", "400 m". */
export const formatDistance = (meters: number, unit: DistanceUnit) => `${toDistanceField(meters, unit)} ${DISTANCE_HEAD[unit]}`

/** A typed tempo, tidied: spaces trimmed, "x" for explosive written "X", at most 16 characters. Empty is none. */
export function normalizeTempo(value: string) {
  const t = value.trim().replace(/x/g, 'X').slice(0, 16)
  return t === '' ? null : t
}

interface Groupable extends HasSettings {
  id: string
  type: string
}

export type BlockUnit<B> = { kind: 'single'; key: string; block: B } | { kind: 'group'; key: string; group: string; blocks: B[] }

/**
 * The page's blocks as it shows them: single blocks, and supersets. A superset is a run of two or more
 * consecutive exercise blocks with the same group; a group id left on one block alone is ignored.
 */
export function groupBlocks<B extends Groupable>(blocks: B[]): BlockUnit<B>[] {
  const out: BlockUnit<B>[] = []
  const used = new Set<string>()
  let run: B[] = []
  let runGroup: string | null = null

  const flush = () => {
    if (runGroup && run.length >= 2) {
      const key = used.has(runGroup) ? `group:${runGroup}:${run[0].id}` : `group:${runGroup}`
      used.add(runGroup)
      out.push({ kind: 'group', key, group: runGroup, blocks: run })
    } else {
      for (const block of run) out.push({ kind: 'single', key: block.id, block })
    }
    run = []
    runGroup = null
  }

  for (const block of blocks) {
    const group = block.type === 'exercise' ? groupOf(block) : null
    if (group && group === runGroup) {
      run.push(block)
      continue
    }
    flush()
    if (group) {
      run = [block]
      runGroup = group
    } else {
      out.push({ kind: 'single', key: block.id, block })
    }
  }
  flush()
  return out
}

/** The superset a block is in, in order, or null when it stands alone. */
export function supersetOf<B extends Groupable>(blocks: B[], blockId: string): B[] | null {
  for (const unit of groupBlocks(blocks)) {
    if (unit.kind === 'group' && unit.blocks.some((b) => b.id === blockId)) return unit.blocks
  }
  return null
}

/** Block ids in order with `id` moved (or added) directly after `afterId`. */
export function orderWithAfter(ids: string[], id: string, afterId: string) {
  const rest = ids.filter((x) => x !== id)
  const at = rest.indexOf(afterId)
  return at < 0 ? [...rest, id] : [...rest.slice(0, at + 1), id, ...rest.slice(at + 1)]
}
