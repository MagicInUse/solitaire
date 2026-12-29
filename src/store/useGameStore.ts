/**
 * @module useGameStore
 * Zustand store managing the full Klondike Solitaire game state.
 *
 * State is persisted to `localStorage` under the key `"solitaire-game"`
 * (v5 — added the game's own rules, its clock and whether it has been counted).
 * Everything read back is checked in store/validation; a board that does not
 * hold up is replaced by a fresh deal.
 *
 * Undo history is not saved: it is rebuilt on load by replaying `seed` and
 * `moveLog`, so undo still works after a reload.
 */

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Pile, Hint } from '../types/cards'
import { rulesFrom, type GameRules } from '../types/options'
import { dealKlondike } from '../engine/deck'
import { checkWin }    from '../engine/gameLogic'
import { recallGame, type HistoryPoint } from '../engine/replay'
import {
  applyDraw, applyRecycle, applyMove, applyFlip, type LoggedAction, type MoveParams,
} from '../engine/gameActions'
import { useOptionsStore } from './useOptionsStore'
import { useStatsStore } from './useStatsStore'
import { safeStorage } from './safeStorage'
import { readBoard, readMoveLog, readRules, readSeed } from './validation'

// ─── Internal helpers ────────────────────────────────────────────────────────

/** Boards are never mutated, so a snapshot only needs to hold on to the piles. */
function snapshot({ stock, waste, foundations, tableau, moveCount, recycleCount }: GameStore): HistoryPoint {
  return { stock, waste, foundations, tableau, moveCount, recycleCount }
}

const FRESH = {
  won: false,
  moveCount: 0,
  undosUsed: 0,
  recycleCount: 0,
  elapsedSeconds: 0,
  autoPlayed: false,
  resultRecorded: false,
  countedAtDeal: false,
  moveLog: [] as LoggedAction[],
  history: [] as HistoryPoint[],
  activeHint: null,
}

// ─── Store types ─────────────────────────────────────────────────────────────

/** Shape of the Zustand game store — state slices plus action methods. */
interface GameStore {
  // ── Board state ──────────────────────────────────────────────────────────
  stock: Pile
  waste: Pile
  foundations: [Pile, Pile, Pile, Pile]
  tableau: [Pile, Pile, Pile, Pile, Pile, Pile, Pile]

  // ── Game metadata ────────────────────────────────────────────────────────
  /** True once all 52 cards have reached the foundations. */
  won: boolean
  /** Total card moves made this game (incremented by moveCards). */
  moveCount: number
  /** Number of times the player has used undo this game. */
  undosUsed: number
  /** Number of times the waste pile has been recycled to stock this game. */
  recycleCount: number
  /** The rules this game was dealt with. Menu changes apply to the next deal. */
  rules: GameRules
  /** Play time so far, saved every few seconds and whenever the clock stops. */
  elapsedSeconds: number
  /** True once AI4ME has made a move; such a win is not added to the stats. */
  autoPlayed: boolean
  /** True once this game's win or loss is in the stats, so it cannot count twice. */
  resultRecorded: boolean
  /** Games saved by v4 were already added to "games played" when dealt. */
  countedAtDeal: boolean

  /** String seed that produced this game's deal; enables exact replay. */
  seed: string
  /** Seed of the last other deal that was played, or '' if there is none to go back to. */
  previousSeed: string
  /**
   * Ordered log of every board-mutating action this game (draw, recycle,
   * move, flip, undo).  Combined with `seed` it deterministically
   * reconstructs the current board via engine/replay — the unit of
   * reproducibility for human games.
   */
  moveLog: LoggedAction[]

  // ── Transient (not persisted) ────────────────────────────────────────────
  /** Undo points; not persisted, rebuilt from the move log on load. */
  history: HistoryPoint[]
  /** Currently highlighted hint move; null when no hint is active. */
  activeHint: Hint | null
  /** True while the deal-in animation is playing after a new game. */
  isDealing: boolean
  /** Incremented on each newGame() so CardViews can detect a fresh deal. */
  dealId: number
  /** Incremented on each drawFromStock() so the waste fan can animate the new batch. */
  drawId: number

