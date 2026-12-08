import { useState, type ReactNode } from 'react'
import { ArrowUpDown, Check, Columns3, Copy, Dumbbell, Link2, ListPlus, Rows3, Scale, Trash2, Unlink2 } from 'lucide-react'
import { motion } from 'motion/react'
import type { BlockWithSets } from '@/data/types'
import { allSets, duplicateOf } from '@/data/useWorkout'
import {
  columnsOf,
  DISTANCE_HEAD,
  DISTANCE_UNITS,
  groupOf,
  MEASURE_NAME,
  MEASURES,
  orderWithAfter,
  supersetOf,
  withSettings,
  type DistanceUnit,
  type Measure,
  type SettingsPatch,
} from '@/lib/blocks'
import { todayISO } from '@/lib/dates'
import { plural } from '@/lib/format'
import { success } from '@/lib/haptics'
import { isPercentSet, workoutFreezes } from '@/lib/load'
import { sessionRecords } from '@/lib/session'
import { Button } from '@/ui/Button'
import { ProgressRing } from '@/ui/charts/ProgressRing'
import { DatePill } from '@/ui/DatePill'
import { SegmentedControl } from '@/ui/SegmentedControl'
import { Switch } from '@/ui/Switch'
import { TimePill } from '@/ui/TimePill'
import { spring } from '@/ui/motion'
import { Sheet, SheetAction } from '@/ui/Sheet'
import { loadContextFor, priorBest, useWorkoutPage } from './context'
import { blockLabel } from './ReorderList'
import { RpePicker } from './RpePicker'
import { SessionSummary, type SummaryRecord } from './SessionSummary'

export function BlockActionsSheet({
  block,
  open,
  onOpenChange,
  onReorder,
  onChangeExercise,
  onTextToSets,
}: {
  block: BlockWithSets | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onReorder: () => void
  onChangeExercise: (block: BlockWithSets) => void
  /** Turns a text block into an exercise named by its title, with sets. */
  onTextToSets: (block: BlockWithSets) => void
}) {
  const { actions, deleteBlockWithUndo, doc, addPaired, openColumnsSheet } = useWorkoutPage()
  if (!block) return null
  const close = () => onOpenChange(false)
  const isTM = block.max_kind === 'training_max'

  // Supersets: the one this block is in, and the exercise (or superset) right after it.
  const blocks = doc.workout_blocks
  const members = supersetOf(blocks, block.id)
  const last = members?.at(-1) ?? block
  const next = blocks[blocks.findIndex((b) => b.id === last.id) + 1]
  const nextMembers = next?.type === 'exercise' ? (supersetOf(blocks, next.id) ?? [next]) : null
  const setGroup = (b: BlockWithSets, group: string | null) => actions.updateBlock.mutate({ id: b.id, patch: { settings: withSettings(b, { group }) } })

  const pairWithNext = () => {
    if (!nextMembers) return
    const group = members ? groupOf(block)! : crypto.randomUUID()
    if (!members) setGroup(block, group)
    for (const b of nextMembers) setGroup(b, group)
    close()
  }

  // Out of its superset, and moved below it so the rest stay together. A pair just comes apart.
  const unpair = () => {
    if (!members) return
    if (members.length === 2) {
      for (const b of members) setGroup(b, null)
    } else {
      setGroup(block, null)
      if (block.id !== last.id) actions.reorderBlocks.mutate(orderWithAfter(blocks.map((b) => b.id), block.id, last.id))
    }
    close()
  }

  const later = (f: () => void) => {
    close()
    window.setTimeout(f, 250)
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={blockLabel(block)}>
      <div className="flex flex-col pb-2">
        <SheetAction
          icon={<Copy />}
          onClick={() => {
            actions.duplicateBlock.mutate({ source: block, copy: duplicateOf(block, blocks) })
            close()
          }}
        >
          Duplicate
        </SheetAction>
        {doc.workout_blocks.length > 1 && (
          <SheetAction
            icon={<ArrowUpDown />}
            onClick={() => {
              close()
              onReorder()
            }}
          >
            Reorder blocks
          </SheetAction>
        )}
        {block.type === 'text' && (
          <SheetAction icon={<Rows3 />} onClick={() => later(() => onTextToSets(block))}>
            Add sets
          </SheetAction>
        )}
        {block.type === 'exercise' && (
          <>
            <SheetAction
              icon={<Dumbbell />}
              onClick={() => {
                close()
                onChangeExercise(block)
              }}
            >
              Change exercise
            </SheetAction>
            <SheetAction icon={<Columns3 />} onClick={() => later(() => openColumnsSheet(block))}>
              Columns…
            </SheetAction>
            <SheetAction icon={<ListPlus />} onClick={() => later(() => addPaired(block))}>
              {members ? 'Add exercise to superset' : 'Add paired exercise'}
            </SheetAction>
            {nextMembers && (
              <SheetAction icon={<Link2 />} onClick={pairWithNext}>
                {nextMembers.length > 1 ? 'Pair with next superset' : members ? 'Add next exercise to superset' : 'Pair with next exercise'}
              </SheetAction>
            )}
            {members && (
              <SheetAction icon={<Unlink2 />} onClick={unpair}>
                Remove from superset
              </SheetAction>
            )}
            <SheetAction
              icon={<Scale />}
              onClick={() => {
                actions.updateBlock.mutate({ id: block.id, patch: { max_kind: isTM ? 'one_rm' : 'training_max' } })
                close()
              }}
            >
              {isTM ? 'Base percentages on 1RM' : 'Base percentages on training max'}
            </SheetAction>
          </>
        )}
        <SheetAction
          danger
          icon={<Trash2 />}
          onClick={() => {
            deleteBlockWithUndo(block)
            close()
          }}
        >
          Delete block
        </SheetAction>
      </div>
    </Sheet>
  )
}

