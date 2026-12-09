import { AnimatePresence } from 'motion/react'
import { useCallback, useEffect, useRef, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useRefraction } from './glass/refraction'
import { MorphPanel } from './internal/morph'
import { cx, isBrowser, mergeRefs } from './internal/util'

export type PopoverProps = {
  open: boolean
  onClose: () => void
  /** Element the popover hangs from. */
  anchor: RefObject<HTMLElement | null>
  align?: 'start' | 'end'
  children: ReactNode
  className?: string
  panelRef?: RefObject<HTMLDivElement | null>
}

/**
 * Floating glass panel anchored to an element. It grows out of the anchor's own shape and
 * goes back into it. Rendered in a portal so no `overflow: hidden` parent can clip it;
 * opens upward when there is no room below.
 */
export function Popover({ open, onClose, anchor, align = 'start', children, className, panelRef }: PopoverProps) {
  const ref = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useRefraction(ref, { enabled: open, blur: 10, strength: 16, bezel: 14 })

  const place = useCallback(
    (el: HTMLDivElement) => {
      const a = anchor.current
      if (!a) return
      const r = a.getBoundingClientRect()
      const pw = el.offsetWidth
      const ph = el.offsetHeight
      el.style.left = `${Math.max(8, Math.min(align === 'end' ? r.right - pw : r.left, innerWidth - pw - 8))}px`
      const up = r.bottom + ph + 8 > innerHeight && r.top > ph + 8
      el.style.top = up ? 'auto' : `${r.bottom + 6}px`
      el.style.bottom = up ? `${innerHeight - r.top + 6}px` : 'auto'
    },
    [anchor, align],
  )

  useEffect(() => {
    if (!open) return
    const out = (e: PointerEvent) => {
      const t = e.target as Node
      if (!ref.current?.contains(t) && !anchor.current?.contains(t)) close.current()
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      close.current()
      anchor.current?.focus()
    }
    document.addEventListener('pointerdown', out)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', out)
      document.removeEventListener('keydown', esc)
    }
  }, [open, anchor])

  if (!isBrowser) return null
  return createPortal(
    <AnimatePresence>
      {open && (
        <MorphPanel key="popover" ref={mergeRefs(ref, panelRef)} className={cx('nc-glass-strong nc-popover', className)} source={() => anchor.current} place={place}>
          {children}
        </MorphPanel>
      )}
    </AnimatePresence>,
    document.body,
  )
}
