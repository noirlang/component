import { AnimatePresence, motion } from 'motion/react'
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { IconChevron } from './icons'
import { cx } from './internal/util'
import { spring } from './motion'

export type AccordionItem = { value: string; title: ReactNode; content: ReactNode; disabled?: boolean }

export type AccordionProps = {
  items: AccordionItem[]
  /** Open items. Controlled with `onChange`, or leave it out and use `defaultValue`. */
  value?: string[]
  defaultValue?: string[]
  onChange?: (value: string[]) => void
  /** Let more than one item stay open. */
  multiple?: boolean
  className?: string
}

/**
 * Stacked rows that open in place. A closed row is a pill; the open one grows into a card
 * and its neighbours make room. Up/Down/Home/End move between headers.
 */
export function Accordion({ items, value, defaultValue = [], onChange, multiple, className }: AccordionProps) {
  const [own, setOwn] = useState(defaultValue)
  const open = value ?? own
  const id = useId()
  const heads = useRef<(HTMLButtonElement | null)[]>([])

  const toggle = (v: string) => {
    const next = open.includes(v) ? open.filter((x) => x !== v) : multiple ? [...open, v] : [v]
    setOwn(next)
    onChange?.(next)
  }
  const onKey = (e: KeyboardEvent, i: number) => {
    const live = items.map((it, k) => (it.disabled ? -1 : k)).filter((k) => k >= 0)
    const at = live.indexOf(i)
    const to = { ArrowDown: live[(at + 1) % live.length], ArrowUp: live[(at - 1 + live.length) % live.length], Home: live[0], End: live[live.length - 1] }[e.key]
    if (to === undefined) return
    e.preventDefault()
    heads.current[to]?.focus()
  }

  return (
    <div className={cx('nc-accordion', className)}>
      {items.map((it, i) => {
        const on = open.includes(it.value)
        return (
          <motion.div key={it.value} layout="position" transition={spring.smooth} className="nc-acc-item" data-open={on || undefined} data-disabled={it.disabled || undefined}>
            <h3 className="nc-acc-heading">
              <button
                ref={(n) => {
                  heads.current[i] = n
                }}
                type="button"
                id={`${id}-h-${i}`}
                aria-expanded={on}
                aria-controls={`${id}-p-${i}`}
                disabled={it.disabled}
                className="nc-acc-trigger"
                onClick={() => toggle(it.value)}
                onKeyDown={(e) => onKey(e, i)}
              >
                <span className="nc-grow">{it.title}</span>
                <IconChevron size={16} className="nc-acc-chevron" />
              </button>
            </h3>
            <AnimatePresence initial={false}>
              {on && (
                <motion.div
                  id={`${id}-p-${i}`}
                  role="region"
                  aria-labelledby={`${id}-h-${i}`}
                  className="nc-acc-panel"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={spring.smooth}
                >
                  <motion.div className="nc-acc-body" initial={{ y: 8 }} animate={{ y: 0 }} exit={{ y: 8 }} transition={spring.smooth}>
                    {it.content}
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )
      })}
    </div>
  )
}
