import { useState } from 'react'
import { useDroppable } from "@dnd-kit/core"
import { clsx } from "clsx"
import { motion, AnimatePresence } from 'framer-motion'
import { CardView, type OnTap } from "./CardView"
import { CardFace } from "./CardFace"
import type { Card, Pile } from "../types/cards"
import { useAnimations } from '../hooks/useAnimations'
import { DURATION } from '../constants/animations'
import { cardName, type CardSource } from '../controllers/interactions'
import { spotId } from '../controllers/boardCursor'

interface FoundationProps {
  /** Zero-based slot index. Any Ace may start any slot. */
  index: number
  /** Current cards stacked on this foundation, ordered Ace → King. */
  pile: Pile
  dragSourceInfo: CardSource | null
  scale: number
  onTap: OnTap
  onTapPile: () => void
  cursorId: string
  /** Translucent preview of a legal drop. */
  previewCard?: Card
  /** Source or target of the active hint. */
  hinted?: boolean
  selected?: boolean
  legalTarget?: boolean
}

/** One of the four foundation piles: a drop target showing its top card. */
export function Foundation({
  index, pile, dragSourceInfo, scale, onTap, onTapPile, cursorId, previewCard,
  hinted = false, selected = false, legalTarget = false,
}: FoundationProps) {
  const { setNodeRef } = useDroppable({
    id: `foundation-${index}`,
    data: { toType: "foundation", toIndex: index },
  })
  const animationsEnabled = useAnimations()

  // Each card that is ADDED pops in from a smaller scale. Taking one away leaves
  // popKey unchanged, so the card below stays still.
  const [pop, setPop] = useState({ key: 0, count: pile.length })
  if (pop.count !== pile.length) {
    setPop({ key: pile.length > pop.count ? pop.key + 1 : pop.key, count: pile.length })
  }

  const topCard = pile[pile.length - 1]
  const isGhosted = dragSourceInfo?.sourceType === "foundation" && dragSourceInfo.sourceIndex === index && !!topCard
  const spot = spotId({ zone: 'foundation', index })
  const focusable = cursorId === spot

  return (
    <div ref={setNodeRef} data-pile={spot} onClick={onTapPile}
      className={clsx("relative w-12 h-16.75 rounded-[5px] shrink-0", legalTarget && 'legal-drop-target', hinted && 'hint-glow')}>
      {isGhosted && <div className="absolute inset-0 border-2 border-dashed border-white/70 rounded-[5px] pointer-events-none" />}
      {topCard ? (
        <motion.div
          key={pop.key}
          initial={animationsEnabled && pop.key > 0 ? { scale: 0.62 } : false}
          animate={{ scale: 1 }}
          transition={
            animationsEnabled && pop.key > 0
              ? { type: 'spring', stiffness: 520, damping: 17, mass: 0.6 }
              : { duration: 0 }
          }
        >
          <CardView
            card={topCard}
            cardIndex={pile.length - 1}
            sourceType="foundation"
            sourceIndex={index}
            scale={scale}
            control={{ label: `${cardName(topCard)}, foundation ${index + 1}`, spot, focusable }}
            onTap={onTap}
            layout={false}
            selected={selected}
            ghosted={isGhosted}
          />
        </motion.div>
      ) : (
        <div
          role="button"
          aria-label={`Foundation ${index + 1}, empty, starts with an Ace`}
          data-spot={spot}
          tabIndex={focusable ? 0 : -1}
          className="w-full h-full rounded-[5px] border-2 border-dashed border-white/65 flex items-center justify-center text-[19px] font-georgia text-white/70"
        >
          <span aria-hidden="true">A</span>
        </div>
      )}
      <AnimatePresence>
        {previewCard && (
          <motion.div
            key="foundation-preview"
            className="absolute inset-0 pointer-events-none rounded-[5px] overflow-hidden"
            initial={animationsEnabled ? { opacity: 0 } : false}
            animate={{ opacity: 0.55 }}
            exit={{ opacity: 0 }}
            transition={{ duration: animationsEnabled ? DURATION.instant : 0 }}
          >
            <CardFace card={previewCard} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
