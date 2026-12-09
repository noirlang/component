import { motion } from 'motion/react'
import { cloneElement, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactElement, type ReactNode } from 'react'
import { spring } from './motion'
import { Popover } from './Popover'

export type MenuItem =
  | { label: ReactNode; onSelect?: () => void; icon?: ReactNode; hint?: ReactNode; danger?: boolean; disabled?: boolean }
  | 'separator'

type TriggerProps = { ref?: unknown; onClick?: (e: MouseEvent) => void }

/** Button that opens a glass menu. Arrow keys move, Enter picks, Escape closes. */
export function Menu({ trigger, items, align = 'start', label }: { trigger: ReactElement<TriggerProps>; items: MenuItem[]; align?: 'start' | 'end'; label?: string }) {
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLElement>(null)
  const list = useRef<HTMLDivElement>(null)
  // One highlight glides between items. The pointer moves focus, as in native menus.
  const [hl, setHl] = useState(-1)
  const hid = useId()

  const entries = () => [...(list.current?.querySelectorAll<HTMLElement>('[role=menuitem]:not([disabled])') ?? [])]

  useEffect(() => {
    if (!open) return setHl(-1)
    const raf = requestAnimationFrame(() => entries()[0]?.focus())
    return () => cancelAnimationFrame(raf)
  }, [open])

  const onKey = (e: KeyboardEvent) => {
    const all = entries()
    const i = all.indexOf(document.activeElement as HTMLElement)
    const go = (n: number) => {
      e.preventDefault()
      all[(n + all.length) % all.length]?.focus()
    }
    if (e.key === 'ArrowDown') go(i + 1)
    else if (e.key === 'ArrowUp') go(i - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(all.length - 1)
    else if (e.key === 'Tab') setOpen(false)
  }

  const btn = cloneElement(trigger, {
    ref: anchor,
    'aria-haspopup': 'menu',
    'aria-expanded': open,
    onClick: (e: MouseEvent) => {
      trigger.props.onClick?.(e)
      setOpen((o) => !o)
    },
  } as TriggerProps)

  return (
    <>
      {btn}
      <Popover open={open} onClose={() => setOpen(false)} anchor={anchor} align={align}>
        <div ref={list} role="menu" aria-label={label} className="nc-menu" onKeyDown={onKey}>
          {items.map((it, i) =>
            it === 'separator' ? (
              <div key={i} role="separator" className="nc-menu-sep" />
            ) : (
              <button
                key={i}
                type="button"
                role="menuitem"
                disabled={it.disabled}
                data-danger={it.danger || undefined}
                className="nc-menu-item"
                style={{ '--i': i } as CSSProperties}
                // Opened with a click, the first item takes focus without lighting up; keys and the pointer light it.
                onFocus={(e) => e.currentTarget.matches(':focus-visible') && setHl(i)}
                onPointerMove={(e) => {
                  setHl(i)
                  if (document.activeElement !== e.currentTarget) e.currentTarget.focus()
                }}
                onClick={() => {
                  setOpen(false)
                  anchor.current?.focus()
                  it.onSelect?.()
                }}
              >
                {hl === i && <motion.span layoutId={hid} className="nc-menu-hl" transition={spring.snappy} aria-hidden />}
                {it.icon && <span className="nc-menu-icon">{it.icon}</span>}
                <span className="nc-grow">{it.label}</span>
                {it.hint && <span className="nc-menu-hint">{it.hint}</span>}
              </button>
            ),
          )}
        </div>
      </Popover>
    </>
  )
}
