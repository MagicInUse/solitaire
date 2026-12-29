import { motion } from "framer-motion"
import { clsx } from 'clsx'
import { recyclesLeft, useGameStore } from "../store/useGameStore"
import { useOptionsStore } from "../store/useOptionsStore"
import { useAnimations }   from "../hooks/useAnimations"
import { DURATION, EASE }  from "../constants/animations"
import { CardBack } from './CardBack'

interface StockPileProps {
  isRecycling: boolean
  /** Whether a press does anything: there are cards to draw, or a pass is left. */
  available: boolean
  onClick:   () => void
  hinted:    boolean
  focusable: boolean
}

export function StockPile({ isRecycling, available, onClick, hinted, focusable }: StockPileProps) {
  const stockLength       = useGameStore((s) => s.stock.length)
  const wasteLength       = useGameStore((s) => s.waste.length)
  const passes            = useGameStore(recyclesLeft)
  const cardBackId        = useOptionsStore((s) => s.cardBackId)
  const animationsEnabled = useAnimations()
  const passText = passes === Infinity ? '' : `, ${passes} ${passes === 1 ? 'pass' : 'passes'} left`

  return (
    <motion.button
      type="button"
      // Stays focusable when empty, and says why it does nothing when pressed.
      aria-disabled={!available || undefined}
      aria-label={stockLength > 0 ? `Stock, ${stockLength} ${stockLength === 1 ? 'card' : 'cards'} left, draw`
        : available ? `Stock is empty, turn the waste over${passText}`
        : wasteLength > 0 ? 'Stock is empty, no passes left' : 'Stock is empty'}
      data-spot="stock"
      tabIndex={focusable ? 0 : -1}
      className={clsx('w-12 h-16.75 shrink-0 rounded-[5px] border-0 bg-transparent p-0', available ? 'cursor-pointer' : 'cursor-default', hinted && 'hint-glow')}
      onClick={onClick}
      whileTap={available && animationsEnabled ? { scale: 0.9 } : undefined}
      transition={{ duration: DURATION.instant, ease: EASE.out }}
    >
      {stockLength > 0 || isRecycling ? (
        <CardBack id={cardBackId} />
      ) : (
        <div
          aria-hidden="true"
          className="w-full h-full rounded-[5px] border-2 border-dashed flex flex-col items-center justify-center text-[22px] leading-none border-white/65 text-white/80"
        >
          {available ? '↺' : '⊘'}
          {available && passes !== Infinity && <span className="text-[10px] mt-1">{passes} left</span>}
        </div>
      )}
    </motion.button>
  )
}
