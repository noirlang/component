import { animate, motionValue } from 'motion/react'
import { useEffect, type RefObject } from 'react'
import { spring } from '../motion'

/*
 * Liquid press for glass controls. Pressed, the glass swells a little and lights up where
 * the finger is. Held and pulled, it follows the finger on a short rubber band, stretching
 * along the pull and thinning across it. Released, it springs back with a small wobble.
 */

const SWELL = 1.06
const REACH = 12 // px the control can travel with the finger
const band = (d: number, max: number) => max * Math.tanh(d / (max * 3))

export function useJelly(ref: RefObject<HTMLElement | null>, enabled: boolean) {
  useEffect(() => {
    const el = ref.current
    if (!el || !enabled || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const x = motionValue(0)
    const y = motionValue(0)
    const sx = motionValue(1)
    const sy = motionValue(1)
    let frame = 0
    const render = () => {
      frame = 0
      el.style.transform = `translate(${x.get()}px, ${y.get()}px) scale(${sx.get()}, ${sy.get()})`
    }
    const queue = () => (frame ||= requestAnimationFrame(render))
    const subs = [x, y, sx, sy].map((v) => v.on('change', queue))
    let start: { x: number; y: number; w: number; h: number } | null = null
    let settling = 0

    const light = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      el.style.setProperty('--nc-mx', `${e.clientX - r.left}px`)
      el.style.setProperty('--nc-my', `${e.clientY - r.top}px`)
    }
    const move = (e: PointerEvent) => {
      if (!start) return
      light(e)
      const dx = e.clientX - start.x
      const dy = e.clientY - start.y
      x.set(band(dx, REACH))
      y.set(band(dy, REACH * 0.8))
      // Pull ratio along each axis, relative to the control's size: stretch along, thin across.
      const kx = Math.min(Math.abs(dx) / (start.w * 1.2), 1)
      const ky = Math.min(Math.abs(dy) / (start.h * 2.5), 1)
      sx.set(SWELL + 0.16 * kx - 0.07 * ky)
      sy.set(SWELL + 0.16 * ky - 0.07 * kx)
    }
    const up = () => {
      start = null
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
      delete el.dataset.pressed
      const me = ++settling
      Promise.all([animate(x, 0, spring.bouncy), animate(y, 0, spring.bouncy), animate(sx, 1, spring.bouncy), animate(sy, 1, spring.bouncy)]).then(() => {
        if (me !== settling || start) return
        // At rest: hand the transform back to the stylesheet.
        cancelAnimationFrame(frame)
        frame = 0
        el.style.transform = ''
        delete el.dataset.jellyLive
      })
    }
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || (el as HTMLButtonElement).disabled) return
      const r = el.getBoundingClientRect()
      start = { x: e.clientX, y: e.clientY, w: r.width, h: r.height }
      settling++
      el.dataset.pressed = ''
      el.dataset.jellyLive = ''
      light(e)
      animate(sx, SWELL, spring.snappy)
      animate(sy, SWELL, spring.snappy)
      addEventListener('pointermove', move)
      addEventListener('pointerup', up)
      addEventListener('pointercancel', up)
    }
    el.addEventListener('pointerdown', down)
    return () => {
      el.removeEventListener('pointerdown', down)
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
      subs.forEach((u) => u())
      cancelAnimationFrame(frame)
      el.style.transform = ''
      delete el.dataset.pressed
      delete el.dataset.jellyLive
    }
  }, [ref, enabled])
}
