import { animate, motionValue, usePresence, type MotionValue } from 'motion/react'
import { forwardRef, useEffect, useLayoutEffect, useRef, type HTMLAttributes } from 'react'
import { fade, spring } from '../motion'
import { isBrowser, mergeRefs } from './util'

/*
 * Surfaces that grow out of the control that opened them, the way iOS menus and sheets do.
 *
 * The panel is laid out at its real place and size, then translated onto its source and
 * clipped to the source's exact box and corners. Translation and clip spring back to
 * nothing together, so the outline grows out of the button while the content (never
 * scaled, never squashed) fades in once there is room for it. Closing runs the same path
 * backwards, into the button.
 */

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/* Which control opened a surface: the element the user just pressed (pointer, Enter or Space). */
let last: { el: Element | null; t: number } = { el: null, t: -Infinity }
let tracking = false
const note = (e: Event) => {
  last = { el: e.target as Element, t: performance.now() }
}
// Any other key (a shortcut such as ⌘K) means the next surface was not opened by a press.
const noteKey = (e: KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') note(e)
  else if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) last = { el: null, t: performance.now() }
}
/** Starts remembering presses. Call from any component that may morph (cheap, once per page). */
export function trackTriggers() {
  if (tracking || !isBrowser) return
  tracking = true
  addEventListener('pointerdown', note, true)
  addEventListener('keydown', noteKey, true)
}
/**
 * The control behind the latest press, if it happened in the last second. A surface opened by
 * a shortcut or after a slow request has no trigger and falls back to its plain entrance.
 */
export function recentTrigger(): Element | null {
  if (!isBrowser || performance.now() - last.t > 1000) return null
  const hit = last.el?.closest?.('button, a[href], [role=button], [role=menuitem], [role=option], input, select, summary')
  if (hit?.isConnected) return hit
  // The pressed thing is gone (a menu item that closed its menu): use whatever got focus back.
  const a = document.activeElement
  return a && a !== document.body ? a : null
}

/** Viewport rect of an element without the translate we may have put on it. */
function baseRect(el: HTMLElement) {
  const r = el.getBoundingClientRect()
  const t = getComputedStyle(el).transform
  if (!t || t === 'none') return r
  const m = new DOMMatrixReadOnly(t)
  return new DOMRect(r.left - m.m41, r.top - m.m42, r.width, r.height)
}

const radius = (el: Element, w: number, h: number) => Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2)
const usable = (el: Element | null): el is Element => !!el && el.isConnected && el !== document.body && el.getBoundingClientRect().width > 0
const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))

// Near the end the clip opens past the panel's edges, so its shadow fades in instead of popping.
const PAD = 48

/**
 * One number drives the whole morph: 0 is the panel squeezed onto its source, 1 is the panel
 * at rest. The panel is translated onto the source and clipped from its top-left corner to the
 * source's size, so the visible shape is exactly the source's rect blended into the panel's.
 */
function drawer(el: HTMLElement, source: Element, leaving: boolean) {
  const p = baseRect(el)
  const s = source.getBoundingClientRect()
  const x = s.left - p.left
  const y = s.top - p.top
  const dw = Math.max(0, p.width - s.width)
  const dh = Math.max(0, p.height - s.height)
  const rs = radius(source, s.width, s.height)
  const rp = radius(el, p.width, p.height)
  return (v: number) => {
    const e = PAD * ease((v - 0.7) / 0.3)
    const k = 1 - v
    el.style.transform = `translate(${x * k}px, ${y * k}px)`
    el.style.clipPath = `inset(${-e}px ${dw * k - e}px ${dh * k - e}px ${-e}px round ${rs + (rp - rs) * Math.min(v, 1) + e}px)`
    // Opening, the glass starts see-through so the source does not blink out under it;
    // closing, it melts into the source as it lands.
    el.style.opacity = String(leaving ? Math.min(1, v / 0.25) : Math.min(1, 0.45 + v * 1.6))
  }
}

type Morph = { v: MotionValue<number>; draw: (v: number) => void }
const morphs = new WeakMap<HTMLElement, Morph>()

type Stop = { stop: () => void }

export type Entrance = 'pop' | 'drop'

function settle(el: HTMLElement) {
  if (el.dataset.leaving !== undefined) return
  el.style.removeProperty('clip-path')
  el.style.removeProperty('transform')
  el.style.removeProperty('opacity')
}