  // ── Actions ──────────────────────────────────────────────────────────────
  /**
   * Start a fresh game with a new shuffled deal.
   * A started, unfinished game is recorded as a loss first.
   * @param seed - Optional string seed for a reproducible deal.
   *   When omitted a fresh random seed is generated.
   */
  newGame: (seed?: string) => void
  /** Draw from the stock onto the waste pile, following this game's rules. */
  drawFromStock: () => void
  /** Recycle the waste pile back into the stock, if a recycle is left. */
  resetStock: () => void
  /** Move a card (or stack) from one pile to another. */
  moveCards: (params: MoveParams) => void
  /** Flip the top card of a tableau column face-up (called after moveCards). */
  flipTableauTop: (colIndex: number) => void
  /** Restore the board to its state before the last action, if an undo is left. */
  undo: () => void
  /** Save the clock. */
  setElapsed: (seconds: number) => void
  /** Note that AI4ME took part in this game. */
  markAutoPlayed: () => void
  /** Note that this game's result is in the stats. */
  markResultRecorded: () => void
  /** Set or clear the active hint highlight. */
  setActiveHint: (hint: Hint | null) => void
  /** Clears the isDealing flag (called by GameBoard after the deal animation). */
  setDealing: (v: boolean) => void
}

// ─── Derived state ────────────────────────────────────────────────────────────

/** True once the player has done anything at all, including drawing. */
export const isStarted = (s: Pick<GameStore, 'moveLog'>) => s.moveLog.length > 0
export const isInProgress = (s: Pick<GameStore, 'moveLog' | 'won'>) => isStarted(s) && !s.won

/** The deal "Replay previous deal" brings back; null when there is none, or it is the one on the table. */
export const previousDeal = (s: Pick<GameStore, 'seed' | 'previousSeed'>) =>
  s.previousSeed && s.previousSeed !== s.seed ? s.previousSeed : null

export const recyclesLeft = (s: Pick<GameStore, 'rules' | 'recycleCount'>) =>
  s.rules.stockRecycles === 'unlimited' ? Infinity : Math.max(0, s.rules.stockRecycles - s.recycleCount)

export const undosLeft = (s: Pick<GameStore, 'rules' | 'undosUsed'>) =>
  s.rules.undoLimit === 'unlimited' ? Infinity : Math.max(0, s.rules.undoLimit - s.undosUsed)

export const canUndo = (s: Pick<GameStore, 'history' | 'rules' | 'undosUsed' | 'won'>) =>
  !s.won && s.history.length > 0 && undosLeft(s) > 0

// ─── Store implementation ─────────────────────────────────────────────────────

