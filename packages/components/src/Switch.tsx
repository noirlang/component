import { animate, useMotionValue } from 'motion/react'
import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { onRelease, roundRect, useLens, useLensRun } from './glass/lens'
import { spring } from './motion'

export type SwitchProps = {
  checked: boolean
  onChange: (checked: boolean) => void
  children?: ReactNode
  label?: string
  disabled?: boolean
  /** With WebGL2 the thumb becomes a real glass lens while held and travelling. `false` keeps the CSS thumb. */
  lens?: boolean
}

// Geometry from controls.css (.nc-switch): 52×32 track, 28px thumb, 2px inset.
const W = 52
const H = 32
const T = 28

const TRAVEL = W - T - 4

/** Thumb stretches while pressed and turns to glass, then springs across. It can also be dragged. */
export function Switch({ checked, onChange, children, label, disabled, lens = true }: SwitchProps) {
  const ref = useRef<HTMLButtonElement>(null)
  const pos = useMotionValue(checked ? 1 : 0) // 0 off … 1 on
  const swell = useMotionValue(0) // 0 rest … 1 held
  const { active, run, held } = useLensRun()
  const now = useRef(checked)
  now.current = checked
  const dragged = useRef(false) // the click that ends a drag is not a toggle
  const quiet = useRef(false) // the change came from a drag: the thumb is already deflating

  useEffect(() => {
    if (pos.get() === (checked ? 1 : 0)) return
    if (quiet.current) {
      quiet.current = false
      run(animate(pos, checked ? 1 : 0, spring.smooth))
      return
    }
    // A keyboard or label toggle has no press: swell on the way and settle on arrival.
    const s = held.current ? animate(swell, 1, spring.snappy) : animate(swell, 1, spring.snappy).then(() => animate(swell, 0, spring.smooth))
    run(animate(pos, checked ? 1 : 0, spring.smooth), s)
  }, [checked]) // eslint-disable-line react-hooks/exhaustive-deps

  const press = (e: PointerEvent<HTMLButtonElement>) => {
    if (disabled || e.button !== 0) return
    const el = e.currentTarget
    const x0 = e.clientX
    const from = pos.get()
    let moved = false
    dragged.current = false
    held.current = true
    run(animate(swell, 1, spring.snappy))
    // Like iOS: the held thumb follows the finger and the switch lands on the nearer side.
    const move = (ev: globalThis.PointerEvent) => {
      const dx = ev.clientX - x0
      if (!moved && Math.abs(dx) < 4) return
      moved = true
      el.dataset.drag = ''
      pos.stop()
      const v = Math.min(1, Math.max(0, from + dx / TRAVEL))
      pos.set(v)
      el.style.setProperty('--nc-pos', String(v))
    }
    addEventListener('pointermove', move)
    onRelease(() => {
      removeEventListener('pointermove', move)
      delete el.dataset.drag
      held.current = false
      run(animate(swell, 0, spring.snappy))
      if (!moved) return
      dragged.current = true
      const next = pos.get() > 0.5
      if (next !== now.current) {
        quiet.current = true
        onChange(next)
      } else run(animate(pos, next ? 1 : 0, spring.smooth))
    })
  }

  useLens(ref, {
    enabled: lens && !disabled,
    active,
    pad: 16,
    z: 1,
    paint: (ctx, host) => roundRect(ctx, 0, 0, W, H, H / 2, getComputedStyle(host).backgroundColor),
    frame: () => {
      const s = swell.get()
      const w = T + s * 18
      const h = T + s * 10
      return {
        lens: { x: 2 + T / 2 + pos.get() * (W - T - 4), y: H / 2, w, h, r: h / 2 },
        look: { tint: getComputedStyle(ref.current!.firstElementChild!).backgroundColor, frost: 1 - 0.92 * s, refraction: 2 + s * 7, bezel: 6 + s * 6, magnify: 0.18 * s, rim: 0.35 + 0.4 * s, dispersion: 0.4, shadow: 0.7 },
      }
    },
  })

  const sw = (
    <button type="button" ref={ref} role="switch" aria-checked={checked} aria-label={children ? undefined : label} disabled={disabled} onClick={() => {
        if (dragged.current) dragged.current = false
        else onChange(!checked)
      }} onPointerDown={press} className="nc-switch">
      <span className="nc-switch-thumb" />
    </button>
  )
  if (!children) return sw
  return (
    <label className="nc-check-row" data-disabled={disabled || undefined}>
      <span className="nc-grow">{children}</span>
      {sw}
    </label>
  )
}
