/**
 * @module controllers/useBoardKeyboard
 * Keyboard play. The board is a single tab stop; a cursor moves inside it and
 * real focus follows, so screen readers read each card as it is reached.
 *
 * Letter shortcuts work only while focus is on the board, so they never clash
 * with typing, browser keys or screen reader commands elsewhere.
 */
import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react'
import { useGameStore } from '../store/useGameStore'
import { useOptionsStore } from '../store/useOptionsStore'
import { show } from '../store/useStatusStore'
import {
  FIRST_SPOT, isCursorKey, landingSpot, moveSpot, parseSpot, settleSpot, spotDestination, spotId, type Spot,
} from './boardCursor'
import { cardName, resolveSource, type CardSource } from './interactions'
import type { GameController } from './useGameController'

export interface BoardCommands {
  undo: () => void
  hint: () => void
  draw: () => void
  status: () => void
  help: () => void
}

function sourceAt(spot: Spot): CardSource | null {
  const board = useGameStore.getState()
  switch (spot.zone) {
    case 'stock': return null
    case 'waste': return resolveSource(board, 'waste', undefined, board.waste.length - 1)
    case 'foundation': return resolveSource(board, 'foundation', spot.index, board.foundations[spot.index].length - 1)
    case 'tableau': return resolveSource(board, 'tableau', spot.index, spot.cardIndex)
  }
}

export function useBoardKeyboard(controller: GameController, commands: BoardCommands, paused: boolean) {
  const [cursor, setCursor] = useState<Spot>(FIRST_SPOT)
  const boardRef = useRef<HTMLDivElement>(null)
  /** Moving a card replaces its element, so remember that focus belongs here. */
  const hasFocus = useRef(false)
  const { stock, waste, foundations, tableau } = useGameStore()
  const settled = settleSpot(cursor, { stock, waste, foundations, tableau })
  const cursorId = spotId(settled)

  const commandsRef = useRef(commands)
  useEffect(() => { commandsRef.current = commands })

  useEffect(() => {
    if (!hasFocus.current || paused) return
    const target = boardRef.current?.querySelector<HTMLElement>(`[data-spot="${cursorId}"]`)
    if (target && document.activeElement !== target) target.focus({ preventScroll: true })
  }, [cursorId, tableau, waste, foundations, stock, paused])

  useEffect(() => {
    const leave = (event: Event) => {
      if (event.target instanceof Node && !boardRef.current?.contains(event.target)) hasFocus.current = false
    }
    const undoKey = (event: globalThis.KeyboardEvent) => {
      if (paused || event.shiftKey || event.altKey || !(event.ctrlKey || event.metaKey)) return
      if (event.key.toLowerCase() !== 'z') return
      event.preventDefault()
      commandsRef.current.undo()
    }
    document.addEventListener('focusin', leave)
    document.addEventListener('pointerdown', leave)
    window.addEventListener('keydown', undoKey)
    return () => {
      document.removeEventListener('focusin', leave)
      document.removeEventListener('pointerdown', leave)
      window.removeEventListener('keydown', undoKey)
    }
  }, [paused])

  function onFocus(event: FocusEvent) {
    const spot = parseSpot((event.target as HTMLElement).dataset.spot)
    if (!spot) return
    hasFocus.current = true
    setCursor(spot)
  }

  function place(spot: Spot) {
    const held = controller.selection
    const dest = spotDestination(spot)
    const before = useGameStore.getState().moveCount
    controller.activate(sourceAt(spot), dest)
    const after = useGameStore.getState()
    if (held && dest && after.moveCount !== before) setCursor(landingSpot(after, held, dest))
  }

  function onKeyDown(event: KeyboardEvent) {
    if (paused || event.ctrlKey || event.metaKey || event.altKey) return
    const spot = parseSpot((event.target as HTMLElement).dataset.spot)
    if (!spot) return
    const { key } = event
    const run = (action: () => void) => { event.preventDefault(); action() }
    if (isCursorKey(key)) {
      run(() => setCursor(moveSpot(spot, key, useGameStore.getState(), useOptionsStore.getState().deckLocation)))
    } else if (key === 'Enter' || key === ' ') {
      if (event.repeat) event.preventDefault()
      else if (spot.zone !== 'stock') run(() => place(spot)) // The stock is a button and handles its own.
    } else if (event.repeat) return
    else {
      switch (key.toLowerCase()) {
        case 'f': return run(() => {
          const source = sourceAt(spot)
          if (source && !controller.toFoundation(source)) show(`The ${cardName(source.cards[0])} can't go to a foundation yet.`)
        })
        case 'd': return run(commands.draw)
        case 'u': return run(commands.undo)
        case 'h': return run(commands.hint)
        case 's': return run(commands.status)
        case '?': return run(commands.help)
      }
    }
  }

  return { boardRef, cursorId, onFocus, onKeyDown }
}
