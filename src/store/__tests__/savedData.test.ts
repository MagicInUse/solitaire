/**
 * @module savedData.test
 * What survives a reload, an update and a damaged save. Every test loads the
 * stores from scratch on top of a given localStorage, as a page load does.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Card, Suit } from '../../types/cards'

const saved = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (key: string) => saved.get(key) ?? null,
  setItem: (key: string, value: string) => { saved.set(key, value) },
  removeItem: (key: string) => { saved.delete(key) },
})
vi.stubGlobal('window', { localStorage })

const save = (key: string, state: unknown, version: number) => saved.set(key, JSON.stringify({ state, version }))

/** A page load: fresh modules, same storage. */
async function load() {
  vi.resetModules()
  const [{ useGameStore: game, ...derived }, { useStatsStore: stats }, { useOptionsStore: options }] = await Promise.all([
    import('../useGameStore'), import('../useStatsStore'), import('../useOptionsStore'),
  ])
  return { game, stats, options, ...derived }
}

const SUITS: Suit[] = ['hearts', 'diamonds', 'clubs', 'spades']
const suited = (suit: Suit, upTo = 13) => Array.from({ length: upTo }, (_, i): Card =>
  ({ id: `${suit}-${i + 1}`, suit, rank: i + 1 as Card['rank'], faceUp: true }))

/** Everything home but the King of spades. */
function almostWon() {
  const foundations = SUITS.map(suit => suited(suit))
  const king = foundations[3].pop()!
  return {
    stock: [], waste: [], foundations, tableau: [[king], [], [], [], [], [], []] as Card[][],
    won: false, moveCount: 90, undosUsed: 0, recycleCount: 0, seed: 'x', moveLog: [{ type: 'draw', drawMode: 1 }],
  }
}
const LAST_MOVE = { fromType: 'tableau', fromIndex: 0, cardIndex: 0, toType: 'foundation', toIndex: 3 } as const
const boardOf = ({ stock, waste, foundations, tableau }: ReturnType<typeof almostWon>) => ({ stock, waste, foundations, tableau })

