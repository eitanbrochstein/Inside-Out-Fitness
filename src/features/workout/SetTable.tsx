import { useState, type CSSProperties, type ReactNode } from 'react'
import { Check, ChevronDown, Metronome, Plus, Trophy, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { toast } from 'sonner'
import type { BlockWithSets, WorkoutSet } from '@/data/types'
import { copyPlan, newSetRow } from '@/data/useWorkout'
import {
  columnsOf,
  DISTANCE_HEAD,
  DISTANCE_NAME,
  fromDistanceField,
  fromTimeField,
  MEASURE_HEAD,
  MEASURE_NAME,
  normalizeRpe,
  normalizeTempo,
  toDistanceField,
  toTimeField,
  type Measure,
  type SetColumns,
} from '@/lib/blocks'
import { formatSetTime } from '@/lib/format'
import { success, tick } from '@/lib/haptics'
import {
  formatNumber,
  freezeSet,
  fromDisplay,
  isPercentSet,
  percentLoad,
  plannedLoadKg,
  toDisplay,
  type LoadContext,
} from '@/lib/load'
import { blockRecords, type RecordKind } from '@/lib/session'
import { Button } from '@/ui/Button'
import { cn } from '@/ui/cn'
import { ease, spring } from '@/ui/motion'
import { NumberField } from '@/ui/NumberField'
import { loadContextFor, priorBest, showsLiveRecords, useWorkoutPage } from './context'

const headCls = 'text-micro font-semibold uppercase text-faint'

// The middle columns of a set row, in order. Set number before them, the remove or done button after.
type EditCol = 'main' | 'time' | 'distance' | 'percent' | 'load' | 'tempo' | 'rpe'
type TrainCol = 'target' | 'weight' | 'main' | 'time' | 'distance' | 'rpe'

const when = <C,>(on: unknown, col: C): C[] => (on ? [col] : [])

function editCols(c: SetColumns): EditCol[] {
  return ['main', ...when(c.time, 'time'), ...when(c.distance, 'distance'), ...when(c.percent, 'percent'), ...when(c.load, 'load'), ...when(c.tempo, 'tempo'), ...when(c.rpe, 'rpe')] as EditCol[]
}
function trainCols(c: SetColumns): TrainCol[] {
  return ['target', ...when(c.load, 'weight'), 'main', ...when(c.time, 'time'), ...when(c.distance, 'distance'), ...when(c.rpe, 'rpe')] as TrainCol[]
}

// Tempo needs room for four characters ("31X1"); a percent, a time and an RPE rarely run past three.
const EDIT_WIDTH: Record<EditCol, string> = { main: '1fr', time: '0.95fr', distance: '1fr', percent: '0.9fr', load: '1.25fr', tempo: '1.4fr', rpe: '0.9fr' }
const TRAIN_WIDTH: Record<TrainCol, string> = { target: '1.3fr', weight: '1fr', main: '0.8fr', time: '0.8fr', distance: '0.9fr', rpe: '0.8fr' }

/** A row's grid: fixed ends, flexible middle. More columns sit closer together. */
function gridStyle<C extends string>(cols: C[], widths: Record<C, string>, first: string, last: string): CSSProperties {
  return { gridTemplateColumns: [first, ...cols.map((c) => `minmax(0,${widths[c]})`), last].join(' ') }
}
const gapFor = (n: number) => (n >= 6 ? 'gap-1' : n >= 5 ? 'gap-1.5' : 'gap-2')
// With five or more middle columns the fields shed padding and a size so three digits still fit.
const denseField = (n: number) => (n >= 5 ? 'px-0.5 text-subhead' : '')

const show = (kg: number | null, ctx: LoadContext) => (kg == null ? null : toDisplay(kg, ctx.unit))

const RECORD_LABEL: Record<RecordKind, string> = { weight: 'heaviest yet', e1rm: 'best estimated 1RM', reps: 'most reps' }

export function SetTable({ block }: { block: BlockWithSets }) {
  const page = useWorkoutPage()
  const ctx = loadContextFor(page, block)
  const perHand = block.exercise?.load_basis === 'per_hand'
  const unitHead = `${ctx.unit}${perHand ? ' / hand' : ''}`
  const maxHead = block.max_kind === 'training_max' ? '% TM' : '% 1RM'
  const columns = columnsOf(block)
  const { measure } = columns
  const sets = block.workout_sets

  const addSet = () => {
    const last = sets.at(-1)
    page.actions.addSet.mutate(
      newSetRow({
        block_id: block.id,
        owner_id: page.doc.owner_id,
        position: (last?.position ?? -1) + 1,
        ...(last ? copyPlan(last) : {}),
      }),
    )
  }

  const records = showsLiveRecords(page) ? blockRecords(sets, priorBest(page, block.exercise_id)) : new Map<string, RecordKind>()

  if (page.mode === 'edit') {
    const cols = editCols(columns)
    const grid = { className: cn('grid items-center', gapFor(cols.length)), style: gridStyle(cols, EDIT_WIDTH, '28px', '32px') }
    const head: Record<EditCol, ReactNode> = {
      main:
        page.plan !== 'full' ? (
          <span className={cn(headCls, 'text-center')}>{MEASURE_HEAD[measure]}</span>
        ) : (
        <button
          type="button"
          onClick={() => page.openColumnsSheet(block)}
          aria-label={`Sets count ${MEASURE_NAME[measure].toLowerCase()}. Change columns`}
          className={cn(headCls, 'flex h-6 items-center justify-center gap-0.5 text-accent-text active:opacity-60')}
        >
          {MEASURE_HEAD[measure]}
          <ChevronDown className="size-3" strokeWidth={3} />
        </button>
        ),
      time: <span className={cn(headCls, 'text-center')}>{MEASURE_HEAD[columns.time ?? 'sec']}</span>,
      distance: <span className={cn(headCls, 'text-center')}>{DISTANCE_HEAD[columns.distance ?? 'm']}</span>,
      percent: <span className={cn(headCls, 'text-center')}>{maxHead}</span>,
      load: <span className={cn(headCls, 'truncate text-center')}>{unitHead}</span>,
      tempo: <span className={cn(headCls, 'text-center')}>Tempo</span>,
      rpe: <span className={cn(headCls, 'text-center')}>RPE</span>,
    }
    return (
      <div>
        <div className={cn(grid.className, 'mb-1.5 px-1')} style={grid.style}>
          <span className={headCls}>Set</span>
          {cols.map((c) => (
            <span key={c} className="flex min-w-0 justify-center">
              {head[c]}
            </span>
          ))}
          <span />
        </div>
        <ul className="flex flex-col gap-1.5">
          <AnimatePresence initial={false}>
            {sets.map((s, i) => (
              <motion.li
                key={s.id}
                layout="position"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2, ease }}
              >
                <SetRowEdit set={s} index={i} ctx={ctx} columns={columns} cols={cols} grid={grid} />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        {page.plan === 'full' && (
          <Button variant="secondary" block className="mt-3" onClick={addSet}>
            <Plus className="size-[18px]" strokeWidth={2.4} /> Add Set
          </Button>
        )}
      </div>
    )
  }

  const cols = trainCols(columns)
  const grid = { className: cn('grid items-center', gapFor(cols.length)), style: gridStyle(cols, TRAIN_WIDTH, '24px', '44px') }
  const head: Record<TrainCol, string> = {
    target: 'Target',
    weight: unitHead,
    main: MEASURE_HEAD[measure],
    time: MEASURE_HEAD[columns.time ?? 'sec'],
    distance: DISTANCE_HEAD[columns.distance ?? 'm'],
    rpe: 'RPE',
  }
  return (
    <div>
      <div className={cn(grid.className, 'mb-1.5 px-1')} style={grid.style}>
        <span className={headCls}>Set</span>
        {cols.map((c) => (
          <span key={c} className={cn(headCls, 'truncate', c !== 'target' && 'text-center')}>
            {head[c]}
          </span>
        ))}
        <span />
      </div>
      <ul className="flex flex-col gap-1.5">
        {sets.map((s, i) => (
          <li key={s.id}>
            <SetRowTrain set={s} index={i} ctx={ctx} block={block} columns={columns} cols={cols} grid={grid} record={records.get(s.id)} />
          </li>
        ))}
      </ul>
      {sets.length === 0 && (
        <p className="py-3 text-center text-subhead text-muted">{page.plan === 'full' ? 'No sets planned. Switch to Edit to add some.' : 'No sets planned.'}</p>
      )}
    </div>
  )
}

const timeLabel = (measure: Measure) => (measure === 'min' ? 'minutes' : 'seconds')

interface Grid {
  className: string
  style: CSSProperties
}

function SetRowEdit({
  set,
  index,
  ctx,
  columns,
  cols,
  grid,
}: {
  set: WorkoutSet
  index: number
  ctx: LoadContext
  columns: SetColumns
  cols: EditCol[]
  grid: Grid
}) {
  const { actions, isTemplate, plan } = useWorkoutPage()
  const update = (patch: Parameters<typeof actions.updateSet.mutate>[0]['patch']) => actions.updateSet.mutate({ id: set.id, patch })
  const planned = plannedLoadKg(set, ctx)
  const percent = isPercentSet(set)
  const { measure } = columns
  const dense = denseField(cols.length)
  const n = index + 1
  // A coach adjusting a workout the client is training changes only the sets not yet logged.
  const live = plan === 'sets'
  const locked = live && !!set.completed_at

  const setPercent = (value: number | null) => {
    if (value == null || value <= 0) {
      // Clearing the % keeps the computed load as a typed load.
      update({ target_percent: null, target_weight_kg: planned, basis_max_kg: null, prescribed_load_kg: null })
      return
    }
    const pct = Math.min(value, 150)
    if (live) {
      // A set logged and then undone may still hold what it froze: the new % is frozen when it's logged again.
      update({ target_percent: pct, target_weight_kg: null, basis_max_kg: null, prescribed_load_kg: null })
      return
    }
    // A frozen set recalculates from the max it was frozen with, never the current one.
    const prescribed = set.basis_max_kg != null ? (percentLoad({ ...ctx, maxKg: set.basis_max_kg, percent: pct })?.kg ?? null) : null
    update({ target_percent: pct, target_weight_kg: null, prescribed_load_kg: prescribed })
  }

  const setLoad = (value: number | null) =>
    update({ target_weight_kg: value == null ? null : fromDisplay(value, ctx.unit), target_percent: null, basis_max_kg: null, prescribed_load_kg: null })


  const remove = () => {
    actions.deleteSet.mutate(set)
    toast('Set removed', { action: { label: 'Undo', onClick: () => actions.restoreSet.mutate(set) }, duration: 6000 })
  }

  const cell: Record<EditCol, ReactNode> = {
    main:
      measure === 'reps' ? (
        <NumberField
          key="reps"
          aria-label={`Set ${n} reps`}
          decimals={false}
          value={set.target_reps}
          placeholder="–"
          disabled={locked}
          onCommit={(v) => update({ target_reps: v })}
          className={dense}
        />
      ) : (
        <NumberField
          key={measure}
          aria-label={`Set ${n} ${timeLabel(measure)}`}
          decimals={measure === 'min'}
          value={toTimeField(set.target_seconds, measure)}
          placeholder="–"
          disabled={locked}
          onCommit={(v) => update({ target_seconds: fromTimeField(v, measure) })}
          className={dense}
        />
      ),
    time: columns.time && (
      <NumberField
        key={`time-${columns.time}`}
        aria-label={`Set ${n} ${timeLabel(columns.time)}`}
        decimals={columns.time === 'min'}
        value={toTimeField(set.target_seconds, columns.time)}
        placeholder="–"
        disabled={locked}
        onCommit={(v) => update({ target_seconds: fromTimeField(v, columns.time!) })}
        className={dense}
      />
    ),
    distance: columns.distance && (
      <NumberField
        key={`distance-${columns.distance}`}
        aria-label={`Set ${n} distance in ${DISTANCE_NAME[columns.distance].toLowerCase()}`}
        value={toDistanceField(set.target_distance_m, columns.distance)}
        placeholder="–"
        disabled={locked}
        onCommit={(v) => update({ target_distance_m: fromDistanceField(v, columns.distance!) })}
        className={dense}
      />
    ),
    percent: (
      <NumberField
        aria-label={`Set ${n} percent of max`}
        value={set.target_percent}
        placeholder="–"
        disabled={locked}
        onCommit={setPercent}
        className={cn(dense, !percent && 'text-faint')}
      />
    ),
    load: (
      <NumberField
        aria-label={`Set ${n} load`}
        value={show(planned, ctx)}
        placeholder={percent ? (isTemplate ? 'auto' : '—') : '–'}
        disabled={locked}
        onCommit={setLoad}
        className={cn('font-semibold', dense, percent && 'border-transparent bg-transparent bg-none shadow-none')}
      />
    ),
    tempo: (
      <TempoField aria-label={`Set ${n} tempo`} value={set.target_tempo} disabled={locked} onCommit={(t) => update({ target_tempo: t })} className={dense} />
    ),
    rpe: (
      <NumberField
        aria-label={`Set ${n} RPE`}
        value={set.target_rpe}
        placeholder="–"
        disabled={locked}
        onCommit={(v) => update({ target_rpe: normalizeRpe(v) })}
        className={dense}
      />
    ),
  }

  return (
    <div className={cn(grid.className, 'rounded-tile bg-(--glass-control) px-1 py-1')} style={grid.style}>
      <span className="pl-1 text-callout font-bold tabular-nums">{n}</span>
      {cols.map((c) => (
        <span key={c} className="min-w-0">
          {cell[c]}
        </span>
      ))}
      {plan === 'full' ? (
        <button
          type="button"
          aria-label={`Remove set ${n}`}
          onClick={remove}
          className="flex size-8 items-center justify-center rounded-full text-faint transition active:scale-90 active:bg-(--glass-press)"
        >
          <X className="size-4" />
        </button>
      ) : locked ? (
        <Check aria-label={`Set ${n} logged`} className="mx-auto size-4 text-success" strokeWidth={2.8} />
      ) : (
        <span />
      )}
    </div>
  )
}

/** A set's tempo, typed freely ("3010", "31X1", "2-1-2"). Commits on blur or Enter, like NumberField. */
function TempoField({
  value,
  onCommit,
  className,
  disabled,
  'aria-label': ariaLabel,
}: {
  value: string | null
  onCommit: (value: string | null) => void
  className?: string
  disabled?: boolean
  'aria-label': string
}) {
  const [draft, setDraft] = useState(value ?? '')
  const [focused, setFocused] = useState(false)
  const [edited, setEdited] = useState(false)
  const [synced, setSynced] = useState(value)
  if (!focused && value !== synced) {
    setSynced(value)
    setDraft(value ?? '')
  }
  // Like NumberField: only a typed change commits, so passing through never writes back a stale value.
  const commit = () => {
    if (!edited) {
      setDraft(value ?? '')
      return
    }
    const next = normalizeTempo(draft)
    setDraft(next ?? '')
    if (next !== value) onCommit(next)
  }
  return (
    <input
      type="text"
      aria-label={ariaLabel}
      inputMode="text"
      autoCapitalize="characters"
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      enterKeyHint="done"
      maxLength={16}
      placeholder="–"
      disabled={disabled}
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value)
        setEdited(true)
      }}
      onFocus={(e) => {
        setFocused(true)
        setEdited(false)
        e.target.select()
      }}
      onBlur={() => {
        setFocused(false)
        setEdited(false)
        commit()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
      }}
      className={cn(
        'glass-field h-11 w-full min-w-0 rounded-field px-2 text-center tabular-nums disabled:border-transparent disabled:bg-transparent disabled:bg-none disabled:shadow-none',
        className,
      )}
    />
  )
}

