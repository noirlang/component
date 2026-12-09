import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { IconButton } from './Button'
import { Spinner } from './Spinner'
import { SwapText } from './internal/SwapText'
import { useRefraction } from './glass/refraction'
import { IconAlert, IconCheck, IconInfo, IconX } from './icons'
import { isBrowser, vars } from './internal/util'
import { spring } from './motion'

export type ToastTone = 'success' | 'error' | 'info'
export type ToastInput = { title: ReactNode; body?: ReactNode; tone?: ToastTone; action?: { label: string; onClick: () => void }; duration?: number }
type Item = Omit<ToastInput, 'tone'> & { id: number; tone: ToastTone | 'loading' }

let items: Item[] = []
let seq = 0
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())

/** Show a toast from anywhere. Needs one <Toaster /> mounted. Returns the toast id. */
export function toast(t: ToastInput | string): number {
  const item: Item = typeof t === 'string' ? { id: ++seq, title: t, tone: 'success' } : { tone: 'info', ...t, id: ++seq }
  items = [...items.slice(-3), item]
  emit()
  return item.id
}
toast.error = (title: ReactNode, body?: ReactNode) => toast({ title, body, tone: 'error' })
toast.success = (title: ReactNode, body?: ReactNode) => toast({ title, body, tone: 'success' })
toast.info = (title: ReactNode, body?: ReactNode) => toast({ title, body, tone: 'info' })
toast.dismiss = (id: number) => {
  items = items.filter((x) => x.id !== id)
  emit()
}
/** A toast with a spinner that stays until you update or dismiss it. */
toast.loading = (title: ReactNode, body?: ReactNode): number => {
  const item: Item = { id: ++seq, title, body, tone: 'loading' }
  items = [...items.slice(-3), item]
  emit()
  return item.id
}
/** Changes a toast in place; its timer starts again. Does nothing if it is already gone. */
toast.update = (id: number, t: Partial<ToastInput>) => {
  items = items.map((x) => (x.id === id ? { ...x, ...t, tone: t.tone ?? (x.tone === 'loading' ? 'info' : x.tone), id } : x))
  emit()
}
type Msg<V> = ReactNode | ((v: V) => ReactNode)
/** Loading while the promise runs, then success or error in the same toast. Returns the promise. */
toast.promise = <V,>(p: Promise<V>, m: { loading: ReactNode; success: Msg<V>; error: Msg<unknown> }): Promise<V> => {
  const id = toast.loading(m.loading)
  const say = <A,>(msg: Msg<A>, a: A) => (typeof msg === 'function' ? (msg as (a: A) => ReactNode)(a) : msg)
  p.then(
    (v) => toast.update(id, { title: say(m.success, v), tone: 'success' }),
    (e) => toast.update(id, { title: say(m.error, e), tone: 'error' }),
  )
  return p
}

const LoadingIcon = () => <Spinner size={13} />
const icons = { success: IconCheck, error: IconAlert, info: IconInfo, loading: LoadingIcon }
const colors = { success: 'var(--nc-green)', error: 'var(--nc-red)', info: 'var(--nc-cyan)', loading: 'var(--nc-dim)' }

type Place = { depth: number; stacked: boolean; dir: 1 | -1 }

// Like the Dynamic Island: a toast opens out of a small pill and closes back into it.
// At rest the clip sits well outside the card, so its shadow is never cut.
const PILL = 'inset(24% 37% 24% 37% round 999px)'
const OPEN = 'inset(-60% -12% -60% -12% round 44px)'