beforeEach(() => {
  saved.clear()
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

describe('a reload in the middle of a game', () => {
  it('keeps the board, the clock, the rules and the undo history', async () => {
    const before = await load()
    before.options.getState().setDrawMode(3)
    before.game.getState().newGame('reload')
    const dealt = before.game.getState()
    dealt.drawFromStock()
    dealt.drawFromStock()
    dealt.setElapsed(42)

    const { game } = await load()
    expect(game.getState()).toMatchObject({ seed: 'reload', elapsedSeconds: 42, rules: { drawMode: 3 } })
    expect(game.getState().waste).toHaveLength(6)
    expect(game.getState().history).toHaveLength(2)
    game.getState().undo()
    game.getState().undo()
    expect(game.getState().stock).toEqual(dealt.stock)
    expect(game.getState().waste).toEqual([])
  })

  it('does not save the undo history itself', async () => {
    const { game } = await load()
    game.getState().newGame('small')
    game.getState().drawFromStock()
    expect(JSON.parse(saved.get('solitaire-game')!).state).not.toHaveProperty('history')
  })
})

describe('games saved by version 4', () => {
  it('carries on, without counting the game as played a second time', async () => {
    save('solitaire-game', almostWon(), 4)
    save('solitaire-stats', { gamesPlayed: 3, gamesWon: 1, currentStreak: 0, bestStreak: 1, bestTimeSeconds: 100, bestScore: 500, leaderboard: [] }, 1)
    const { game, stats } = await load()
    expect(game.getState()).toMatchObject({ moveCount: 90, countedAtDeal: true, resultRecorded: false })
    game.getState().newGame()
    expect(stats.getState()).toMatchObject({ gamesPlayed: 3, gamesWon: 1 })
  })

  it('treats a finished game as already recorded', async () => {
    const finished = almostWon()
    finished.foundations[3].push(finished.tableau[0].pop()!)
    save('solitaire-game', { ...finished, won: true }, 4)
    const { game } = await load()
    expect(game.getState()).toMatchObject({ won: true, resultRecorded: true })
  })

  it('sets no best time or score, because no clock was kept', async () => {
    const { stats } = await load()
    stats.getState().recordLoss()
    stats.getState().recordWin({ drawMode: 1, scoringMode: 'standard', timeSeconds: 2, moves: 90, score: 900, undosUsed: 0, alreadyPlayed: true })
    expect(stats.getState()).toMatchObject({ gamesPlayed: 1, gamesWon: 1, bestTimeSeconds: null, bestScore: null, leaderboard: [] })
  })
})

describe('damaged saves', () => {
  const broken: [string, unknown][] = [
    ['no columns', { ...almostWon(), tableau: null }],
    ['a missing card', { ...almostWon(), tableau: [[], [], [], [], [], [], []] }],
    ['a card twice', { ...almostWon(), waste: suited('hearts', 1) }],
    ['a made-up card', { ...almostWon(), tableau: [[{ id: 'spades-14', suit: 'spades', rank: 14, faceUp: true }], [], [], [], [], [], []] }],
    ['a foundation out of order', (() => { const g = almostWon(); g.foundations[0].reverse(); return g })()],
    ['a list instead of a game', []],
    ['nothing at all', null],
  ]
  it.each(broken)('deals a new game instead of crashing on %s', async (_, state) => {
    save('solitaire-game', state, 5)
    const { game } = await load()
    const { stock, waste, foundations, tableau, moveLog } = game.getState()
    expect([stock, waste, ...foundations, ...tableau].flat()).toHaveLength(52)
    expect(tableau.map(pile => pile.length)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(moveLog).toEqual([])
  })

  it('survives text that is not JSON', async () => {
    for (const key of ['solitaire-game', 'solitaire-stats', 'solitaire-options']) saved.set(key, '{{{')
    const { game, stats, options } = await load()
    expect(game.getState().stock).toHaveLength(24)
    expect(stats.getState().gamesPlayed).toBe(0)
    expect(options.getState().drawMode).toBe(1)
  })

  it('keeps the board but not the undo history when the log does not lead to it', async () => {
    const game = almostWon()
    save('solitaire-game', { ...game, moveLog: [{ type: 'move', fromType: 'tableau', fromIndex: 99, cardIndex: 0, toType: 'foundation', toIndex: 0 }] }, 5)
    const loaded = await load()
    expect(loaded.game.getState()).toMatchObject({ ...boardOf(game), history: [], moveLog: [] })
  })

  it('replaces only the options that make no sense', async () => {
    save('solitaire-options', { drawMode: 7, stockRecycles: -1, cardBackId: '<img>', colorScheme: 'dark', hintsEnabled: false }, 4)
    const { options } = await load()
    expect(options.getState()).toMatchObject({
      drawMode: 1, stockRecycles: 'unlimited', cardBackId: 'veriquery', colorScheme: 'dark', hintsEnabled: false,
    })
  })

  it('repairs impossible stats and drops the empty wins that reloading used to add', async () => {
    const date = new Date().toISOString()
    const win = { id: 'real', date, drawMode: 1, scoringMode: 'standard', timeSeconds: 200, moves: 110, score: 700, undosUsed: 0 }
    save('solitaire-stats', {
      gamesPlayed: 'many', gamesWon: 4, currentStreak: 5, bestStreak: 2, bestTimeSeconds: 0, bestScore: 700,
      leaderboard: [null, { date: 'yesterday' }, { ...win, id: 'ghost', timeSeconds: 0 }, win],
    }, 1)
    const { stats } = await load()
    expect(stats.getState()).toMatchObject({ gamesPlayed: 4, gamesWon: 4, currentStreak: 5, bestStreak: 5, bestTimeSeconds: null, bestScore: 700 })
    expect(stats.getState().leaderboard.map(entry => entry.id)).toEqual(['real'])
  })

  it('keeps playing when the browser refuses to store anything', async () => {
    const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError') })
    const { game } = await load()
    expect(() => game.getState().drawFromStock()).not.toThrow()
    expect(game.getState().waste).toHaveLength(1)
    setItem.mockRestore()
  })
})

describe('counting games', () => {
  it('counts nothing for a deal that was never touched', async () => {
    const { game, stats } = await load()
    game.getState().newGame()
    game.getState().newGame()
    expect(stats.getState().gamesPlayed).toBe(0)
  })

  it('counts a started game as a loss when it is given up, and ends the streak', async () => {
    const { game, stats } = await load()
    stats.setState({ gamesPlayed: 2, gamesWon: 2, currentStreak: 2, bestStreak: 2 })
    game.getState().newGame()
    game.getState().drawFromStock()
    game.getState().newGame()
    expect(stats.getState()).toMatchObject({ gamesPlayed: 3, gamesWon: 2, currentStreak: 0, bestStreak: 2 })
  })

  it('does not add a loss after a win', async () => {
    save('solitaire-game', almostWon(), 5)
    const { game, stats } = await load()
    game.getState().moveCards(LAST_MOVE)
    expect(game.getState().won).toBe(true)
    game.getState().newGame()
    expect(stats.getState().gamesPlayed).toBe(0)
  })

  it('remembers across a reload that a win has been recorded', async () => {
    save('solitaire-game', almostWon(), 5)
    const { game } = await load()
    game.getState().moveCards(LAST_MOVE)
    game.getState().markResultRecorded()
    expect((await load()).game.getState()).toMatchObject({ won: true, resultRecorded: true })
  })

  it('counts casual wins but keeps them out of the records', async () => {
    const { stats } = await load()
    stats.getState().recordWin({ drawMode: 1, scoringMode: 'casual', timeSeconds: 30, moves: 80, score: 0, undosUsed: 0 })
    expect(stats.getState()).toMatchObject({ gamesPlayed: 1, gamesWon: 1, currentStreak: 1, bestTimeSeconds: null, leaderboard: [] })
  })

  it('ranks standard wins by score and Vegas wins by time, separately', async () => {
    const { stats } = await load()
    const { rankEntries } = await import('../useStatsStore')
    const win = { drawMode: 1, moves: 100, undosUsed: 0 } as const
    stats.getState().recordWin({ ...win, scoringMode: 'standard', timeSeconds: 100, score: 500 })
    stats.getState().recordWin({ ...win, scoringMode: 'standard', timeSeconds: 200, score: 800 })
    stats.getState().recordWin({ ...win, scoringMode: 'vegas', timeSeconds: 300, score: 208 })
    stats.getState().recordWin({ ...win, scoringMode: 'vegas', timeSeconds: 150, score: 208 })
    const { leaderboard, bestScore } = stats.getState()
    expect(rankEntries(leaderboard, 'standard').map(entry => entry.score)).toEqual([800, 500])
    expect(rankEntries(leaderboard, 'vegas').map(entry => entry.timeSeconds)).toEqual([150, 300])
    expect(bestScore).toBe(800)
  })
})

describe('the rules of a game', () => {
  it('follow the menu until the first action, then stay put', async () => {
    const { game, options } = await load()
    options.getState().setDrawMode(3)
    expect(game.getState().rules.drawMode).toBe(3)
    game.getState().drawFromStock()
    options.getState().setDrawMode(1)
    options.getState().setScoringMode('vegas')
    expect(game.getState().rules).toMatchObject({ drawMode: 3, scoringMode: 'standard' })
    game.getState().drawFromStock()
    expect(game.getState().waste).toHaveLength(6)
    game.getState().newGame()
    expect(game.getState().rules).toMatchObject({ drawMode: 1, scoringMode: 'vegas' })
  })

  it('give a pass through the stock back when it is undone', async () => {
    const { game, options, recyclesLeft } = await load()
    options.getState().setStockRecycles(1)
    game.getState().newGame('pass')
    while (game.getState().stock.length) game.getState().drawFromStock()
    expect(recyclesLeft(game.getState())).toBe(1)
    game.getState().resetStock()
    expect(recyclesLeft(game.getState())).toBe(0)
    game.getState().undo()
    expect(recyclesLeft(game.getState())).toBe(1)
    game.getState().resetStock()
    while (game.getState().stock.length) game.getState().drawFromStock()
    game.getState().resetStock()
    expect(game.getState().stock).toEqual([])
  })

  it('stop undo at the limit, and after a win', async () => {
    const { game, options, canUndo } = await load()
    options.getState().setUndoLimit(1)
    game.getState().newGame('undo')
    game.getState().drawFromStock()
    game.getState().drawFromStock()
    game.getState().undo()
    game.getState().undo()
    expect(game.getState().waste).toHaveLength(1)
    expect(canUndo(game.getState())).toBe(false)
    expect(canUndo({ ...game.getState(), undosUsed: 0, won: true })).toBe(false)
  })
})

describe('going back to the previous deal', () => {
  /** Deals `seed` and touches it, so that it counts as played. */
  const play = (game: Awaited<ReturnType<typeof load>>['game'], seed: string) => {
    game.getState().newGame(seed)
    game.getState().drawFromStock()
  }

  it('has nothing to offer at first, or after a deal that was never touched', async () => {
    const { game, previousDeal } = await load()
    expect(previousDeal(game.getState())).toBeNull()
    game.getState().newGame('untouched')
    game.getState().newGame()
    expect(previousDeal(game.getState())).toBeNull()
  })

  it('brings back the same cards, also after a reload', async () => {
    const before = await load()
    before.game.getState().newGame('first')
    const { stock, tableau } = before.game.getState()
    before.game.getState().drawFromStock()
    before.game.getState().newGame()

    const { game, previousDeal } = await load()
    expect(previousDeal(game.getState())).toBe('first')
    game.getState().newGame(previousDeal(game.getState())!)
    expect(game.getState()).toMatchObject({ seed: 'first', stock, tableau, moveLog: [] })
  })

  it('skips deals that were passed over without playing', async () => {
    const { game, previousDeal } = await load()
    play(game, 'first')
    game.getState().newGame('second')
    game.getState().newGame('third')
    expect(previousDeal(game.getState())).toBe('first')
  })

  it('switches between two deals, and never offers the one on the table', async () => {
    const { game, previousDeal } = await load()
    play(game, 'first')
    game.getState().newGame('second')
    game.getState().newGame('first')
    expect(previousDeal(game.getState())).toBeNull()
    play(game, 'second')
    play(game, 'first')
    expect(previousDeal(game.getState())).toBe('second')
  })

  it('still knows the previous deal after a restart', async () => {
    const { game, previousDeal } = await load()
    play(game, 'first')
    play(game, 'second')
    play(game, 'second')
    expect(previousDeal(game.getState())).toBe('first')
  })

  it('works after a win, without adding a loss', async () => {
    save('solitaire-game', almostWon(), 5)
    const { game, stats, previousDeal } = await load()
    game.getState().moveCards(LAST_MOVE)
    game.getState().newGame()
    expect(previousDeal(game.getState())).toBe('x')
    expect(stats.getState().gamesPlayed).toBe(0)
  })

  it('ignores a damaged or missing value', async () => {
    for (const previousSeed of [undefined, 42, '', 'x'.repeat(10_000)]) {
      save('solitaire-game', { ...almostWon(), previousSeed }, 5)
      const { game, previousDeal } = await load()
      expect(previousDeal(game.getState())).toBeNull()
      expect(game.getState().moveCount).toBe(90)
    }
  })
})

describe('seeds from links', () => {
  it('accepts short text and nothing else', async () => {
    const { readSeed } = await import('../validation')
    expect(readSeed('bench-1')).toBe('bench-1')
    for (const bad of [null, '', '   ', 'x'.repeat(65), 7]) expect(readSeed(bad)).toBeNull()
  })
})
