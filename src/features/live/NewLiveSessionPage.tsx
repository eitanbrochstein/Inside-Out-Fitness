import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Check, FileText, Radio } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { ClientChecklist, firstName, NoClients, PickerButton, useChosenClients, usePersonalization } from '@/features/coaching/pickers'
import { liveErrorMessage, useActiveLiveSession, useCreateLiveSession } from '@/data/useLive'
import { workoutQuery } from '@/data/useWorkout'
import { useTemplates } from '@/data/useWorkouts'
import { todayISO } from '@/lib/dates'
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
 * client gets their own copy, loads from their own maxes, and an invitation to join.
 */
export function NewLiveSessionPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const templates = useTemplates()
  const active = useActiveLiveSession()
  const { clients, selected, toggle, chosen } = useChosenClients()
  const create = useCreateLiveSession()
  const [title, setTitle] = useState('')
  const [picking, setPicking] = useState(false)

  const picked = params.get('template')
  const templateId = picked === BLANK ? null : (picked ?? templates.data?.[0]?.id ?? null)
  const template = useQuery({ ...workoutQuery(templateId ?? ''), enabled: !!templateId }).data
  const personalization = usePersonalization(template, clients.data)

  const submit = () => {
    if (chosen.length === 0) return
    const id = crypto.randomUUID()
    create.mutate(
      { id, clientIds: chosen.map((c) => c.id), templateId, title, day: todayISO() },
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
          value={templateId ? template?.title || 'Untitled template' : 'Blank workout'}
          detail={templateId ? "Each client's loads come from their own maxes" : 'Build it together as you go'}
          onClick={() => setPicking(true)}
        />

        <div className="mt-3">
          <TextField
            label="Session name"
            placeholder={(templateId ? template?.title : null) || 'Live workout'}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            enterKeyHint="done"
          />
        </div>

        <ClientChecklist label="Who's training" clients={clients.data} selected={selected} toggle={toggle} detail={templateId ? personalization.detail : undefined} />

        {templateId && personalization.card(chosen)}

        <Sheet open={picking} onOpenChange={setPicking} title="Choose a workout">
          <div className="flex flex-col pb-2">
            <SheetAction icon={templateId ? <FileText /> : <Check className="text-accent-text" strokeWidth={2.6} />} onClick={() => pickTemplate(BLANK)}>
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
        <Button size="lg" block disabled={chosen.length === 0} loading={create.isPending} onClick={submit}>
          <Radio className="size-[18px]" />
          {chosen.length > 1 ? `Go live with ${chosen.length} clients` : chosen.length === 1 ? `Go live with ${firstName(chosen[0])}` : 'Go live'}
        </Button>
      </BottomBar>
    </>
  )
}
