import { useState, type InputHTMLAttributes } from 'react'
import { cn } from './cn'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  value: number | null
  onCommit: (value: number | null) => void
  decimals?: boolean
}

const show = (v: number | null) => (v == null ? '' : String(Math.round(v * 100) / 100))

/**
 * Numeric input that edits a local draft and commits on blur or Enter. Selects its contents on focus.
 * Only a typed change commits: a field you only passed through never writes back what it showed when you
 * arrived, which may since have changed (a % that moved its load, or an edit from the other phone).
 */
export function NumberField({ value, onCommit, decimals = true, className, ...props }: Props) {
  const [draft, setDraft] = useState(show(value))
  const [focused, setFocused] = useState(false)
  const [edited, setEdited] = useState(false)
  const [synced, setSynced] = useState(value)
  if (!focused && value !== synced) {
    setSynced(value)
    setDraft(show(value))
  }

  const commit = () => {
    if (!edited) {
      setDraft(show(value))
      return
    }
    const trimmed = draft.trim().replace(',', '.')
    const parsed = trimmed === '' ? null : Number(trimmed)
    if (parsed != null && !Number.isFinite(parsed)) {
      setDraft(show(value))
      return
    }
    if (parsed !== value) onCommit(parsed)
  }

  return (
    <input
      type="text"
      inputMode={decimals ? 'decimal' : 'numeric'}
      enterKeyHint="done"
      autoComplete="off"
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value.replace(decimals ? /[^\d.,]/g : /\D/g, ''))
        setEdited(true)
      }}
      onFocus={(e) => {
        setFocused(true)
        setEdited(false)
        e.target.select()
      }}
      onBlur={() => {
        setFocused(false)
        setEdited(false)
        commit()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
      }}
      className={cn(
        'glass-field h-11 w-full min-w-0 rounded-field px-2 text-center tabular-nums disabled:border-transparent disabled:bg-transparent disabled:bg-none disabled:text-text disabled:shadow-none',
        className,
      )}
      {...props}
    />
  )
}
