import {
  PointerSensor, useSensor, useSensors,
  type CollisionDetection, type DragEndEvent, type DragOverEvent, type DragStartEvent,
} from '@dnd-kit/core'
import { useEffect, useRef, useState } from 'react'
import type { Card } from '../types/cards'
import { recyclesLeft, useGameStore } from '../store/useGameStore'
import { useOptionsStore } from '../store/useOptionsStore'
import { useAnimations } from '../hooks/useAnimations'
import { useAnimationStore } from '../store/useAnimationStore'
import { say, show } from '../store/useStatusStore'
import {
  cardName, chooseDropTarget, destinationName, isLegalDestination, legalDestinations, readDestination,
  resolveSource, sourceName, type CardSource, type Destination, type SourceType,
} from './interactions'

/** Keeps the click that ends a drag from counting as a tap. */
const SETTLE_MS = 350
/** Two taps on one card this close together are a double tap. */
const DOUBLE_TAP_MS = 350

const passesLeft = (count: number) =>
  count === Infinity ? '' : count === 0 ? ' No more passes after this one.' : ` ${count} more ${count === 1 ? 'pass' : 'passes'} after this one.`

/**
 * Every way a player moves cards: dragging, tapping and the keyboard all end in
 * `commit`, so they follow the same rules and say the same things.
 *
 * @param paused - True while a menu or dialog covers the board.
 * @param onAct - Called before any player action, to stop auto-play.
 */
