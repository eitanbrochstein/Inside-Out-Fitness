import { useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowUpDown, Bookmark, CalendarPlus, CalendarRange, ClipboardList, CloudOff, Copy, Ellipsis, LayoutList, Play, Plus, Radio, Repeat, Send } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { useUserId } from '@/features/auth/AuthProvider'
import { ExercisePickerSheet } from '@/features/exercises/ExercisePickerSheet'
import { MaxSheet } from '@/features/exercises/MaxSheet'
import { AddToProgramSheet } from '@/features/library/AddToProgramSheet'
import { keys } from '@/data/keys'
import type { BlockWithSets, Exercise, MaxKind, WorkoutDoc } from '@/data/types'
import { exerciseNamed, newExercise, useCreateExercise, useExercises } from '@/data/useExercises'
import { useCurrentMaxes } from '@/data/useMaxes'
import { useClients, useCoaches } from '@/data/useCoaching'
import { useProfile, useUnits } from '@/data/useProfile'
import { useProgram } from '@/data/usePrograms'
import { useWorkoutStats } from '@/data/useStats'
import { liveErrorMessage, useRemoveLiveParticipant } from '@/data/useLive'
import { newBlockRow, newSetRow, useLiveWorkout, useWorkout, useWorkoutActions, workoutQuery } from '@/data/useWorkout'
import { useCopyWorkout } from '@/data/useWorkouts'
import { isUnsent, outbox, whenSettled } from '@/data/workoutQueue'
import { cardioSettings, groupBlocks, groupOf, holdSettings, orderWithAfter, supersetOf, withSettings } from '@/lib/blocks'
import { programDayLabel } from '@/lib/calendar'
import { formatScheduled, formatTimestamp, lowerRelative } from '@/lib/dates'
import { cleanExerciseName } from '@/lib/exercises'
import { supabase } from '@/lib/supabase'
import { offerReminders } from '@/features/settings/offerReminders'
import { tick } from '@/lib/haptics'
import { useAutosave, useDraft } from '@/lib/useAutosave'
import { useWakeLock } from '@/lib/useWakeLock'
import { BottomBar } from '@/ui/BottomBar'
import { Button } from '@/ui/Button'
import { DatePill } from '@/ui/DatePill'
import { EmptyState } from '@/ui/EmptyState'
import { IconButton } from '@/ui/IconButton'
import { Page } from '@/ui/Page'
import { PageHeader } from '@/ui/PageHeader'
import { SegmentedControl } from '@/ui/SegmentedControl'
import { Skeleton } from '@/ui/Skeleton'
import { TimePill } from '@/ui/TimePill'
import { ease } from '@/ui/motion'
import { LiveStrip } from '@/features/live/LiveStrip'
import { workoutAccess } from './access'
import { useWorkoutPage, WorkoutPageContext, type Mode, type WorkoutPageState } from './context'
import { Comments } from './Comments'
import { ExerciseBlock } from './ExerciseBlock'
import { ReorderList } from './ReorderList'
import { CompletedSummary } from './SessionSummary'
import { BlockActionsSheet, ColumnsSheet, FinishSheet, ScheduleSheet, WorkoutActionsSheet } from './Sheets'
import { SupersetCard } from './SupersetCard'
import { TextBlock } from './TextBlock'
import { TrainStrip } from './TrainStrip'
import { UnsavedNotice } from './UnsavedNotice'
import { WorkoutNote } from './WorkoutNote'

export function WorkoutPage() {
  const { id } = useParams()
  return <WorkoutLoader key={id} id={id!} />
}

function WorkoutLoader({ id }: { id: string }) {
  const { data: doc, isPending, isError } = useWorkout(id)
  if (isPending) {
    return (
      <Page>
        <PageHeader back title={<Skeleton className="h-8 w-56 rounded-lg" />} />
        <div className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[84px]" />
          ))}
        </div>
      </Page>
    )
  }
  if (!doc && isError) {
    return (
      <Page>
        <PageHeader back title="Couldn't load this workout" />
        <EmptyState icon={<CloudOff />} title="Not loaded">
          Check your connection, then open it again.
        </EmptyState>
      </Page>
    )
  }
  if (!doc) {
    return (
      <Page>
        <PageHeader back title="Workout not found" />
        <EmptyState icon={<LayoutList />} title="Not found">
          This workout was deleted or hasn't synced yet.
        </EmptyState>
      </Page>
    )
  }
  return <WorkoutView doc={doc} />
}

type SheetState =
  | { type: 'block'; block: BlockWithSets }
  | { type: 'max'; exerciseId: string; kind: MaxKind; n: number }
  | { type: 'picker'; replace: BlockWithSets | null; after?: BlockWithSets }
  | { type: 'columns'; block: BlockWithSets }
  | { type: 'finish' }
  | { type: 'workout' }
  | { type: 'schedule' }
  | { type: 'program'; n: number }
  | { type: null }

