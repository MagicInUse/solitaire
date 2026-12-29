import type { Pile } from '../types/cards'
import type { Board, MoveParams } from './gameActions'
import type { PlanAction } from './planner'
import { cardCode, fitsFoundation, fitsTableau, rankOf } from './cardCodes'
import { searchPlan, type Cutoff, type Goal, type SearchCounters, type SearchOutcome } from './planSearch'

export { cardCode }

/** Zero is an opaque card: neither its identity nor rank crosses the worker boundary. */
export interface VisibleBoard {
  stock: number[]
  waste: number[]
  foundations: number[]
  tableau: number[][]
}

export interface AnalysisInput {
  board: VisibleBoard
  drawMode: 1 | 3
  recyclesRemaining: number
}

export interface AnalysisLimits {
  maxNodes: number
  maxStates: number
  maxMs: number
}

export const ANALYSIS_LIMITS: AnalysisLimits = {
  maxNodes: 30_000, maxStates: 60_000, maxMs: 250,
}

/**
 * Where a live search gives up and says it does not know. About 1-2% of deals
 * end this way (roughly three seconds on a desktop), nearly all of them lost.
 */
export const LIVE_STATE_CAP = 120_000

/** With every card face-up, how hard to look for a complete win before settling for progress. */
const WIN_STATE_CAP = 20_000

interface SearchStats {
  expanded: number
  discovered: number
  elapsedMs: number
}

export type AnalysisResult =
  | { status: 'found'; plan: PlanAction[]; goal: Goal; stats: SearchStats }
  | { status: 'won'; plan: PlanAction[]; stats: SearchStats }
  | { status: 'no-progress'; stats: SearchStats }
  | { status: 'unknown'; reason: Cutoff; stats: SearchStats }

/** Remember only cards actually turned over, never inspect a face-down card's face. */
export function observeBoard(board: Board, memory: Map<string, number>): void {
  for (const pile of [board.waste, ...board.foundations, ...board.tableau]) {
    for (const card of pile) if (card.faceUp) memory.set(card.id, cardCode(card))
  }
}

export function visibleBoard(board: Board, memory: ReadonlyMap<string, number> = new Map()): VisibleBoard {
  const visible = (pile: Pile) => pile.map(c => c.faceUp ? cardCode(c) : 0)
  return {
    stock: board.stock.map(c => memory.get(c.id) ?? 0),
    waste: visible(board.waste),
    foundations: board.foundations.map(p => p.length ? cardCode(p[p.length - 1]) : 0),
    tableau: board.tableau.map(visible),
  }
}

export function analysisKey(input: AnalysisInput): string {
  const b = input.board
  return `${input.drawMode}:${input.recyclesRemaining}/${b.stock.join(',')}/${b.waste.join(',')}/` +
    `${b.foundations.join(',')}/${b.tableau.map(p => p.join(',')).join('|')}`
}

/** Every legal placement, as `isLegalPlanAction` needs it. */
function isLegalMove(b: VisibleBoard, move: MoveParams): boolean {
  const { fromType, fromIndex, cardIndex, toType, toIndex } = move
  let moving: number[]
  if (fromType === 'foundation') {
    const top = b.foundations[fromIndex!]
    if (toType === 'foundation' || !top || cardIndex !== rankOf(top) - 1) return false
    moving = [top]
  } else {
    if (fromType === 'waste' && cardIndex !== b.waste.length - 1) return false
    if (fromType === 'tableau' && toType === 'tableau' && fromIndex === toIndex) return false
    const pile = fromType === 'waste' ? b.waste : b.tableau[fromIndex!]
    moving = cardIndex >= 0 ? pile.slice(cardIndex) : []
  }
  if (!moving.length || moving.includes(0)) return false
  if (moving.some((code, i) => i > 0 && !fitsTableau(code, moving[i - 1]))) return false
  if (toType === 'foundation') {
    return moving.length === 1 && fitsFoundation(moving[0], b.foundations[toIndex])
  }
  const target = b.tableau[toIndex]
  const top = target.at(-1)
  return top === 0 ? false : fitsTableau(moving[0], top ?? 0)
}

function advance(b: VisibleBoard, action: PlanAction, drawMode: 1 | 3): VisibleBoard {
  if (action.kind === 'draw') {
    const count = Math.min(drawMode, b.stock.length)
    return { ...b, stock: b.stock.slice(0, -count), waste: [...b.waste, ...b.stock.slice(-count).reverse()] }
  }
  if (action.kind === 'recycle') {
    return { ...b, stock: [...b.waste].reverse(), waste: [] }
  }
  const m = action.move
  const tableau = [...b.tableau]
  const foundations = [...b.foundations]
  let waste = b.waste
  let moving: number[]
  if (m.fromType === 'foundation') {
    const top = foundations[m.fromIndex!]
    moving = [top]
    foundations[m.fromIndex!] = rankOf(top) === 1 ? 0 : top - 1
  } else {
    const source = m.fromType === 'waste' ? waste : tableau[m.fromIndex!]
    moving = source.slice(m.cardIndex)
    if (m.fromType === 'waste') waste = source.slice(0, m.cardIndex)
    else tableau[m.fromIndex!] = source.slice(0, m.cardIndex)
  }
  if (m.toType === 'foundation') foundations[m.toIndex] = moving[0]
  else tableau[m.toIndex] = [...tableau[m.toIndex], ...moving]
  return { ...b, waste, tableau, foundations }
}

