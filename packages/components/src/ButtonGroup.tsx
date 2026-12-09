import { forwardRef, useLayoutEffect, useRef, type ButtonHTMLAttributes, type FocusEvent, type KeyboardEvent, type ReactNode } from 'react'
import { trackSheen } from './Glass'
import { useRefraction } from './glass/refraction'
import { useJelly } from './internal/jelly'
import { cx, mergeRefs } from './internal/util'

const ITEM = '.nc-bgroup-item:not(:disabled)'

export type ButtonGroupProps = {
  /** Accessible name of the toolbar. */
  label: string
  children: ReactNode
  orientation?: 'horizontal' | 'vertical'
  /** One shared glass pane behind every item. Without it the group is an opaque strip. */
  glass?: boolean
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

/**
 * Related buttons on one surface (role="toolbar"). Tab enters once; arrows, Home and End
 * move between items. With `glass` the whole group is one lens that swells on hover.
 */
export function ButtonGroup({ label, children, orientation = 'horizontal', glass, size = 'md', className }: ButtonGroupProps) {
  const ref = useRef<HTMLDivElement>(null)
  useRefraction(ref, { enabled: !!glass, blur: 4, strength: 16, bezel: 16 })
  useJelly(ref, !!glass)

  // Roving tabindex: only one item is in the tab order.
  const rove = (to?: HTMLElement) => {
    const all = [...(ref.current?.querySelectorAll<HTMLElement>(ITEM) ?? [])]
    const pick = to && all.includes(to) ? to : all[0]
    all.forEach((b) => (b.tabIndex = b === pick ? 0 : -1))
    return all
  }
  useLayoutEffect(() => {
    rove(ref.current?.querySelector<HTMLElement>(`${ITEM}[tabindex="0"]`) ?? undefined)
  })

  const onKey = (e: KeyboardEvent) => {
    const all = rove(document.activeElement as HTMLElement)
    const i = all.indexOf(document.activeElement as HTMLElement)
    const next = orientation === 'vertical' ? 'ArrowDown' : 'ArrowRight'
    const prev = orientation === 'vertical' ? 'ArrowUp' : 'ArrowLeft'
    const to = { [next]: (i + 1) % all.length, [prev]: (i - 1 + all.length) % all.length, Home: 0, End: all.length - 1 }[e.key]
    if (to === undefined || i < 0) return
    e.preventDefault()
    rove(all[to])
    all[to].focus()
  }

  return (
    <div
      ref={ref}
      role="toolbar"
      aria-label={label}
      aria-orientation={orientation}
      className={cx('nc-bgroup', glass && 'nc-glass', className)}
      data-orientation={orientation}
      data-size={size}
      data-interactive={glass || undefined}
      onPointerMove={glass ? trackSheen : undefined}
      onKeyDown={onKey}
      onFocus={(e: FocusEvent) => rove(e.target as HTMLElement)}
    >
      {children}
    </div>
  )
}

export type ButtonGroupItemProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /**
   * For an icon-only item: the word that slides out beside the icon on hover and focus.
   * It is also the item's accessible name.
   */
  reveal?: string
}

export const ButtonGroupItem = forwardRef<HTMLButtonElement, ButtonGroupItemProps>(function ButtonGroupItem({ reveal, className, children, type = 'button', ...rest }, fwd) {
  const ref = useRef<HTMLButtonElement>(null)
  return (
    <button ref={mergeRefs(ref, fwd)} type={type} aria-label={reveal} className={cx('nc-bgroup-item', className)} data-reveal={reveal ? '' : undefined} {...rest}>
      {children}
      {reveal && (
        <span className="nc-bgroup-reveal" aria-hidden>
          <span>{reveal}</span>
        </span>
      )}
    </button>
  )
})

/** Thin divider between groups of items. */
export const ButtonGroupSeparator = () => <span role="separator" className="nc-bgroup-sep" />
