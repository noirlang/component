import { AnimatePresence, motion } from 'motion/react'
import { useId, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { trackSheen } from './Glass'
import { onRelease } from './glass/lens'
import { useRefraction } from './glass/refraction'
import { cx } from './internal/util'
import { spring } from './motion'

export type TabBarItem<T extends string = string> = { value: T; label: string; icon: ReactNode }

/**
 * Floating glass tab bar. The selection bubble slides between tabs; press and drag along the
 * bar and it follows the finger, lifted, choosing the tab it is let go on (as in iOS 26).
 * Set `compact` (e.g. while the page scrolls down) to fold labels away.
 */
export function TabBar<T extends string>({ items, value, onChange, compact, label = 'Tabs', className }: { items: TabBarItem<T>[]; value: T; onChange: (v: T) => void; compact?: boolean; label?: string; className?: string }) {
  const ref = useRef<HTMLElement>(null)
  const lid = useId()
  useRefraction(ref, { blur: 5, strength: 20, bezel: 20 })
  const btns = useRef<(HTMLButtonElement | null)[]>([])
  const now = useRef(value)
  now.current = value
  const [preview, setPreview] = useState<number | null>(null)
  const dragged = useRef(false)
  const shown = preview ?? items.findIndex((it) => it.value === value)

  const nearest = (x: number) => {
    let best = -1
    let gap = Infinity
    btns.current.forEach((b, i) => {
      if (!b) return
      const r = b.getBoundingClientRect()
      const d = Math.abs(x - (r.left + r.width / 2))
      if (d < gap) [best, gap] = [i, d]
    })
    return best
  }
  const grab = (e: PointerEvent<HTMLButtonElement>) => {
    dragged.current = false
    if (e.button !== 0) return
    const x0 = e.clientX
    let n = -1
    const move = (ev: globalThis.PointerEvent) => {
      if (n < 0 && Math.abs(ev.clientX - x0) < 6) return
      n = nearest(ev.clientX)
      setPreview(n)
    }
    addEventListener('pointermove', move)
    onRelease(() => {
      removeEventListener('pointermove', move)
      if (n < 0) return
      dragged.current = true
      setPreview(null)
      if (items[n] && items[n].value !== now.current) onChange(items[n].value)
    })
  }

  return (
    <motion.nav ref={ref} layout transition={spring.smooth} aria-label={label} className={cx('nc-glass nc-tabbar', className)} data-compact={compact || undefined} data-drag={preview !== null || undefined} data-interactive onPointerMove={trackSheen}>
      {items.map((it, i) => {
        const on = i === shown
        return (
          <motion.button
            key={it.value}
            ref={(b) => {
              btns.current[i] = b
            }}
            layout="position"
            type="button"
            aria-current={it.value === value ? 'page' : undefined}
            aria-label={compact ? it.label : undefined}
            className="nc-tabbar-item"
            data-preview={(preview !== null && on) || undefined}
            onClick={() => {
              if (dragged.current) dragged.current = false
              else onChange(it.value)
            }}
            onPointerDown={grab}
            whileTap={{ scale: 0.92 }}
            transition={spring.snappy}
          >
            {on && (
              <motion.span
                layoutId={lid}
                className="nc-tabbar-pill"
                // Stretches like a drop while it travels, then settles with a small wobble.
                initial={{ scaleX: 1.18, scaleY: 0.84 }}
                animate={{ scaleX: 1, scaleY: 1 }}
                transition={{ ...spring.smooth, scaleX: spring.bouncy, scaleY: spring.bouncy }}
              />
            )}
            <motion.span className="nc-tabbar-icon" animate={{ scale: on ? 1.08 : 1, y: on ? -1 : 0 }} transition={spring.bouncy}>
              {it.icon}
            </motion.span>
            <AnimatePresence initial={false}>
              {!compact && (
                <motion.span className="nc-tabbar-label" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={spring.smooth}>
                  {it.label}
                </motion.span>
              )}
            </AnimatePresence>
          </motion.button>
        )
      })}
    </motion.nav>
  )
}
