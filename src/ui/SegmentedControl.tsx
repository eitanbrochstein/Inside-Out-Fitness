import { motion } from 'motion/react'
import { cn } from './cn'
import { useLiquidLens } from './useLiquidLens'

interface Option<T extends string> {
  value: T
  label: string
}

const itemClass = 'flex h-9 flex-1 select-none items-center justify-center rounded-[10px] text-subhead font-semibold'

/**
 * A glass track whose chosen option sits under a liquid-glass lens (see useLiquidLens): tap an
 * option, or press the lens and drag it along the track.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  className,
  'aria-label': ariaLabel,
}: {
  options: Option<T>[]
  value: T
  onChange: (value: T) => void
  className?: string
  'aria-label'?: string
}) {
  const { rowRef, itemRef, lifted, handlers, rowStyle, lensStyle, copyStyle } = useLiquidLens({
    count: options.length,
    active: options.findIndex((o) => o.value === value),
    // These sit in scrolling pages: wait a beat before moving the lens, in case it's a scroll.
    pressDelay: 90,
    onSelect: (i) => {
      if (options[i].value !== value) onChange(options[i].value)
    },
  })

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn('glass-control flex touch-pan-y select-none rounded-tile p-1 [-webkit-touch-callout:none]', className)}
      {...handlers}
    >
      <div ref={rowRef} className="relative flex-1">
        <motion.div className="flex" style={rowStyle}>
          {options.map((o, i) => (
            <button
              key={o.value}
              ref={itemRef(i)}
              type="button"
              role="radio"
              aria-checked={o.value === value}
              onClick={() => onChange(o.value)}
              className={cn(itemClass, 'text-muted')}
            >
              {o.label}
            </button>
          ))}
        </motion.div>

        <motion.div
          aria-hidden
          data-lifted={lifted || undefined}
          className="glass-lens pointer-events-none absolute inset-y-0 left-0 isolate overflow-hidden rounded-[10px]"
          style={lensStyle}
        >
          <motion.div className="absolute inset-y-0 left-0 flex text-text" style={copyStyle}>
            {options.map((o) => (
              <div key={o.value} className={itemClass}>
                {o.label}
              </div>
            ))}
          </motion.div>
        </motion.div>
      </div>
    </div>
  )
}
