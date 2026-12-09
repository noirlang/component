import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { forwardRef, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Spinner } from './Spinner'
import { SwapText } from './internal/SwapText'
import { IconAlert, IconArrow, IconCheck } from './icons'
import { cx } from './internal/util'
import { spring } from './motion'

export type ActionState = 'idle' | 'pending' | 'success' | 'error'

export type ActionButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'children'> & {
  /** Idle label; also the accessible name. */
  children: ReactNode
  /** The work. Return a promise: the button waits on it, then shows success or error. */
  onAction: () => unknown
  onActionError?: (error: unknown) => void
  pendingLabel?: ReactNode
  successLabel?: ReactNode
  /** Stays until the next press. */
  errorLabel?: ReactNode
  /** Back to idle this long after success, in ms. 0 keeps the success state. */
  resetAfter?: number
  icon?: ReactNode
  tone?: 'primary' | 'secondary' | 'glass'
  size?: 'sm' | 'md' | 'lg'
}

/**
 * A button for work that takes a moment. At rest its icon sits apart as a separate drop;
 * pressing pulls the drop into the body, which then shows progress and the result.
 */
export const ActionButton = forwardRef<HTMLButtonElement, ActionButtonProps>(function ActionButton(
  { children, onAction, onActionError, pendingLabel = 'Working…', successLabel = 'Done', errorLabel = 'Failed, try again', resetAfter = 2000, icon, tone = 'primary', size = 'md', className, disabled, ...rest },
  ref,
) {
  const [state, setState] = useState<ActionState>('idle')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true // StrictMode runs this twice; the second run must turn it back on
    return () => {
      alive.current = false
      clearTimeout(timer.current)
    }
  }, [])

  const run = async () => {
    if (state === 'pending' || disabled) return
    clearTimeout(timer.current)
    setState('pending')
    try {
      await onAction()
      if (!alive.current) return
      setState('success')
      if (resetAfter > 0) timer.current = setTimeout(() => alive.current && setState('idle'), resetAfter)
    } catch (e) {
      if (!alive.current) return
      setState('error')
      onActionError?.(e)
    }
  }

  const text = { idle: children, pending: pendingLabel, success: successLabel, error: errorLabel }[state]
  const mark = { idle: icon ?? <IconArrow size={15} />, pending: <Spinner size={14} />, success: <IconCheck size={15} />, error: <IconAlert size={15} /> }[state]
  const merged = state === 'pending' || state === 'success'

  // Opaque tones get a liquid join: the fills live in their own layer behind a "goo" filter
  // (blur, then a hard alpha cut), so body and drop flow into each other instead of just touching.
  // Glass keeps separate shapes, since a filter on the layer would switch off its backdrop blur.
  const goo = tone !== 'glass'
  const fid = `nc-goo-${useId().replace(/[^\w-]/g, '')}`

  return (
    <LayoutGroup>
      <button
        ref={ref}
        type="button"
        className={cx('nc-action', className)}
        data-tone={tone}
        data-size={size}
        data-state={state}
        data-merged={merged || undefined}
        data-goo={goo || undefined}
        aria-busy={state === 'pending' || undefined}
        aria-disabled={state === 'pending' || disabled || undefined}
        disabled={disabled}
        onClick={run}
        {...rest}
      >
        {goo && (
          <span className="nc-action-layer nc-action-goo" style={{ filter: `url(#${fid})` }} aria-hidden>
            <svg className="nc-action-filter" width="0" height="0">
              <filter id={fid} x="-20%" y="-60%" width="140%" height="220%">
                <feGaussianBlur in="SourceGraphic" stdDeviation="5" result="soft" />
                <feColorMatrix in="soft" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10" result="cut" />
                <feComposite in="SourceGraphic" in2="cut" operator="atop" />
              </filter>
            </svg>
            <motion.span layout transition={spring.smooth} className="nc-action-body">
              <span className="nc-action-ghost">{typeof text === 'string' ? <SwapText text={text} /> : text}</span>
            </motion.span>
            <motion.span layout transition={spring.smooth} className="nc-action-drop" />
          </span>
        )}
        <span className="nc-action-layer">
          <motion.span layout transition={spring.smooth} className="nc-action-body">
            {typeof text === 'string' ? (
              // A layout child, so Motion undoes the body's stretch on the text while it resizes.
              <motion.span layout="position" transition={spring.smooth} className="nc-action-label">
                <SwapText text={text} />
              </motion.span>
            ) : (
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={state}
                  layout="position"
                  className="nc-action-label"
                  initial={{ opacity: 0, y: 8, filter: 'blur(4px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -8, filter: 'blur(4px)' }}
                  transition={spring.smooth}
                >
                  {text}
                </motion.span>
              </AnimatePresence>
            )}
          </motion.span>
          <motion.span layout transition={spring.smooth} className="nc-action-drop" aria-hidden>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={state} layout="position" className="nc-action-mark" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }} transition={spring.snappy}>
                {mark}
              </motion.span>
            </AnimatePresence>
          </motion.span>
        </span>
        <span className="nc-sr" role="status">
          {state === 'idle' ? '' : text}
        </span>
      </button>
    </LayoutGroup>
  )
})
