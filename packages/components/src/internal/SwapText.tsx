import { AnimatePresence, motion } from 'motion/react'
import { spring } from '../motion'

/**
 * Text that morphs into its next value letter by letter. Letters both words share stay and
 * glide to their new places; the rest blur out and in, each a beat after the one before.
 * "Yükleniyor…" → "Yüklendi" keeps "Yüklen", slides the "i" and only fades in the "d".
 * Screen readers get the plain text.
 */
export function SwapText({ text }: { text: string }) {
  // Long strings would mean dozens of animated nodes and may need to wrap: they swap whole.
  if (text.length > 28) return <WordSwap text={text} />
  const seen = new Map<string, number>()
  const chars = [...text].map((ch, i) => {
    const n = (seen.get(ch) ?? -1) + 1
    seen.set(ch, n)
    return { ch, key: `${ch}\u0000${n}`, i }
  })
  return (
    <span className="nc-swap">
      <span className="nc-swap-run" aria-hidden>
        <AnimatePresence mode="popLayout" initial={false}>
          {chars.map(({ ch, key, i }) => {
            const delay = Math.min(i, 20) * 0.014
            return (
              <motion.span
                key={key}
                layout="position"
                className="nc-swap-ch"
                initial={{ opacity: 0, y: '0.4em', scale: 0.85, filter: 'blur(4px)' }}
                animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
                exit={{ opacity: 0, y: '-0.4em', scale: 0.85, filter: 'blur(4px)', transition: { duration: 0.16 } }}
                transition={{ ...spring.smooth, delay, layout: spring.smooth, opacity: { duration: 0.2, delay }, filter: { duration: 0.22, delay } }}
              >
                {ch}
              </motion.span>
            )
          })}
        </AnimatePresence>
      </span>
      <span className="nc-sr">{text}</span>
    </span>
  )
}

function WordSwap({ text }: { text: string }) {
  return (
    <span className="nc-swap">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={text}
          className="nc-swap-text"
          aria-hidden
          initial={{ opacity: 0, y: '0.4em', filter: 'blur(5px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          exit={{ opacity: 0, y: '-0.4em', filter: 'blur(5px)' }}
          transition={{ ...spring.smooth, opacity: { duration: 0.18 }, filter: { duration: 0.22 } }}
        >
          {text}
        </motion.span>
      </AnimatePresence>
      <span className="nc-sr">{text}</span>
    </span>
  )
}
