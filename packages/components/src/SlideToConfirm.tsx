import { animate, motion, useMotionValue, useMotionValueEvent, useTransform } from 'motion/react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { cssVar, lensSupported, paintText, roundRect, useLens, useLensRun } from './glass/lens'
import { useRefraction } from './glass/refraction'
import { Spinner } from './Spinner'
import { SwapText } from './internal/SwapText'
import { IconAlert, IconCheck, IconChevron } from './icons'
import { cx } from './internal/util'
import { spring } from './motion'

type State = 'idle' | 'pending' | 'success' | 'error'

export type SlideToConfirmProps = {
  /** Hint inside the track; also the accessible name. */
  children: ReactNode
  /** Runs once the thumb reaches the end. Return a promise to show progress. */
  onConfirm: () => unknown
  onConfirmError?: (error: unknown) => void
  pendingLabel?: ReactNode
  successLabel?: ReactNode
  errorLabel?: ReactNode
  /** Share of the track that counts as "slid", 0–1. */
  threshold?: number
  /** Back to the start this long after success, in ms. 0 stays confirmed. */
  resetAfter?: number
  disabled?: boolean
  size?: 'md' | 'lg'
  className?: string
}

/**
 * For actions that should not happen by a stray tap. Drag the thumb to the end, fling it,
 * or use the keyboard (arrows step, End confirms, Home resets). Held, the thumb turns to
 * glass and bends the track under it; released early, it springs back.
 */
