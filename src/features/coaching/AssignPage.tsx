import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CalendarRange, Check, ClipboardList, Plus } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { useAssignTemplate } from '@/data/useCoaching'
import { useProgram, usePrograms, useStartProgram } from '@/data/usePrograms'
import { useNewProgram } from '@/features/library/useNewProgram'
import { ProgramWindow, WeekStartPicker } from '@/features/plan/StartProgramSheet'
import { useNewWorkout } from '@/features/workouts/useNewWorkout'
import { workoutQuery } from '@/data/useWorkout'
import { useTemplates } from '@/data/useWorkouts'
import { firstMonday } from '@/lib/calendar'
import { formatScheduled, lowerRelative, todayISO } from '@/lib/dates'
import { plural } from '@/lib/format'
import { BottomBar } from '@/ui/BottomBar'
import { Button } from '@/ui/Button'
import { DatePill } from '@/ui/DatePill'
import { TimePill } from '@/ui/TimePill'
import { EmptyState } from '@/ui/EmptyState'
import { Page } from '@/ui/Page'
import { PageHeader } from '@/ui/PageHeader'
import { SectionLabel } from '@/ui/SectionLabel'
import { SegmentedControl } from '@/ui/SegmentedControl'
import { Sheet, SheetAction } from '@/ui/Sheet'
import { Skeleton } from '@/ui/Skeleton'
import { ClientChecklist, firstName, NoClients, PickerButton, useChosenClients, usePersonalization } from './pickers'

type Mode = 'workout' | 'program'

/** Assign one workout on a date, or a whole program from a Monday, to any of your clients. */
export function AssignPage() {
  const [params, setParams] = useSearchParams()
  const mode: Mode = params.get('program') || params.get('mode') === 'program' ? 'program' : 'workout'
  const switcher = (
    <SegmentedControl<Mode>
      aria-label="What to assign"
      className="mb-5"
      value={mode}
      onChange={(m) =>
        setParams(
          (p) => {
            p.delete('template')
            p.delete('program')
            if (m === 'program') p.set('mode', 'program')
            else p.delete('mode')
            return p
          },
          { replace: true },
        )
      }
      options={[
        { value: 'workout', label: 'Workout' },
        { value: 'program', label: 'Program' },
      ]}
    />
  )
  return mode === 'program' ? <AssignProgram switcher={switcher} /> : <AssignWorkout switcher={switcher} />
}

function AssignWorkout({ switcher }: { switcher: ReactNode }) {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const templates = useTemplates()
  const { clients, fromClient, selected, toggle, chosen } = useChosenClients()
  const newTemplate = useNewWorkout('template')
  const assign = useAssignTemplate()
  const [date, setDate] = useState<string>(todayISO())
  const [time, setTime] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)

  const templateId = params.get('template') ?? templates.data?.[0]?.id ?? null
  const template = useQuery({ ...workoutQuery(templateId ?? ''), enabled: !!templateId }).data
  const personalization = usePersonalization(template, clients.data)

  const submit = () => {
    if (!templateId || chosen.length === 0) return
    assign.mutate(
      { templateId, clientIds: chosen.map((c) => c.id), scheduledFor: date || null, scheduledTime: time },
      {
        onSuccess: () => {
          toast.success(`Assigned to ${chosen.map(firstName).join(', ')}`, {
            description: "It's on their plan now.",
          })
          navigate(fromClient ? `/coach/clients/${fromClient}` : '/coach', { replace: true, viewTransition: true })
        },
      },
    )
  }

  if (templates.isPending || clients.isPending) {
    return (
      <Page>
        <PageHeader back eyebrow="Coaching" title="Assign Workout" />
        {switcher}
        <Skeleton className="h-80" />
      </Page>
    )
  }

  if (!templates.data?.length || !clients.data?.length) {
    return (
      <Page>
        <PageHeader back eyebrow="Coaching" title="Assign Workout" />
        {switcher}
        {!clients.data?.length ? (
          <NoClients />
        ) : (
          <EmptyState icon={<ClipboardList />} title="No templates yet" action={<Button onClick={newTemplate}>New Template</Button>}>
            Create a template to assign first.
          </EmptyState>
        )}
      </Page>
    )
  }

  return (
    <>
      <Page className="pb-36">
        <PageHeader back eyebrow="Coaching" title="Assign Workout" subtitle="Each client's loads come from their own maxes" />
        {switcher}

        <PickerButton label="Workout template" value={template?.title || 'Untitled template'} onClick={() => setPicking(true)} />

        <div className="mt-3 flex flex-wrap gap-2">
          <DatePill size="md" label="Scheduled date" value={date || null} onChange={(d) => setDate(d ?? '')} />
          {date && <TimePill size="md" label="Scheduled time" value={time} onChange={setTime} />}
        </div>

        <ClientChecklist clients={clients.data} selected={selected} toggle={toggle} detail={personalization.detail} />

        {personalization.card(chosen)}

        <Sheet open={picking} onOpenChange={setPicking} title="Choose a template">
          <div className="flex flex-col pb-2">
            {templates.data.map((t) => (
              <SheetAction
                key={t.id}
                icon={t.id === templateId ? <Check className="text-accent-text" strokeWidth={2.6} /> : <span />}
                onClick={() => {
                  setParams((p) => {
                    p.set('template', t.id)
                    return p
                  }, { replace: true })
                  setPicking(false)
                }}
              >
                {t.title || 'Untitled template'}
              </SheetAction>
            ))}
            <SheetAction icon={<Plus />} onClick={newTemplate}>
              New template
            </SheetAction>
          </div>
        </Sheet>
      </Page>
      <BottomBar>
        <Button size="lg" block disabled={!templateId || chosen.length === 0} loading={assign.isPending} onClick={submit}>
          {chosen.length > 1 ? `Assign to ${chosen.length} clients` : 'Assign Workout'}
        </Button>
      </BottomBar>
    </>
  )
}

