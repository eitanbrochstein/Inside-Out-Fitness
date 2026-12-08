import { useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { CalendarRange, Check, ChevronDown, ChevronLeft, ChevronRight, Ellipsis, Plus } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { Link, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { useUserId } from '@/features/auth/AuthProvider'
import { WorkoutActionsSheet } from '@/features/workout/Sheets'
import type { WorkoutListItem } from '@/data/types'
import { calendarQuery, useCalendar, useReschedule, useWorkoutList } from '@/data/useWorkouts'
import { addDays, addMonths, daysBetween, isMissed, mondayOf, monthGrid, monthOf, placeOnDays, weekDays, weekLabel } from '@/lib/calendar'
import { formatDay, formatScheduled, lowerRelative, parseISODate, todayISO } from '@/lib/dates'
import { plural } from '@/lib/format'
import { Badge } from '@/ui/Chip'
import { cn } from '@/ui/cn'
import { IconButton } from '@/ui/IconButton'
import { ListGroup } from '@/ui/ListRow'
import { ease } from '@/ui/motion'
import { SectionLabel } from '@/ui/SectionLabel'
import { Dots } from './Dots'
import { MonthGrid } from './MonthGrid'
import { PlanRowSheet } from './PlanRowSheet'
import { RunBanners } from './RunBanners'
import { SaveWeeksSheet } from './SaveWeeksSheet'
import { useDayDrag } from './useDayDrag'

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/
const MONTH_RE = /^\d{4}-\d{2}$/

const shortDay = (day: string) => {
  const d = parseISODate(day)
  return `${d.toLocaleDateString(undefined, { weekday: 'short' })} ${d.getDate()}`
}
const longDay = (day: string) => formatDay(parseISODate(day))

const monthLabel = (month: string) => parseISODate(`${month}-01`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })

const slide = {
  enter: (dir: number) => ({ opacity: 0, x: dir * 24 }),
  center: { opacity: 1, x: 0 },
  exit: (dir: number) => ({ opacity: 0, x: dir * -24 }),
}

/**
 * Someone's plan, a week (or a month) at a time. The week and month live in the URL, so coming back
 * from a workout returns to the same place. `onAdd` puts a workout on a day. `ownerName` is the
 * client's name when a coach is looking at their plan.
 */
export function PlanCalendar({ ownerId, ownerName, onAdd }: { ownerId?: string; ownerName?: string; onAdd?: (day: string) => void }) {
  const uid = useUserId()
  const owner = ownerId ?? uid
  const qc = useQueryClient()
  const today = todayISO()
  const thisMonday = mondayOf(today)
  const [params, setParams] = useSearchParams()
  const weekParam = params.get('week')
  const monthParam = params.get('month')
  const month = monthParam && MONTH_RE.test(monthParam) ? monthParam : null
  const monday = weekParam && DAY_RE.test(weekParam) ? mondayOf(weekParam) : thisMonday
  const [dir, setDir] = useState(1)
  // Your own plan's ⋯: save weeks of it as a program. `n` remounts the sheet so it starts fresh.
  const [sheet, setSheet] = useState<{ type: 'menu' | 'save' | null; n: number }>({ type: null, n: 0 })
  const closeSheet = (open: boolean) => !open && setSheet((s) => ({ ...s, type: null }))

  const goWeek = (m: string) => {
    setDir(Math.sign(daysBetween(month ? `${month}-01` : monday, m)) || 1)
    setParams(m === thisMonday ? {} : { week: m }, { replace: true })
  }
  const goMonth = (m: string) => {
    setDir(month && m < month ? -1 : 1)
    setParams({ month: m }, { replace: true })
  }

  // The weeks either side are fetched ahead, so paging is instant.
  useEffect(() => {
    if (month) return
    for (const m of [addDays(monday, -7), addDays(monday, 7)]) void qc.prefetchQuery(calendarQuery(owner, m, addDays(m, 6)))
  }, [qc, owner, monday, month])

  const header = month ? (
    <CalendarHeader
      label={monthLabel(month)}
      toggleLabel="Show week"
      onToggle={() => goWeek(month === monthOf(today) ? thisMonday : mondayOf(`${month}-01`))}
      onPrev={() => goMonth(addMonths(month, -1))}
      onNext={() => goMonth(addMonths(month, 1))}
      onToday={month === monthOf(today) ? undefined : () => goMonth(monthOf(today))}
      unit="month"
    />
  ) : (
    <CalendarHeader
      label={weekLabel(monday)}
      toggleLabel="Show month"
      // A week across two months belongs to the one holding its Thursday.
      onToggle={() => goMonth(monthOf(addDays(monday, 3)))}
      onPrev={() => goWeek(addDays(monday, -7))}
      onNext={() => goWeek(addDays(monday, 7))}
      onToday={monday === thisMonday ? undefined : () => goWeek(thisMonday)}
      onMore={owner === uid ? () => setSheet({ type: 'menu', n: Date.now() }) : undefined}
      unit="week"
    />
  )

  return (
    <div>
      {header}
      <AnimatePresence mode="wait" initial={false} custom={dir}>
        <motion.div
          key={month ?? monday}
          custom={dir}
          variants={slide}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ duration: 0.18, ease }}
        >
          {month ? (
            <MonthView
              owner={owner}
              month={month}
              today={today}
              onPick={(day) => {
                goWeek(mondayOf(day))
                window.setTimeout(() => scrollToDay(day), 320)
              }}
            />
          ) : (
            <WeekView owner={owner} ownerName={ownerName} monday={monday} today={today} onAdd={onAdd} />
          )}
        </motion.div>
      </AnimatePresence>
      {owner === uid && (
        <>
          <WorkoutActionsSheet
            open={sheet.type === 'menu'}
            onOpenChange={closeSheet}
            title={weekLabel(monday)}
            items={[
              {
                icon: <CalendarRange />,
                label: 'Save weeks as program…',
                onClick: () => window.setTimeout(() => setSheet((s) => ({ ...s, type: 'save' })), 250),
              },
            ]}
          />
          <SaveWeeksSheet key={sheet.n} open={sheet.type === 'save'} onOpenChange={closeSheet} monday={monday} />
        </>
      )}
    </div>
  )
}

