/**
 * @module controllers/boardCursor
 * Where the keyboard cursor can stand on the board and where each key takes it.
 * Pure, so every route is testable without a browser.
 *
 * The board is two rows: stock, waste and foundations on top, and the seven
 * columns below. Up and down also walk through the face-up cards of a column.
 */
import type { GameState } from '../types/cards'
import type { DeckLocation } from '../types/options'
import type { CardSource, Destination } from './interactions'

export type Spot =
  | { zone: 'stock' }
  | { zone: 'waste' }
  | { zone: 'foundation'; index: number }
  | { zone: 'tableau'; index: number; cardIndex: number }

export const FIRST_SPOT: Spot = { zone: 'tableau', index: 0, cardIndex: 0 }

export function spotId(spot: Spot): string {
  switch (spot.zone) {
    case 'foundation': return `foundation-${spot.index}`
    case 'tableau': return `tableau-${spot.index}-${spot.cardIndex}`
    default: return spot.zone
  }
}

export function parseSpot(id: string | undefined): Spot | null {
  if (id === 'stock' || id === 'waste') return { zone: id }
  const [zone, index, cardIndex] = (id ?? '').split('-')
  if (zone === 'foundation' && index) return { zone, index: Number(index) }
  if (zone === 'tableau' && index && cardIndex) return { zone, index: Number(index), cardIndex: Number(cardIndex) }
  return null
}

const topOfColumn = (board: GameState, index: number): Spot =>
  ({ zone: 'tableau', index, cardIndex: Math.max(0, board.tableau[index].length - 1) })

const firstFaceUp = (board: GameState, index: number) => {
  const first = board.tableau[index].findIndex(card => card.faceUp)
  return first < 0 ? Math.max(0, board.tableau[index].length - 1) : first
}

/** Keeps the cursor on something that exists after the board has changed. */
export function settleSpot(spot: Spot, board: GameState): Spot {
  if (spot.zone === 'waste' && !board.waste.length) return { zone: 'stock' }
  if (spot.zone !== 'tableau') return spot
  const last = Math.max(0, board.tableau[spot.index].length - 1)
  return { ...spot, cardIndex: Math.min(last, Math.max(firstFaceUp(board, spot.index), spot.cardIndex)) }
}

/** The top row left to right, each paired with the column beneath it. */
function topRow(board: GameState, deck: DeckLocation): { spot: Spot; column: number }[] {
  const foundations = [0, 1, 2, 3].map(index =>
    ({ spot: { zone: 'foundation', index } as Spot, column: deck === 'left' ? index + 3 : index }))
  const stock = { spot: { zone: 'stock' } as Spot, column: deck === 'left' ? 0 : 6 }
  const waste = board.waste.length
    ? [{ spot: { zone: 'waste' } as Spot, column: deck === 'left' ? 1 : 5 }] : []
  return deck === 'left' ? [stock, ...waste, ...foundations] : [...foundations, ...waste, stock]
}

export type CursorKey = 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | 'Home' | 'End'
const CURSOR_KEYS: readonly string[] = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']
export const isCursorKey = (key: string): key is CursorKey => CURSOR_KEYS.includes(key)

export function moveSpot(from: Spot, key: CursorKey, board: GameState, deck: DeckLocation): Spot {
  const spot = settleSpot(from, board)
  if (spot.zone === 'tableau') {
    const { index, cardIndex } = spot
    switch (key) {
      case 'ArrowLeft': return topOfColumn(board, Math.max(0, index - 1))
      case 'ArrowRight': return topOfColumn(board, Math.min(6, index + 1))
      case 'Home': return topOfColumn(board, 0)
      case 'End': return topOfColumn(board, 6)
      case 'ArrowDown': return settleSpot({ ...spot, cardIndex: cardIndex + 1 }, board)
      case 'ArrowUp': {
        if (cardIndex > firstFaceUp(board, index)) return { ...spot, cardIndex: cardIndex - 1 }
        return topRow(board, deck).reduce((nearest, entry) =>
          Math.abs(entry.column - index) < Math.abs(nearest.column - index) ? entry : nearest).spot
      }
    }
  }
  const row = topRow(board, deck)
  const at = row.findIndex(entry => spotId(entry.spot) === spotId(spot))
  switch (key) {
    case 'ArrowLeft': return row[Math.max(0, at - 1)].spot
    case 'ArrowRight': return row[Math.min(row.length - 1, at + 1)].spot
    case 'Home': return row[0].spot
    case 'End': return row[row.length - 1].spot
    case 'ArrowDown': return topOfColumn(board, row[at].column)
    case 'ArrowUp': return spot
  }
}

/** The pile a spot stands for when a card is being placed. */
export function spotDestination(spot: Spot): Destination | null {
  return spot.zone === 'tableau' || spot.zone === 'foundation'
    ? { toType: spot.zone, toIndex: spot.index } : null
}

/** Where the cursor belongs once `source` has landed on `dest`. */
export function landingSpot(board: GameState, source: CardSource, dest: Destination): Spot {
  return dest.toType === 'foundation'
    ? { zone: 'foundation', index: dest.toIndex }
    : { zone: 'tableau', index: dest.toIndex, cardIndex: board.tableau[dest.toIndex].length - source.cards.length }
}