/**
 * Finishing a workout, then its summary and how hard it was. `onFinished` replaces the summary: a coach
 * finishing a client's workout in a live session, for whom it's read-only from then on.
 */
export function FinishSheet({ open, onOpenChange, onFinished }: { open: boolean; onOpenChange: (open: boolean) => void; onFinished?: () => void }) {
  const page = useWorkoutPage()
  const [finished, setFinished] = useState(false)
  const sets = allSets(page.doc)
  const done = sets.filter((s) => s.completed_at).length
  const records: SummaryRecord[] = sessionRecords(page.doc.workout_blocks, (id) => priorBest(page, id)).map(({ block, set, kind }) => ({
    key: block.id,
    exercise: block.exercise?.name ?? 'Exercise',
    kind,
    weightKg: set.actual_weight_kg,
    reps: set.actual_reps,
    perHand: block.exercise?.load_basis === 'per_hand',
  }))

  const change = (o: boolean) => {
    if (!o) setFinished(false)
    onOpenChange(o)
  }

  const finish = () => {
    // Freeze every remaining percent set so the record keeps the loads prescribed today.
    page.actions.finishWorkout.mutate(workoutFreezes(page.doc.workout_blocks, (b) => loadContextFor(page, b)))
    if (records.length) success()
    if (onFinished) onFinished()
    else setFinished(true)
  }

  if (finished) {
    return (
      <Sheet
        open={open}
        onOpenChange={change}
        title="Workout complete"
        description={records.length ? `${plural(records.length, 'new record')}. Saved to your history.` : 'Saved to your history.'}
      >
        <div className="flex flex-col gap-4 pt-1 pb-2">
          <div className="flex justify-center py-2">
            <ProgressRing value={1} size={96} stroke={8} label="Workout complete">
              <motion.span initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ ...spring.pop, delay: 0.35 }}>
                <Check className="size-10 text-accent" strokeWidth={2.6} />
              </motion.span>
            </ProgressRing>
          </div>
          <SessionSummary doc={page.doc} unit={page.units.unit} records={records} />
          <div className="rounded-tile bg-(--glass-control) p-3">
            <p className="mb-2.5 text-callout font-semibold">How hard was it?</p>
            <RpePicker value={page.doc.rpe} onChange={(rpe) => page.actions.updateWorkout.mutate({ rpe })} />
          </div>
          <Button size="lg" block onClick={() => change(false)}>
            Done
          </Button>
        </div>
      </Sheet>
    )
  }

  return (
    <Sheet
      open={open}
      onOpenChange={change}
      title="Finish workout?"
      description={
        done === sets.length
          ? `All ${sets.length} sets logged. Nice work.`
          : `${done} of ${sets.length} sets logged. Unlogged sets stay in the plan but won't count toward history.`
      }
    >
      <div className="flex flex-col gap-4 pt-1 pb-2">
        <SessionSummary doc={page.doc} unit={page.units.unit} records={records} />
        <div className="flex flex-col gap-2">
          <Button size="lg" block onClick={finish}>
            Finish workout
          </Button>
          <Button size="lg" variant="ghost" block onClick={() => change(false)}>
            Keep training
          </Button>
        </div>
      </div>
    </Sheet>
  )
}

