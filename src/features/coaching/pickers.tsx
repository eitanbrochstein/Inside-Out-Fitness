// Pieces shared by the pages that send something to several clients at once: assigning a workout or a
// program, and going live.
import { useMemo, useState, type ReactNode } from 'react'
import { ChevronRight, Users } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router'
import { MAX_LABEL, type MaxKind, type WorkoutDoc } from '@/data/types'
import { useClientMaxes, useClients, type Client } from '@/data/useCoaching'
import { formatNumber, formatWeight, isPercentSet, percentLoad } from '@/lib/load'
import { Button } from '@/ui/Button'
import { Card } from '@/ui/Card'
import { CheckIndicator } from '@/ui/Checkbox'
import { cn } from '@/ui/cn'
import { EmptyState } from '@/ui/EmptyState'
import { SectionLabel } from '@/ui/SectionLabel'

export const firstName = (c: Client) => c.name.split(/\s+/)[0]

/** The clients ticked so far: none, or the one whose page this was opened from (?client=). */
export function useChosenClients() {
  const [params] = useSearchParams()
  const fromClient = params.get('client')
  const clients = useClients()
  const [selected, setSelected] = useState<Set<string>>(() => new Set(fromClient ? [fromClient] : []))
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const chosen = (clients.data ?? []).filter((c) => selected.has(c.id))
  return { clients, fromClient, selected, toggle, chosen }
}

export function PickerButton({ label, value, detail, onClick }: { label: string; value: string; detail?: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      data-interactive
      onClick={onClick}
      className="glass-card flex w-full select-none items-center gap-3 rounded-card px-4 py-4 text-left active:scale-[0.98]"
    >
      <span className="min-w-0 flex-1">
        <SectionLabel>{label}</SectionLabel>
        <span className="mt-1.5 block truncate text-headline font-bold">{value}</span>
        {detail && <span className="mt-0.5 block truncate text-subhead text-muted">{detail}</span>}
      </span>
      <ChevronRight className="size-5 shrink-0 text-faint" />
    </button>
  )
}

export function ClientChecklist({
  clients,
  selected,
  toggle,
  detail,
  label = 'Select clients',
}: {
  clients: Client[]
  selected: Set<string>
  toggle: (id: string) => void
  detail?: (c: Client) => ReactNode
  label?: string
}) {
  return (
    <>
      <SectionLabel className="mt-6 mb-2 px-1">{label}</SectionLabel>
      <div className="flex flex-col gap-3">
        {clients.map((c) => {
          const on = selected.has(c.id)
          return (
            <button
              key={c.id}
              type="button"
              role="checkbox"
              aria-checked={on}
              data-interactive
              onClick={() => toggle(c.id)}
              className={cn(
                'glass-card flex select-none items-center gap-4 rounded-card px-4 py-3.5 text-left active:scale-[0.98]',
                on && 'border-accent-ring',
              )}
            >
              <CheckIndicator checked={on} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-headline font-semibold">{c.name}</span>
                {detail?.(c)}
              </span>
            </button>
          )
        })}
      </div>
    </>
  )
}

export function NoClients({ children = 'Invite a client to assign workouts to.' }: { children?: ReactNode }) {
  const navigate = useNavigate()
  return (
    <EmptyState
      icon={<Users />}
      title="No clients yet"
      action={<Button onClick={() => navigate('/coach/clients', { viewTransition: true })}>Invite a client</Button>}
    >
      {children}
    </EmptyState>
  )
}

/**
 * How a template's percentages land on each client: the heaviest percentage of its first percent-based
 * exercise, like "Bench · 80%", against each client's max for it.
 */
export function usePersonalization(template: WorkoutDoc | null | undefined, clients: Client[] | undefined) {
  const clientIds = useMemo(() => (clients ?? []).map((c) => c.id), [clients])
  const maxOf = useClientMaxes(clientIds)
  const key = useMemo(() => {
    for (const b of template?.workout_blocks ?? []) {
      const percents = b.workout_sets.filter(isPercentSet).map((s) => s.target_percent!)
      if (b.exercise && percents.length) return { exercise: b.exercise, kind: b.max_kind as MaxKind, percent: Math.max(...percents) }
    }
    return null
  }, [template])

  /** Under a client's name in the checklist: their max for the key exercise, or that they have none. */
  const detail = (c: Client) => {
    if (!key) return null
    const max = maxOf(c.id, key.exercise.id, key.kind)
    return (
      <span className={cn('block text-subhead', max ? 'text-muted' : 'text-warn')}>
        {max ? `${key.exercise.name} ${MAX_LABEL[key.kind]}: ${formatWeight(max.value_kg, c.unit)}` : `No ${key.exercise.name} ${MAX_LABEL[key.kind]} yet`}
      </span>
    )
  }

  /** What each chosen client's heaviest set comes to. */
  const card = (chosen: Client[]) =>
    key &&
    chosen.length > 0 && (
      <Card className="mt-4 px-4 py-4">
        <SectionLabel>Automatic personalization</SectionLabel>
        <ul className="mt-2.5 flex flex-col gap-1.5 text-body tabular-nums">
          {chosen.map((c) => {
            const max = maxOf(c.id, key.exercise.id, key.kind)
            const load = percentLoad({ maxKg: max?.value_kg ?? null, percent: key.percent, unit: c.unit, rounding: c.rounding })
            return (
              <li key={c.id}>
                {firstName(c)} <span className="text-faint">·</span> {formatNumber(key.percent)}% ={' '}
                {load ? (
                  <span className="font-semibold">
                    {formatNumber(load.display)} {c.unit}
                  </span>
                ) : (
                  <span className="text-warn">set a {MAX_LABEL[key.kind]} to calculate</span>
                )}
              </li>
            )
          })}
        </ul>
        <p className="mt-3 text-footnote text-faint">{key.exercise.name}, heaviest set. Every percentage set is personalized the same way.</p>
      </Card>
    )

  return { detail, card }
}
