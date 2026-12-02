import { useEffect } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Link, Navigate, useLocation, useParams } from 'react-router'
import { ButtonLink } from '@/ui/Button'
import { Chip } from '@/ui/Chip'
import { cn } from '@/ui/cn'
import { riseDelay } from '@/ui/motion'
import { Page } from '@/ui/Page'
import { PageHeader } from '@/ui/PageHeader'
import { SectionLabel } from '@/ui/SectionLabel'
import { groupLabel, neighbors, topicById } from './topics'
import type { Topic } from './types'

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function HelpTopicPage() {
  const { topic: id = '' } = useParams()
  const { hash } = useLocation()
  const topic = topicById(id)

  // The page renders after the browser looks for the anchor, so a link to a section needs this.
  useEffect(() => {
    if (hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView()
  }, [id, hash])

  if (!topic) return <Navigate to="/help" replace />

  const jump = (sectionId: string) => {
    document.getElementById(sectionId)?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' })
    // Only the address changes, so Back still leaves the topic and the scroll isn't reset.
    window.history.replaceState(window.history.state, '', `#${sectionId}`)
  }

  return (
    <Page>
      <PageHeader back="/help" eyebrow={groupLabel(topic.group)} title={topic.title} subtitle={topic.summary} />

      {topic.sections.length > 1 && (
        <nav aria-label="On this page">
          <SectionLabel className="mb-2 px-1">On this page</SectionLabel>
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
            {topic.sections.map((s) => (
              <Chip key={s.id} selected={false} onClick={() => jump(s.id)}>
                {s.title}
              </Chip>
            ))}
          </div>
        </nav>
      )}

      {topic.sections.map((s, i) => (
        <section
          key={s.id}
          id={s.id}
          className="mt-9 animate-rise scroll-mt-[calc(env(safe-area-inset-top)+20px)]"
          style={riseDelay(i)}
          aria-labelledby={`${s.id}-title`}
        >
          <h2 id={`${s.id}-title`} className="font-display text-title-3 font-semibold text-balance">
            {s.title}
          </h2>
          <div className="mt-2.5 flex flex-col gap-3 text-callout leading-relaxed text-muted">{s.body}</div>
        </section>
      ))}

      <TopicFooter topic={topic} />
    </Page>
  )
}

function TopicFooter({ topic }: { topic: Topic }) {
  const { prev, next } = neighbors(topic.id)
  return (
    <footer className="mt-12">
      <nav aria-label="More topics" className="grid grid-cols-2 gap-3">
        {prev ? <NeighborLink topic={prev} dir="prev" /> : <span />}
        {next ? <NeighborLink topic={next} dir="next" /> : <span />}
      </nav>
      <ButtonLink to="/help" variant="secondary" block className="mt-3">
        All topics
      </ButtonLink>
    </footer>
  )
}

function NeighborLink({ topic, dir }: { topic: Topic; dir: 'prev' | 'next' }) {
  const next = dir === 'next'
  return (
    <Link
      to={`/help/${topic.id}`}
      viewTransition
      data-interactive
      className={cn(
        'glass-card flex min-h-[88px] select-none flex-col justify-between gap-2 rounded-card p-4 active:scale-[0.97]',
        next && 'items-end text-right',
      )}
    >
      <span className="flex items-center gap-0.5 text-footnote font-semibold text-muted">
        {!next && <ChevronLeft aria-hidden className="size-4" />}
        {next ? 'Next' : 'Previous'}
        {next && <ChevronRight aria-hidden className="size-4" />}
      </span>
      <span className="text-callout font-semibold text-balance">{topic.title}</span>
    </Link>
  )
}
