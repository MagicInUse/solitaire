/**
 * @module engine/replay
 * Deterministic replay of a Klondike game from its seed + action log.
 *
 * Pairs with engine/gameActions: dealing the seed reproduces the exact opening
 * board, then folding the recorded {@link LoggedAction}s reconstructs the live
 * board move-for-move.  Because replay and the live store share the SAME pure
 * transitions (engine/gameActions), a faithfully recorded log is guaranteed to
 * reproduce the live board — the determinism guarantee the harness relies on.
 *
 * This is the reproducibility primitive for *human* games (the move log).
 * Auto Play actions are logged too: bounded worker searches may depend on
 * device timing, so their faithful reproduction also uses the action log.
 */

import { dealKlondike } from './deck'
import {
  applyDraw, applyRecycle, applyMove, applyFlip,
  type Board, type LoggedAction,
} from './gameActions'

/** Strips metadata off a deal result, returning just the board piles. */
function boardFromDeal(seed: string): Board {
  const { stock, waste, foundations, tableau } = dealKlondike({ seed })
  return { stock, waste, foundations, tableau }
}

/** One point the player can undo back to. */
export interface HistoryPoint extends Board {
  moveCount: number
  recycleCount: number
}

export interface ReplayedGame extends HistoryPoint {
  history: HistoryPoint[]
  /** Every board along the way, including ones later undone. */
  boards: Board[]
}

/**
 * Reconstructs a game by dealing `seed` and applying `actions` in order.
 *
 * Undo is modelled exactly as the live store does it: draw / recycle / move
 * push a pre-action snapshot, `flip` does not (it is folded into the move it
 * follows), and `undo` pops the most recent snapshot.  This mirrors the store,
 * where `flipTableauTop` runs in a separate `set()` without recording history.
 */
export function replayGame(seed: string, actions: LoggedAction[]): ReplayedGame {
  let point: HistoryPoint = { ...boardFromDeal(seed), moveCount: 0, recycleCount: 0 }
  const history: HistoryPoint[] = []
  const boards: Board[] = [point]

  for (const action of actions) {
    if (action.type !== 'flip' && action.type !== 'undo') history.push(point)
    switch (action.type) {
      case 'draw':
        point = { ...point, ...applyDraw(point, action.drawMode) }
        break
      case 'recycle':
        point = { ...point, ...applyRecycle(point), recycleCount: point.recycleCount + 1 }
        break
      case 'move':
        point = { ...point, ...applyMove(point, action), moveCount: point.moveCount + 1 }
        break
      case 'flip':
        // Reveal is part of the preceding move, not its own history point.
        point = { ...point, ...applyFlip(point, action.colIndex) }
        break
      case 'undo':
        point = history.pop() ?? point
        break
    }
    boards.push(point)
  }
  return { ...point, history, boards }
}

/** The final board alone. */
export function replay(seed: string, actions: LoggedAction[]): Board {
  const { stock, waste, foundations, tableau } = replayGame(seed, actions)
  return { stock, waste, foundations, tableau }
}

const layoutOf = ({ stock, waste, foundations, tableau }: Board) =>
  [stock, waste, ...foundations, ...tableau]
    .map(pile => pile.map(card => (card.faceUp ? '+' : '-') + card.id).join()).join('/')

/**
 * Replays a saved game only if the log really leads to the saved board. Logs
 * from before the draw-3 fix do not; those games carry on without their history.
 */
export function recallGame(seed: string, actions: LoggedAction[], board: Board): ReplayedGame | null {
  try {
    const game = replayGame(seed, actions)
    return layoutOf(game) === layoutOf(board) ? game : null
  } catch {
    return null
  }
}