function SetRowTrain({
  set,
  index,
  ctx,
  block,
  columns,
  cols,
  grid,
  record,
}: {
  set: WorkoutSet
  index: number
  ctx: LoadContext
  block: BlockWithSets
  columns: SetColumns
  cols: TrainCol[]
  grid: Grid
  record: RecordKind | undefined
}) {
  const { measure } = columns
  const timed = measure !== 'reps'
  const page = useWorkoutPage()
  const { actions, doc, readOnly } = page
  const stats = block.exercise_id ? page.stats.get(block.exercise_id) : undefined
  const planned = plannedLoadKg(set, ctx)
  // On a coach's plan the weight is theirs: it's logged as planned. A set they left without one takes what was lifted.
  const weightFixed = page.log === 'coach' && planned != null
  const hintKg = planned ?? stats?.last_weight_kg ?? null
  const done = !!set.completed_at
  // Sets are checked off once the workout has been started with its Start button; until then the check
  // only points there. The fields stay open, so weights can be filled in ahead of time.
  const locked = !done && doc.status === 'planned'
  const bodyweight = block.exercise?.equipment === 'bodyweight'
  const dense = denseField(cols.length)
  const n = index + 1

  const loggedKg = set.actual_weight_kg
  const differs = (target: number | null, actual: number | null) => target != null && actual !== target
  const deviates =
    done &&
    ((timed
      ? differs(set.target_seconds, set.actual_seconds)
      : differs(set.target_reps, set.actual_reps) || (planned != null && loggedKg != null && Math.abs(loggedKg - planned) > 0.01)) ||
      (!!columns.time && differs(set.target_seconds, set.actual_seconds)) ||
      (!!columns.distance && set.target_distance_m != null && set.actual_distance_m != null && Math.abs(set.actual_distance_m - set.target_distance_m) > 0.01))

  const update = (patch: Parameters<typeof actions.updateSet.mutate>[0]['patch']) => actions.updateSet.mutate({ id: set.id, patch })

  const toggleDone = () => {
    if (done) {
      tick()
      update({ completed_at: null })
      return
    }
    // A timed set logs its time; reps stay untouched, so they never count toward reps or records. The
    // optional time and distance columns log alongside, from the plan unless something else was typed.
    const logged = {
      completed_at: new Date().toISOString(),
      actual_weight_kg: set.actual_weight_kg ?? hintKg,
      ...(timed ? { actual_seconds: set.actual_seconds ?? set.target_seconds } : { actual_reps: set.actual_reps ?? set.target_reps }),
      ...(columns.time ? { actual_seconds: set.actual_seconds ?? set.target_seconds } : {}),
      ...(columns.distance ? { actual_distance_m: set.actual_distance_m ?? set.target_distance_m } : {}),
    }
    // A record gets a stronger buzz than an ordinary set.
    const live = showsLiveRecords(page)
    const isRecord =
      live && blockRecords(block.workout_sets.map((s) => (s.id === set.id ? { ...s, ...logged } : s)), priorBest(page, block.exercise_id)).has(set.id)
    if (isRecord) success()
    else tick()
    update({ ...logged, ...freezeSet(set, ctx) })
  }

  const amount = timed ? (set.target_seconds != null ? formatSetTime(set.target_seconds) : null) : set.target_reps != null ? `${set.target_reps}` : null
  const target =
    amount == null && planned == null && set.target_percent == null
      ? null
      : [
          amount,
          planned != null ? formatNumber(toDisplay(planned, ctx.unit)) : set.target_percent != null ? `${formatNumber(set.target_percent)}%` : null,
        ]
          .filter(Boolean)
          .join(' × ') || null
  // The tempo has no column to log into, so it rides under the target. Planned time and distance show in
  // their own fields as placeholders.
  const tempo = columns.tempo && set.target_tempo ? set.target_tempo : null

  const cell: Record<TrainCol, ReactNode> = {
    target: (
      <span className={cn('flex min-w-0 flex-col text-subhead tabular-nums', deviates ? 'text-warn' : 'text-muted')}>
        {(target || !tempo) && <span className="truncate">{target ?? '—'}</span>}
        {tempo && (
          <span aria-label={`Tempo ${tempo}`} className={cn('flex min-w-0 items-center gap-1', target && 'text-footnote text-faint')}>
            <Metronome aria-hidden className="size-3 shrink-0" />
            <span className="truncate">{tempo}</span>
          </span>
        )}
      </span>
    ),
    weight: (
      <NumberField
        aria-label={`Set ${n} weight`}
        disabled={readOnly || weightFixed}
        value={show(weightFixed ? (set.actual_weight_kg ?? planned) : set.actual_weight_kg, ctx)}
        placeholder={hintKg != null ? formatNumber(toDisplay(hintKg, ctx.unit)) : bodyweight ? 'BW' : '–'}
        onCommit={(v) => update({ actual_weight_kg: v == null ? null : fromDisplay(v, ctx.unit) })}
        className={cn('font-semibold', dense)}
      />
    ),
    main: timed ? (
      <NumberField
        key={measure}
        aria-label={`Set ${n} ${timeLabel(measure)} done`}
        disabled={readOnly}
        decimals={measure === 'min'}
        value={toTimeField(set.actual_seconds, measure)}
        placeholder={set.target_seconds != null ? String(toTimeField(set.target_seconds, measure)) : '–'}
        onCommit={(v) => update({ actual_seconds: fromTimeField(v, measure) })}
        className={cn('font-semibold', dense)}
      />
    ) : (
      <NumberField
        key="reps"
        aria-label={`Set ${n} reps done`}
        disabled={readOnly}
        decimals={false}
        value={set.actual_reps}
        placeholder={set.target_reps != null ? String(set.target_reps) : '–'}
        onCommit={(v) => update({ actual_reps: v })}
        className={cn('font-semibold', dense)}
      />
    ),
    time: columns.time && (
      <NumberField
        key={`time-${columns.time}`}
        aria-label={`Set ${n} ${timeLabel(columns.time)} done`}
        disabled={readOnly}
        decimals={columns.time === 'min'}
        value={toTimeField(set.actual_seconds, columns.time)}
        placeholder={set.target_seconds != null ? String(toTimeField(set.target_seconds, columns.time)) : '–'}
        onCommit={(v) => update({ actual_seconds: fromTimeField(v, columns.time!) })}
        className={cn('font-semibold', dense)}
      />
    ),
    distance: columns.distance && (
      <NumberField
        key={`distance-${columns.distance}`}
        aria-label={`Set ${n} distance done, in ${DISTANCE_NAME[columns.distance].toLowerCase()}`}
        disabled={readOnly}
        value={toDistanceField(set.actual_distance_m, columns.distance)}
        placeholder={set.target_distance_m != null ? String(toDistanceField(set.target_distance_m, columns.distance)) : '–'}
        onCommit={(v) => update({ actual_distance_m: fromDistanceField(v, columns.distance!) })}
        className={cn('font-semibold', dense)}
      />
    ),
    // How hard the set felt. Left for the trainee to fill in: it isn't copied from the plan.
    rpe: (
      <NumberField
        aria-label={`Set ${n} RPE`}
        disabled={readOnly}
        value={set.actual_rpe}
        placeholder={set.target_rpe != null ? formatNumber(set.target_rpe) : '–'}
        onCommit={(v) => update({ actual_rpe: normalizeRpe(v) })}
        className={cn('font-semibold', dense)}
      />
    ),
  }

  return (
    <div
      className={cn(
        grid.className,
        'rounded-tile px-1 py-1 transition-colors duration-300',
        done ? (record ? 'bg-pr-soft' : 'bg-accent-soft') : 'bg-(--glass-control)',
      )}
      style={grid.style}
    >
      <span className="relative pl-1 text-callout font-bold tabular-nums">
        {record ? (
          <motion.span
            key="record"
            initial={{ scale: 0.3, rotate: -20, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={spring.pop}
            className="flex text-pr"
          >
            <Trophy aria-label={`Set ${n}: ${RECORD_LABEL[record]}`} className="size-4" strokeWidth={2.4} />
          </motion.span>
        ) : (
          n
        )}
        {deviates && <span aria-label="Differs from plan" className="absolute -top-0.5 -right-0.5 size-1.5 rounded-full bg-warn" />}
      </span>
      {cols.map((c) => (
        <span key={c} className="min-w-0">
          {cell[c]}
        </span>
      ))}
      <button
        type="button"
        aria-label={done ? `Undo set ${n}` : `Complete set ${n}`}
        aria-pressed={done}
        aria-disabled={locked || undefined}
        disabled={readOnly}
        onClick={locked ? page.promptStart : toggleDone}
        className="flex size-11 items-center justify-center"
      >
        <motion.span
          animate={done ? { scale: [1, 1.18, 1] } : { scale: 1 }}
          transition={{ duration: 0.3, ease }}
          className={cn(
            'flex size-9 items-center justify-center rounded-full transition-opacity',
            done ? 'glass-tint' : 'glass-field',
            locked && !readOnly && 'opacity-40',
          )}
        >
          {/* The check draws itself in as the set is logged. */}
          <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
            <motion.path
              d="M5 12.5l4.5 4.5L19 7.5"
              fill="none"
              stroke="currentColor"
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={false}
              animate={{ pathLength: done ? 1 : 0, opacity: done ? 1 : 0 }}
              transition={{ duration: 0.25, ease }}
            />
          </svg>
        </motion.span>
      </button>
    </div>
  )
}
