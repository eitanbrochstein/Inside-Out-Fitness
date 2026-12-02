import type { LucideIcon } from 'lucide-react'
import { cn } from '@/ui/cn'

/** A topic's icon on the accent tint, as on the index tiles. */
export function TopicBadge({ icon: Icon, className }: { icon: LucideIcon; className?: string }) {
  return (
    <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-tile bg-accent-soft text-accent-text', className)}>
      <Icon aria-hidden className="size-[18px]" />
    </span>
  )
}