const scrollToDay = (day: string) => document.getElementById(`day-${day}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

function CalendarHeader({
  label,
  toggleLabel,
  onToggle,
  onPrev,
  onNext,
  onToday,
  onMore,
  unit,
}: {
  label: string
  toggleLabel: string
  onToggle: () => void
  onPrev: () => void
  onNext: () => void
  onToday?: () => void
  onMore?: () => void
  unit: 'week' | 'month'
}) {
  return (
    <div className="mb-3 flex items-center gap-1">
      <button
        type="button"
        onClick={onToggle}
        aria-label={`${label}. ${toggleLabel}`}
        className="flex h-10 min-w-0 select-none items-center gap-1 rounded-full pr-2 font-display text-headline font-semibold active:opacity-70"
      >
        <span className="truncate">{label}</span>
        <ChevronDown className="size-4 shrink-0 text-muted" strokeWidth={2.4} />
      </button>
      <span className="flex-1" />
      {onToday && (
        <button
          type="button"
          onClick={onToday}
          className="glass-control mr-1 h-8 shrink-0 select-none rounded-full px-3 text-footnote font-semibold text-accent-text active:scale-[0.96]"
        >
          Today
        </button>
      )}
      <IconButton size="sm" aria-label={`Previous ${unit}`} onClick={onPrev}>
        <ChevronLeft className="size-5" />
      </IconButton>
      <IconButton size="sm" aria-label={`Next ${unit}`} onClick={onNext}>
        <ChevronRight className="size-5" />
      </IconButton>
      {onMore && (
        <IconButton size="sm" aria-label="Plan actions" onClick={onMore}>
          <Ellipsis className="size-5" />
        </IconButton>
      )}
    </div>
  )
}

function WeekView({
  owner,
  ownerName,
  monday,
  today,
  onAdd,
}: {
  owner: string
  ownerName?: string
  monday: string
  today: string
  onAdd?: (day: string) => void
}) {
  const days = weekDays(monday)
  // A row's ⋯. The workout stays set while the sheet closes, so it can animate out.
  const [menu, setMenu] = useState<{ w: WorkoutListItem; open: boolean } | null>(null)
  const openMenu = (w: WorkoutListItem) => setMenu({ w, open: true })
  const calendar = useCalendar(monday, days[6], owner)
  const current = useWorkoutList('current', owner)
  const reschedule = useReschedule(owner)
  const placed = calendar.data ? placeOnDays(calendar.data, days) : null
  const isThisWeek = monday === mondayOf(today)
  // Only on this week: planned workouts left behind in earlier weeks, and ones with no date.
  const earlier = isThisWeek ? (current.data ?? []).filter((w) => w.scheduled_for && w.scheduled_for < monday) : []
  const unscheduled = isThisWeek ? (current.data ?? []).filter((w) => !w.scheduled_for) : []

  const moveToToday = (w: WorkoutListItem) => {
    reschedule.mutate({ id: w.id, date: today })
    toast(`Moved ${w.title || 'workout'} to today`)
  }

  // Hold a workout, then drop it on another day: its section below, or its date in the strip.
  const dayDrag = useDayDrag<WorkoutListItem>((w, day) => {
    const from = w.scheduled_for
    if (day === from) return
    reschedule.mutate({ id: w.id, date: day })
    toast(`Moved ${w.title || 'workout'} to ${lowerRelative(formatScheduled(day))}`, {
      id: `moved-${w.id}`,
      action: from ? { label: 'Undo', onClick: () => reschedule.mutate({ id: w.id, date: from }) } : undefined,
    })
  })
  const { drag } = dayDrag
  // Where a dragged workout would land, unless that's where it already is.
  const target = drag && drag.over !== drag.item.scheduled_for ? drag.over : null
  const rowProps = { today, dragging: drag?.item.id ?? null, bind: dayDrag.bind, onMenu: openMenu }

  return (
    <div className="flex flex-col gap-5">
      <WeekStrip days={days} today={today} placed={placed} target={target} />
      <RunBanners owner={owner} ownerName={ownerName} monday={monday} today={today} />
      {earlier.length > 0 && (
        <Group label="Earlier">
          {earlier.map((w) => (
            <PlanRow key={w.id} w={w} showDate onMove={moveToToday} {...rowProps} />
          ))}
        </Group>
      )}
      {days.map((day) => (
        <DaySection
          key={day}
          day={day}
          today={today}
          items={placed?.get(day) ?? null}
          onAdd={onAdd}
          onMove={moveToToday}
          target={target === day}
          rowProps={rowProps}
        />
      ))}
      {unscheduled.length > 0 && (
        <Group label="Unscheduled">
          {unscheduled.map((w) => (
            <PlanRow key={w.id} w={w} {...rowProps} />
          ))}
        </Group>
      )}
      {drag && (
        <motion.div
          aria-hidden
          style={{ x: dayDrag.x, y: dayDrag.y, width: drag.width }}
          initial={{ scale: 1 }}
          animate={{ scale: 1.03 }}
          transition={{ duration: 0.15, ease }}
          className="glass-card pointer-events-none fixed top-0 left-0 z-(--z-scrim) rounded-card px-4 py-3 shadow-float"
        >
          <span className="block truncate text-body font-semibold">{drag.item.title || 'Untitled workout'}</span>
          <span className="mt-0.5 block truncate text-footnote text-muted">
            {target ? `Move to ${longDay(target)}` : 'Drop it on another day'}
          </span>
        </motion.div>
      )}
      {menu && (
        <PlanRowSheet
          key={menu.w.id}
          workout={menu.w}
          open={menu.open}
          onOpenChange={(open) => setMenu((m) => m && { ...m, open })}
          clientName={ownerName}
        />
      )}
    </div>
  )
}

function MonthView({ owner, month, today, onPick }: { owner: string; month: string; today: string; onPick: (day: string) => void }) {
  const grid = monthGrid(month)
  const calendar = useCalendar(grid[0].day, grid.at(-1)!.day, owner)
  const placed = calendar.data ? placeOnDays(calendar.data, grid.map((d) => d.day)) : null
  return <MonthGrid grid={grid} today={today} placed={placed} onPick={onPick} />
}

/** Mon–Sun with a dot per workout; a tap scrolls to that day. A dragged workout can be dropped on a day here. */
function WeekStrip({
  days,
  today,
  placed,
  target,
}: {
  days: string[]
  today: string
  placed: Map<string, WorkoutListItem[]> | null
  target: string | null
}) {
  return (
    <div className="glass-card grid grid-cols-7 gap-0.5 rounded-card p-1.5">
      {days.map((day) => {
        const items = placed?.get(day) ?? []
        const isToday = day === today
        const d = parseISODate(day)
        return (
          <button
            key={day}
            type="button"
            onClick={() => scrollToDay(day)}
            data-drop-day={day}
            aria-label={`${longDay(day)}: ${items.length ? plural(items.length, 'workout') : 'nothing planned'}`}
            aria-current={isToday ? 'date' : undefined}
            className={cn(
              'flex select-none flex-col items-center gap-1 rounded-tile py-2 transition-colors duration-150 active:bg-(--glass-press)',
              isToday && 'bg-accent-soft',
              target === day && 'bg-accent-soft ring-2 ring-accent',
            )}
          >
            <span className="text-micro font-semibold uppercase text-faint">{d.toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
            <span className={cn('font-display text-headline leading-none font-semibold tabular-nums', isToday && 'text-accent-text')}>{d.getDate()}</span>
            <Dots items={items} today={today} />
          </button>
        )
      })}
    </div>
  )
}

type RowProps = Pick<Parameters<typeof PlanRow>[0], 'today' | 'dragging' | 'bind' | 'onMenu'>

function DaySection({
  day,
  today,
  items,
  onAdd,
  onMove,
  target,
  rowProps,
}: {
  day: string
  today: string
  items: WorkoutListItem[] | null
  onAdd?: (day: string) => void
  onMove?: (w: WorkoutListItem) => void
  /** A dragged workout would land here. */
  target: boolean
  rowProps: RowProps
}) {
  const isToday = day === today
  return (
    <section id={`day-${day}`} data-drop-day={day} aria-label={longDay(day)} className="scroll-mt-16">
      <div className="flex min-h-9 items-center gap-2 px-1">
        <SectionLabel className={cn('flex-1', (isToday || target) && 'text-accent-text')}>{isToday ? `Today · ${shortDay(day)}` : shortDay(day)}</SectionLabel>
        {items?.length === 0 && day < today && <span className="text-footnote text-faint">Rest</span>}
        {onAdd && (
          <IconButton size="sm" aria-label={`Add a workout on ${longDay(day)}`} onClick={() => onAdd(day)} className="-mr-1.5">
            <Plus className="size-[18px]" strokeWidth={2.2} />
          </IconButton>
        )}
      </div>
      {!!items?.length && (
        <ListGroup className="mt-1">
          {items.map((w) => (
            <PlanRow key={w.id} w={w} onMove={onMove} {...rowProps} />
          ))}
        </ListGroup>
      )}
      {target && (
        <div className="mt-1 flex h-[60px] items-center justify-center rounded-card border-2 border-dashed border-accent bg-accent-soft text-footnote font-semibold text-accent-text">
          Move here
        </div>
      )}
    </section>
  )
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label}>
      <SectionLabel className="flex min-h-9 items-center px-1">{label}</SectionLabel>
      <ListGroup className="mt-1">{children}</ListGroup>
    </section>
  )
}

function PlanRow({
  w,
  today,
  showDate,
  onMove,
  onMenu,
  dragging,
  bind,
}: {
  w: WorkoutListItem
  today: string
  showDate?: boolean
  onMove?: (w: WorkoutListItem) => void
  onMenu?: (w: WorkoutListItem) => void
  /** The workout being dragged to another day, if any. */
  dragging?: string | null
  bind?: ReturnType<typeof useDayDrag<WorkoutListItem>>['bind']
}) {
  const uid = useUserId()
  const missed = isMissed(w, today)
  // Your own workouts, or one you assigned that hasn't been started: the same as the editor allows.
  const canChange = w.owner_id === uid || (w.assigned_by === uid && w.status === 'planned')
  // What can move can be dragged to another day; a finished workout stays on the day it was done.
  const draggable = !!bind && canChange && w.status !== 'completed'
  const exercises = w.workout_blocks.filter((b) => b.type === 'exercise').length
  const origin = w.assigned_by ? (w.assigned_by === uid ? 'Assigned' : `From ${w.coach?.display_name || 'your coach'}`) : null
  const sub = [showDate && w.scheduled_for ? longDay(w.scheduled_for) : null, origin, w.subtitle, exercises ? plural(exercises, 'exercise') : null]
    .filter(Boolean)
    .join(' · ')

  return (
    <div
      className={cn(
        'flex items-center transition-opacity duration-150',
        draggable && '[-webkit-touch-callout:none]',
        dragging === w.id && 'opacity-35',
      )}
      {...(draggable ? bind(w) : {})}
    >
      <Link
        to={`/w/${w.id}`}
        viewTransition
        draggable={false}
        className="flex min-h-[60px] min-w-0 flex-1 select-none items-center gap-3 px-4 py-3 transition-colors duration-150 active:bg-(--glass-press)"
      >
        <span className="min-w-0 flex-1">
          <span className={cn('block truncate text-body font-semibold', missed && 'text-muted')}>{w.title || 'Untitled workout'}</span>
          {sub && <span className="mt-0.5 block truncate text-footnote text-muted">{sub}</span>}
        </span>
        {w.status === 'in_progress' && (
          <Badge tone="live" pulse>
            Live
          </Badge>
        )}
        {w.status === 'completed' && <Check aria-label="Done" className="size-[18px] shrink-0 text-success" strokeWidth={2.6} />}
      </Link>
      {missed && onMove && (w.owner_id === uid || w.assigned_by === uid) && (
        <button
          type="button"
          onClick={() => onMove(w)}
          className={cn(
            'glass-control h-8 shrink-0 select-none rounded-full px-3 text-footnote font-semibold text-accent-text active:scale-[0.96]',
            onMenu && canChange ? 'mr-0.5' : 'mr-3',
          )}
        >
          Move to today
        </button>
      )}
      {onMenu && canChange && (
        <IconButton size="sm" aria-label={`Actions for ${w.title || 'untitled workout'}`} onClick={() => onMenu(w)} className="mr-1.5 shrink-0 text-faint">
          <Ellipsis className="size-[18px]" />
        </IconButton>
      )}
    </div>
  )
}