export const useGameStore = create<GameStore>()(
  persist(
    (set, get) => ({
      ...dealKlondike(),
      ...FRESH,
      previousSeed: '',
      rules: rulesFrom(useOptionsStore.getState()),
      isDealing: false,
      dealId: 0,
      drawId: 0,

      newGame(seed) {
        const previous = get()
        if (isInProgress(previous) && !previous.resultRecorded) {
          useStatsStore.getState().recordLoss({ alreadyPlayed: previous.countedAtDeal })
        }
        const deal = dealKlondike(seed ? { seed } : {})
        set({
          ...deal,
          ...FRESH,
          // A deal nobody touched is not worth going back to, and restarting a
          // deal does not make it the previous one.
          previousSeed: isStarted(previous) && previous.seed !== deal.seed ? previous.seed : previous.previousSeed,
          rules: rulesFrom(useOptionsStore.getState()),
          isDealing: true,
          dealId: previous.dealId + 1,
        })
      },

      drawFromStock() {
        const state = get()
        if (state.won || state.stock.length === 0) return
        const { drawMode } = state.rules
        const { stock, waste } = applyDraw(state, drawMode)
        set({
          stock, waste,
          drawId: state.drawId + 1,
          history: [...state.history, snapshot(state)],
          moveLog: [...state.moveLog, { type: 'draw', drawMode }],
          activeHint: null,
        })
      },

      resetStock() {
        const state = get()
        if (state.won || state.stock.length > 0 || state.waste.length === 0 || recyclesLeft(state) <= 0) return
        const { stock, waste } = applyRecycle(state)
        set({
          stock, waste,
          recycleCount: state.recycleCount + 1,
          history: [...state.history, snapshot(state)],
          moveLog: [...state.moveLog, { type: 'recycle' }],
          activeHint: null,
        })
      },

      moveCards({ fromType, fromIndex, cardIndex, toType, toIndex }) {
        const state = get()
        const { tableau, foundations, waste } =
          applyMove(state, { fromType, fromIndex, cardIndex, toType, toIndex })
        set({
          tableau, foundations, waste,
          won:        checkWin(foundations),
          moveCount:  state.moveCount + 1,
          history:    [...state.history, snapshot(state)],
          moveLog:    [...state.moveLog, { type: 'move', fromType, fromIndex, cardIndex, toType, toIndex }],
          activeHint: null,
        })
      },

      flipTableauTop(colIndex) {
        const state = get()
        const next = applyFlip(state, colIndex)
        if (next === state) return // top already face-up — nothing to log
        set({
          tableau: next.tableau,
          moveLog: [...state.moveLog, { type: 'flip', colIndex }],
        })
      },

      undo() {
        const state = get()
        if (!canUndo(state)) return
        set({
          ...state.history[state.history.length - 1],
          undosUsed:  state.undosUsed + 1,
          history:    state.history.slice(0, -1),
          moveLog:    [...state.moveLog, { type: 'undo' }],
          activeHint: null,
        })
      },

      setElapsed(elapsedSeconds) { set({ elapsedSeconds }) },
      markAutoPlayed() { if (!get().autoPlayed) set({ autoPlayed: true }) },
      markResultRecorded() { set({ resultRecorded: true }) },
      setActiveHint(activeHint) { set({ activeHint }) },
      setDealing(isDealing) { set({ isDealing }) },
    }),
    {
      name: 'solitaire-game',
      version: 5,
      storage: safeStorage<PersistedGame>(),
      partialize: ({
        stock, waste, foundations, tableau, seed, previousSeed, moveLog, rules, won, moveCount, undosUsed,
        recycleCount, elapsedSeconds, autoPlayed, resultRecorded, countedAtDeal,
      }) => ({
        stock, waste, foundations, tableau, seed, previousSeed, moveLog, rules, won, moveCount, undosUsed,
        recycleCount, elapsedSeconds, autoPlayed, resultRecorded, countedAtDeal,
      }),
      // v4 -> v5: keep the game. It was counted as played when it was dealt, and
      // a finished one is already in the stats.
      migrate: (persisted, version) => {
        const saved = (persisted ?? {}) as Partial<PersistedGame>
        return (version < 5
          ? { ...saved, countedAtDeal: true, resultRecorded: saved.won === true }
          : saved) as PersistedGame
      },
      merge: (persisted, current) => ({ ...current, ...restoreGame(persisted, current) }),
    }
  )
)

type PersistedGame = Pick<GameStore,
  'stock' | 'waste' | 'foundations' | 'tableau' | 'seed' | 'previousSeed' | 'moveLog' | 'rules' | 'won' | 'moveCount' |
  'undosUsed' | 'recycleCount' | 'elapsedSeconds' | 'autoPlayed' | 'resultRecorded' | 'countedAtDeal'>

function restoreGame(persisted: unknown, current: GameStore): Partial<GameStore> {
  const board = readBoard(persisted)
  if (!board) return {}
  const saved = persisted as Partial<Record<keyof PersistedGame, unknown>>
  const count = (value: unknown) => typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0
  const seed = readSeed(saved.seed) ?? ''
  const moveLog = readMoveLog(saved.moveLog)
  return {
    ...board,
    seed, moveLog,
    previousSeed: readSeed(saved.previousSeed) ?? '',
    history: recallGame(seed, moveLog, board)?.history ?? [],
    rules: moveLog.length ? readRules(saved.rules, current.rules) : current.rules,
    won: checkWin(board.foundations),
    moveCount: count(saved.moveCount),
    undosUsed: count(saved.undosUsed),
    recycleCount: count(saved.recycleCount),
    elapsedSeconds: count(saved.elapsedSeconds),
    autoPlayed: saved.autoPlayed === true,
    resultRecorded: saved.resultRecorded === true,
    countedAtDeal: saved.countedAtDeal === true,
  }
}

/** Until the first action, a deal follows whatever rules the player picks. */
useOptionsStore.subscribe(options => {
  if (!isStarted(useGameStore.getState())) useGameStore.setState({ rules: rulesFrom(options) })
})
