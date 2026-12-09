import { animate, useMotionValue, useVelocity } from 'motion/react'
import { useEffect, useRef, type InputHTMLAttributes } from 'react'
import { cssVar, onRelease, roundRect, useLens, useLensRun } from './glass/lens'
import { cx, vars } from './internal/util'
import { spring } from './motion'

export type SliderProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
  step?: number
  label: string
  /** With WebGL2 the thumb opens into a real glass lens while dragged. `false` keeps the CSS thumb. */
  lens?: boolean
}

// Geometry from controls.css (.nc-slider): 28px tall, 6px track, 30×20 thumb.
const TRACK = 6
const TW = 30
const TH = 20

/** Native range input (keyboard and screen readers for free) with a pill thumb that swells into glass while dragged. */
export function Slider({ value, onChange, min = 0, max = 100, step = 1, label, lens = true, className, style, onPointerDown, ...rest }: SliderProps) {
  const ref = useRef<HTMLInputElement>(null)
  const p = max > min ? (value - min) / (max - min) : 0
  const pv = useMotionValue(p) // the lens follows the value with a spring…
  const speed = useVelocity(pv) // …and stretches with how fast it moves
  const swell = useMotionValue(0)
  const { active, run, held } = useLensRun()

  useEffect(() => {
    if (active) run(animate(pv, p, spring.snappy))
    else pv.set(p)
  }, [p]) // eslint-disable-line react-hooks/exhaustive-deps

  useLens(ref, {
    enabled: lens && !rest.disabled,
    active,
    pad: 18,
    mount: 'fixed',
    paint: (ctx, host) => {
      const w = host.offsetWidth
      const y = (host.offsetHeight - TRACK) / 2
      roundRect(ctx, 0, y, w, TRACK, TRACK / 2, cssVar(host, '--nc-muted'))
      // While the lens moves, the fill ends under its centre so the two never drift apart.
      roundRect(ctx, 0, y, Math.max(TRACK, TW / 2 + pv.get() * (w - TW)), TRACK, TRACK / 2, cssVar(host, '--nc-accent'))
    },
    frame: () => {
      const host = ref.current!
      const s = swell.get()
      const stretch = Math.min(Math.abs(speed.get()) * 0.012, 1) * s
      const w = TW + s * 22 + stretch * 16
      const h = TH + s * 14 - stretch * 5
      return {
        lens: { x: TW / 2 + pv.get() * (host.offsetWidth - TW), y: host.offsetHeight / 2, w, h, r: h / 2 },
        look: { tint: cssVar(host, '--nc-thumb'), frost: 1 - 0.95 * s, refraction: 2 + s * 9, bezel: 5 + s * 8, magnify: 0.25 * s, rim: 0.35 + 0.45 * s, dispersion: 0.3, shadow: 0.7 },
      }
    },
  })

  return (
    <input
      ref={ref}
      type="range"
      aria-label={label}
      className={cx('nc-slider', className)}
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      onPointerDown={(e) => {
        onPointerDown?.(e)
        if (rest.disabled) return
        held.current = true
        run(animate(swell, 1, spring.snappy))
        onRelease(() => {
          held.current = false
          run(animate(swell, 0, spring.snappy), animate(pv, pv.get(), spring.snappy))
        })
      }}
      style={{ ...vars({ '--nc-p': `${p * 100}%` }), ...style }}
      {...rest}
    />
  )
}
