/**
 * @module engine/planSearch
 * Finds the best next goal a player could reach using only cards they have seen.
 *
 * Two ideas keep the search small enough to finish:
 *
 *  - The stock and waste are one ordered "talon" plus a position in it. Paging
 *    through the stock never becomes a search state of its own; each step plays
 *    a card and carries the draws and recycle needed to expose it.
 *  - Before searching, an optimistic check ignores every way a move can make
 *    things worse. If even that reaches no goal, none exists.
 *
 * The search never predicts a hidden face. Turning over a card, or drawing one
 * that has not been seen, always ends a plan.
 */
import type { AnalysisInput } from './analysis'
import type { PlanAction } from './planner'
import {
  fitsFoundation, fitsTableau, foundationTotal, isRed, isSafeOnFoundation, rankOf, suitOf,
} from './cardCodes'

export type Goal = 'reveal' | 'observe' | 'foundation' | 'clear'
export type Cutoff = 'time' | 'nodes' | 'memory' | 'information'

export type SearchOutcome =
  | { status: 'found'; plan: PlanAction[]; goal: Goal }
  | { status: 'won'; plan: PlanAction[] }
  | { status: 'no-progress' }
  | { status: 'unknown'; reason: Cutoff }

export interface SearchCounters {
  expanded: number
  discovered: number
}

export interface SearchOptions {
  mode: 'progress' | 'win'
  /** Called before each expansion. A reason is yielded to the caller, who may resume or stop. */
  cutoff: (counters: SearchCounters) => Cutoff | undefined
}

/** How many positions to compare once at least one goal is in reach. */
const COMPARE_NODES = 300

/** Relative worth of each goal; tuned by playing seeded deals (see analysis tests). */
const WORTH = {
  reveal: 10,
  perHiddenCard: 1,
  safeFoundation: 22,
  riskyFoundation: -4,
  drawFreely: 13,
  drawOnLastPasses: 3,
  clearWaste: 6,
  kingToEmptyColumn: -3,
  wastePlay: -0.5,
  foundationBack: -2,
  step: -0.15,
  drawOnLastPassesStep: -0.3,
  recycleWhenLimited: -8,
}

// Piles are strings, one character per card, so copying and keying are cheap.
const encode = (code: number) => String.fromCharCode(48 + code)
const decode = (pile: string, index: number) => pile.charCodeAt(index) - 48
const topOf = (pile: string) => pile.length ? decode(pile, pile.length - 1) : 0
const HIDDEN = encode(0)
const hiddenCount = (column: string) => column.lastIndexOf(HIDDEN) + 1

interface Position {
  columns: string[]
  foundations: number[]
  /** Waste (bottom to top) followed by stock (next card first). */
  talon: string
  /** How many talon cards are in the waste. */
  drawn: number
  recycles: number
}

interface Node extends Position {
  parent: number
  actions: PlanAction[]
  cost: number
  steps: number
  wastePlays: number
  foundationBacks: number
  key: string
}

interface TalonCard {
  /** The card's place in the talon, counted from 1. */
  place: number
  draws: number
  recycles: 0 | 1
}

/** Every talon card that can be on top of the waste before another card is played. */
function reachableTalon(p: Position, drawMode: number): { cards: TalonCard[]; unseenAfter?: number } {
  const cards: TalonCard[] = []
  const seen = new Set<number>()
  let place = p.drawn
  let draws = 0
  const see = (recycles: 0 | 1) => {
    if (seen.has(place)) return
    seen.add(place)
    cards.push({ place, draws, recycles })
  }
  if (place > 0) see(0)
  while (place < p.talon.length) {
    const next = Math.min(p.talon.length, place + drawMode)
    draws++
    if (p.talon.slice(place, next).includes(HIDDEN)) return { cards, unseenAfter: draws }
    place = next
    see(0)
  }
  if (p.recycles > 0) {
    place = 0
    while (place < p.talon.length) {
      place = Math.min(p.talon.length, place + drawMode)
      draws++
      see(1)
    }
  }
  return { cards }
}

function talonActions(p: Position, drawMode: number, draws: number, recycles: number): PlanAction[] {
  const beforeRecycle = Math.ceil((p.talon.length - p.drawn) / drawMode)
  const actions: PlanAction[] = []
  for (let i = 0; i < draws; i++) {
    if (recycles && i === beforeRecycle) actions.push({ kind: 'recycle' })
    actions.push({ kind: 'draw' })
  }
  return actions
}

/**
 * Optimistic reachability: cards only ever gain places to go and never cover
 * each other. A `false` here is a proof that no goal can be reached.
 */