/**
 * Which columns an exercise's sets show: reps or time, the weight and % of max (off for cardio, and the %
 * for accessories), and the optional tempo, time, distance and RPE. Turning a column off hides it; what
 * was typed in it is kept.
 */
export function ColumnsSheet({ block, open, onOpenChange }: { block: BlockWithSets | null; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { actions } = useWorkoutPage()
  if (!block) return null
  const c = columnsOf(block)
  const change = (patch: SettingsPatch) => actions.updateBlock.mutate({ id: block.id, patch: { settings: withSettings(block, patch) } })
  const maxName = block.max_kind === 'training_max' ? 'training max' : '1RM'
  const hasPercent = block.workout_sets.some(isPercentSet)

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Columns" description={blockLabel(block)}>
      <div className="flex flex-col divide-y divide-border pb-3">
        <ColumnChoice label="Count sets in" hint="Time suits holds, carries and cardio.">
          <SegmentedControl<Measure>
            aria-label="Count sets in"
            value={c.measure}
            // Counting time makes the extra time column the main one.
            onChange={(measure) => change(measure === 'reps' ? { measure } : { measure, time: null })}
            options={MEASURES.map((m) => ({ value: m, label: MEASURE_NAME[m] }))}
          />
        </ColumnChoice>
        <ColumnToggle
          label="Weight"
          hint="Turn off for cardio, holds and bodyweight work, where the sets are just reps, time or distance."
          checked={c.load}
          onChange={(on) => change({ load: on })}
        />
        {c.load && (
          <ColumnToggle
            label={`% of ${maxName}`}
            hint={
              !c.percent && hasPercent
                ? 'Hidden. Sets planned as a percentage keep it until you type a load.'
                : 'Turn off for accessories you load by weight or by feel.'
            }
            checked={c.percent}
            onChange={(on) => change({ percent: on })}
          />
        )}
        <ColumnToggle label="Tempo" hint="A tempo for each set, like 3010 or 31X1." checked={c.tempo} onChange={(on) => change({ tempo: on })} />
        {c.measure === 'reps' && (
          <ColumnChoice label="Time" hint="Beside the reps: a hold, a time cap, a rest.">
            <SegmentedControl<'off' | 'sec' | 'min'>
              aria-label="Time column"
              value={c.time ?? 'off'}
              onChange={(v) => change({ time: v === 'off' ? null : v })}
              options={[
                { value: 'off', label: 'Off' },
                { value: 'sec', label: 'Seconds' },
                { value: 'min', label: 'Minutes' },
              ]}
            />
          </ColumnChoice>
        )}
        <ColumnChoice label="Distance" hint="Sleds, sprints, carries, runs, rows. Planned, then logged in Train.">
          <SegmentedControl<'off' | DistanceUnit>
            aria-label="Distance column"
            value={c.distance ?? 'off'}
            onChange={(v) => change({ distance: v === 'off' ? null : v })}
            options={[
              { value: 'off', label: 'Off' },
              ...DISTANCE_UNITS.map((u) => ({ value: u, label: DISTANCE_HEAD[u] })),
            ]}
          />
        </ColumnChoice>
        <ColumnToggle
          label="RPE"
          hint="How hard each set should feel, 0 to 10. The trainee logs how it felt in Train."
          checked={c.rpe}
          onChange={(on) => change({ rpe: on })}
        />
      </div>
    </Sheet>
  )
}

function ColumnToggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="flex items-center gap-4 py-3.5">
      <div className="min-w-0 flex-1">
        <div className="text-callout font-semibold">{label}</div>
        <div className="mt-0.5 text-footnote text-muted">{hint}</div>
      </div>
      <Switch label={label} checked={checked} onChange={onChange} />
    </div>
  )
}

function ColumnChoice({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
  return (
    <div className="py-3.5">
      <div className="text-callout font-semibold">{label}</div>
      <div className="mt-0.5 mb-2.5 text-footnote text-muted">{hint}</div>
      {children}
    </div>
  )
}

export interface SheetItem {
  icon: ReactNode
  label: string
  onClick: () => void
}

/** Page-level actions plus an optional destructive action that asks for confirmation inside the sheet. */
export function WorkoutActionsSheet({
  open,
  onOpenChange,
  title,
  items,
  destructive,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  items: SheetItem[]
  destructive?: { label: string; warning: string; confirm: string; onConfirm: () => void }
}) {
  const [confirming, setConfirming] = useState(false)
  const change = (o: boolean) => {
    if (!o) setConfirming(false)
    onOpenChange(o)
  }

  return (
    <Sheet open={open} onOpenChange={change} title={title}>
      {confirming && destructive ? (
        <div className="flex flex-col gap-2 pt-1 pb-2">
          <p className="pb-2 text-callout text-muted">{destructive.warning}</p>
          <Button size="lg" variant="danger" block onClick={destructive.onConfirm}>
            {destructive.confirm}
          </Button>
          <Button size="lg" variant="ghost" block onClick={() => setConfirming(false)}>
            Cancel
          </Button>
        </div>
      ) : (
        <div className="flex flex-col pb-2">
          {items.map((item) => (
            <SheetAction
              key={item.label}
              icon={item.icon}
              onClick={() => {
                change(false)
                item.onClick()
              }}
            >
              {item.label}
            </SheetAction>
          ))}
          {destructive && (
            <SheetAction danger icon={<Trash2 />} onClick={() => setConfirming(true)}>
              {destructive.label}
            </SheetAction>
          )}
        </div>
      )}
    </Sheet>
  )
}

/** Puts a copy of a saved workout on a day of your plan, at a time if you like. */
export function ScheduleSheet({
  open,
  onOpenChange,
  onSchedule,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSchedule: (date: string, time: string | null) => void
}) {
  const [date, setDate] = useState(todayISO)
  const [time, setTime] = useState<string | null>(null)
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Schedule"
      description="A copy goes on your plan for that day. This saved workout stays as it is."
    >
      <div className="flex flex-col gap-4 pt-1 pb-3">
        <div className="flex items-center justify-between text-callout">
          <span className="text-muted">Day</span>
          <DatePill size="md" label="Day" value={date} onChange={(d) => d && setDate(d)} />
        </div>
        <div className="flex items-center justify-between text-callout">
          <span className="text-muted">Time</span>
          <TimePill size="md" label="Time" emptyLabel="Any time" value={time} onChange={setTime} />
        </div>
        <Button
          size="lg"
          block
          onClick={() => {
            onOpenChange(false)
            onSchedule(date, time)
          }}
        >
          Add to plan
        </Button>
      </div>
    </Sheet>
  )
}
