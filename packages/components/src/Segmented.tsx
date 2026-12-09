import { animate, motion, useMotionValue } from 'motion/react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { onRelease, paintText, roundRect, useLens, useLensRun } from './glass/lens'
import { spring } from './motion'
import { cx } from './internal/util'

export type SegmentedOption<T extends string> = { value: T; label: ReactNode; title?: string }

/**
 * iOS segmented control. The selection slides between segments; arrow keys move it, and the
 * selected segment can be dragged to another one. `lens` turns the selection into a clear
 * glass lens that swells while it travels and follows the finger while dragged.
 */
export function Segmented<T extends string>({ options, value, onChange, label, size = 'md', lens, className }: { options: SegmentedOption<T>[]; value: T; onChange: (v: T) => void; label: string; size?: 'sm' | 'md'; lens?: boolean; className?: string }) {
  const lid = useId()
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const host = useRef<HTMLDivElement>(null)

  // With WebGL2 the lens is real glass while it travels: it magnifies the labels it passes.
  const lx = useMotionValue(0)
  const lw = useMotionValue(0)
  const swell = useMotionValue(0)
  const { active, run, held } = useLensRun()
  const at = options.findIndex((o) => o.value === value)
  // While the selection is dragged, the segment under the finger; committed on release.
  const [preview, setPreview] = useState<number | null>(null)
  const shown = preview ?? at
  const dragged = useRef(false)
  const quiet = useRef(false)
  const place = (i = at) => {
    const b = refs.current[i]
    const h = host.current
    if (!b || !h) return null
    const r = b.getBoundingClientRect()
    const o = h.getBoundingClientRect()
    return { x: r.left - o.left + r.width / 2, w: r.width }
  }
  const last = useRef(at)
  useEffect(() => {
    const to = place()
    if (!to) return
    if (last.current === at || !lens) {
      lx.set(to.x)
      lw.set(to.w)
    } else if (quiet.current) run(animate(lx, to.x, spring.smooth), animate(lw, to.w, spring.smooth), animate(swell, 0, spring.smooth))
    else run(animate(lx, to.x, spring.smooth), animate(lw, to.w, spring.smooth), animate(swell, 1, spring.snappy).then(() => animate(swell, 0, spring.smooth)))
    quiet.current = false
    last.current = at
  }, [at, lens]) // eslint-disable-line react-hooks/exhaustive-deps

  const nearest = (x: number) => {
    let best = at
    let gap = Infinity
    refs.current.forEach((b, i) => {
      if (!b) return
      const r = b.getBoundingClientRect()
      const d = Math.abs(x - (r.left + r.width / 2))
      if (d < gap) [best, gap] = [i, d]
    })
    return best
  }

  // Press the selected segment and drag: the selection follows and lands where it is let go.
  const grab = (e: PointerEvent<HTMLButtonElement>, i: number) => {
    dragged.current = false
    if (e.button !== 0 || i !== at || !host.current) return
    const x0 = e.clientX
    const box = host.current.getBoundingClientRect()
    const ends = [place(0), place(options.length - 1)]
    let moved = false
    let n = at
    const move = (ev: globalThis.PointerEvent) => {
      if (!moved && Math.abs(ev.clientX - x0) < 4) return
      if (!moved) {
        moved = true
        held.current = true
        if (lens) run(animate(swell, 1, spring.snappy))
      }
      n = nearest(ev.clientX)
      setPreview(n)
      if (lens && ends[0] && ends[1]) {
        lx.stop()
        lx.set(Math.min(ends[1].x, Math.max(ends[0].x, ev.clientX - box.left)))
        const w = place(n)?.w
        if (w && lw.get() !== w) animate(lw, w, spring.smooth)
      }
    }
    addEventListener('pointermove', move)
    onRelease(() => {
      removeEventListener('pointermove', move)
      if (!moved) return
      dragged.current = true
      held.current = false
      setPreview(null)
      if (n !== at) {
        quiet.current = true
        onChange(options[n].value)
      } else if (lens) {
        const to = place()
        if (to) run(animate(lx, to.x, spring.smooth), animate(lw, to.w, spring.smooth), animate(swell, 0, spring.smooth))
      }
    })
  }

  useLens(host, {
    // Labels are painted from their text, so only plain-text labels can go under the lens.
    enabled: !!lens && options.every((o) => typeof o.label === 'string' || typeof o.label === 'number'),
    active,
    pad: 14,
    paint: (ctx, el) => {
      const s = getComputedStyle(el)
      const bw = parseFloat(s.borderTopWidth) || 0
      const r = parseFloat(s.borderTopLeftRadius) || 0
      roundRect(ctx, 0, 0, el.offsetWidth, el.offsetHeight, r, s.borderTopColor)
      roundRect(ctx, bw, bw, el.offsetWidth - bw * 2, el.offsetHeight - bw * 2, r - bw, s.backgroundColor)
      const o = el.getBoundingClientRect()
      el.querySelectorAll('.nc-segment-label').forEach((l) => paintText(ctx, l, o))
    },
    frame: () => {
      const s = swell.get()
      const b = refs.current[at]
      const h = (b?.offsetHeight ?? 32) + s * 12
      const w = lw.get() + s * 14
      return {
        lens: { x: lx.get(), y: host.current!.offsetHeight / 2, w, h, r: 8 + s * 10 },
        look: { frost: 0.06, refraction: 3 + s * 8, bezel: 8 + s * 6, magnify: 0.06 + s * 0.22, rim: 0.4 + 0.35 * s, dispersion: 0.3, shadow: 0.35 + 0.4 * s },
      }
    },
  })
  const onKey = (e: KeyboardEvent, i: number) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const n = (i + step + options.length) % options.length
    onChange(options[n].value)
    refs.current[n]?.focus()
  }
  return (
    <div ref={host} role="radiogroup" aria-label={label} className={cx('nc-segmented', className)} data-size={size} data-lens={lens || undefined}>
      {options.map((o, i) => {
        const on = o.value === value
        return (
          <button
            key={o.value}
            ref={(n) => {
              refs.current[i] = n
            }}
            type="button"
            role="radio"
            aria-checked={on}
            title={o.title}
            tabIndex={on ? 0 : -1}
            onClick={() => {
              if (dragged.current) dragged.current = false
              else onChange(o.value)
            }}
            onPointerDown={(e) => grab(e, i)}
            onKeyDown={(e) => onKey(e, i)}
            className="nc-segment"
            data-preview={(preview !== null && i === shown) || undefined}
          >
            {i === shown && (
              <motion.span
                layoutId={lid}
                className="nc-segment-pill"
                // The selection arrives stretched along its path and settles, like a drop finding its place.
                initial={lens ? { scaleX: 1.12, scaleY: 1.22 } : { scaleX: 1.1, scaleY: 0.86 }}
                animate={{ scaleX: 1, scaleY: 1 }}
                transition={{ ...spring.smooth, scaleX: spring.bouncy, scaleY: spring.bouncy }}
              />
            )}
            <span className="nc-segment-label">{o.label}</span>
          </button>
        )
      })}
    </div>
  )
}