function mayReachGoal(p: Position, drawMode: number): boolean {
  if (p.talon.includes(HIDDEN)) return true
  const inTableau = new Uint8Array(53)
  const exposed = new Uint8Array(53)
  const above = new Uint8Array(53)
  const wanted = new Uint8Array(53)
  const overHidden: number[] = []
  const columnBases: number[] = []
  let emptyColumn = false
  for (const column of p.columns) {
    if (!column.length) { emptyColumn = true; continue }
    const hidden = hiddenCount(column)
    if (hidden === column.length) continue
    ;(hidden ? overHidden : columnBases).push(decode(column, hidden))
    for (let i = hidden; i < column.length; i++) {
      inTableau[decode(column, i)] = 1
      if (i + 1 < column.length) above[decode(column, i)] = decode(column, i + 1)
    }
    exposed[topOf(column)] = 1
  }
  for (let code = 1; code <= 52; code++) {
    // Match by suit: an Ace taken back off its own foundation gains nothing by returning.
    const top = p.foundations.find(card => card && suitOf(card) === suitOf(code)) ?? 0
    wanted[code] = fitsFoundation(code, top) ? 1 : 0
  }
  const canLand = (code: number) => {
    if (emptyColumn && fitsTableau(code, 0)) return true
    if (rankOf(code) === 13) return false
    const black = (code - 1) % 13 + 2 + (isRed(code) ? 26 : 0)
    return !!(exposed[black] || exposed[black + 13])
  }
  const reachable = new Set(reachableTalon(p, drawMode).cards.map(card => card.place - 1))
  const foundations = [...p.foundations]
  let talonShifted = false
  for (let changed = true; changed;) {
    changed = false
    for (let i = 0; i < p.talon.length; i++) {
      if (!talonShifted && !reachable.has(i)) continue
      const code = decode(p.talon, i)
      if (wanted[code]) return true
      if (!inTableau[code] && canLand(code)) {
        inTableau[code] = exposed[code] = 1
        talonShifted = changed = true
      }
    }
    for (let code = 1; code <= 52; code++) {
      if (!inTableau[code]) continue
      if (exposed[code]) {
        if (wanted[code]) return true
      } else if (above[code] && canLand(above[code])) {
        exposed[code] = 1
        changed = true
      }
    }
    if (overHidden.some(canLand)) return true
    if (!emptyColumn && columnBases.some(code => rankOf(code) !== 13 && canLand(code))) {
      emptyColumn = changed = true
    }
    foundations.forEach((code, f) => {
      if (!code || !canLand(code)) return
      inTableau[code] = exposed[code] = 1
      foundations[f] = rankOf(code) === 1 ? 0 : code - 1
      changed = true
    })
  }
  return false
}

/** Min-heap; equal priorities come out in insertion order so results are repeatable. */
class Frontier {
  private heap: { id: number; priority: number }[] = []
  get length() { return this.heap.length }
  push(id: number, priority: number) {
    const entry = { id, priority }
    let i = this.heap.length
    this.heap.push(entry)
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (this.before(this.heap[parent], entry)) break
      this.heap[i] = this.heap[parent]
      i = parent
    }
    this.heap[i] = entry
  }
  pop(): number {
    const first = this.heap[0]
    const last = this.heap.pop()!
    if (this.heap.length) {
      let i = 0
      while (i * 2 + 1 < this.heap.length) {
        let child = i * 2 + 1
        if (child + 1 < this.heap.length && this.before(this.heap[child + 1], this.heap[child])) child++
        if (this.before(last, this.heap[child])) break
        this.heap[i] = this.heap[child]
        i = child
      }
      this.heap[i] = last
    }
    return first.id
  }
  private before(a: { id: number; priority: number }, b: { id: number; priority: number }) {
    return a.priority < b.priority || (a.priority === b.priority && a.id <= b.id)
  }
}

/** For full-information endgames: how far the foundations are, and how deep the next cards sit. */
function distanceToWin(p: Position): number {
  let distance = (52 - foundationTotal(p.foundations)) * 2
  for (const column of p.columns) {
    for (let i = 0; i < column.length; i++) {
      const code = decode(column, i)
      if (code && p.foundations.some(top => fitsFoundation(code, top))) distance += column.length - 1 - i
    }
  }
  return distance
}

interface Candidate { score: number; goal: Goal; id: number; actions: PlanAction[] }

