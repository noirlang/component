import { AnimatePresence, motion } from 'motion/react'
import { forwardRef, useEffect, useId, useRef, useState, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react'
import { IconX } from './icons'
import { cx, mergeRefs } from './internal/util'
import { spring } from './motion'

export type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  /** Shows a clear button while the field has text. */
  clearable?: boolean
  clearLabel?: string
}

/** Fires React's onChange the same way typing would, so controlled inputs stay in sync. */
function clearNative(input: HTMLInputElement) {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  set?.call(input, '')
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.focus()
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ className, clearable, clearLabel = 'Clear', onInput, ...rest }, fwd) {
  const ref = useRef<HTMLInputElement>(null)
  const [own, setOwn] = useState(() => String(rest.defaultValue ?? ''))
  if (!clearable) return <input ref={fwd} className={cx('nc-input', className)} onInput={onInput} {...rest} />
  const filled = String(rest.value ?? own).length > 0 && !rest.disabled && !rest.readOnly
  return (
    <span className="nc-input-wrap">
      <input
        ref={mergeRefs(ref, fwd)}
        className={cx('nc-input', className)}
        data-clearable=""
        onInput={(e) => {
          setOwn(e.currentTarget.value)
          onInput?.(e)
        }}
        {...rest}
      />
      <AnimatePresence initial={false}>
        {filled && (
          <motion.button
            type="button"
            className="nc-input-clear"
            aria-label={clearLabel}
            title={clearLabel}
            // Drops out of the field's end rather than just appearing.
            initial={{ opacity: 0, scale: 0.4, x: 8 }}
            animate={{ opacity: 1, scale: 1, x: 0 }}
            exit={{ opacity: 0, scale: 0.4, x: 8 }}
            transition={spring.snappy}
            onClick={() => ref.current && clearNative(ref.current)}
          >
            <IconX size={12} />
          </motion.button>
        )}
      </AnimatePresence>
    </span>
  )
})

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, rows = 3, ...rest }, ref) {
  return <textarea ref={ref} rows={rows} className={cx('nc-input', 'nc-textarea', className)} {...rest} />
})

/**
 * Label + control + hint/error. The control is wrapped in a <label>, so no ids are needed.
 * When an error appears the control gives a short shake; `shake={false}` turns it off.
 */
export function Field({ label, hint, error, children, className, shake = true }: { label: ReactNode; hint?: ReactNode; error?: ReactNode; children: ReactNode; className?: string; shake?: boolean }) {
  const id = useId()
  const control = useRef<HTMLLabelElement>(null)
  const had = useRef(!!error)
  useEffect(() => {
    const now = !!error
    if (now && !had.current && shake && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      control.current?.animate(
        [{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(-2px)' }, { transform: 'translateX(0)' }],
        { duration: 260, easing: 'ease-out' },
      )
    }
    had.current = now
  }, [error, shake])
  return (
    <div className={cx('nc-field', className)} data-invalid={error ? '' : undefined}>
      <label ref={control} className="nc-field-control">
        <span className="nc-field-label">{label}</span>
        {children}
      </label>
      {(error || hint) && (
        <p id={id} className="nc-field-note" role={error ? 'alert' : undefined}>
          {error || hint}
        </p>
      )}
    </div>
  )
}
