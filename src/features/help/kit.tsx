import { useState, type ReactNode } from 'react'
import { Info, Lightbulb, Maximize2, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { Card } from '@/ui/Card'
import { cn } from '@/ui/cn'
import { Sheet } from '@/ui/Sheet'
import { SHOTS, type ShotName } from './shots.gen'
import type { ShotInfo } from './types'

/* The pieces a topic's text is written with. Everything uses the app's own tokens, so it follows the theme. */

/** Text that names something on screen, or a term being defined. */
export const B = ({ children }: { children: ReactNode }) => <strong className="font-semibold text-text">{children}</strong>

/** A control as it appears on screen: its label, and its icon when it has one. */
export function Ui({ icon: Icon, label, children }: { icon?: LucideIcon; label?: string; children?: ReactNode }) {
  return (
    <span className="mx-px inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-border bg-surface-2/80 px-2 align-[1px] text-subhead leading-[1.45] font-semibold text-text">
      {Icon && <Icon aria-hidden className="size-3.5 shrink-0" strokeWidth={2.4} />}
      {children ?? (label && <span className="sr-only">{label}</span>)}
    </span>
  )
}

/** A numbered marker, matching the dots drawn on a screenshot. */
export const M = ({ n }: { n: number }) => (
  <span
    aria-label={`marker ${n}`}
    className="mx-0.5 inline-flex size-5 items-center justify-center rounded-full bg-accent-fill align-[1px] text-caption font-bold text-on-accent tabular-nums"
  >
    {n}
  </span>
)

/** A marker and what it points at, kept on one line: for captions. */
export const K = ({ n, children }: { n: number; children: ReactNode }) => (
  <span className="whitespace-nowrap">
    <M n={n} /> {children}
  </span>
)

/** A link to another part of the manual. */
export function See({ topic, section, children }: { topic: string; section?: string; children: ReactNode }) {
  return (
    <Link to={`/help/${topic}${section ? `#${section}` : ''}`} viewTransition className="font-semibold text-accent-text">
      {children}
    </Link>
  )
}

export const Bullets = ({ children }: { children: ReactNode }) => (
  <ul className="flex list-disc flex-col gap-1.5 pl-5 marker:text-faint">{children}</ul>
)

/** Numbered steps, counted by CSS so each Step stays a plain list item. */
export const Steps = ({ children }: { children: ReactNode }) => <ol className="flex flex-col gap-3 [counter-reset:step]">{children}</ol>

export const Step = ({ children }: { children: ReactNode }) => (
  <li className="flex gap-3 [counter-increment:step] before:mt-px before:flex before:size-6 before:shrink-0 before:items-center before:justify-center before:rounded-full before:bg-accent-soft before:text-footnote before:font-semibold before:text-accent-text before:content-[counter(step)]">
    <div className="min-w-0 flex-1">{children}</div>
  </li>
)

function Callout({ icon: Icon, iconClass, title, children }: { icon: LucideIcon; iconClass: string; title: string; children: ReactNode }) {
  return (
    <Card variant="inset" className="flex gap-3 p-4 text-subhead">
      <Icon aria-hidden className={cn('mt-0.5 size-[18px] shrink-0', iconClass)} />
      <div className="min-w-0 flex-1">
        <span className="font-semibold text-text">{title}</span> {children}
      </div>
    </Card>
  )
}

export const Tip = ({ title = 'Tip.', children }: { title?: string; children: ReactNode }) => (
  <Callout icon={Lightbulb} iconClass="text-pr" title={title}>
    {children}
  </Callout>
)

/** A caveat: coach only, website only, and the like. */
export const Note = ({ title = 'Note.', children }: { title?: string; children: ReactNode }) => (
  <Callout icon={Info} iconClass="text-accent-text" title={title}>
    {children}
  </Callout>
)

/**
 * The image with its numbered markers laid over it. The wrapper hugs the image so the markers line up:
 * full width in the page (so its height is known before the image loads and nothing jumps), or
 * shrink-wrapped in the enlarged view, where the height is what's limited.
 */
function ShotImage({ shot, alt, className, eager, fill }: { shot: ShotInfo; alt: string; className?: string; eager?: boolean; fill?: boolean }) {
  return (
    <span className={cn('relative max-w-full align-top', fill ? 'block w-full' : 'inline-block')}>
      <img
        src={shot.src}
        width={shot.w}
        height={shot.h}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        className={cn('block bg-surface-2', className)}
      />
      {shot.marks.map((m, i) => (
        <span
          key={i}
          aria-hidden
          style={{ left: `${m.x}%`, top: `${m.y}%` }}
          className="absolute flex size-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-accent-fill text-[11px] font-bold text-on-accent tabular-nums shadow-float ring-2 ring-white/80"
        >
          {i + 1}
        </span>
      ))}
    </span>
  )
}

function Figure({ name, alt, caption, phone }: { name: ShotName; alt: string; caption?: ReactNode; phone: boolean }) {
  const shot: ShotInfo = SHOTS[name]
  const [open, setOpen] = useState(false)

  return (
    <figure className="my-1 flex flex-col items-center gap-2.5">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Show larger: ${alt}`}
        data-interactive
        className={cn(
          'glass-card relative select-none p-1.5 transition-[scale] duration-150 active:scale-[0.98]',
          phone ? 'w-[min(260px,80%)] rounded-[30px]' : 'w-full rounded-card',
        )}
      >
        <ShotImage shot={shot} alt={alt} fill className={cn('h-auto w-full', phone ? 'rounded-[24px]' : 'rounded-tile')} />
        <span className="glass-control absolute right-3 bottom-3 flex size-8 items-center justify-center rounded-full text-text">
          <Maximize2 aria-hidden className="size-3.5" strokeWidth={2.4} />
        </span>
      </button>
      {caption && <figcaption className="max-w-[36ch] text-center text-footnote text-balance text-muted">{caption}</figcaption>}

      <Sheet open={open} onOpenChange={setOpen} title={alt} tall>
        <div className="flex min-h-0 flex-1 items-start justify-center pb-4">
          <ShotImage shot={shot} alt={alt} eager className="h-auto max-h-[calc(88dvh-120px)] w-auto rounded-[18px]" />
        </div>
      </Sheet>
    </figure>
  )
}

/** A whole phone screen, framed like a device. */
export const Shot = (props: { name: ShotName; alt: string; caption?: ReactNode }) => <Figure {...props} phone />

/** A close-up of part of a screen (one card, one sheet), full width. */
export const Detail = (props: { name: ShotName; alt: string; caption?: ReactNode }) => <Figure {...props} phone={false} />