/** Resuming with 'stop' settles for the best goal found so far, if there is one. */
export function* searchPlan(
  input: AnalysisInput, options: SearchOptions, counters: SearchCounters,
): Generator<Cutoff, SearchOutcome, 'stop' | undefined> {
  const { drawMode, board } = input
  const winning = options.mode === 'win'
  const unlimited = input.recyclesRemaining === Infinity
  const start: Position = {
    columns: board.tableau.map(pile => pile.map(encode).join('')),
    foundations: [...board.foundations],
    talon: board.waste.map(encode).join('') + [...board.stock].reverse().map(encode).join(''),
    drawn: board.waste.length,
    recycles: input.recyclesRemaining,
  }
  const startTotal = foundationTotal(start.foundations)
  if (startTotal === 52) return { status: 'won', plan: [] }
  const talonHasUnseen = start.talon.includes(HIDDEN)

  /**
   * Columns are interchangeable, and so are waste positions that expose the same
   * cards. Remaining recycles are compared separately: more is never worse.
   */
  const keyOf = (p: Position) => {
    const size = p.talon.length
    const samePasses = unlimited && !talonHasUnseen &&
      (drawMode === 1 || p.drawn % drawMode === 0 || p.drawn === size)
    return `${p.foundations.join()}/${p.talon}/${samePasses ? '' : p.drawn}/${[...p.columns].sort().join('|')}`
  }

  counters.discovered++
  if (!mayReachGoal(start, drawMode)) return { status: 'no-progress' }

  const root: Node = {
    ...start, parent: -1, actions: [], cost: 0, steps: 0, wastePlays: 0, foundationBacks: 0, key: keyOf(start),
  }
  const nodes: Node[] = [root]
  const visited = new Map([[root.key, root.recycles]])
  const frontier = new Frontier()
  frontier.push(0, 0)
  let expanded = 0
  let blockedByHiddenCard = false
  const found: { best?: Candidate; win?: PlanAction[] } = {}

  const planTo = (id: number, last: PlanAction[]) => {
    const path = [last]
    for (; nodes[id].parent !== -1; id = nodes[id].parent) path.push(nodes[id].actions)
    return path.reverse().flat()
  }

  const settle = (otherwise: SearchOutcome): SearchOutcome => found.best
    ? { status: 'found', goal: found.best.goal, plan: planTo(found.best.id, found.best.actions) }
    : otherwise

  while (frontier.length && !(found.best && expanded >= COMPARE_NODES)) {
    for (let reason = options.cutoff(counters); reason; reason = options.cutoff(counters)) {
      if ((yield reason) === 'stop') return settle({ status: 'unknown', reason })
    }
    const id = frontier.pop()
    const node = nodes[id]
    if (visited.get(node.key)! > node.recycles) continue
    expanded++
    counters.expanded++

    const offer = (goal: Goal, actions: PlanAction[], worth: number) => {
      if (winning) {
        blockedByHiddenCard = true
        return
      }
      const score = worth + node.wastePlays * WORTH.wastePlay +
        node.foundationBacks * WORTH.foundationBack + (node.steps + actions.length) * WORTH.step
      if (!found.best || score > found.best.score) found.best = { score, goal, id, actions }
    }
    const visit = (
      change: Partial<Position> & { wastePlays?: number; foundationBacks?: number },
      actions: PlanAction[], cost: number,
    ) => {
      const next: Node = {
        ...node, ...change, parent: id, actions,
        cost: node.cost + cost, steps: node.steps + actions.length,
      }
      next.key = keyOf(next)
      const previous = visited.get(next.key)
      if (previous !== undefined && previous >= next.recycles) return
      visited.set(next.key, next.recycles)
      nodes.push(next)
      counters.discovered++
      frontier.push(nodes.length - 1, winning ? next.cost * 0.5 + distanceToWin(next) : next.cost)
    }
    const { columns, foundations, talon } = node
    const firstEmptyColumn = columns.indexOf('')
    const firstEmptyFoundation = foundations.indexOf(0)
    const foundationFor = (code: number) => foundations.findIndex((top, f) =>
      fitsFoundation(code, top) && (top || f === firstEmptyFoundation))
    const columnsFor = (code: number, except = -1) => {
      const fits: number[] = []
      for (let to = 0; to < columns.length; to++) {
        if (to === except) continue
        const column = columns[to]
        if (column.length ? topOf(column) && fitsTableau(code, topOf(column))
          : to === firstEmptyColumn && fitsTableau(code, 0)) fits.push(to)
      }
      return fits
    }
    const replace = <T>(list: T[], index: number, value: T) => {
      const copy = [...list]
      copy[index] = value
      return copy
    }

    columns.forEach((column, from) => {
      const hidden = hiddenCount(column)
      for (let cardIndex = hidden; cardIndex < column.length; cardIndex++) {
        const code = decode(column, cardIndex)
        const reveals = hidden > 0 && cardIndex === hidden
        const rest = column.slice(0, cardIndex)
        if (cardIndex === column.length - 1) {
          const f = foundationFor(code)
          if (f >= 0) {
            const next = replace(foundations, f, code)
            const actions: PlanAction[] = [{ kind: 'move', move: {
              fromType: 'tableau', fromIndex: from, cardIndex, toType: 'foundation', toIndex: f,
            } }]
            const safe = isSafeOnFoundation(code, foundations)
            const total = foundationTotal(next)
            if (total === 52) found.win = actions
            else if (reveals) {
              offer('reveal', actions, WORTH.reveal + hidden * WORTH.perHiddenCard +
                (safe ? WORTH.safeFoundation - WORTH.reveal : WORTH.riskyFoundation / 2))
            } else if (total > startTotal && !winning) {
              offer('foundation', actions, safe ? WORTH.safeFoundation : WORTH.riskyFoundation)
            } else visit({ columns: replace(columns, from, rest), foundations: next }, actions, 1)
          }
        }
        for (const to of columnsFor(code, from)) {
          const toEmpty = !columns[to].length
          if (toEmpty && cardIndex === 0) continue
          const actions: PlanAction[] = [{ kind: 'move', move: {
            fromType: 'tableau', fromIndex: from, cardIndex, toType: 'tableau', toIndex: to,
          } }]
          if (reveals) {
            offer('reveal', actions, WORTH.reveal + hidden * WORTH.perHiddenCard +
              (toEmpty ? WORTH.kingToEmptyColumn : 0))
          } else {
            const next = replace(columns, from, rest)
            next[to] = columns[to] + column.slice(cardIndex)
            visit({ columns: next }, actions, 1)
          }
        }
      }
    })

    foundations.forEach((code, f) => {
      if (!code) return
      for (const to of columnsFor(code)) {
        visit({
          columns: replace(columns, to, columns[to] + encode(code)),
          foundations: replace(foundations, f, rankOf(code) === 1 ? 0 : code - 1),
          foundationBacks: node.foundationBacks + 1,
        }, [{ kind: 'move', move: {
          fromType: 'foundation', fromIndex: f, cardIndex: rankOf(code) - 1, toType: 'tableau', toIndex: to,
        } }], 2)
      }
    })

    const { cards, unseenAfter } = reachableTalon(node, drawMode)
    for (const { place, draws, recycles } of cards) {
      const code = decode(talon, place - 1)
      if (!code) continue
      const f = foundationFor(code)
      const targets = columnsFor(code)
      if (f < 0 && !targets.length) continue
      const approach = talonActions(node, drawMode, draws, recycles)
      const rest = {
        talon: talon.slice(0, place - 1) + talon.slice(place),
        drawn: place - 1,
        recycles: node.recycles - recycles,
      }
      const cost = 1 + draws * 0.02 + (recycles && !unlimited ? 3 : 0)
      if (f >= 0) {
        const next = replace(foundations, f, code)
        const actions: PlanAction[] = [...approach, { kind: 'move', move: {
          fromType: 'waste', fromIndex: undefined, cardIndex: place - 1, toType: 'foundation', toIndex: f,
        } }]
        const total = foundationTotal(next)
        if (total === 52) found.win = actions
        else if (total > startTotal && !winning) {
          offer('foundation', actions,
            (isSafeOnFoundation(code, foundations) ? WORTH.safeFoundation : WORTH.riskyFoundation) +
            (unlimited ? 0 : draws * WORTH.drawOnLastPassesStep + recycles * WORTH.recycleWhenLimited))
        } else visit({ ...rest, foundations: next }, actions, cost)
      }
      for (const to of targets) {
        const actions: PlanAction[] = [...approach, { kind: 'move', move: {
          fromType: 'waste', fromIndex: undefined, cardIndex: place - 1, toType: 'tableau', toIndex: to,
        } }]
        // With passes running out, clearing the waste is worth doing before drawing past it.
        if (talonHasUnseen && !unlimited && !approach.length && !winning) offer('clear', actions, WORTH.clearWaste)
        visit({
          ...rest, columns: replace(columns, to, columns[to] + encode(code)), wastePlays: node.wastePlays + 1,
        }, actions, cost)
      }
    }
    if (unseenAfter) {
      offer('observe', talonActions(node, drawMode, unseenAfter, 0),
        unlimited ? WORTH.drawFreely : WORTH.drawOnLastPasses)
    }
    if (found.win) return { status: 'won', plan: planTo(id, found.win) }
  }
  return settle(blockedByHiddenCard
    ? { status: 'unknown', reason: 'information' } : { status: 'no-progress' })
}
