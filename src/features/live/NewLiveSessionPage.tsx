import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, CloudOff, FileText, Radio } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { ClientChecklist, firstName, NoClients, PickerButton, useChosenClients, usePersonalization } from '@/features/coaching/pickers'
import { liveErrorMessage, useActiveLiveSession, useCreateLiveSession } from '@/data/useLive'
import { useUnsaved } from '@/data/useUnsaved'
import { workoutQuery } from '@/data/useWorkout'
import { useTemplates } from '@/data/useWorkouts'
import { plural } from '@/lib/format'
import { BottomBar } from '@/ui/BottomBar'
import { Button, ButtonLink } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { Page } from '@/ui/Page'
import { PageHeader } from '@/ui/PageHeader'
import { Sheet, SheetAction } from '@/ui/Sheet'
import { Skeleton } from '@/ui/Skeleton'
import { TextField } from '@/ui/TextField'

const BLANK = 'blank'

/**
 * Going live: the coach picks a template (or a blank page) and the clients training with them now. Each
 * client gets their own copy, loads from their own maxes, and an invitation to join. Nothing is picked
 * for the coach: the workout is chosen on purpose, and its exercises show before going live.
 */
export function NewLiveSessionPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const templates = useTemplates()
  const active = useActiveLiveSession()
  const { clients, selected, toggle, chosen } = useChosenClients()
  const create = useCreateLiveSession()
  const [title, setTitle] = useState('')
  const picked = params.get('template')
  // Opened from Coaching, the workout is chosen first; from a template's ⋯, it's that template.
  const [picking, setPicking] = useState(!picked)

  const templateId = picked && picked !== BLANK ? picked : null
  const template = useQuery({ ...workoutQuery(templateId ?? ''), enabled: !!templateId }).data
  const personalization = usePersonalization(template, clients.data)
  const unsaved = useUnsaved(templateId ?? undefined)
  const exercises = (template?.workout_blocks ?? []).filter((b) => b.type === 'exercise')

  const submit = () => {
    if (chosen.length === 0 || !picked) return
    const id = crypto.randomUUID()
    create.mutate(
      { id, clientIds: chosen.map((c) => c.id), templateId, title },
      {
        onSuccess: () => {
          toast.success(`You're live with ${chosen.map(firstName).join(', ')}`, { description: "They've been invited to join." })
          navigate(`/coach/live/${id}`, { replace: true, viewTransition: true })
        },
        onError: (e) => toast.error(liveErrorMessage(e)),
      },
    )
  }

  const header = <PageHeader back eyebrow="Coaching" title="Go Live" subtitle="Train clients together, right now" />

  if (templates.isPending || clients.isPending || active.isPending) {
    return (
      <Page>
        {header}
        <Skeleton className="h-80" />
      </Page>
    )
  }

  if (active.data) {
    return (
      <Page>
        {header}
        <Card className="px-4 py-4">
          <p className="text-headline font-semibold">{active.data.title || 'Live workout'} is still open</p>
          <p className="mt-1 text-subhead text-muted">End it before you go live again. You can add people to it instead.</p>
          <ButtonLink to={`/coach/live/${active.data.id}`} replace size="lg" block className="mt-4">
            <Radio className="size-[18px]" /> Open the session
          </ButtonLink>
        </Card>
      </Page>
    )
  }

  if (!clients.data?.length) {
    return (
      <Page>
        {header}
        <NoClients>Invite a client to train with them live.</NoClients>
      </Page>
    )
  }

  const pickTemplate = (id: string) => {
    setParams(
      (p) => {
        p.set('template', id)
        return p
      },
      { replace: true },
    )
    setPicking(false)
  }

  return (
    <>
      <Page className="pb-36">
        {header}

        <PickerButton
          label="Workout"
          value={!picked ? 'Choose a workout' : templateId ? template?.title || 'Untitled template' : 'Blank workout'}
          detail={
            !picked ? 'A template, or a blank page' : templateId ? "Each client's loads come from their own maxes" : 'Build it together as you go'
          }
          onClick={() => setPicking(true)}
        />

        {templateId && template && (
          <Card className="mt-3 px-4 py-3.5">
            {exercises.length ? (
              <ol className="flex flex-col gap-1 text-callout">
                {exercises.map((b) => (
                  <li key={b.id} className="flex justify-between gap-3">
                    <span className="min-w-0 truncate">{b.exercise?.name ?? 'Exercise'}</span>
                    <span className="shrink-0 text-muted tabular-nums">{plural(b.workout_sets.length, 'set')}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-callout text-muted">No exercises in this template yet.</p>
            )}
            {unsaved.edits.length > 0 && (
              <p className="mt-2.5 flex items-center gap-1.5 text-footnote text-warn">
                <CloudOff className="size-3.5 shrink-0" />
                {unsaved.problem
                  ? "Some changes to it haven't uploaded. Going live waits for them."
                  : 'Uploading your latest changes to it…'}
              </p>
            )}
          </Card>
        )}

        <div className="mt-3">
          <TextField
            label="Session name (optional)"
            placeholder={(templateId ? template?.title : null) || 'Live workout'}
            hint={templateId && template ? `Names the session. The workout is still ${template.title || 'this template'}.` : undefined}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            enterKeyHint="done"
          />
        </div>

        <ClientChecklist label="Who's training" clients={clients.data} selected={selected} toggle={toggle} detail={templateId ? personalization.detail : undefined} />

        {templateId && personalization.card(chosen)}

        <Sheet open={picking} onOpenChange={setPicking} title="Choose a workout">
          <div className="flex flex-col pb-2">
            <SheetAction icon={picked === BLANK ? <Check className="text-accent-text" strokeWidth={2.6} /> : <FileText />} onClick={() => pickTemplate(BLANK)}>
              Blank workout
            </SheetAction>
            {templates.data?.map((t) => (
              <SheetAction
                key={t.id}
                icon={t.id === templateId ? <Check className="text-accent-text" strokeWidth={2.6} /> : <span />}
                onClick={() => pickTemplate(t.id)}
              >
                {t.title || 'Untitled template'}
              </SheetAction>
            ))}
          </div>
        </Sheet>
      </Page>
      <BottomBar>
        <Button size="lg" block disabled={chosen.length === 0 || !picked} loading={create.isPending} onClick={submit}>
          <Radio className="size-[18px]" />
          {chosen.length > 1 ? `Go live with ${chosen.length} clients` : chosen.length === 1 ? `Go live with ${firstName(chosen[0])}` : 'Go live'}
        </Button>
      </BottomBar>
    </>
  )
}
