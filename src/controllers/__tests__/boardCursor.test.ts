import { describe, expect, it } from 'vitest'
import type { Card, GameState } from '../../types/cards'
import { dealKlondike } from '../../engine/deck'
import {
  landingSpot, moveSpot, parseSpot, settleSpot, spotDestination, spotId, type CursorKey, type Spot,
} from '../boardCursor'
import { legalDestinations, resolveSource, sourceName } from '../interactions'

const card = (id: string, faceUp = true): Card => {
  const [suit, rank] = id.split('-')
  return { id, suit: suit as Card['suit'], rank: Number(rank) as Card['rank'], faceUp }
}
const board = (parts: Partial<GameState>): GameState => ({
  stock: [], waste: [], foundations: [[], [], [], []], tableau: [[], [], [], [], [], [], []], ...parts,
})
const go = (state: GameState, from: string, ...keys: CursorKey[]) =>
  spotId(keys.reduce<Spot>((spot, key) => moveSpot(spot, key, state, 'left'), parseSpot(from)!))

describe('moving the keyboard cursor', () => {
  const state = board({
    stock: [card('clubs-2', false)],
    waste: [card('clubs-3')],
    tableau: [[card('spades-9', false), card('hearts-8'), card('clubs-7')], [card('hearts-1')], [], [], [], [], [card('spades-1')]],
  })

  it('goes from column to column, landing on the card on top', () => {
    expect(go(state, 'tableau-1-0', 'ArrowLeft')).toBe('tableau-0-2')
    expect(go(state, 'tableau-0-2', 'ArrowRight', 'ArrowRight')).toBe('tableau-2-0')
    expect(go(state, 'tableau-0-2', 'ArrowLeft')).toBe('tableau-0-2')
    expect(go(state, 'tableau-0-2', 'End')).toBe('tableau-6-0')
    expect(go(state, 'tableau-6-0', 'ArrowRight')).toBe('tableau-6-0')
  })

  it('walks the face-up cards of a column, never the hidden ones', () => {
    expect(go(state, 'tableau-0-2', 'ArrowUp')).toBe('tableau-0-1')
    expect(go(state, 'tableau-0-1', 'ArrowUp')).toBe('stock')
    expect(go(state, 'tableau-0-1', 'ArrowDown', 'ArrowDown')).toBe('tableau-0-2')
  })

  it('moves along the top row and down to the column underneath', () => {
    expect(go(state, 'stock', 'ArrowRight', 'ArrowRight')).toBe('foundation-0')
    expect(go(state, 'stock', 'End')).toBe('foundation-3')
    expect(go(state, 'foundation-3', 'ArrowDown')).toBe('tableau-6-0')
    expect(go({ ...state, waste: [] }, 'stock', 'ArrowRight')).toBe('foundation-0')
  })

  it('follows the board when the deck is on the right', () => {
    expect(spotId(moveSpot({ zone: 'stock' }, 'ArrowLeft', state, 'right'))).toBe('waste')
    expect(spotId(moveSpot({ zone: 'stock' }, 'ArrowDown', state, 'right'))).toBe('tableau-6-0')
    expect(spotId(moveSpot({ zone: 'tableau', index: 0, cardIndex: 1 }, 'ArrowUp', state, 'right'))).toBe('foundation-0')
  })

  it('reaches every pile and every face-up card of a real deal', () => {
    const deal = dealKlondike({ seed: 'cursor' })
    const seen = new Set<string>()
    const queue = ['tableau-0-0']
    while (queue.length) {
      const id = queue.pop()!
      if (seen.has(id)) continue
      seen.add(id)
      for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'] as const) queue.push(go(deal, id, key))
    }
    expect([...seen].sort()).toEqual([
      'foundation-0', 'foundation-1', 'foundation-2', 'foundation-3', 'stock',
      ...Array.from({ length: 7 }, (_, i) => `tableau-${i}-${i}`),
    ])
  })
})

describe('keeping the cursor on the board', () => {
  it('settles on something that still exists', () => {
    const state = board({ tableau: [[card('spades-9', false), card('hearts-8')], [], [], [], [], [], []] })
    expect(settleSpot({ zone: 'waste' }, state)).toEqual({ zone: 'stock' })
    expect(settleSpot({ zone: 'tableau', index: 0, cardIndex: 9 }, state)).toMatchObject({ cardIndex: 1 })
    expect(settleSpot({ zone: 'tableau', index: 0, cardIndex: 0 }, state)).toMatchObject({ cardIndex: 1 })
    expect(settleSpot({ zone: 'tableau', index: 3, cardIndex: 4 }, state)).toMatchObject({ cardIndex: 0 })
  })

  it('follows a stack to where it lands', () => {
    const before = board({ tableau: [[card('hearts-8'), card('clubs-7')], [card('spades-9')], [], [], [], [], []] })
    const source = resolveSource(before, 'tableau', 0, 0)!
    const after = board({ tableau: [[], [card('spades-9'), card('hearts-8'), card('clubs-7')], [], [], [], [], []] })
    expect(spotId(landingSpot(after, source, { toType: 'tableau', toIndex: 1 }))).toBe('tableau-1-1')
  })

  it('reads back every id it writes, and ignores anything else', () => {
    for (const id of ['stock', 'waste', 'foundation-2', 'tableau-6-11']) expect(spotId(parseSpot(id)!)).toBe(id)
    for (const id of [undefined, '', 'menu', 'tableau-1']) expect(parseSpot(id)).toBeNull()
    expect(spotDestination({ zone: 'stock' })).toBeNull()
  })
})

describe('what a picked-up card can do', () => {
  it('lists every pile that takes it, and names the stack', () => {
    const state = board({
      foundations: [[card('hearts-1')], [], [], []],
      tableau: [[card('hearts-2')], [card('spades-3')], [card('clubs-3')], [card('diamonds-3')], [], [], []],
    })
    expect(legalDestinations(state, resolveSource(state, 'tableau', 0, 0)!)).toEqual([
      { toType: 'foundation', toIndex: 0 }, { toType: 'tableau', toIndex: 1 }, { toType: 'tableau', toIndex: 2 },
    ])
    const king = board({ tableau: [[card('hearts-13'), card('spades-12'), card('hearts-11')], [], [], [], [], [], []] })
    const source = resolveSource(king, 'tableau', 0, 0)!
    expect(legalDestinations(king, source)).toHaveLength(6)
    expect(sourceName(source)).toBe('King of hearts and 2 cards')
  })
})
