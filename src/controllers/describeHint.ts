/**
 * @module controllers/describeHint
 * Puts a planned step into words: what to do, and what it is for. It works from
 * the planner's own view of the board, so it cannot mention a hidden card.
 */
import { nextVisibleInput, type AnalysisInput, type AnalysisResult } from '../engine/analysis'
import { cardOf } from '../engine/cardCodes'
import type { MoveParams } from '../engine/gameActions'
import type { PlanAction } from '../engine/planner'
import { cardName, shortCardName } from './interactions'

export type Planned = Extract<AnalysisResult, { status: 'found' | 'won' }>

interface Wording {
  /** Compact, for the message line: "Move 7♥ onto 8♠ in column 3." */
  shown: string
  /** In full, for screen readers. */
  spoken: string
}

const inBoth = (write: (name: (code: number) => string) => string): Wording => ({
  shown: write(code => shortCardName(cardOf(code))),
  spoken: write(code => cardName(cardOf(code))),
})

function movingCard({ board }: AnalysisInput, move: MoveParams): number {
  if (move.fromType === 'foundation') return board.foundations[move.fromIndex!]
  return (move.fromType === 'waste' ? board.waste : board.tableau[move.fromIndex!])[move.cardIndex]
}

function what(input: AnalysisInput, action: PlanAction, name: (code: number) => string): string {
  if (action.kind === 'draw') return 'Draw from the stock.'
  if (action.kind === 'recycle') return 'Turn the waste over and go through it again.'
  const { move } = action
  const card = name(movingCard(input, move))
  if (move.toType === 'foundation') return `Move ${card} to its foundation.`
  const count = move.fromType === 'tableau' ? input.board.tableau[move.fromIndex!].length - move.cardIndex : 1
  const from = move.fromType === 'foundation' ? ' back' : count > 1 ? ` and the ${count === 2 ? 'card' : 'cards'} on it` : ''
  const top = input.board.tableau[move.toIndex].at(-1)
  return top
    ? `Move ${card}${from} onto ${name(top)} in column ${move.toIndex + 1}.`
    : `Move ${card}${from} to empty column ${move.toIndex + 1}.`
}

/** The state right before the plan's last step, when the player already knows it. */
function beforeLast(input: AnalysisInput, plan: PlanAction[]): AnalysisInput | null {
  let state: AnalysisInput | null = input
  for (const action of plan.slice(0, -1)) {
    if (state) state = nextVisibleInput(state, action)
  }
  return state
}

function why(input: AnalysisInput, result: Planned, name: (code: number) => string): string {
  const { plan } = result
  const first = plan[0]
  const last = plan[plan.length - 1]
  if (result.status === 'won') return plan.length > 1 ? 'You can win from here.' : 'That wins the game.'
  if (plan.length === 1) {
    switch (result.goal) {
      case 'reveal': return 'It turns over a hidden card.'
      case 'observe': return 'Nothing on the board is better yet.'
      case 'clear': return 'It frees the next card in the waste.'
      default: return ''
    }
  }
  if (result.goal === 'observe') return 'Then draw a new card.'
  const state = beforeLast(input, plan)
  if (last.kind !== 'move' || !state) return ''
  if (result.goal === 'reveal') return `It leads to a hidden card in column ${last.move.fromIndex! + 1}.`
  const card = name(movingCard(state, last.move))
  if (result.goal === 'foundation') return `It gets ${card} to its foundation.`
  return first.kind === 'move' ? '' : `${card} can be played.`
}

export const describeAction = (input: AnalysisInput, action: PlanAction): Wording =>
  inBoth(name => what(input, action, name))

export function describeHint(input: AnalysisInput, result: Planned): Wording {
  const first = result.plan[0]
  return inBoth(name => [what(input, first, name), why(input, result, name)].filter(Boolean).join(' '))
}
