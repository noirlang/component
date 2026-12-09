import { MotionConfig } from 'motion/react'
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { isBrowser } from './internal/util'

export type ThemeChoice = 'dark' | 'light' | 'system'
type Ctx = { theme: ThemeChoice; resolved: 'dark' | 'light'; setTheme: (t: ThemeChoice) => void }

const ThemeContext = createContext<Ctx>({ theme: 'dark', resolved: 'dark', setTheme: () => {} })

const read = (key?: string): ThemeChoice | null => {
  if (!key || !isBrowser) return null
  try {
    const v = localStorage.getItem(key)
    return v === 'dark' || v === 'light' || v === 'system' ? v : null
  } catch {
    return null
  }
}

const systemDark = () => !isBrowser || matchMedia('(prefers-color-scheme: dark)').matches

type VTDoc = Document & { startViewTransition?: (cb: () => void) => { ready: Promise<void> } }

/**
 * Switches the theme with the new one spreading as a circle from where the user last
 * pressed (the toggle, usually). Needs the View Transitions API; otherwise, or with reduced
 * motion, the theme just changes.
 */
function revealTheme(apply: () => void, at: { x: number; y: number } | null) {
  const doc = document as VTDoc
  if (!doc.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return apply()
  const x = at?.x ?? innerWidth / 2
  const y = at?.y ?? 0
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  const root = document.documentElement
  root.dataset.ncThemeSwitch = ''
  const vt = doc.startViewTransition(apply)
  vt.ready
    .then(() =>
      root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] }, { duration: 560, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)' }).finished,
    )
    .catch(() => {})
    .finally(() => delete root.dataset.ncThemeSwitch)
}

/**
 * Sets `data-theme` on <html>, follows the OS when set to `system`, and tells Motion to
 * respect the user's reduced-motion setting. Components also work without it (dark theme).
 */
export function NoirProvider({
  children,
  defaultTheme = 'system',
  storageKey,
  themeTransition = true,
}: {
  children: ReactNode
  defaultTheme?: ThemeChoice
  storageKey?: string
  /** Spread the new theme as a circle from the last press (View Transitions). */
  themeTransition?: boolean
}) {
  const [theme, setThemeState] = useState<ThemeChoice>(() => read(storageKey) ?? defaultTheme)
  const [dark, setDark] = useState(systemDark)
  const press = useRef<{ x: number; y: number } | null>(null)
  useEffect(() => {
    const on = (e: PointerEvent) => (press.current = { x: e.clientX, y: e.clientY })
    addEventListener('pointerdown', on, true)
    return () => removeEventListener('pointerdown', on, true)
  }, [])

  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const on = () => setDark(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  const resolved = theme === 'system' ? (dark ? 'dark' : 'light') : theme

  useEffect(() => {
    document.documentElement.dataset.theme = resolved
  }, [resolved])

  const value = useMemo<Ctx>(
    () => ({
      theme,
      resolved,
      setTheme: (t) => {
        const next = t === 'system' ? (dark ? 'dark' : 'light') : t
        const apply = () => {
          flushSync(() => setThemeState(t))
          document.documentElement.dataset.theme = next
        }
        if (themeTransition && next !== resolved) revealTheme(apply, press.current)
        else setThemeState(t)
        if (storageKey)
          try {
            localStorage.setItem(storageKey, t)
          } catch {
            /* storage unavailable */
          }
      },
    }),
    [theme, resolved, storageKey, dark, themeTransition],
  )

  return (
    <ThemeContext.Provider value={value}>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </ThemeContext.Provider>
  )
}

export const useTheme = () => useContext(ThemeContext)