/**
 * Finds the best next goal using only visible information. A reveal or unseen
 * draw is an endpoint, never a simulated peek. `no-progress` is a proof that no
 * card can be revealed, seen or put on a foundation; any cutoff is `unknown`.
 */
export function analyze(
  input: AnalysisInput,
  limits: AnalysisLimits = ANALYSIS_LIMITS,
  goal: 'progress' | 'win' = 'progress',
  now: () => number = () => performance.now(),
): AnalysisResult {
  const counters: SearchCounters = { expanded: 0, discovered: 0 }
  const started = now()
  const search = searchFor(input, goal, counters, maxStates => {
    if (counters.expanded >= limits.maxNodes) return 'nodes'
    if (now() - started >= limits.maxMs) return 'time'
    if (counters.discovered >= Math.min(maxStates, limits.maxStates)) return 'memory'
  })
  let step = search.next()
  while (!step.done) step = search.next('stop')
  return { ...step.value, stats: { ...counters, elapsedMs: now() - started } }
}

/**
 * The same search for the live worker, handing back control between slices so a
 * cancelled request stops promptly. Time never affects the answer, only `LIVE_STATE_CAP` does.
 */
export function* analyzeInSlices(
  input: AnalysisInput,
  limits: Pick<AnalysisLimits, 'maxNodes' | 'maxMs'> = ANALYSIS_LIMITS,
  now: () => number = () => performance.now(),
  stateCap = LIVE_STATE_CAP,
): Generator<void, AnalysisResult> {
  const counters: SearchCounters = { expanded: 0, discovered: 0 }
  const started = now()
  let sliceStarted = started
  let sliceExpanded = 0
  const search = searchFor(input, 'progress', counters, maxStates => {
    if (counters.discovered >= Math.min(maxStates, stateCap)) return 'memory'
    if (counters.expanded - sliceExpanded >= limits.maxNodes) return 'nodes'
    if (now() - sliceStarted >= limits.maxMs) return 'time'
  })
  let step = search.next()
  while (!step.done) {
    const full = step.value === 'memory'
    if (!full) {
      yield
      sliceStarted = now()
      sliceExpanded = counters.expanded
    }
    step = search.next(full ? 'stop' : undefined)
  }
  return { ...step.value, stats: { ...counters, elapsedMs: now() - started } }
}

function* searchFor(
  input: AnalysisInput,
  goal: 'progress' | 'win',
  counters: SearchCounters,
  cutoff: (maxStates: number) => Cutoff | undefined,
): Generator<Cutoff, SearchOutcome, 'stop' | undefined> {
  const { stock, waste, tableau } = input.board
  const everyCardKnown = ![stock, waste, ...tableau].some(pile => pile.includes(0))
  if (goal === 'progress' && everyCardKnown) {
    const complete = yield* searchPlan(input, {
      mode: 'win', cutoff: () => cutoff(WIN_STATE_CAP),
    }, counters)
    if (complete.status === 'won') return complete
    counters.discovered = 0
  }
  return yield* searchPlan(input, { mode: goal, cutoff: () => cutoff(Infinity) }, counters)
}

/** Validate an action against the current board before delayed execution. */
export function isLegalPlanAction(input: AnalysisInput, action: PlanAction): boolean {
  if (action.kind === 'draw') return input.board.stock.length > 0
  if (action.kind === 'recycle') return !input.board.stock.length &&
    input.board.waste.length > 0 && input.recyclesRemaining > 0
  return isLegalMove(input.board, action.move)
}

/** Predict the visible state, but never predict the face of a newly observed card. */
export function nextVisibleInput(input: AnalysisInput, action: PlanAction): AnalysisInput | null {
  if (action.kind === 'draw' && input.board.stock.slice(-input.drawMode).includes(0)) return null
  if (action.kind === 'move' && action.move.fromType === 'tableau' && action.move.cardIndex > 0 &&
    input.board.tableau[action.move.fromIndex!][action.move.cardIndex - 1] === 0) return null
  return {
    ...input, board: advance(input.board, action, input.drawMode),
    recyclesRemaining: action.kind === 'recycle' ? input.recyclesRemaining - 1 : input.recyclesRemaining,
  }
}