export function useGameController(paused: boolean, onAct: () => void) {
  const stock = useGameStore(s => s.stock)
  const waste = useGameStore(s => s.waste)
  const recyclesRemaining = useGameStore(recyclesLeft)
  const animationsEnabled = useAnimations()
  const [dragSourceInfo, setDragSourceInfo] = useState<CardSource | null>(null)
  const [dragOverInfo, setDragOverInfo] = useState<Destination | null>(null)
  const [selection, setSelection] = useState<CardSource | null>(null)
  const [isRecycling, setIsRecycling] = useState(false)
  const dragRef = useRef<CardSource | null>(null)
  const selectionRef = useRef<CardSource | null>(null)
  const suppressUntil = useRef(0)
  const recyclingRef = useRef(false)
  const lastTap = useRef({ id: '', at: 0 })
  const canRecycle = waste.length > 0 && recyclesRemaining > 0
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }))

  const isLocked = () => {
    const { isDealing, won } = useGameStore.getState()
    return paused || isDealing || won || recyclingRef.current
  }
  const isGestureSuppressed = () => Date.now() < suppressUntil.current

  function select(source: CardSource | null) {
    selectionRef.current = source
    setSelection(source)
  }

  function reset() {
    if (dragRef.current) suppressUntil.current = Date.now() + SETTLE_MS
    dragRef.current = null
    setDragSourceInfo(null)
    setDragOverInfo(null)
    select(null)
  }
  const resetRef = useRef(reset)

  function cancelSelection() {
    if (!selectionRef.current) return false
    say(`${cardName(selectionRef.current.cards[0])} put back.`)
    select(null)
    return true
  }
  const cancelRef = useRef(cancelSelection)
  useEffect(() => {
    resetRef.current = reset
    cancelRef.current = cancelSelection
  })

  useEffect(() => {
    if (!paused) return
    const frame = requestAnimationFrame(() => resetRef.current())
    return () => cancelAnimationFrame(frame)
  }, [paused])

  useEffect(() => {
    const unsubscribeGame = useGameStore.subscribe((next, prev) => {
      if (next.tableau !== prev.tableau || next.waste !== prev.waste ||
          next.foundations !== prev.foundations || next.dealId !== prev.dealId) resetRef.current()
      if (next.dealId !== prev.dealId) {
        recyclingRef.current = false
        setIsRecycling(false)
      }
    })
    const unsubscribeOptions = useOptionsStore.subscribe(() => resetRef.current())
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (dragRef.current) {
        resetRef.current()
        say('Move cancelled.')
      } else cancelRef.current()
    }
    window.addEventListener('keydown', escape)
    return () => {
      unsubscribeGame()
      unsubscribeOptions()
      window.removeEventListener('keydown', escape)
    }
  }, [])

  /** @param dragged - The player carried the card there, so it must not slide over a second time. */
  function commit(source: CardSource, dest: Destination, dragged = false): boolean {
    const board = useGameStore.getState()
    if (isLocked() || !isLegalDestination(board, source, dest)) return false
    onAct()
    board.moveCards({
      fromType: source.sourceType, fromIndex: source.sourceIndex, cardIndex: source.cardIndex,
      ...dest,
    })
    if (dragged) {
      const ids = source.cards.map(c => c.id)
      useAnimationStore.getState().markDropped(ids)
      requestAnimationFrame(() => useAnimationStore.getState().clearDropped(ids))
    }
    let revealed = ''
    if (source.sourceType === 'tableau' && source.sourceIndex !== undefined) {
      const { faceUp } = board.tableau[source.sourceIndex][source.cardIndex - 1] ?? { faceUp: true }
      board.flipTableauTop(source.sourceIndex)
      const top = useGameStore.getState().tableau[source.sourceIndex].at(-1)
      if (!faceUp && top) revealed = ` ${cardName(top)} turned over in column ${source.sourceIndex + 1}.`
    }
    say(`${sourceName(source)} moved to ${destinationName(dest)}.${revealed}`)
    select(null)
    return true
  }

  /** @returns whether the card was picked up. */
  function pickUp(source: CardSource, { always = false, listTargets = false } = {}): boolean {
    const targets = legalDestinations(useGameStore.getState(), source)
    if (!targets.length && !always) {
      select(null)
      show(`No move for the ${cardName(source.cards[0])} right now.`)
      return false
    }
    onAct()
    select(source)
    const where = listTargets
      ? targets.length ? ` It can go to ${targets.map(destinationName).join(', ')}.` : ' It has nowhere to go right now.'
      : ' Choose where to put it.'
    say(`${sourceName(source)} picked up.${where}`)
    return true
  }

  function toFoundation(source: CardSource): boolean {
    if (source.cards.length !== 1 || source.sourceType === 'foundation') return false
    const board = useGameStore.getState()
    const toIndex = board.foundations.findIndex((_, i) =>
      isLegalDestination(board, source, { toType: 'foundation', toIndex: i }))
    return toIndex >= 0 && commit(source, { toType: 'foundation', toIndex })
  }

  /**
   * A tap sends a card home if it can go, and otherwise picks it up so the next
   * tap can place it: dragging is never the only way. "Choose every move" skips
   * the shortcut; "double tap" keeps it for the second tap.
   */
  function tapCard(card: Card, cardIndex: number, sourceType: SourceType, sourceIndex?: number) {
    if (isGestureSuppressed() || isLocked()) return
    const { selectAndPlaceEnabled, interactionMode } = useOptionsStore.getState()
    const board = useGameStore.getState()
    const source = resolveSource(board, sourceType, sourceIndex, cardIndex)
    if (!source || source.cards[0].id !== card.id) return
    const now = Date.now()
    const double = lastTap.current.id === card.id && now - lastTap.current.at < DOUBLE_TAP_MS
    lastTap.current = { id: card.id, at: now }
    if (!selectAndPlaceEnabled && interactionMode === 'double-tap' && double && toFoundation(source)) return

    const held = selectionRef.current
    if (!held) {
      if (selectAndPlaceEnabled || interactionMode === 'double-tap' || !toFoundation(source)) {
        pickUp(source, { always: selectAndPlaceEnabled })
      }
      return
    }
    if (held.cards[0].id === card.id) { cancelSelection(); return }
    const dest = sourceType === 'waste' || sourceIndex === undefined ? null : { toType: sourceType, toIndex: sourceIndex }
    if (dest && commit(held, dest)) return
    // Not a place for the held card, so the player may be choosing another one.
    if (selectAndPlaceEnabled || !dest || legalDestinations(board, source).length) {
      pickUp(source, { always: selectAndPlaceEnabled })
    } else refuse(held, dest)
  }

  /** A tap on a pile's empty space, or on an empty pile. */
  function tapPile(dest: Destination) {
    const held = selectionRef.current
    if (!held || isGestureSuppressed()) return
    if (held.sourceType === dest.toType && held.sourceIndex === dest.toIndex) cancelSelection()
    else if (!commit(held, dest)) refuse(held, dest)
  }

  /** Says why nothing happened instead of leaving the player guessing. */
  function refuse(source: CardSource, dest: Destination) {
    show(`The ${cardName(source.cards[0])} can't go to ${destinationName(dest)}.`)
  }

  /** Enter or Space: pick up, place, or put back. */
  function activate(source: CardSource | null, dest: Destination | null) {
    if (isLocked()) return
    const held = selectionRef.current
    if (!held) {
      if (source) pickUp(source, { listTargets: true })
      else show('Nothing to pick up here.')
      return
    }
    if (source && held.cards[0].id === source.cards[0].id) cancelSelection()
    else if (dest && held.sourceType === dest.toType && held.sourceIndex === dest.toIndex && source) {
      pickUp(source, { listTargets: true })
    } else if (!dest) show(`The ${cardName(held.cards[0])} can't go back to the waste.`)
    else if (!commit(held, dest)) refuse(held, dest)
  }

  const collisionDetection: CollisionDetection = ({ pointerCoordinates, droppableContainers, droppableRects }) => {
    const source = dragRef.current
    if (!source || !pointerCoordinates) return []
    const hit = document.elementFromPoint(pointerCoordinates.x, pointerCoordinates.y)
    if (hit?.closest('button, [data-drop-block]')) return []
    const board = useGameStore.getState()
    const targets = droppableContainers.flatMap(container => {
      const rect = droppableRects.get(container.id)
      const dest = readDestination(container.data.current)
      return rect && dest ? [{
        id: String(container.id), left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
        legal: isLegalDestination(board, source, dest),
      }] : []
    })
    const id = chooseDropTarget(pointerCoordinates, targets)
    return id ? [{ id }] : []
  }

  function handleDragStart(event: DragStartEvent) {
    select(null)
    const data = event.active.data.current
    if (isLocked()) return
    if (!data || (data.sourceType !== 'waste' && data.sourceType !== 'tableau' && data.sourceType !== 'foundation')) return
    onAct()
    const source = resolveSource(useGameStore.getState(), data.sourceType, data.sourceIndex, data.cardIndex, data.offsets)
    dragRef.current = source
    setDragSourceInfo(source)
    suppressUntil.current = Infinity
  }

  function handleDragOver(event: DragOverEvent) {
    const dest = readDestination(event.over?.data.current)
    const source = dragRef.current
    const legal = dest && source && isLegalDestination(useGameStore.getState(), source, dest)
    setDragOverInfo(prev => legal
      ? prev?.toType === dest.toType && prev.toIndex === dest.toIndex ? prev : dest
      : null)
  }

  function endDrag() {
    reset()
    suppressUntil.current = Date.now() + SETTLE_MS
  }

  function handleDragEnd(event: DragEndEvent) {
    const source = dragRef.current
    const dest = readDestination(event.over?.data.current)
    endDrag()
    if (source && dest) commit(source, dest, true)
  }

  function handleStockClick() {
    if (dragRef.current || isLocked()) return
    onAct()
    select(null)
    const board = useGameStore.getState()
    if (board.stock.length) {
      board.drawFromStock()
      const { waste: drawn, stock: rest } = useGameStore.getState()
      say(`${cardName(drawn[drawn.length - 1])} drawn. ${rest.length} left in the stock.`)
    } else if (!board.waste.length) show('The stock is empty.')
    else if (recyclesLeft(board) <= 0) show('No passes left. The waste stays as it is.')
    else {
      say(`Waste turned over.${passesLeft(recyclesLeft(board) - 1)}`)
      if (animationsEnabled) {
        recyclingRef.current = true
        setIsRecycling(true)
      } else board.resetStock()
    }
  }

  function handleRecycleComplete() {
    if (!recyclingRef.current) return
    recyclingRef.current = false
    setIsRecycling(false)
    useGameStore.getState().resetStock()
  }

  return {
    sensors, collisionDetection, dragSourceInfo, dragOverInfo, selection, isRecycling, canRecycle,
    stockAvailable: stock.length > 0 || canRecycle,
    handleDragStart, handleDragOver, handleDragEnd, handleDragCancel: endDrag,
    tapCard, tapPile, activate, toFoundation, handleStockClick, handleRecycleComplete,
    clearSelection: () => select(null), isGestureSuppressed,
  }
}

export type GameController = ReturnType<typeof useGameController>
