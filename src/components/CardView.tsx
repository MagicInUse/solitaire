import { motion } from "framer-motion"
import { useDraggable } from "@dnd-kit/core"
import { CSS } from "@dnd-kit/utilities"
import { clsx } from 'clsx'
import type { Card } from "../types/cards"
import { CardFace } from "./CardFace"
import { CARD_W, CARD_H } from "../constants/canvas"
import { DURATION, EASE, SPRING } from "../constants/animations"
import { useGameStore }      from "../store/useGameStore"
import { useAnimationStore } from "../store/useAnimationStore"
import { useAnimations }     from "../hooks/useAnimations"
import type { SourceType }   from '../controllers/interactions'

export type OnTap = (card: Card, cardIndex: number, sourceType: SourceType, sourceIndex?: number) => void

interface CardViewProps {
  card: Card
  /** Index of this card within its source pile. */
  cardIndex: number
  sourceType: SourceType
  /** Column / slot index within the source area (undefined for waste). */
  sourceIndex?: number
  /**
   * Canvas scale factor from useGameScale. Divides the screen-pixel drag delta
   * so the ghost card tracks the pointer inside the scaled canvas.
   */
  scale: number
  /**
   * Set when the card can be played: its name for screen readers, and the id
   * the keyboard cursor finds it by. Other cards are hidden from both.
   */
  control?: { label: string; spot: string; focusable: boolean }
  onTap: OnTap
  /** Staggered entrance delay in seconds for the deal animation. */
  dealDelay?: number
  /** Part of the active hint. */
  hinted?: boolean
  /**
   * Whether this card takes part in Framer Motion shared-layout transitions.
   * Off for foundation cards, which land with their own pop: a FLIP across an
   * `AnimatePresence` boundary in the scaled canvas starts off-screen.
   */
  layout?: boolean
  selected?: boolean
  ghosted?: boolean
  offsets?: number[]
}

/**
 * Interactive, draggable wrapper around {@link CardFace}.
 *
 * While dragging, the original card becomes invisible; the visible clone is
 * rendered by `DragOverlay` via DragStack.
 */
export function CardView({
  card, cardIndex, sourceType, sourceIndex, scale, control, onTap, dealDelay = 0,
  hinted = false, layout = true, selected = false, ghosted = false, offsets,
}: CardViewProps) {
  const animationsEnabled  = useAnimations()
  const isDealing          = useGameStore((s) => s.isDealing)
  const won                = useGameStore((s) => s.won)
  const isRecentlyDropped  = useAnimationStore((s) => s.droppedIds.has(card.id))
  const justUndid          = useAnimationStore((s) => s.justUndid)

  const { listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: card.id,
    disabled: !control || isDealing || won,
    data: { card, cardIndex, sourceType, sourceIndex, offsets },
  })

  // dnd-kit reports pointer delta in screen pixels, but this element lives
  // inside a CSS transform:scale() canvas.
  const scaledTransform = transform
    ? { ...transform, x: transform.x / scale, y: transform.y / scale }
    : null

  // layoutId enables shared-element transitions when a tap, a key or AI4ME moves
  // a card. It is off during a drag, a deal and for one frame after a drop, or
  // the card would replay the journey the player just gave it.
  const layoutId = layout && animationsEnabled && !isDragging && !isDealing && !isRecentlyDropped ? card.id : undefined

  return (
    <motion.div
      ref={setNodeRef}
      {...listeners}
      data-card-id={card.id}
      data-draggable={!!control || undefined}
      {...(control ? {
        role: 'button',
        'aria-label': control.label,
        'aria-pressed': selected,
        'data-spot': control.spot,
        tabIndex: control.focusable ? 0 : -1,
        // A click also comes from a screen reader's own "activate" gesture.
        onClick: (event: React.MouseEvent) => {
          event.stopPropagation()
          onTap(card, cardIndex, sourceType, sourceIndex)
        },
      } : { 'aria-hidden': true })}
      layoutId={layoutId}
      className={clsx('relative rounded-[5px] shrink-0 select-none', hinted && 'hint-glow', selected && 'card-selected')}
      initial={animationsEnabled && isDealing ? { opacity: 0, y: -10 } : false}
      animate={{ opacity: isDragging || ghosted ? 0 : 1, y: 0 }}
      transition={
        justUndid && animationsEnabled
          ? SPRING.undo
          : isDealing
          ? { delay: dealDelay, duration: DURATION.base, ease: EASE.out }
          : { duration: animationsEnabled ? 0.15 : 0, ease: EASE.out }
      }
      style={{
        width: CARD_W,
        height: CARD_H,
        // Only apply dnd-kit transform while dragging; let Framer Motion handle layout otherwise
        ...(scaledTransform ? { transform: CSS.Translate.toString(scaledTransform) } : {}),
        touchAction: "none",
        cursor: control ? "grab" : "default",
      }}
    >
      <div className="w-full h-full" aria-hidden="true"><CardFace card={card} /></div>
    </motion.div>
  )
}