const isEmptyDoc = (d: WorkoutDoc) => d.status === 'planned' && !d.title.trim() && !d.subtitle.trim() && d.workout_blocks.length === 0

function WorkoutView({ doc }: { doc: WorkoutDoc }) {
  const navigate = useNavigate()
  const location = useLocation()
  const navState = location.state as { fresh?: boolean; mode?: Mode } | null
  const fresh = !!navState?.fresh
  // "Start workout" on Home opens the page ready to train: the Start button is right there.
  const openTrain = navState?.mode === 'train'
  const qc = useQueryClient()
  const uid = useUserId()
  const isCoach = useProfile().data?.is_coach ?? false
  // Whose workout this is and where it stands decide what you can change: see workoutAccess.
  const coaches = useCoaches()
  const mine = doc.owner_id === uid
  const clients = useClients({ enabled: !mine })
  const { isOwner, isTemplate, coachEdit, coachIn, live, liveHost, fromCoach, planLocked, readOnly, plan, log, notesLocked } = workoutAccess(
    doc,
    uid,
    coaches.data?.map((c) => c.id),
    mine || !clients.data ? undefined : clients.byId.has(doc.owner_id),
  )
  // The coach in a client's workout as it happens: running a live session, or stepping into one they train.
  const withClient = liveHost || coachIn
  const coachName = doc.coach?.display_name || 'your coach'
  // A day of a program: a template that lives in the program rather than the library.
  const programDay = doc.program_id && doc.program_day != null ? { id: doc.program_id, day: doc.program_day } : null
  const program = useProgram(programDay?.id)
  const untitled = isTemplate && isCoach && !programDay ? 'Untitled template' : 'Untitled workout'
  const client = clients.byId.get(doc.owner_id)
  const ownerName = client?.name ?? 'Client'
  const firstName = ownerName.split(/\s+/)[0]
  // On a workout a coach assigned, the notes are the coach's: the client reads them and replies in the
  // comments. In a live session they're shared, like everything else.
  const noteFrom = notesLocked ? doc.coach?.display_name || 'your coach' : !isOwner && !doc.assigned_by ? firstName : null
  const actions = useWorkoutActions(doc.id, {
    ownerId: doc.owner_id,
    guarded: !isOwner || planLocked || live,
    onLocked: () => {
      if (isOwner && !live) {
        toast.error(`This is ${coachName}'s plan, so only they can change it.`, { id: `locked-${doc.id}` })
        return
      }
      // Shared, a refusal means the other phone just removed what was being changed, the workout was
      // finished, or the session ended.
      void qc.fetchQuery({ ...workoutQuery(doc.id), staleTime: 0 }).then((latest) =>
        toast.error(
          !latest
            ? 'This workout was deleted.'
            : latest.status === 'completed'
              ? isOwner
                ? 'This workout was finished.'
                : `${firstName} finished this workout.`
              : live && !latest.live_session_id
                ? 'The live session ended, so the usual rules apply again.'
                : isOwner
                  ? 'That just changed on the other phone.'
                  : `That just changed on ${firstName}'s phone.`,
          { id: `locked-${doc.id}` },
        ),
      )
    },
  })
  const copy = useCopyWorkout()
  const myUnits = useUnits()
  // Loads read the way the client sees them: their unit and their plate rounding.
  const units = useMemo(() => (client ? { unit: client.unit, rounding: client.rounding } : myUnits), [client, myUnits])
  const maxes = useCurrentMaxes(doc.owner_id)
  const exerciseIds = useMemo(() => doc.workout_blocks.flatMap((b) => (b.exercise_id ? [b.exercise_id] : [])), [doc.workout_blocks])
  const stats = useWorkoutStats(doc.id, isTemplate ? [] : exerciseIds, doc.owner_id)

  // A live session opens ready to train, as does "Start workout" on Home.
  const trainFirst = openTrain || (!!doc.live_session_id && doc.status !== 'completed')
  const [ownMode, setMode] = useState<Mode>(isTemplate || (doc.status === 'planned' && !trainFirst) ? 'edit' : 'train')
  const [coachMode, setCoachMode] = useState<Mode>('train')
  // A coach plans until the client starts; once they're training (a live session, or any workout of a
  // client's under way) the coach switches between the two like the client. A client on their coach's plan trains it.
  const mode: Mode = isOwner ? (planLocked ? 'train' : ownMode) : live || coachIn ? coachMode : coachEdit ? 'edit' : 'train'
  const [expanded, setExpanded] = useState<Set<string>>(() => (trainFirst ? firstToTrain(doc.workout_blocks) : new Set()))
  const [reordering, setReordering] = useState(false)
  const [focusBlock, setFocusBlock] = useState<string | null>(null)
  const [sheet, setSheet] = useState<SheetState>({ type: null })
  const [sheetOpen, setSheetOpen] = useState(false)
  const openSheet = (s: SheetState) => {
    setSheet(s)
    setSheetOpen(true)
  }
  const sheetProps = (type: SheetState['type']) => ({ open: sheetOpen && sheet.type === type, onOpenChange: setSheetOpen })

  const completed = doc.status === 'completed'
  useWakeLock(mode === 'train' && !completed && !isTemplate && (isOwner || withClient))
  // Two people on one workout (a coach and the client training it, or a live session) see each other's
  // changes as they happen. A coach can step into any workout a client of theirs is training, so a client
  // with a coach follows their own workouts too.
  const hasCoach = (coaches.data?.length ?? 0) > 0
  const coachNotice = useRef(0)
  useLiveWorkout(doc.id, !isTemplate && !completed && (!isOwner || fromCoach || hasCoach), (edit) => {
    // On your own workout, outside a live session, say once in a while that your coach is changing it.
    if (!isOwner || live || edit.by === uid || Date.now() - coachNotice.current < 120_000) return
    const coach = coaches.data?.find((c) => c.id === edit.by)
    if (!coach) return
    coachNotice.current = Date.now()
    toast(`${coach.name} is updating your workout`, { id: `coach-edit-${doc.id}`, description: 'Their changes show as they make them.' })
  })

  // Leaving an empty page discards it: one of your own, or one you just put on a client's calendar.
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    const id = doc.id
    return () => {
      alive.current = false
      window.setTimeout(async () => {
        if (alive.current) return // StrictMode remount
        const latest = qc.getQueryData<WorkoutDoc | null>(keys.workout(id))
        if (!latest || !isEmptyDoc(latest) || latest.live_session_id) return
        if (latest.owner_id === uid ? latest.assigned_by : !(fresh && latest.assigned_by === uid)) return
        await whenSettled(id)
        outbox.forget(id)
        await supabase.from('workouts').delete().eq('id', id)
        qc.removeQueries({ queryKey: keys.workout(id) })
        qc.invalidateQueries({ queryKey: keys.workouts(latest.owner_id) })
      }, 0)
    }
  }, [doc.id, qc, uid, fresh])

  const toggle = (blockId: string) =>
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(blockId)) next.delete(blockId)
      else next.add(blockId)
      return next
    })

  const switchMode = (next: Mode) => {
    setReordering(false)
    if (isOwner) setMode(next)
    else setCoachMode(next)
    if (next === 'train' && expanded.size === 0) setExpanded(firstToTrain(doc.workout_blocks))
  }

  // A workout starts when its Start button is pressed, not when the first set is checked.
  const startWorkout = () => {
    if (doc.status !== 'planned') return
    tick()
    actions.updateWorkout.mutate({ status: 'in_progress', started_at: new Date().toISOString() })
  }
  const promptStart = () => {
    tick()
    toast('Start the workout first', {
      id: `start-${doc.id}`,
      description: 'Then check off sets as you do them.',
      action: { label: 'Start', onClick: startWorkout },
    })
  }

  // Taking someone off a live session (the coach), or leaving it (the client). With nothing logged the
  // workout goes; otherwise it stays on their plan as an ordinary one.
  const removeLive = useRemoveLiveParticipant()
  const leaveSession = () => {
    setSheetOpen(false)
    const sessionId = doc.live_session_id
    removeLive.mutate(
      { workoutId: doc.id, sessionId: liveHost ? sessionId : null },
      {
        onSuccess: (result) => {
          if (liveHost) {
            navigate(`/coach/live/${sessionId}`, { replace: true, viewTransition: true })
            toast(`${firstName} is off the session`)
          } else if (result === 'removed') {
            navigate('/', { replace: true, viewTransition: true })
            toast('You left the live session')
          } else {
            toast('You left the live session', { description: 'This workout stays on your plan.' })
          }
          if (result === 'removed') qc.removeQueries({ queryKey: keys.workout(doc.id) })
        },
        onError: (e) => toast.error(liveErrorMessage(e)),
      },
    )
  }

  const deleteBlockWithUndo = (block: BlockWithSets) => {
    actions.deleteBlock.mutate(block)
    toast('Block deleted', { action: { label: 'Undo', onClick: () => actions.restoreBlock.mutate(block) }, duration: 6000 })
  }

  const nextPosition = (doc.workout_blocks.at(-1)?.position ?? -1) + 1
  const scrollTo = (id: string) =>
    window.setTimeout(() => document.getElementById(`block-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60)

  const addText = () => {
    const block = newBlockRow({ workout_id: doc.id, owner_id: doc.owner_id, position: nextPosition, type: 'text' })
    actions.addBlock.mutate({ ...block, exercise: null, workout_sets: [] })
    setFocusBlock(block.id)
    scrollTo(block.id)
  }

  // A hold (a plank, a wall sit) starts out counting seconds, and a cardio exercise time and distance,
  // without a weight. A one-off has no max to take a percentage of, so it starts without the % column.
  const startingSettings = (exercise: Exercise) => {
    const hold = holdSettings(exercise.name, exercise.equipment)
    if (exercise.one_off) return { ...hold, percent: false }
    return hold ?? (exercise.category === 'Cardio' ? cardioSettings(exercise.name, units.unit) : {})
  }

  // A name typed in for this workout: the exercise you already have by that name, so its history carries
  // on, or else a new one-off, kept out of your exercise lists.
  const { data: exercises } = useExercises()
  const createExercise = useCreateExercise()
  const exerciseForName = (name: string) => {
    const existing = exerciseNamed(exercises ?? [], uid, name)
    if (existing) return existing
    const exercise = newExercise(uid, { name, category: 'Other', equipment: 'other', load_basis: 'total', one_off: true })
    createExercise.mutate(exercise)
    return exercise
  }

  // A new exercise directly below `anchor`'s superset, or paired with `anchor` into a new one.
  const pairWith = (anchor: BlockWithSets, exercise: Exercise) => {
    const members = supersetOf(doc.workout_blocks, anchor.id)
    const group = members ? groupOf(anchor)! : crypto.randomUUID()
    if (!members) actions.updateBlock.mutate({ id: anchor.id, patch: { settings: withSettings(anchor, { group }) } })
    const last = members?.at(-1) ?? anchor
    const block = newBlockRow({
      workout_id: doc.id,
      owner_id: doc.owner_id,
      position: last.position + 1,
      type: 'exercise',
      exercise_id: exercise.id,
      settings: { ...startingSettings(exercise), group },
    })
    actions.insertBlockAfter.mutate({
      block: { ...block, exercise, workout_sets: [newSetRow({ block_id: block.id, owner_id: doc.owner_id, position: 0 })] },
      order: orderWithAfter(
        doc.workout_blocks.map((b) => b.id),
        block.id,
        last.id,
      ),
    })
    setExpanded((prev) => new Set(prev).add(block.id))
    scrollTo(block.id)
  }

  const pickExercise = (exercise: Exercise) => {
    if (sheet.type === 'picker' && sheet.replace) {
      actions.changeExercise.mutate({ id: sheet.replace.id, exercise })
      return
    }
    if (sheet.type === 'picker' && sheet.after) {
      pairWith(sheet.after, exercise)
      return
    }
    const block = newBlockRow({
      workout_id: doc.id,
      owner_id: doc.owner_id,
      position: nextPosition,
      type: 'exercise',
      exercise_id: exercise.id,
      settings: startingSettings(exercise),
    })
    actions.addBlock.mutate({
      ...block,
      exercise,
      workout_sets: [newSetRow({ block_id: block.id, owner_id: doc.owner_id, position: 0 })],
    })
    setExpanded((prev) => new Set(prev).add(block.id))
    scrollTo(block.id)
  }

  const pickOneOff = (name: string) => pickExercise(exerciseForName(name))

  // A text block's ⋯ → Add sets: its title names the exercise and its text becomes the exercise's note.
  const textToSets = (block: BlockWithSets) => {
    const name = cleanExerciseName(block.title)
    if (!name) {
      toast('Give the block a title first', { description: "The title becomes the exercise's name." })
      return
    }
    const exercise = exerciseForName(name)
    actions.textToExercise.mutate({
      block,
      exercise,
      settings: startingSettings(exercise),
      set: newSetRow({ block_id: block.id, owner_id: doc.owner_id, position: 0 }),
    })
    setExpanded((prev) => new Set(prev).add(block.id))
    scrollTo(block.id)
  }

  const copyAs = (kind: 'workout' | 'template', message: string) => {
    const id = crypto.randomUUID()
    copy.mutate(
      { source: doc.id, id, kind },
      {
        onSuccess: () => {
          toast(message)
          navigate(`/w/${id}`, { viewTransition: true })
        },
      },
    )
  }

  // Saving and scheduling keep you on this page; the toast leads to the copy.
  const copyAndStay = (kind: 'workout' | 'template', message: string, scheduledFor?: string, scheduledTime?: string | null) => {
    const id = crypto.randomUUID()
    copy.mutate(
      { source: doc.id, id, kind, scheduledFor, scheduledTime },
      { onSuccess: () => toast(message, { action: { label: 'Open', onClick: () => navigate(`/w/${id}`, { viewTransition: true }) } }) },
    )
  }

  // Taking an unstarted workout of your coach's off your plan is skipping it, and they hear about it.
  const skipping = fromCoach && doc.status === 'planned'

  const deleteWorkout = async () => {
    setSheetOpen(false)
    // A coach's delete matches nothing once the client has started, so count what went.
    const { data, error } = await supabase.from('workouts').delete().eq('id', doc.id).select('id')
    // One made offline may not have got that far: dropping it here is all there is to do.
    if ((error || !data?.length) && !isUnsent(doc.id)) {
      toast.error(isOwner ? "Couldn't delete that" : `${firstName} started this workout, so it stays.`)
      qc.invalidateQueries({ queryKey: keys.workout(doc.id) })
      return
    }
    outbox.forget(doc.id)
    qc.invalidateQueries({ queryKey: keys.workouts(doc.owner_id) })
    qc.invalidateQueries({ queryKey: keys.stats(doc.owner_id) })
    qc.invalidateQueries({ queryKey: ['coaching'] })
    const [to, message] = programDay
      ? [`/programs/${programDay.id}${programDay.day >= 7 ? `?week=${Math.floor(programDay.day / 7) + 1}` : ''}`, 'Removed from the program']
      : isTemplate
        ? isCoach
          ? ['/coach/templates', 'Template deleted']
          : ['/workouts/saved', 'Saved workout deleted']
        : !isOwner
          ? [`/coach/clients/${doc.owner_id}`, 'Assignment removed']
          : skipping
            ? ['/workouts', 'Removed from your plan']
            : [completed ? '/workouts/history' : '/workouts', 'Workout deleted']
    navigate(to, { replace: true, viewTransition: true })
    qc.removeQueries({ queryKey: keys.workout(doc.id) })
    toast(message)
  }

  const reorder = () => {
    if (isOwner) setMode('edit')
    else setCoachMode('edit')
    setReordering(true)
  }
  const canReorder = plan === 'full' && doc.workout_blocks.length > 1

  const saveItem = isCoach
    ? { icon: <ClipboardList />, label: 'Save as template', onClick: () => copyAndStay('template', 'Saved as a template') }
    : { icon: <Bookmark />, label: 'Save workout', onClick: () => copyAndStay('template', 'Saved to your library') }
  const reorderItems = canReorder ? [{ icon: <ArrowUpDown />, label: 'Reorder blocks', onClick: reorder }] : []
  const programItem = {
    icon: <CalendarRange />,
    label: programDay ? 'Add to another program…' : 'Add to program…',
    onClick: () => window.setTimeout(() => openSheet({ type: 'program', n: Date.now() }), 250),
  }

  // The page's ⋯ menu, by what this workout is to you.
  const menuFor = (): Omit<Parameters<typeof WorkoutActionsSheet>[0], 'open' | 'onOpenChange'> | null => {
    if (programDay) {
      return {
        title: doc.title || untitled,
        items: [saveItem, programItem, ...reorderItems],
        destructive: {
          label: 'Remove from program…',
          warning: `Takes it off ${programDayLabel(programDay.day)}. Workouts the program already put on a plan stay.`,
          confirm: 'Remove from program',
          onConfirm: deleteWorkout,
        },
      }
    }
    if (isTemplate) {
      return {
        title: doc.title || untitled,
        items: [
          ...(isCoach
            ? [
                { icon: <Send />, label: 'Assign to clients', onClick: () => navigate(`/coach/assign?template=${doc.id}`, { viewTransition: true }) },
                { icon: <Radio />, label: 'Go live with clients…', onClick: () => navigate(`/coach/live/new?template=${doc.id}`, { viewTransition: true }) },
              ]
            : []),
          { icon: <Play />, label: 'Start now', onClick: () => copyAs('workout', 'New workout created') },
          { icon: <CalendarPlus />, label: 'Schedule…', onClick: () => window.setTimeout(() => openSheet({ type: 'schedule' }), 250) },
          { icon: <Copy />, label: 'Duplicate', onClick: () => copyAs('template', isCoach ? 'Template duplicated' : 'Saved workout duplicated') },
          programItem,
          ...reorderItems,
        ],
        destructive: isCoach
          ? { label: 'Delete template…', warning: 'Workouts already assigned from it stay with your clients.', confirm: 'Delete template', onConfirm: deleteWorkout }
          : {
              label: 'Delete saved workout…',
              warning: "Workouts you've already started from it stay in your journal.",
              confirm: 'Delete saved workout',
              onConfirm: deleteWorkout,
            },
      }
    }
    if (live) {
      // Same rule as the server's: nothing logged, the workout goes; otherwise it stays on their plan.
      const logged = doc.workout_blocks.some((b) => b.workout_sets.some((s) => s.completed_at))
      return {
        title: doc.title || 'Untitled workout',
        items: [saveItem, ...reorderItems],
        destructive: liveHost
          ? {
              label: 'Remove from session…',
              warning: logged
                ? `Takes ${firstName} off the live session. Their workout stays on their plan for them to finish.`
                : `Takes ${firstName} off the live session. They haven't logged anything, so their workout is removed.`,
              confirm: 'Remove from session',
              onConfirm: leaveSession,
            }
          : {
              label: 'Leave session…',
              warning: logged
                ? `You'll stop training live with ${coachName}. This workout stays on your plan for you to finish.`
                : `You'll stop training live with ${coachName}. You haven't logged anything, so this workout is removed.`,
              confirm: 'Leave session',
              onConfirm: leaveSession,
            },
      }
    }
    if (coachIn) {
      // The client's to keep or delete; the coach saves a copy, or reorders it with them.
      return { title: doc.title || 'Untitled workout', items: [saveItem, ...reorderItems] }
    }
    if (coachEdit) {
      return {
        title: doc.title || 'Untitled workout',
        items: [saveItem, programItem, ...reorderItems],
        destructive: {
          label: 'Remove assignment…',
          warning: `This removes the workout from ${ownerName}'s journal. They haven't started it yet.`,
          confirm: 'Remove assignment',
          onConfirm: deleteWorkout,
        },
      }
    }
    if (readOnly) return null
    return {
      title: doc.title || 'Untitled workout',
      items: [
        { icon: <Repeat />, label: 'Repeat as new workout', onClick: () => copyAs('workout', 'New workout created') },
        saveItem,
        programItem,
        ...reorderItems,
      ],
      destructive: skipping
        ? {
            label: 'Remove from plan…',
            warning: `Takes this workout off your plan.${planLocked ? ` ${coachName} will be notified.` : ''}`,
            confirm: 'Remove from plan',
            onConfirm: deleteWorkout,
          }
        : {
            label: 'Delete workout…',
            warning: "This removes the workout and every set logged in it. This can't be undone.",
            confirm: 'Delete workout',
            onConfirm: deleteWorkout,
          },
    }
  }
  const menuItems = menuFor()
  const menu = menuItems && { ...sheetProps('workout'), ...menuItems }

  const state: WorkoutPageState = {
    doc,
    actions,
    mode,
    readOnly,
    plan,
    log,
    isTemplate,
    isCoach,
    notesLocked,
    noteFrom,
    clientFirstName: !isOwner && client ? firstName : null,
    statsHref: (exerciseId) => (!isOwner ? `/coach/clients/${doc.owner_id}/progress/${exerciseId}` : `/exercises/${exerciseId}`),
    // A coach looking at an unstarted assignment wants the plan, not "0 of 3 sets".
    summaryMode: mode === 'edit' || (readOnly && doc.status === 'planned') ? 'edit' : completed ? 'done' : 'train',
    units,
    maxes,
    stats,
    expanded,
    toggle,
    openBlockActions: (block) => openSheet({ type: 'block', block }),
    openMaxSheet: (exerciseId, kind) => openSheet({ type: 'max', exerciseId, kind, n: Date.now() }),
    openColumnsSheet: (block) => openSheet({ type: 'columns', block }),
    addPaired: (block) => openSheet({ type: 'picker', replace: null, after: block }),
    deleteBlockWithUndo,
    startWorkout,
    promptStart,
  }

  const status = completed
    ? `Completed · ${formatTimestamp(doc.completed_at!)}`
    : doc.status === 'in_progress'
      ? 'In progress'
      : 'Planned'
  const eyebrow = programDay
    ? `${program.data?.title || 'Program'} · ${programDayLabel(programDay.day)}`
    : isTemplate
      ? isCoach
        ? 'Template'
        : 'Saved workout'
      : liveHost
        ? `${ownerName} · Live`
        : !isOwner
          ? `${ownerName} · ${status}`
          : live
            ? `Live with ${coachName} · ${status}`
            : doc.assigned_by
              ? `From ${doc.coach?.display_name || 'your coach'} · ${status}`
              : status
  const editable = mode === 'edit' && plan === 'full'
  // A client on their coach's plan still moves it to another day.
  const schedulable = editable || (planLocked && !completed)

  return (
    <WorkoutPageContext value={state}>
      <Page className={readOnly ? 'pb-16' : 'pb-40'}>
        <PageHeader
          back
          eyebrow={eyebrow}
          title={<TitleField doc={doc} editable={editable} autoFocus={fresh} placeholder={untitled} />}
          subtitle={<SubtitleField doc={doc} editable={editable} schedulable={schedulable} showDate={!isTemplate} />}
          actions={
            menu && (
              <IconButton aria-label="More actions" onClick={() => openSheet({ type: 'workout' })}>
                <Ellipsis className="size-[22px]" />
              </IconButton>
            )
          }
        />

        <UnsavedNotice workoutId={doc.id} className="-mt-1 mb-5" />

        {coachEdit && <p className="-mt-2 mb-4 px-0.5 text-footnote text-muted">You can change this until {firstName} finishes it.</p>}
        {coachIn && (
          <p className="-mt-2 mb-4 px-0.5 text-footnote text-muted">
            {firstName} is training this now. You can change anything in it, sets they've logged included; they'll see it right away.
          </p>
        )}

        {live && <LiveStrip doc={doc} host={liveHost} coachName={coachName} />}

        {((isOwner && !isTemplate && !planLocked) || withClient) && (
          <SegmentedControl<Mode>
            aria-label="Mode"
            className="-mt-1 mb-5"
            value={mode}
            onChange={switchMode}
            options={[
              { value: 'edit', label: 'Edit' },
              { value: 'train', label: completed ? 'Logged' : 'Train' },
            ]}
          />
        )}

        {completed && !isTemplate && !reordering && mode === 'train' && <CompletedSummary doc={doc} />}

        {!reordering && <WorkoutNote />}

        {reordering ? (
          <>
            <div className="mb-3 flex items-center justify-between">
              <p className="text-callout text-muted">Drag the handles to reorder.</p>
              <Button size="sm" variant="secondary" onClick={() => setReordering(false)}>
                Done
              </Button>
            </div>
            <ReorderList />
          </>
        ) : doc.workout_blocks.length === 0 ? (
          <EmptyState icon={<LayoutList />} title={isTemplate && isCoach && !programDay ? 'An empty template' : 'An empty page'}>
            {programDay
              ? `What's on ${programDayLabel(programDay.day)}. Percentages use the maxes of whoever's plan it lands on.`
              : isTemplate
                ? isCoach
                  ? "A template is a page of blocks. Use percentages, and each client's loads come from their own 1RM."
                  : 'Plan it once, start it any day. Percentages use your maxes on the day you start it.'
                : plan !== 'full'
                  ? 'Nothing planned in this workout yet.'
                  : mode === 'edit'
                    ? 'A workout is a page of blocks. Add text for warm-ups and notes, or an exercise to plan sets.'
                    : 'Nothing planned yet. Switch to Edit to add blocks.'}
          </EmptyState>
        ) : (
          <div className="flex flex-col gap-3">
            <AnimatePresence initial={false}>
              {lettered(groupBlocks(doc.workout_blocks)).map(({ unit, letter }) => (
                <motion.div
                  key={unit.key}
                  id={unit.kind === 'single' ? `block-${unit.block.id}` : undefined}
                  layout="position"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.15 } }}
                  transition={{ duration: 0.25, ease }}
                  className="scroll-mt-24 scroll-mb-32"
                >
                  {unit.kind === 'group' ? (
                    <SupersetCard blocks={unit.blocks} letter={letter} />
                  ) : unit.block.type === 'exercise' ? (
                    <ExerciseBlock block={unit.block} />
                  ) : (
                    <TextBlock block={unit.block} autoFocus={focusBlock === unit.block.id} />
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}

        {!isTemplate && (!isOwner || doc.assigned_by) && <Comments workoutId={doc.id} ownerId={doc.owner_id} />}
      </Page>

      {!readOnly && (
        <BottomBar top={mode === 'train' && !completed && !isTemplate ? <TrainStrip doc={doc} /> : undefined}>
          {mode === 'edit' ? (
            <>
              <Button variant="secondary" size="lg" className="flex-1 px-2 text-callout whitespace-nowrap" onClick={addText}>
                <Plus className="size-[18px]" strokeWidth={2.4} />
                Text Block
              </Button>
              <Button
                variant="secondary"
                size="lg"
                className="flex-1 px-2 text-callout whitespace-nowrap"
                onClick={() => openSheet({ type: 'picker', replace: null })}
              >
                <Plus className="size-[18px]" strokeWidth={2.4} />
                Exercise Block
              </Button>
            </>
          ) : completed ? (
            <Button variant="secondary" size="lg" block onClick={() => copyAs('workout', 'New workout created')} loading={copy.isPending}>
              <Repeat className="size-[18px]" />
              Repeat workout
            </Button>
          ) : doc.status === 'planned' ? (
            <Button size="lg" block onClick={startWorkout}>
              <Play className="size-[18px] fill-current" />
              {withClient ? `Start ${firstName}'s workout` : 'Start workout'}
            </Button>
          ) : (
            <Button size="lg" block onClick={() => openSheet({ type: 'finish' })}>
              {withClient ? `Finish for ${firstName}` : 'Finish workout'}
            </Button>
          )}
        </BottomBar>
      )}

      {!readOnly && (
        <>
          <ExercisePickerSheet
            {...sheetProps('picker')}
            title={sheet.type === 'picker' && sheet.replace ? 'Change exercise' : sheet.type === 'picker' && sheet.after ? 'Pair an exercise' : 'Add exercise'}
            onPick={pickExercise}
            onPickOneOff={pickOneOff}
          />
          <ColumnsSheet
            {...sheetProps('columns')}
            block={sheet.type === 'columns' ? (doc.workout_blocks.find((b) => b.id === sheet.block.id) ?? sheet.block) : null}
          />
          <MaxSheet
            key={sheet.type === 'max' ? sheet.n : 'max'}
            {...sheetProps('max')}
            exerciseId={sheet.type === 'max' ? sheet.exerciseId : null}
            kind={sheet.type === 'max' ? sheet.kind : 'one_rm'}
            ownerId={doc.owner_id}
            ownerName={isOwner ? undefined : ownerName}
          />
          <BlockActionsSheet
            {...sheetProps('block')}
            block={sheet.type === 'block' ? (doc.workout_blocks.find((b) => b.id === sheet.block.id) ?? sheet.block) : null}
            onReorder={() => setReordering(true)}
            onChangeExercise={(block) => window.setTimeout(() => openSheet({ type: 'picker', replace: block }), 250)}
            onTextToSets={textToSets}
          />
          <FinishSheet
            {...sheetProps('finish')}
            onFinished={
              withClient
                ? () => {
                    setSheetOpen(false)
                    toast.success(`${firstName}'s workout is finished`, { description: 'Saved to their history.' })
                  }
                : undefined
            }
          />
          <ScheduleSheet
            {...sheetProps('schedule')}
            onSchedule={(date, time) => copyAndStay('workout', `Added to ${lowerRelative(formatScheduled(date))}`, date, time)}
          />
        </>
      )}
      {menu && <WorkoutActionsSheet {...menu} />}
      {menu && <AddToProgramSheet key={sheet.type === 'program' ? sheet.n : 'program'} {...sheetProps('program')} workout={doc} />}
    </WorkoutPageContext>
  )
}

/** The first exercise with a set still to do, opened when training begins. A superset opens whole: its exercises are done in turns. */
function firstToTrain(blocks: BlockWithSets[]): Set<string> {
  const first = blocks.find((b) => b.type === 'exercise' && b.workout_sets.some((s) => !s.completed_at))
  return new Set(first ? (supersetOf(blocks, first.id) ?? [first]).map((b) => b.id) : [])
}

/** Supersets are lettered A, B, C… down the page, so their exercises read A1, A2. */
function lettered<U extends { kind: string }>(units: U[]) {
  let groups = 0
  return units.map((unit) => ({ unit, letter: unit.kind === 'group' ? String.fromCharCode(65 + (groups++ % 26)) : '' }))
}

function TitleField({
  doc,
  editable,
  autoFocus,
  placeholder,
}: {
  doc: WorkoutDoc
  editable: boolean
  autoFocus: boolean
  placeholder: string
}) {
  const { actions } = useWorkoutPage()
  const { draft, setDraft, setFocused } = useDraft(doc.title)
  const { schedule, flush } = useAutosave((title: string) => actions.updateWorkout.mutate({ title }))
  if (!editable) return <>{doc.title || placeholder}</>
  return (
    <input
      aria-label="Workout title"
      autoFocus={autoFocus}
      placeholder={placeholder}
      value={draft}
      enterKeyHint="done"
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false)
        flush()
      }}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      onChange={(e) => {
        setDraft(e.target.value)
        schedule(e.target.value)
      }}
      className="w-full bg-transparent outline-none placeholder:text-faint"
    />
  )
}

