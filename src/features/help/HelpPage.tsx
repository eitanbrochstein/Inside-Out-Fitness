import { useMemo, useState } from 'react'
import { SearchX } from 'lucide-react'
import { Card, CardHeader } from '@/ui/Card'
import { EmptyState } from '@/ui/EmptyState'
import { ListGroup, ListRow } from '@/ui/ListRow'
import { NavTiles } from '@/ui/NavTiles'
import { Page } from '@/ui/Page'
import { PageHeader } from '@/ui/PageHeader'
import { SearchField } from '@/ui/SearchField'
import { SectionLabel } from '@/ui/SectionLabel'
import { searchHelp } from './search'
import { TopicBadge } from './TopicBadge'
import { GROUPS, TOPICS } from './topics'

/** Four steps from a new account to a logged workout. */
const QUICK_START = [
  { to: '/help/getting-started#first-steps', title: 'Set up your profile', sub: 'Name, weekly goal, units' },
  { to: '/help/exercises-and-maxes#maxes', title: 'Add your maxes', sub: 'Percentage sets use them' },
  { to: '/help/building-a-workout#start', title: 'Plan a workout', sub: 'Exercises, sets and loads' },
  { to: '/help/train-mode#logging-sets', title: 'Train and log it', sub: 'Then finish and rate it' },
]

export function HelpPage() {
  const [query, setQuery] = useState('')
  const hits = useMemo(() => searchHelp(query, TOPICS), [query])
  const searching = query.trim().length > 0

  return (
    <Page>
      <PageHeader back hero eyebrow="Inside Out Training" title="How to Use" subtitle="A guide to every part of the app." />

      <SearchField value={query} onChange={setQuery} placeholder="Search the guide" />

      {searching ? (
        hits.length ? (
          <ListGroup className="mt-4">
            {hits.slice(0, 40).map((hit) => (
              <ListRow
                key={`${hit.topic.id}#${hit.sectionId}`}
                to={`/help/${hit.topic.id}#${hit.sectionId}`}
                leading={<TopicBadge icon={hit.topic.icon} />}
                title={hit.title}
                subtitle={hit.topic.title}
                trailing="chevron"
              />
            ))}
          </ListGroup>
        ) : (
          <div className="mt-4">
            <EmptyState icon={<SearchX />} title="No matches">
              Try another word, or browse the topics.
            </EmptyState>
          </div>
        )
      ) : (
        <>
          <Card className="mt-5 overflow-hidden">
            <CardHeader className="px-4 pt-4 pb-2" title="Quick start" subtitle="New here? Four steps to your first logged workout." />
            <ol className="divide-y divide-border">
              {QUICK_START.map((step, i) => (
                <li key={step.to}>
                  <ListRow
                    to={step.to}
                    leading={
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-footnote font-semibold text-accent-text">
                        {i + 1}
                      </span>
                    }
                    title={step.title}
                    subtitle={step.sub}
                    trailing="chevron"
                  />
                </li>
              ))}
            </ol>
          </Card>

          {GROUPS.map((group) => {
            const topics = TOPICS.filter((t) => t.group === group.id)
            if (!topics.length) return null
            return (
              <section key={group.id} aria-label={group.label}>
                <SectionLabel className="mt-7 mb-2 px-1">{group.label}</SectionLabel>
                {group.id === 'more' ? (
                  <div className="flex flex-col gap-3">
                    {topics.map((t) => (
                      <ListRow
                        key={t.id}
                        standalone
                        to={`/help/${t.id}`}
                        leading={<TopicBadge icon={t.icon} />}
                        title={t.title}
                        subtitle={t.tile}
                        trailing="chevron"
                      />
                    ))}
                  </div>
                ) : (
                  <NavTiles items={topics.map((t) => ({ to: `/help/${t.id}`, title: t.title, sub: t.tile, icon: t.icon }))} />
                )}
              </section>
            )
          })}
        </>
      )}
    </Page>
  )
}
