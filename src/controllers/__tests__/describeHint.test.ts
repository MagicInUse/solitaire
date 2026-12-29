import { describe, expect, it } from 'vitest'
import type { Card } from '../../types/cards'
import { dealKlondike } from '../../engine/deck'
import { applyDraw, applyFlip, applyMove, applyRecycle, type Board } from '../../engine/gameActions'
import { ANALYSIS_LIMITS, analyze, cardCode, observeBoard, visibleBoard, type AnalysisInput } from '../../engine/analysis'
import { describeAction, describeHint, type Planned } from '../describeHint'
import { cardName, shortCardName } from '../interactions'

const code = (id: string) => {
  const [suit, rank] = id.split('-')
  return cardCode({ suit: suit as Card['suit'], rank: Number(rank) as Card['rank'] })
}
const input = (tableau: number[][], rest: Partial<AnalysisInput['board']> = {}): AnalysisInput => ({
  board: { stock: [], waste: [], foundations: [0, 0, 0, 0], ...rest, tableau: Array.from({ length: 7 }, (_, i) => tableau[i] ?? []) },
  recyclesRemaining: Infinity, drawMode: 1,
})
const limits = { ...ANALYSIS_LIMITS, maxStates: 5_000, maxMs: Infinity }

describe('hints in words', () => {
  const move = (fromIndex: number, cardIndex: number, toType: 'tableau' | 'foundation', toIndex: number) =>
    ({ kind: 'move', move: { fromType: 'tableau', fromIndex, cardIndex, toType, toIndex } }) as const

  it('names the card, the card it goes on and the column', () => {
    const state = input([[0, code('hearts-7')], [code('spades-8')]])
    expect(describeAction(state, move(0, 1, 'tableau', 1))).toEqual({
      shown: 'Move 7♥\uFE0E onto 8♠\uFE0E in column 2.',
      spoken: 'Move 7 of hearts onto 8 of spades in column 2.',
    })
  })
  it('mentions the cards that come along, and empty columns', () => {
    const state = input([[0, code('hearts-13'), code('spades-12'), code('hearts-11')]])
    expect(describeAction(state, move(0, 1, 'tableau', 1)).spoken)
      .toBe('Move King of hearts and the cards on it to empty column 2.')
    expect(describeAction(state, move(0, 2, 'tableau', 1)).spoken).toContain('and the card on it')
  })
  it('says what the move is for', () => {
    const state = input([[0, code('hearts-7')], [code('spades-8')]])
    expect(describeHint(state, analyze(state, limits) as Planned).spoken)
      .toBe('Move 7 of hearts onto 8 of spades in column 2. It turns over a hidden card.')
    const draw = input([[0, code('hearts-7')]], { stock: [0] })
    expect(describeHint(draw, analyze(draw, limits) as Planned).spoken)
      .toBe('Draw from the stock. Nothing on the board is better yet.')
  })
})

describe('fair play', () => {
  const SUITS = ['hearts', 'diamonds', 'clubs', 'spades'] as const
  const DECK = SUITS.flatMap(suit => Array.from({ length: 13 }, (_, i) => ({ suit, rank: i + 1 as Card['rank'] })))

  it.each([1, 3] as const)('never names a card the player has not seen, over whole draw-%i games', drawMode => {
    let hints = 0
    for (let deal = 0; deal < 12; deal++) {
      let board: Board = dealKlondike({ seed: `fair-${deal}` })
      const memory = new Map<string, number>()
      for (let step = 0; step < 300; step++) {
        observeBoard(board, memory)
        const view = { board: visibleBoard(board, memory), recyclesRemaining: Infinity, drawMode }
        const result = analyze(view, limits)
        if (result.status !== 'found' && result.status !== 'won' || !result.plan.length) break
        const { shown, spoken } = describeHint(view, result)
        hints++
        for (const card of DECK) {
          if (memory.has(`${card.suit}-${card.rank}`)) continue
          expect(spoken).not.toContain(cardName(card))
          expect(shown).not.toMatch(new RegExp(`(^|\\s)${shortCardName(card)}`))
        }
        const [action] = result.plan
        if (action.kind === 'draw') board = applyDraw(board, drawMode)
        else if (action.kind === 'recycle') board = applyRecycle(board)
        else {
          board = applyMove(board, action.move)
          if (action.move.fromType === 'tableau') board = applyFlip(board, action.move.fromIndex!)
        }
      }
    }
    expect(hints).toBeGreaterThan(300)
  })
})
