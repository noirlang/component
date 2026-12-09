import { motion } from 'motion/react'
import { forwardRef, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Popover } from './Popover'
import { IconCheck, IconChevron } from './icons'
import { cx, mergeRefs } from './internal/util'
import { spring } from './motion'

/** Case and accent-insensitive key, so typing "iz" finds "İzmir". */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export type SelectOption<T extends string = string> = { value: T; label: ReactNode; disabled?: boolean }

export type SelectProps<T extends string> = {
  options: SelectOption<T>[]
  value: T | null
  onChange: (value: T) => void
  /** Accessible name of the button. */
  label: string
  placeholder?: ReactNode
  /** Adds a hidden input so the choice is sent with a form. */
  name?: string
  disabled?: boolean
  size?: 'sm' | 'md'
  className?: string
}

/**
 * A button that opens a glass list of choices. The list grows from the button and its
 * rows arrive one after another. Arrows, Home/End, typing a letter, Enter and Escape work.
 */
function SelectInner<T extends string>({ options, value, onChange, label, placeholder = 'Select…', name, disabled, size = 'md', className }: SelectProps<T>, fwd: React.ForwardedRef<HTMLButtonElement>) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const typed = useRef({ text: '', at: 0 })
  const id = useId()
  const current = options.find((o) => o.value === value)
  const enabled = options.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0)

  const show = (at?: number) => {
    if (disabled || !enabled.length) return
    const sel = options.findIndex((o) => o.value === value && !o.disabled)
    setActive(at ?? (sel >= 0 ? sel : enabled[0]))
    setOpen(true)
  }
  const close = () => {
    setOpen(false)
    button.current?.focus()
  }
  const pick = (i: number) => {
    const o = options[i]
    if (!o || o.disabled) return
    onChange(o.value)
    close()
  }

  useEffect(() => {
    if (!open) return
    const raf = requestAnimationFrame(() => list.current?.focus())
    return () => cancelAnimationFrame(raf)
  }, [open])
  useEffect(() => {
    if (open) list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  const move = (to: number) => {
    const k = enabled.indexOf(active)
    if (to === Infinity) return setActive(enabled[enabled.length - 1])
    if (to === -Infinity) return setActive(enabled[0])
    setActive(enabled[Math.max(0, Math.min(enabled.length - 1, k + to))])
  }
  const typeAhead = (key: string) => {
    const t = typed.current
    t.text = Date.now() - t.at > 600 ? key : t.text + key
    t.at = Date.now()
    const q = fold(t.text)
    const hit = enabled.find((i) => fold(String(typeof options[i].label === 'string' ? options[i].label : options[i].value)).startsWith(q))
    if (hit !== undefined) setActive(hit)
  }

  const onListKey = (e: KeyboardEvent) => {
    const keys: Record<string, () => void> = {
      ArrowDown: () => move(1),
      ArrowUp: () => move(-1),
      Home: () => move(-Infinity),
      End: () => move(Infinity),
      PageDown: () => move(5),
      PageUp: () => move(-5),
      Enter: () => pick(active),
      ' ': () => (typed.current.text ? typeAhead(' ') : pick(active)),
      Tab: () => setOpen(false),
    }
    if (keys[e.key]) {
      if (e.key !== 'Tab') e.preventDefault()
      keys[e.key]()
    } else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey) typeAhead(e.key)
  }
  const onButtonKey = (e: KeyboardEvent) => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
      e.preventDefault()
      show(e.key === 'ArrowUp' ? enabled[enabled.length - 1] : undefined)
    }
  }

  return (
    <>
      <button
        ref={mergeRefs(button, fwd)}
        type="button"
        className={cx('nc-select', className)}
        data-size={size}
        data-open={open || undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-label={label}
        disabled={disabled}
        onClick={() => (open ? close() : show())}
        onKeyDown={onButtonKey}
      >
        <span className={cx('nc-select-value', !current && 'nc-select-placeholder')}>{current ? current.label : placeholder}</span>
        <IconChevron size={14} className="nc-select-chevron" />
      </button>
      {name && <input type="hidden" name={name} value={value ?? ''} />}
      <Popover open={open} onClose={() => setOpen(false)} anchor={button} className="nc-select-pop">
        <div
          ref={list}
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          tabIndex={-1}
          aria-activedescendant={`${id}-${active}`}
          className="nc-select-list"
          style={{ minWidth: (button.current?.offsetWidth ?? 10) - 10 }}
          onKeyDown={onListKey}
        >
          {options.map((o, i) => (
            <motion.div
              key={o.value}
              id={`${id}-${i}`}
              data-index={i}
              role="option"
              aria-selected={o.value === value}
              aria-disabled={o.disabled || undefined}
              data-active={i === active || undefined}
              className="nc-select-option"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...spring.smooth, delay: Math.min(i, 8) * 0.025 }}
              onPointerMove={() => !o.disabled && setActive(i)}
              onClick={() => pick(i)}
            >
              {i === active && <motion.span layoutId={`${id}-hl`} className="nc-select-hl" transition={spring.snappy} aria-hidden />}
              <span className="nc-grow">{o.label}</span>
              {o.value === value && <IconCheck size={15} className="nc-select-check" />}
            </motion.div>
          ))}
        </div>
      </Popover>
    </>
  )
}

export const Select = forwardRef(SelectInner) as <T extends string>(p: SelectProps<T> & { ref?: React.Ref<HTMLButtonElement> }) => React.ReactElement
