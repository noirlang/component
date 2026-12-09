import { AnimatePresence, motion } from 'motion/react'
import { forwardRef, type HTMLAttributes } from 'react'
import { cx } from './internal/util'
import { spring } from './motion'

export type CounterProps = Omit<HTMLAttributes<HTMLSpanElement>, 'children'> & {
  value: number
  /** Turns the number into text. Defaults to the page locale's grouping (1.234 in Turkish). */
  format?: (n: number) => string
}

const digits = '0123456789'

/**
 * A number whose digits roll to their new value, like iOS timers and stocks.
 * Screen readers get the plain number; the rolling columns are decoration.
 */
export const Counter = forwardRef<HTMLSpanElement, CounterProps>(function Counter({ value, format, className, ...rest }, ref) {
  const text = format ? format(value) : new Intl.NumberFormat().format(value)
  // Key characters from the right so the ones digit stays the ones digit when the number grows.
  const chars = [...text].map((ch, i, all) => ({ ch, key: all.length - i }))
  return (
    <span ref={ref} className={cx('nc-counter', className)} {...rest}>
      <span className="nc-sr">{text}</span>
      <span className="nc-counter-face" aria-hidden>
        <AnimatePresence initial={false} mode="popLayout">
          {chars.map(({ ch, key }) => {
            const d = digits.indexOf(ch)
            return (
              <motion.span
                key={key}
                layout="position"
                className="nc-counter-cell"
                initial={{ opacity: 0, y: '-60%', filter: 'blur(3px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: '60%', filter: 'blur(3px)' }}
                transition={spring.bouncy}
              >
                {d < 0 ? (
                  ch
                ) : (
                  <span className="nc-counter-digit">
                    <span className="nc-counter-sizer">0</span>
                    <motion.span className="nc-counter-reel" initial={false} animate={{ y: `${-d * 10}%` }} transition={spring.bouncy}>
                      {[...digits].map((x) => (
                        <span key={x}>{x}</span>
                      ))}
                    </motion.span>
                  </span>
                )}
              </motion.span>
            )
          })}
        </AnimatePresence>
      </span>
    </span>
  )
})
