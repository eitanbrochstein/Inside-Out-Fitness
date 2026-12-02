import {
  animate,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  useVelocity,
  type AnimationPlaybackControls,
} from 'motion/react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { selectionChanged, selectionEnd, selectionStart } from '@/lib/haptics'
import { nearestSlot, rubberBand, type Slot } from './liquidLens'
import { spring } from './motion'

/** How far a finger moves before a press becomes a drag. */
const DRAG_THRESHOLD = 6
/** How much the lens swells while held. */
const LIFT = 1.2
/** On release, the lens carries on for this many seconds of its speed before picking an option. */
const FLICK = 0.08
/** How long after a pointer release its click is swallowed (the release already chose). */
const CLICK_GRACE_MS = 350

interface Gesture {
  id: number
  startX: number
  rowLeft: number
  /** The option first pressed. */
  press: number
  /** The option the lens is over now. */
  over: number
  /** Where the finger puts the lens (the lens itself trails it a little), its speed, and when. */
  pos: number
  speed: number
  time: number
  /** The lens has swelled and moved under the finger. */
  held: boolean
  dragging: boolean
  holdTimer?: number
}

/**
 * The iOS 26 liquid-glass selection lens, for a row of equal-width options (the tab bar, segmented
 * controls). A press swells the lens and moves it under the finger; dragging slides it along the
 * row, and letting go settles it on the nearest option and chooses it. The caller renders:
 *
 * - `rowRef` on a `relative` row holding the options, each with `itemRef(i)`, styled with `rowStyle`
 *   (which masks the row out under the lens, so unlit labels don't show through the glass);
 * - a lens (`absolute inset-y-0 left-0 overflow-hidden`, `lensStyle`, `data-lifted={lifted}`) after
 *   the options, holding a lit copy of the row styled with `copyStyle`, so whatever the lens covers
 *   reads as chosen, magnified while it's held;
 * - `handlers` on the element around the row, with a `touch-action` that leaves horizontal moves to
 *   it (`touch-none`, or `touch-pan-y` inside something that scrolls).
 *
 * Pointer input is handled here and the click that follows is swallowed; the options stay real
 * links or buttons, so the keyboard and VoiceOver work as before.
 */
