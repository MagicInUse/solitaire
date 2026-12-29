import { useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import type { Card, Pile } from '../types/cards'
import { CardFace } from './CardFace'
import { CARD_W, CARD_H } from '../constants/canvas'
import { useAnimations } from '../hooks/useAnimations'
import { useGameStore } from '../store/useGameStore'
import { makeRng } from '../engine/rng'

interface WinCascadeProps {
  active: boolean
  foundations: [Pile, Pile, Pile, Pile]
  canvasW: number
  canvasH: number
}

interface FallingCard {
  id: string
  card: Card
  x: number
  delay: number
  duration: number
  rotation: number
}

/** All 52 cards tumble down over the board. Decoration only: see WinDialog for the result. */
export function WinCascade({ active, foundations, canvasW, canvasH }: WinCascadeProps) {
  const animationsEnabled = useAnimations()
  const seed = useGameStore((s) => s.seed)

  // Seeded by the deal so the cascade differs per game but render stays pure
  const cards = useMemo<FallingCard[]>(() => {
    if (!active) return []
    const rng = makeRng(`win-${seed}`)
    return foundations.flatMap(pile => pile).map((card, i) => ({
      id: `wc-${card.id}`,
      card: { ...card, id: `wc-${card.id}`, faceUp: true },
      x: 8 + rng.next() * (canvasW - CARD_W - 16),
      delay: i * 0.04,
      duration: 0.55 + rng.next() * 0.25,
      rotation: (rng.next() - 0.5) * 40,
    }))
  }, [active, foundations, canvasW, seed])

  if (!animationsEnabled) return null

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          className="absolute inset-0 z-30 overflow-hidden pointer-events-none"
          aria-hidden="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          {cards.map((fc) => (
            <motion.div
              key={fc.id}
              style={{
                position: 'absolute',
                width: CARD_W,
                height: CARD_H,
                left: fc.x,
                top: 0,
                pointerEvents: 'none',
              }}
              initial={{ y: -CARD_H - 20, rotate: fc.rotation * 0.5, opacity: 1 }}
              animate={{
                y: [-(CARD_H + 20), canvasH * 0.65, canvasH * 0.60, canvasH * 0.65],
                rotate: fc.rotation,
                opacity: 1,
              }}
              transition={{
                delay: fc.delay,
                duration: fc.duration,
                ease: 'easeIn',
                times: [0, 0.7, 0.85, 1],
                y: {
                  delay: fc.delay,
                  duration: fc.duration,
                  ease: [0.17, 0.67, 0.83, 0.67],
                },
              }}
            >
              <CardFace card={fc.card} />
            </motion.div>
          ))}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