function SubtitleField({ doc, editable, schedulable, showDate }: { doc: WorkoutDoc; editable: boolean; schedulable: boolean; showDate: boolean }) {
  const { actions } = useWorkoutPage()
  const uid = useUserId()
  const { draft, setDraft, setFocused } = useDraft(doc.subtitle)
  const { schedule, flush } = useAutosave((subtitle: string) => actions.updateWorkout.mutate({ subtitle }))

  // A time only means something on a day, so clearing the date clears it too.
  const date = (
    <span className="flex flex-wrap gap-2">
      <DatePill
        label="Workout date"
        value={doc.scheduled_for}
        onChange={
          schedulable
            ? (scheduled_for) => actions.updateWorkout.mutate(scheduled_for ? { scheduled_for } : { scheduled_for: null, scheduled_time: null })
            : undefined
        }
      />
      {doc.scheduled_for && (schedulable || doc.scheduled_time) && (
        <TimePill
          label="Workout time"
          value={doc.scheduled_time}
          onChange={
            schedulable
              ? (scheduled_time) => {
                  actions.updateWorkout.mutate({ scheduled_time })
                  // Your own workout at a time: a reminder is the point, if this device isn't set up for one.
                  if (scheduled_time && doc.owner_id === uid) void offerReminders()
                }
              : undefined
          }
        />
      )}
    </span>
  )

  return (
    <span className="mt-1 flex flex-col gap-2.5">
      {editable ? (
        <input
          aria-label="Workout subtitle"
          placeholder="Add a subtitle"
          value={draft}
          enterKeyHint="done"
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false)
            flush()
          }}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          onChange={(e) => {
            setDraft(e.target.value)
            schedule(e.target.value)
          }}
          className="w-full bg-transparent text-body text-muted outline-none placeholder:text-faint"
        />
      ) : (
        doc.subtitle && <span>{doc.subtitle}</span>
      )}
      {showDate && (schedulable || doc.scheduled_for) && !doc.completed_at && <span>{date}</span>}
    </span>
  )
}