export function useLiquidLens({
  count,
  active,
  onSelect,
  resetKey,
  pressDelay = 0,
}: {
  count: number
  /** The chosen option, or -1 for none (the lens hides). */
  active: number
  /** On release over an option, chosen or not; the caller decides whether that's a change. */
  onSelect: (index: number, how: { dragged: boolean }) => void
  /** When this changes the options are a different set: the lens jumps to `active` instead of sliding. */
  resetKey?: unknown
  /**
   * How long a press waits before the lens moves under it. Inside a scrolling page this keeps the
   * lens still when a touch turns out to be a scroll; a tap released sooner still slides, with a pulse.
   */
  pressDelay?: number
}) {
  const reduceMotion = useReducedMotion()
  const rowRef = useRef<HTMLDivElement>(null)
  const itemRefs = useRef<(HTMLElement | null)[]>([])
  const [slots, setSlots] = useState<Slot[]>([])
  const [lifted, setLifted] = useState(false)

  const gesture = useRef<Gesture | null>(null)
  const slide = useRef<AnimationPlaybackControls | null>(null)
  const swallowClick = useRef(false)
  const swallowTimer = useRef<number | undefined>(undefined)

  // Where the lens is, how big, and a stretch along the way it's moving when it moves fast.
  const x = useMotionValue(0)
  const lensWidth = useMotionValue(0)
  const rowWidth = useMotionValue(0)
  const lift = useMotionValue(1)
  /** 1 once the lens has somewhere to be, 0 before the options are measured or when none is chosen. */
  const shown = useMotionValue(0)
  const speed = useVelocity(x)
  const stretch = useSpring(
    useTransform(speed, (v) => (reduceMotion ? 0 : Math.min(Math.abs(v) / 4000, 0.18))),
    { stiffness: 400, damping: 30 },
  )
  const scaleX = useTransform(() => lift.get() * (1 + stretch.get()))
  const scaleY = useTransform(() => lift.get() * (1 - stretch.get() / 3))
  const copyX = useTransform(x, (v) => -v)
  const holeStart = useTransform(() => x.get() + (lensWidth.get() * (1 - scaleX.get() * shown.get())) / 2)
  const holeEnd = useTransform(() => x.get() + (lensWidth.get() * (1 + scaleX.get() * shown.get())) / 2)
  const rowMask = useMotionTemplate`linear-gradient(90deg, #000 ${holeStart}px, transparent ${holeStart}px, transparent ${holeEnd}px, #000 ${holeEnd}px)`

  const itemRef = useCallback(
    (i: number) => (el: HTMLElement | null) => {
      itemRefs.current[i] = el
    },
    [],
  )

  useLayoutEffect(() => {
    const row = rowRef.current
    if (!row) return
    const measure = () => {
      const next = Array.from({ length: count }, (_, i) => {
        const el = itemRefs.current[i]
        return { left: el?.offsetLeft ?? 0, width: el?.offsetWidth ?? 0 }
      })
      rowWidth.set(row.clientWidth)
      lensWidth.set(next[0]?.width ?? 0)
      setSlots((prev) =>
        prev.length === next.length && prev.every((s, i) => s.left === next[i].left && s.width === next[i].width)
          ? prev
          : next,
      )
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(row)
    return () => observer.disconnect()
  }, [count, resetKey, rowWidth, lensWidth])

  const slideTo = useCallback(
    (index: number, instant = false) => {
      const slot = slots[index]
      if (!slot) return
      slide.current?.stop()
      if (instant || reduceMotion) x.jump(slot.left)
      else slide.current = animate(x, slot.left, spring.snappy)
    },
    [slots, reduceMotion, x],
  )

  const setLift = (on: boolean) => {
    setLifted(on)
    if (!reduceMotion) animate(lift, on ? LIFT : 1, spring.snappy)
  }

  // Follow `active`. The first placement, a resize and a new set of options jump; a new choice
  // slides. A gesture in progress owns the lens.
  const placed = useRef<{ active: number; resetKey: unknown } | null>(null)
  useLayoutEffect(() => {
    if (active < 0 || !slots[active] || gesture.current) return
    const prev = placed.current
    placed.current = { active, resetKey }
    slideTo(active, !prev || prev.resetKey !== resetKey || prev.active === active)
  }, [active, resetKey, slots, slideTo])

  const showLens = slots.length > 0 && (active >= 0 || lifted)
  useLayoutEffect(() => shown.set(showLens ? 1 : 0), [showLens, shown])

  useEffect(
    () => () => {
      window.clearTimeout(swallowTimer.current)
      window.clearTimeout(gesture.current?.holdTimer)
    },
    [],
  )

  /** Swell the lens and bring it under the finger. */
  const hold = (g: Gesture) => {
    if (g.held) return
    g.held = true
    setLift(true)
    slideTo(g.press)
  }

  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    const row = rowRef.current
    if (gesture.current || !e.isPrimary || e.button !== 0 || !row || !slots.length) return
    swallowClick.current = false
    // Keep the moves (and the release) coming even when the pointer leaves the row.
    e.currentTarget.setPointerCapture(e.pointerId)
    const rowLeft = row.getBoundingClientRect().left
    const press = nearestSlot(e.clientX - rowLeft, slots)
    const g: Gesture = {
      id: e.pointerId,
      startX: e.clientX,
      rowLeft,
      press,
      over: press,
      pos: slots[press].left,
      speed: 0,
      time: e.timeStamp,
      held: false,
      dragging: false,
    }
    gesture.current = g
    if (pressDelay > 0) g.holdTimer = window.setTimeout(() => gesture.current === g && hold(g), pressDelay)
    else hold(g)
  }

  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const g = gesture.current
    if (!g || e.pointerId !== g.id) return
    if (!g.dragging) {
      if (Math.abs(e.clientX - g.startX) < DRAG_THRESHOLD) return
      g.dragging = true
      window.clearTimeout(g.holdTimer)
      if (!g.held) {
        g.held = true
        setLift(true)
      }
      selectionStart()
    }
    const width = slots[g.press].width
    const target = rubberBand(e.clientX - g.rowLeft - width / 2, slots[0].left, slots[slots.length - 1].left)
    const dt = (e.timeStamp - g.time) / 1000
    if (dt > 0) g.speed = 0.3 * g.speed + (0.7 * (target - g.pos)) / dt
    g.pos = target
    g.time = e.timeStamp
    slide.current?.stop()
    if (reduceMotion) x.set(target)
    else slide.current = animate(x, target, spring.follow)
    const over = nearestSlot(target + width / 2, slots)
    if (over !== g.over) {
      g.over = over
      selectionChanged()
    }
  }

  const onPointerUp = (e: PointerEvent<HTMLElement>) => {
    const g = gesture.current
    if (!g || e.pointerId !== g.id) return
    gesture.current = null
    window.clearTimeout(g.holdTimer)

    // The click that follows this release would choose again (or, after a drag, the wrong option).
    swallowClick.current = true
    window.clearTimeout(swallowTimer.current)
    swallowTimer.current = window.setTimeout(() => (swallowClick.current = false), CLICK_GRACE_MS)

    let target = g.press
    if (g.dragging) {
      selectionEnd()
      // A finger that stopped before letting go isn't flicking.
      const speed = e.timeStamp - g.time > 80 ? 0 : g.speed
      target = nearestSlot(g.pos + speed * FLICK + slots[g.press].width / 2, slots)
    }
    if (g.held) setLift(false)
    // A tap released before the lens moved under it: it swells on the way instead.
    else if (!reduceMotion) animate(lift, [1, LIFT, 1], { duration: 0.42, times: [0, 0.3, 1], ease: 'easeOut' })
    slideTo(target)
    onSelect(target, { dragged: g.dragging })
  }

  const onPointerCancel = (e: PointerEvent<HTMLElement>) => {
    const g = gesture.current
    if (!g || e.pointerId !== g.id) return
    gesture.current = null
    window.clearTimeout(g.holdTimer)
    if (g.dragging) selectionEnd()
    if (!g.held) return
    setLift(false)
    if (active >= 0) slideTo(active)
  }

  // Only the handler element's own capture ending counts; an option losing the touch's implicit
  // capture to it (which happens on every press) bubbles up here too.
  const onLostPointerCapture = (e: PointerEvent<HTMLElement>) => {
    if (e.target === e.currentTarget) onPointerCancel(e)
  }

  const onClickCapture = (e: MouseEvent<HTMLElement>) => {
    if (!swallowClick.current) return
    swallowClick.current = false
    e.preventDefault()
    e.stopPropagation()
  }

  return {
    rowRef,
    itemRef,
    lifted,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onLostPointerCapture, onClickCapture },
    rowStyle: { maskImage: rowMask, WebkitMaskImage: rowMask },
    lensStyle: { x, scaleX, scaleY, width: lensWidth, opacity: shown },
    copyStyle: { x: copyX, width: rowWidth },
  }
}
