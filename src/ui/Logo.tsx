import logo from '@/assets/brand/logo.png'
import logoLight from '@/assets/brand/logo-light.png'
import { cn } from './cn'

// The images' own size (scripts/brand-assets.mjs prints it), so the space is held before they load.
const SIZE = { width: 907, height: 589 }

/**
 * The Inside Out logo. Light themes show it in its own colors; on dark themes INSIDE and its arc turn
 * near-white, since the navy would vanish. Size it by width.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn('inline-block w-40', className)}>
      <img src={logo} alt="" {...SIZE} draggable={false} className="h-auto w-full dark:hidden" />
      <img src={logoLight} alt="" {...SIZE} draggable={false} className="hidden h-auto w-full dark:block" />
    </span>
  )
}
