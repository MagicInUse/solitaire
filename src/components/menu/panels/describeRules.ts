import type { GameRules } from '../../../types/options'

const SCORING = { standard: 'standard scoring', vegas: 'Vegas scoring', casual: 'no score or timer' }
const times = (count: number) => count === 1 ? 'once' : count === 2 ? 'twice' : `${count} times`

/** "Draw 3, two passes through the waste, Vegas scoring." */
export function describeRules({ drawMode, stockRecycles, undoLimit, scoringMode }: GameRules): string {
  return `${[
    `Draw ${drawMode}`,
    stockRecycles === 'unlimited' ? 'unlimited passes' : stockRecycles === 0 ? 'one pass only' : `the waste can be turned over ${times(stockRecycles)}`,
    undoLimit === 'unlimited' ? '' : undoLimit === 0 ? 'no undo' : `undo ${times(undoLimit)}`,
    SCORING[scoringMode],
  ].filter(Boolean).join(', ')}.`
}
