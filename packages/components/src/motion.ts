import type { Transition } from 'motion/react'

/**
 * Four springs cover every movement in the kit:
 * snappy for presses and small indicators, smooth for menus and selections,
 * soft for large surfaces (sheets, dialogs), bouncy for things that arrive and
 * should overshoot a little, the way iOS pops a surface out of a button.
 */
export const spring = {
  snappy: { type: 'spring', stiffness: 520, damping: 34 },
  smooth: { type: 'spring', stiffness: 380, damping: 30 },
  soft: { type: 'spring', stiffness: 320, damping: 34 },
  bouncy: { type: 'spring', stiffness: 420, damping: 22, mass: 0.9 },
} satisfies Record<string, Transition>

export const fade = { duration: 0.15, ease: 'easeOut' } satisfies Transition
