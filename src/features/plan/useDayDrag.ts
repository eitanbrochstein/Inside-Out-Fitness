import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { useMotionValue } from 'motion/react'
import { selectionChanged, selectionEnd, selectionStart, success, tick } from '@/lib/haptics'

/** How long a finger rests on a row before it lifts. Moving first is a scroll. */
const HOLD_MS = 350
const SLOP = 8
/** Near the top or bottom of the screen, the page scrolls under a dragged row, faster the closer it gets. */
const EDGE = 96
const MAX_SPEED = 16

// While a row is lifted the page mustn't scroll under the finger. Only a non-passive touchmove listener
// can stop that once the touch has begun.
const holdStill = (e: TouchEvent) => e.preventDefault()

interface Gesture<T> {
  item: T
  pointerId: number
  el: HTMLElement
  startX: number
  startY: number
  x: number
  y: number
  offsetX: number
  offsetY: number
  timer?: number
  frame?: number
  active: boolean
  over: string | null
}

/** The day under a point: anything marked `data-drop-day` (a day's section, its cell in the week strip). */
const dayAt = (x: number, y: number) => document.elementFromPoint(x, y)?.closest('[data-drop-day]')?.getAttribute('data-drop-day') ?? null

/**
 * Press and hold a workout on the plan, then drag it onto another day. A finger holds still for a moment
 * to lift the row (moving sooner scrolls the page, as usual); a mouse lifts it as soon as it moves. The
 * lifted row follows the pointer as `x`/`y`, `drag.over` is the day beneath it, and letting go there calls
 * `onDrop`. The tap that would follow a drop is swallowed, so the row's link doesn't open.
 */
export function useDayDrag<T>(onDrop: (item: T, day: string) => void) {
  const [drag, setDrag] = useState<{ item: T; over: string | null; width: number } | null>(null)
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const gesture = useRef<Gesture<T> | null>(null)
  const swallowClick = useRef(false)
  const dropRef = useRef(onDrop)
  useLayoutEffect(() => {
    dropRef.current = onDrop
  })

  const track = (g: Gesture<T>) => {
    x.set(g.x - g.offsetX)
    y.set(g.y - g.offsetY)
    const over = dayAt(g.x, g.y)
    if (over !== g.over) {
      g.over = over
      selectionChanged()
      setDrag((d) => d && { ...d, over })
    }
  }

  const end = (drop: boolean) => {
    const g = gesture.current
    if (!g) return
    gesture.current = null
    window.clearTimeout(g.timer)
    if (g.frame) cancelAnimationFrame(g.frame)
    if (!g.active) return
    document.removeEventListener('touchmove', holdStill)
    document.body.style.userSelect = ''
    selectionEnd()
    swallowClick.current = true
    window.setTimeout(() => (swallowClick.current = false), 400)
    setDrag(null)
    if (drop && g.over) {
      success()
      dropRef.current(g.item, g.over)
    }
  }

  const lift = (g: Gesture<T>) => {
    g.active = true
    try {
      g.el.setPointerCapture(g.pointerId)
    } catch {
      // the pointer already went away
    }
    document.addEventListener('touchmove', holdStill, { passive: false })
    document.body.style.userSelect = 'none'
    tick()
    selectionStart()
    const rect = g.el.getBoundingClientRect()
    g.offsetX = g.x - rect.left
    g.offsetY = g.y - rect.top
    g.over = dayAt(g.x, g.y)
    x.set(rect.left)
    y.set(rect.top)
    setDrag({ item: g.item, over: g.over, width: rect.width })
    const scroll = () => {
      const h = window.innerHeight
      const pull = g.y < EDGE ? -(EDGE - g.y) / EDGE : g.y > h - EDGE ? (g.y - (h - EDGE)) / EDGE : 0
      if (pull) {
        window.scrollBy(0, Math.round(pull * MAX_SPEED))
        track(g)
      }
      g.frame = requestAnimationFrame(scroll)
    }
    g.frame = requestAnimationFrame(scroll)
  }

  // Leaving the page mid-drag lets go without moving anything.
  useEffect(() => () => end(false), [])

  /** Handlers for a row that can be dragged. */
  const bind = (item: T) => ({
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      // The row's own buttons (⋯, Move to today) stay buttons.
      if (gesture.current || !e.isPrimary || e.button !== 0 || (e.target as Element).closest('button')) return
      const g: Gesture<T> = {
        item,
        pointerId: e.pointerId,
        el: e.currentTarget,
        startX: e.clientX,
        startY: e.clientY,
        x: e.clientX,
        y: e.clientY,
        offsetX: 0,
        offsetY: 0,
        active: false,
        over: null,
      }
      gesture.current = g
      if (e.pointerType !== 'mouse') g.timer = window.setTimeout(() => gesture.current === g && lift(g), HOLD_MS)
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const g = gesture.current
      if (!g || e.pointerId !== g.pointerId) return
      g.x = e.clientX
      g.y = e.clientY
      if (g.active) {
        track(g)
        return
      }
      if (Math.hypot(g.x - g.startX, g.y - g.startY) <= SLOP) return
      if (e.pointerType === 'mouse') {
        lift(g)
        track(g)
      } else {
        end(false) // a scroll
      }
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      if (gesture.current?.pointerId === e.pointerId) end(true)
    },
    onPointerCancel: (e: PointerEvent<HTMLElement>) => {
      if (gesture.current?.pointerId === e.pointerId) end(false)
    },
    onLostPointerCapture: (e: PointerEvent<HTMLElement>) => {
      if (e.target === e.currentTarget && gesture.current?.active) end(false)
    },
    onClickCapture: (e: MouseEvent<HTMLElement>) => {
      if (!swallowClick.current) return
      swallowClick.current = false
      e.preventDefault()
      e.stopPropagation()
    },
    // A long press opens no link menu, and a mouse doesn't drag the link itself.
    onContextMenu: (e: MouseEvent<HTMLElement>) => {
      if (gesture.current) e.preventDefault()
    },
    onDragStart: (e: MouseEvent<HTMLElement>) => e.preventDefault(),
  })

  return { drag, x, y, bind }
}
