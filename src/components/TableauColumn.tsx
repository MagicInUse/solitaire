import { useDroppable } from '@dnd-kit/core'
import { clsx } from 'clsx'
import { motion, AnimatePresence } from 'framer-motion'
import { CardView, type OnTap } from './CardView'
import { CardFace } from './CardFace'
import { CARD_H } from '../constants/canvas'
import { DURATION } from '../constants/animations'
import { computeColumnOffsets } from '../utils/layout'
import { useAnimations } from '../hooks/useAnimations'
import { cardName, type CardSource } from '../controllers/interactions'
import { spotId } from '../controllers/boardCursor'
import type { Card, Pile } from '../types/cards'

interface TableauColumnProps {
  /** Zero-based column index (0–6). */
  colIndex: number
  /** Ordered array of cards in this column, bottom → top. */
  pile: Pile
  /** The stack being dragged, used to render ghost outlines for moving cards. */
  dragSourceInfo: CardSource | null
  scale: number
  /** Logical height the column has to fit in. */
  availableH: number
  onTap: OnTap
  /** A tap on the column outside a playable card. */
  onTapPile: () => void
  /** The spot the keyboard cursor is on, anywhere on the board. */
  cursorId: string
  /** Translucent preview of a legal drop. */
  previewCards?: Card[]
  /** Cards from this index on are what the hint says to move. */
  hintSourceCardIndex?: number
  /** This column is where the hint says to move them. */
  hintTarget?: boolean
  selectedCardIndex?: number
  legalTarget?: boolean
}

function labelFor(pile: Pile, index: number, colIndex: number): string {
  const above = pile.length - 1 - index
  const hidden = index > 0 && !pile[index - 1].faceUp ? index : 0
  return [
    cardName(pile[index]),
    `column ${colIndex + 1}`,
    above ? `${above} ${above === 1 ? 'card' : 'cards'} on it` : '',
    hidden ? `${hidden} face down under it` : '',
  ].filter(Boolean).join(', ')
}

/**
 * One of the seven tableau columns: a drop target whose cards squeeze together
 * so that tall stacks always fit the canvas.
 */
export function TableauColumn({
  colIndex, pile, dragSourceInfo, scale, availableH, onTap, onTapPile, cursorId, previewCards,
  hintSourceCardIndex, hintTarget = false, selectedCardIndex, legalTarget = false,
}: TableauColumnProps) {
  const { setNodeRef } = useDroppable({
    id: `tableau-${colIndex}`,
    data: { toType: 'tableau', toIndex: colIndex },
  })
  const animationsEnabled = useAnimations()

  const { fuOffset, fdOffset } = computeColumnOffsets(pile, availableH)
  const topOf = (count: number, offsets = { fuOffset, fdOffset }) =>
    pile.slice(0, count).reduce((sum, card) => sum + (card.faceUp ? offsets.fuOffset : offsets.fdOffset), 0)
  const previewOffsets = computeColumnOffsets([...pile, ...(previewCards ?? [])], availableH)
  const emptySpot = spotId({ zone: 'tableau', index: colIndex, cardIndex: 0 })

  return (
    <div
      ref={setNodeRef}
      data-pile={`tableau-${colIndex}`}
      onClick={onTapPile}
      className={clsx('relative w-12 shrink-0 rounded-[5px]', legalTarget && 'legal-drop-target', hintTarget && 'hint-glow')}
      style={{ height: topOf(pile.length - 1) + CARD_H }}
    >
      {pile.length === 0 ? (
        <div
          role="button"
          aria-label={`Column ${colIndex + 1}, empty`}
          data-spot={emptySpot}
          tabIndex={cursorId === emptySpot ? 0 : -1}
          className="w-12 h-16.75 rounded-[5px] border-2 border-dashed border-white/65"
        />
      ) : (
        pile.map((card, i) => {
          const isGhosted =
            dragSourceInfo?.sourceType === 'tableau' &&
            dragSourceInfo.sourceIndex === colIndex &&
            i >= dragSourceInfo.cardIndex
          const spot = spotId({ zone: 'tableau', index: colIndex, cardIndex: i })

          return (
            <div key={card.id} className="absolute left-0" style={{ top: topOf(i), zIndex: i }}>
              {isGhosted && (
                <div className="absolute inset-0 w-12 h-16.75 rounded-[5px] border-2 border-dashed border-white/70 bg-white/6 pointer-events-none" />
              )}
              <CardView
                card={card}
                cardIndex={i}
                sourceType="tableau"
                sourceIndex={colIndex}
                scale={scale}
                control={card.faceUp ? { label: labelFor(pile, i, colIndex), spot, focusable: cursorId === spot } : undefined}
                onTap={onTap}
                dealDelay={(colIndex + i) * 0.03}
                hinted={hintSourceCardIndex !== undefined && i >= hintSourceCardIndex}
                selected={selectedCardIndex !== undefined && i >= selectedCardIndex}
                ghosted={isGhosted}
                offsets={pile.slice(i).map((_, j) => j * fuOffset)}
              />
            </div>
          )
        })
      )}
      <AnimatePresence>
        {previewCards?.map((card, j) => (
          <motion.div
            key={`preview-${card.id}`}
            className="w-12 h-16.75 absolute left-0 pointer-events-none rounded-[5px] overflow-hidden"
            style={{ top: topOf(pile.length, previewOffsets) + j * previewOffsets.fuOffset, zIndex: pile.length + j }}
            initial={animationsEnabled ? { opacity: 0 } : false}
            animate={{ opacity: 0.55 }}
            exit={{ opacity: 0 }}
            transition={{ duration: animationsEnabled ? DURATION.instant : 0 }}
          >
            <CardFace card={card} />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
