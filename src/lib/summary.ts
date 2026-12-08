// One-line summaries shown on collapsed exercise cards.
import { formatDistance, type DistanceUnit, type Measure } from './blocks'
import { formatNumber, formatWeight, isPercentSet, toDisplay, type LoadContext, type SetPlan } from './load'
import { formatSetTime, plural } from './format'
import { topSet } from './progress'

export interface SummarySet extends SetPlan {
  target_reps: number | null
  actual_reps: number | null
  actual_weight_kg: number | null
  completed_at: string | null
  target_seconds?: number | null
  actual_seconds?: number | null
  target_distance_m?: number | null
  actual_distance_m?: number | null
  target_rpe?: number | null
}

export type SummaryMode = 'edit' | 'train' | 'done'

export function exerciseSummary(args: {
  sets: SummarySet[]
  mode: SummaryMode
  ctx: LoadContext
  lastPerformedKg?: number | null
  /** How the sets are counted: reps (the default) or time. */
  measure?: Measure
  /** The distance column's unit, when the exercise shows one. */
  distance?: DistanceUnit | null
  /** Whether the exercise shows its RPE column: a planned RPE every set shares reads "@ RPE 8". */
  rpe?: boolean
}): string {
  const { sets, mode, ctx, lastPerformedKg, measure = 'reps', distance = null, rpe = false } = args
  const timed = measure !== 'reps'
  const n = sets.length
  if (n === 0) return 'No sets yet'

  const done = sets.filter((s) => s.completed_at)
  if (mode === 'train') return `${done.length} of ${plural(n, 'set')}`
  if (mode === 'done') {
    if (timed) {
      // The longest set, and its load when it had one.
      const best = done.reduce<SummarySet | null>((a, s) => ((s.actual_seconds ?? -1) > (a?.actual_seconds ?? -1) ? s : a), null)
      if (best?.actual_seconds == null) return done.length ? plural(done.length, 'set') : 'Not logged'
      const time = formatSetTime(best.actual_seconds)
      return `${plural(done.length, 'set')} · best ${best.actual_weight_kg == null ? time : `${formatWeight(best.actual_weight_kg, ctx.unit)} × ${time}`}`
    }
    // Distance without reps (sleds, sprints, carries): the longest, and its load when it had one.
    if (distance && done.some((s) => s.actual_distance_m != null) && done.every((s) => !s.actual_reps)) {
      const best = done.reduce<SummarySet | null>((a, s) => ((s.actual_distance_m ?? -1) > (a?.actual_distance_m ?? -1) ? s : a), null)!
      const far = formatDistance(best.actual_distance_m!, distance)
      return `${plural(done.length, 'set')} · best ${best.actual_weight_kg == null ? far : `${formatWeight(best.actual_weight_kg, ctx.unit)} × ${far}`}`
    }
    const top = topSet(done.map((s) => ({ weightKg: s.actual_weight_kg, reps: s.actual_reps ?? 0 })))
    if (!top) return 'Not logged'
    const load = top.weightKg == null ? 'bodyweight' : formatWeight(top.weightKg, ctx.unit)
    return `${plural(done.length, 'set')} · top ${load} × ${top.reps}`
  }

  const plan = planSummary(sets, ctx, lastPerformedKg, timed, distance)
  const r = sets[0].target_rpe ?? null
  return rpe && r != null && sets.every((s) => (s.target_rpe ?? null) === r) ? `${plan} @ RPE ${formatNumber(r)}` : plan
}

function planSummary(
  sets: SummarySet[],
  ctx: LoadContext,
  lastPerformedKg: number | null | undefined,
  timed: boolean,
  distance: DistanceUnit | null,
): string {
  const n = sets.length
  const target = (s: SummarySet) => (timed ? (s.target_seconds ?? null) : s.target_reps)
  const first = target(sets[0])
  const same = first != null && sets.every((s) => target(s) === first)
  let head = same ? `${n} × ${timed ? formatSetTime(first) : first}` : plural(n, 'set')
  if (distance) {
    // The same distance every set reads "4 × 20 yd", or joins the reps: "3 × 5 · 20 m".
    const d = sets[0].target_distance_m ?? null
    if (d != null && sets.every((s) => (s.target_distance_m ?? null) === d)) {
      head = sets.every((s) => target(s) == null) ? `${n} × ${formatDistance(d, distance)}` : `${head} · ${formatDistance(d, distance)}`
    }
  }

  const percents = sets.filter(isPercentSet).map((s) => s.target_percent!)
  const weights = sets.filter((s) => !isPercentSet(s) && s.target_weight_kg != null).map((s) => toDisplay(s.target_weight_kg!, ctx.unit))

  if (percents.length === 0 && weights.length === 0) {
    return lastPerformedKg == null ? head : `${head} · ${formatWeight(lastPerformedKg, ctx.unit)} last performed`
  }

  if (percents.length === n) {
    const unique = new Set(percents)
    if (unique.size === 1) return `${head} · ${formatNumber(percents[0])}%`
    if (n <= 5) return `${head} · ${percents.map((p) => `${formatNumber(p)}%`).join(' / ')}`
    return `${head} · ${formatNumber(Math.min(...percents))}–${formatNumber(Math.max(...percents))}%`
  }

  if (weights.length === n) {
    const lo = Math.min(...weights)
    const hi = Math.max(...weights)
    return `${head} · ${lo === hi ? formatNumber(lo) : `${formatNumber(lo)}–${formatNumber(hi)}`} ${ctx.unit}`
  }

  const labels = sets.flatMap((s) =>
    isPercentSet(s)
      ? [`${formatNumber(s.target_percent!)}%`]
      : s.target_weight_kg != null
        ? [formatWeight(s.target_weight_kg, ctx.unit)]
        : [],
  )
  return `${head} · ${labels.slice(0, 4).join(' / ')}${labels.length > 4 ? ' …' : ''}`
}