export function SlideToConfirm({ children, onConfirm, onConfirmError, pendingLabel = 'Working…', successLabel = 'Done', errorLabel = 'Failed, slide again', threshold = 0.9, resetAfter = 0, disabled, size = 'md', className }: SlideToConfirmProps) {
  const track = useRef<HTMLDivElement>(null)
  const thumb = useRef<HTMLDivElement>(null)
  const [max, setMax] = useState(0)
  const [held, setHeld] = useState(false)
  const [state, setState] = useState<State>('idle')
  const x = useMotionValue(0)
  const fill = useTransform(x, (v) => v + (thumb.current?.offsetWidth ?? 0))
  const fade = useTransform(x, [0, Math.max(1, max * 0.6)], [1, 0])
  const id = useId()
  const [now, setNow] = useState(0)
  useMotionValueEvent(x, 'change', (v) => setNow(max ? Math.round((v / max) * 100) : 0))
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const webgl = useRef<boolean | null>(null)
  webgl.current ??= lensSupported()
  // Without WebGL2 the held thumb falls back to CSS glass with SVG refraction.
  useRefraction(thumb, { enabled: held && !webgl.current, blur: 2, strength: 14, bezel: 14 })
  const swell = useMotionValue(0)
  const lensRun = useLensRun()
  useEffect(() => {
    lensRun.held.current = held
    lensRun.run(animate(swell, held ? 1 : 0, spring.snappy))
  }, [held]) // eslint-disable-line react-hooks/exhaustive-deps
  useLens(track, {
    enabled: true,
    active: lensRun.active,
    z: 0,
    paint: (ctx, el) => {
      const o = el.getBoundingClientRect()
      const fillEl = el.querySelector('.nc-slide-fill')
      const labelEl = el.querySelector('.nc-slide-label')
      roundRect(ctx, 0, 0, el.offsetWidth, el.offsetHeight, el.offsetHeight / 2, getComputedStyle(el).backgroundColor)
      if (fillEl) {
        const r = fillEl.getBoundingClientRect()
        roundRect(ctx, r.left - o.left, r.top - o.top, r.width, r.height, r.height / 2, getComputedStyle(fillEl).backgroundColor)
      }
      if (labelEl) paintText(ctx, labelEl, o)
    },
    frame: () => {
      const s = swell.get()
      const t = thumb.current!
      const o = track.current!.getBoundingClientRect()
      const r = t.getBoundingClientRect()
      const w = t.offsetWidth * (1 + 0.3 * s)
      const h = t.offsetHeight * (1 + 0.12 * s)
      return {
        lens: { x: r.left - o.left + r.width / 2, y: r.top - o.top + r.height / 2, w, h, r: h / 2 },
        look: { tint: cssVar(track.current!, '--nc-thumb-on'), frost: 1 - 0.92 * s, refraction: 2 + s * 9, bezel: 6 + s * 9, magnify: 0.22 * s, rim: 0.35 + 0.4 * s, dispersion: 0.3, shadow: 0.6 },
      }
    },
  })

  useLayoutEffect(() => {
    const measure = () => setMax(Math.max(0, (track.current?.clientWidth ?? 0) - (thumb.current?.offsetWidth ?? 0) - 8))
    measure()
    const ro = new ResizeObserver(measure)
    if (track.current) ro.observe(track.current)
    return () => ro.disconnect()
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])

  const locked = disabled || state === 'pending' || state === 'success'
  const back = () => animate(x, 0, spring.smooth)

  const confirm = async () => {
    if (state === 'pending' || state === 'success') return
    animate(x, max, spring.snappy)
    setState('pending')
    try {
      await onConfirm()
      setState('success')
      if (resetAfter > 0)
        timer.current = setTimeout(() => {
          setState('idle')
          back()
        }, resetAfter)
    } catch (e) {
      setState('error')
      back()
      onConfirmError?.(e)
    }
  }

  const onKey = (e: KeyboardEvent) => {
    if (locked) return
    const step = { ArrowRight: 0.1, ArrowUp: 0.1, ArrowLeft: -0.1, ArrowDown: -0.1, PageUp: 0.25, PageDown: -0.25 }[e.key]
    if (e.key === 'End' || e.key === 'Enter') {
      e.preventDefault()
      return void confirm()
    }
    if (e.key === 'Home') {
      e.preventDefault()
      return void back()
    }
    if (step === undefined) return
    e.preventDefault()
    const to = Math.max(0, Math.min(max, x.get() + step * max))
    if (to >= max * threshold) return void confirm()
    animate(x, to, spring.snappy)
  }

  const label = { idle: children, pending: pendingLabel, success: successLabel, error: errorLabel }[state]
  const mark = { idle: <IconChevron size={18} />, pending: <Spinner size={16} />, success: <IconCheck size={18} />, error: <IconAlert size={16} /> }[state]

  return (
    <div ref={track} className={cx('nc-slide', className)} data-size={size} data-state={state} data-disabled={disabled || undefined}>
      <motion.span className="nc-slide-fill" style={{ width: fill }} aria-hidden />
      <motion.span id={`${id}-l`} className="nc-slide-label" style={{ opacity: state === 'idle' ? fade : 1 }}>
        {typeof label === 'string' ? <SwapText text={label} /> : label}
      </motion.span>
      <motion.div
        ref={thumb}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-labelledby={`${id}-l`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={state === 'success' || state === 'pending' ? 100 : now}
        aria-disabled={locked || undefined}
        className={cx('nc-slide-thumb', held && !webgl.current && 'nc-glass')}
        style={{ x }}
        drag={locked ? false : 'x'}
        dragConstraints={{ left: 0, right: max }}
        dragElastic={0.04}
        dragMomentum={false}
        onDragStart={() => setHeld(true)}
        onDrag={() => {
          if (x.get() >= max * threshold) confirm()
        }}
        onDragEnd={(_, info) => {
          setHeld(false)
          if (state === 'pending' || state === 'success') return
          // A quick fling counts even if it stops short.
          if (x.get() >= max * threshold || info.velocity.x > 600) confirm()
          else back()
        }}
        onPointerDown={() => !locked && setHeld(true)}
        onPointerUp={() => setHeld(false)}
        onKeyDown={onKey}
      >
        {mark}
      </motion.div>
      <span className="nc-sr" role="status">
        {state === 'idle' ? '' : label}
      </span>
    </div>
  )
}