function ToastCard({ t, closeLabel, place }: { t: Item; closeLabel: string; place: Place }) {
  const ref = useRef<HTMLLIElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useRefraction(ref, { blur: 10, strength: 16, bezel: 16 })
  const ms = t.tone === 'loading' ? Infinity : (t.duration ?? (t.tone === 'error' ? 6000 : 4000))
  const start = () => {
    clearTimeout(timer.current)
    if (Number.isFinite(ms)) timer.current = setTimeout(() => toast.dismiss(t.id), ms)
  }
  // An update (toast.update, toast.promise) restarts the timer.
  useEffect(() => {
    start()
    return () => clearTimeout(timer.current)
  }, [t.tone, t.title, ms]) // eslint-disable-line react-hooks/exhaustive-deps
  const Icon = icons[t.tone]
  const still = useReducedMotion()
  return (
    <motion.li
      ref={ref}
      layout
      className="nc-glass-strong nc-toast"
      role={t.tone === 'error' ? 'alert' : 'status'}
      data-behind={(place.stacked && place.depth > 0) || undefined}
      style={{ ...vars({ '--nc-tone': colors[t.tone] }), zIndex: 50 - place.depth }}
      // Blooms out of a pill near its place with a little overshoot. Stacked, older toasts tuck
      // behind the newest one, each a bit smaller, like iOS notifications.
      initial={{ opacity: 0, y: place.dir * 20, scale: 0.9, filter: 'blur(6px)', ...(still ? {} : { clipPath: PILL }) }}
      animate={{
        opacity: place.stacked && place.depth > 2 ? 0 : 1,
        y: place.stacked ? -place.dir * place.depth * 10 : 0,
        scale: place.stacked ? 1 - place.depth * 0.05 : 1,
        filter: 'blur(0px)',
        clipPath: OPEN,
      }}
      exit={{ opacity: 0, scale: 0.94, filter: 'blur(4px)', ...(still ? {} : { clipPath: PILL }), transition: { ...spring.snappy, opacity: { duration: 0.2, delay: 0.06 }, filter: { duration: 0.2 } } }}
      transition={{ ...spring.bouncy, opacity: { duration: 0.16 }, clipPath: spring.smooth }}
      drag="x"
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={{ left: 0.2, right: 0.9 }}
      onDragEnd={(_, i) => {
        if (i.offset.x > 90 || i.velocity.x > 500) toast.dismiss(t.id)
      }}
      onPointerEnter={() => clearTimeout(timer.current)}
      onPointerLeave={start}
    >
      <motion.span layout="position" className="nc-toast-icon">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={t.tone} className="nc-toast-mark" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }} transition={spring.snappy}>
            <Icon size={15} />
          </motion.span>
        </AnimatePresence>
      </motion.span>
      {/* Layout children, so the card's resize (an update with a longer body) never squashes the text. */}
      <motion.div layout="position" className="nc-grow">
        <p className="nc-toast-title">{typeof t.title === 'string' ? <SwapText text={t.title} /> : t.title}</p>
        {t.body && <p className="nc-toast-body">{t.body}</p>}
      </motion.div>
      {t.action && (
        <button
          type="button"
          className="nc-toast-action"
          onClick={() => {
            t.action!.onClick()
            toast.dismiss(t.id)
          }}
        >
          {t.action.label}
        </button>
      )}
      <IconButton label={closeLabel} size="sm" onClick={() => toast.dismiss(t.id)}>
        <IconX size={14} />
      </IconButton>
    </motion.li>
  )
}

/** Toast stack. Swipe right to dismiss; hovering pauses the timer. */
export function Toaster({ position = 'bottom-right', closeLabel = 'Dismiss' }: { position?: 'bottom-right' | 'bottom' | 'top'; closeLabel?: string }) {
  const list = useSyncExternalStore(
    (f) => (subs.add(f), () => subs.delete(f)),
    () => items,
    () => items,
  )
  const [open, setOpen] = useState(false)
  if (!isBrowser) return null
  const stacked = !open && list.length > 1
  const dir = position === 'top' ? -1 : 1
  return createPortal(
    <ol
      className="nc-toaster"
      data-position={position}
      data-stacked={stacked || undefined}
      aria-live="polite"
      onPointerEnter={() => setOpen(true)}
      onPointerLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOpen(false)}
    >
      <AnimatePresence initial={false}>
        {list.map((t, i) => (
          <ToastCard key={t.id} t={t} closeLabel={closeLabel} place={{ depth: list.length - 1 - i, stacked, dir }} />
        ))}
      </AnimatePresence>
    </ol>,
    document.body,
  )
}