function AssignProgram({ switcher }: { switcher: ReactNode }) {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const programs = usePrograms()
  const { clients, fromClient, selected, toggle, chosen } = useChosenClients()
  const newProgram = useNewProgram()
  const start = useStartProgram()
  const [monday, setMonday] = useState(() => firstMonday(todayISO()))
  const [picking, setPicking] = useState(false)

  const programId = params.get('program') ?? programs.data?.[0]?.id ?? null
  const program = useProgram(programId).data

  const submit = () => {
    if (!programId || chosen.length === 0) return
    start.mutate(
      { programId, start: monday, clientIds: chosen.map((c) => c.id), skipBefore: todayISO() },
      {
        onSuccess: () => {
          toast.success(`Started for ${chosen.map(firstName).join(', ')}`, {
            description: `It's on their plans from ${lowerRelative(formatScheduled(monday))}.`,
          })
          navigate(fromClient ? `/coach/clients/${fromClient}?week=${monday}` : '/coach', { replace: true, viewTransition: true })
        },
      },
    )
  }

  if (programs.isPending || clients.isPending) {
    return (
      <Page>
        <PageHeader back eyebrow="Coaching" title="Assign Program" />
        {switcher}
        <Skeleton className="h-80" />
      </Page>
    )
  }

  if (!programs.data?.length || !clients.data?.length) {
    return (
      <Page>
        <PageHeader back eyebrow="Coaching" title="Assign Program" />
        {switcher}
        {!clients.data?.length ? (
          <NoClients />
        ) : (
          <EmptyState icon={<CalendarRange />} title="No programs yet" action={<Button onClick={newProgram}>New Program</Button>}>
            A program strings workouts into weeks. Build one, then start it for several clients at once.
          </EmptyState>
        )}
      </Page>
    )
  }

  return (
    <>
      <Page className="pb-36">
        <PageHeader back eyebrow="Coaching" title="Assign Program" subtitle="Each client's loads come from their own maxes" />
        {switcher}

        <PickerButton
          label="Program"
          value={program?.title || 'Untitled program'}
          detail={program && `${plural(program.week_count, 'week')} · ${plural(program.workouts.length, 'workout')}`}
          onClick={() => setPicking(true)}
        />

        <SectionLabel className="mt-6 mb-2 px-1">First week</SectionLabel>
        <div className="flex flex-col gap-3 px-1">
          <WeekStartPicker value={monday} onChange={setMonday} />
          {program && <ProgramWindow program={program} monday={monday} />}
        </div>

        <ClientChecklist clients={clients.data} selected={selected} toggle={toggle} />

        <Sheet open={picking} onOpenChange={setPicking} title="Choose a program">
          <div className="flex flex-col pb-2">
            {programs.data.map((p) => (
              <SheetAction
                key={p.id}
                icon={p.id === programId ? <Check className="text-accent-text" strokeWidth={2.6} /> : <span />}
                onClick={() => {
                  setParams((q) => {
                    q.set('program', p.id)
                    return q
                  }, { replace: true })
                  setPicking(false)
                }}
              >
                {p.title || 'Untitled program'}
              </SheetAction>
            ))}
            <SheetAction icon={<Plus />} onClick={newProgram}>
              New program
            </SheetAction>
          </div>
        </Sheet>
      </Page>
      <BottomBar>
        <Button
          size="lg"
          block
          disabled={!programId || chosen.length === 0 || !program?.workouts.length}
          loading={start.isPending}
          onClick={submit}
        >
          {chosen.length > 1 ? `Assign to ${chosen.length} clients` : 'Assign Program'}
        </Button>
      </BottomBar>
    </>
  )
}
