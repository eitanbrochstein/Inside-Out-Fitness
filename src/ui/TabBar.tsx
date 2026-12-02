import { ClipboardList, House, LineChart, NotebookPen, Users, type LucideIcon } from 'lucide-react'
import { motion } from 'motion/react'
import { matchPath, NavLink, useLocation, useNavigate } from 'react-router'
import { cn } from './cn'
import { useLiquidLens } from './useLiquidLens'

interface Tab {
  to: string
  label: string
  icon: LucideIcon
  end: boolean
}

const personalTabs: Tab[] = [
  { to: '/', label: 'Home', icon: House, end: true },
  { to: '/workouts', label: 'Workouts', icon: NotebookPen, end: false },
  { to: '/progress', label: 'Progress', icon: LineChart, end: false },
]

const coachingTabs: Tab[] = [
  { to: '/coach', label: 'Coaching', icon: House, end: true },
  { to: '/coach/clients', label: 'Clients', icon: Users, end: false },
  { to: '/coach/templates', label: 'Templates', icon: ClipboardList, end: false },
]

const itemClass =
  'flex flex-1 select-none flex-col items-center justify-center gap-0.5 rounded-full text-micro font-semibold tracking-normal'

function TabContent({ tab, lit }: { tab: Tab; lit: boolean }) {
  const Icon = tab.icon
  return (
    <>
      <Icon className={cn('size-[22px]', lit && 'text-accent')} />
      <span>{tab.label}</span>
    </>
  )
}

/**
 * A floating glass capsule with a liquid-glass lens over the current tab (see useLiquidLens): press
 * and drag it along the bar to switch tabs. Tab switches don't cross-fade the page, as on iOS.
 */
export function TabBar() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const coaching = pathname.startsWith('/coach')
  const tabs = coaching ? coachingTabs : personalTabs
  const active = tabs.findIndex((tab) => matchPath({ path: tab.to, end: tab.end }, pathname))

  const { rowRef, itemRef, lifted, handlers, rowStyle, lensStyle, copyStyle } = useLiquidLens({
    count: tabs.length,
    active,
    resetKey: coaching,
    onSelect: (i, { dragged }) => {
      // A drag back onto the current tab changes nothing; a tap on it goes back to its top level
      // from deeper in it (Workouts › History).
      if (i !== active || (!dragged && pathname !== tabs[i].to)) navigate(tabs[i].to)
    },
  })

  return (
    <nav aria-label="Main" className="pointer-events-none fixed inset-x-0 bottom-0 z-(--z-bar) pb-safe px-4">
      <div
        className="glass-surface pointer-events-auto mx-auto h-16 max-w-md touch-none select-none rounded-full border p-1.5 [-webkit-touch-callout:none]"
        {...handlers}
      >
        <div ref={rowRef} className="relative h-full">
          <motion.div className="flex h-full gap-1" style={rowStyle}>
            {tabs.map((tab, i) => (
              <NavLink
                key={tab.to}
                ref={itemRef(i)}
                to={tab.to}
                end={tab.end}
                draggable={false}
                className={cn(itemClass, 'text-faint')}
              >
                <TabContent tab={tab} lit={false} />
              </NavLink>
            ))}
          </motion.div>

          <motion.div
            aria-hidden
            data-lifted={lifted || undefined}
            className="glass-lens pointer-events-none absolute inset-y-0 left-0 isolate overflow-hidden rounded-full"
            style={lensStyle}
          >
            <motion.div className="absolute inset-y-0 left-0 flex gap-1 text-text" style={copyStyle}>
              {tabs.map((tab) => (
                <div key={tab.to} className={itemClass}>
                  <TabContent tab={tab} lit />
                </div>
              ))}
            </motion.div>
          </motion.div>
        </div>
      </div>
    </nav>
  )
}