function enter(el: HTMLElement, source: Element | null, fallback: Entrance, large: boolean) {
  const run: Stop[] = []
  const kids = [...el.children] as HTMLElement[]
  if (reduced()) {
    run.push(animate(el, { opacity: [0, 1] }, fade))
    return run
  }
  if (usable(source)) {
    const m: Morph = { v: motionValue(0), draw: drawer(el, source, false) }
    morphs.set(el, m)
    m.draw(0) // the first painted frame is already the source's shape
    m.v.on('change', (v) => m.draw(v))
    const a = animate(m.v, 1, large ? spring.soft : spring.bouncy)
    a.then(() => settle(el))
    run.push(a)
  } else {
    const from = fallback === 'drop' ? { y: -24, scale: 0.94 } : { y: 12, scale: 0.9 }
    const a = animate(el, { opacity: [0, 1], y: [from.y, 0], scale: [from.scale, 1], filter: ['blur(8px)', 'blur(0px)'] }, { ...spring.bouncy, opacity: fade, filter: fade })
    a.then(() => {
      settle(el)
      if (el.dataset.leaving === undefined) el.style.removeProperty('filter')
    })
    run.push(a)
  }
  for (const k of kids) k.style.opacity = '0'
  const c = animate(kids, { opacity: [0, 1], y: [-4, 0], filter: ['blur(4px)', 'blur(0px)'] }, { duration: 0.24, delay: usable(source) ? (large ? 0.12 : 0.07) : 0.04, ease: [0.22, 1, 0.36, 1] })
  c.then(() => {
    if (el.dataset.leaving !== undefined) return
    for (const k of kids) for (const p of ['opacity', 'transform', 'filter']) k.style.removeProperty(p)
  })
  run.push(c)
  return run
}

function leave(el: HTMLElement, source: Element | null, fallback: Entrance): Promise<unknown> {
  el.dataset.leaving = ''
  const kids = [...el.children] as HTMLElement[]
  if (reduced()) return animate(el, { opacity: 0 }, fade).then(() => {})
  animate(kids, { opacity: 0, filter: 'blur(4px)' }, { duration: 0.1 })
  if (usable(source)) {
    const m = morphs.get(el) ?? { v: motionValue(1), draw: () => {} }
    if (!morphs.has(el)) m.v.on('change', (v) => m.draw(v))
    m.draw = drawer(el, source, true)
    m.draw(m.v.get())
    return animate(m.v, 0, spring.snappy).then(() => {})
  }
  const to = fallback === 'drop' ? { y: -12, scale: 0.97 } : { y: 8, scale: 0.95 }
  return animate(el, { opacity: 0, ...to, filter: 'blur(6px)' }, { duration: 0.16 }).then(() => {})
}

export type MorphPanelProps = HTMLAttributes<HTMLDivElement> & {
  /** The element this surface grows out of and goes back into, usually its trigger. */
  source: () => Element | null
  /** Positions the panel: called before its first frame and on scroll/resize. */
  place?: (el: HTMLDivElement) => void
  /** Entrance when there is no source: 'pop' grows in place, 'drop' falls in from above. */
  fallback?: Entrance
  /** Large surfaces (dialogs) settle without overshoot. */
  large?: boolean
}

/** A panel that must be rendered as a child of AnimatePresence (directly or deeper). */
export const MorphPanel = forwardRef<HTMLDivElement, MorphPanelProps>(function MorphPanel({ source, place, fallback = 'pop', large = false, children, ...rest }, fwd) {
  const ref = useRef<HTMLDivElement>(null)
  const [present, safeToRemove] = usePresence()
  const opts = useRef({ source, place, fallback, large })
  opts.current = { source, place, fallback, large }

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const o = opts.current
    const reposition = () => opts.current.place?.(el)
    reposition()
    const run = enter(el, o.source(), o.fallback, o.large)
    if (o.place) {
      addEventListener('scroll', reposition, true)
      addEventListener('resize', reposition)
    }
    return () => {
      run.forEach((a) => a.stop())
      removeEventListener('scroll', reposition, true)
      removeEventListener('resize', reposition)
    }
  }, [])

  useEffect(() => {
    if (present) return
    const el = ref.current
    if (!el) return safeToRemove?.()
    const o = opts.current
    leave(el, o.source(), o.fallback).then(() => safeToRemove?.())
  }, [present]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={mergeRefs(ref, fwd)} {...rest}>
      {children}
    </div>
  )
})
