import { motion } from 'motion/react'
import { spring } from './motion'
import type { ReactNode } from 'react'

export type CheckboxProps = {
  checked: boolean
  onChange: (checked: boolean) => void
  /** Visible label. Without it, pass `label` for screen readers. */
  children?: ReactNode
  label?: string
  disabled?: boolean
}

/** Round check; the tick draws itself in. */
export function Checkbox({ checked, onChange, children, label, disabled }: CheckboxProps) {
  const box = (
    <motion.button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={children ? undefined : label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="nc-check"
      // Squeezes under the finger and pops back past its size when released.
      whileTap={{ scale: 0.82 }}
      transition={spring.bouncy}
    >
      <svg viewBox="0 0 16 16" aria-hidden>
        <motion.path d="M3.5 8.5 6.5 11.5 12.5 4.5" initial={false} animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }} transition={{ pathLength: { ...spring.smooth, delay: checked ? 0.05 : 0 }, opacity: { duration: 0.12 } }} />
      </svg>
    </motion.button>
  )
  if (!children) return box
  return (
    <label className="nc-check-row" data-disabled={disabled || undefined}>
      {box}
      <span>{children}</span>
    </label>
  )
}
