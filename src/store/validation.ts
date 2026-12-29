/**
 * @module store/validation
 * Checks everything read back from localStorage. Saved data can be edited, cut
 * short, or written by another version, and one bad value used to leave the
 * page blank on every visit. Anything that does not hold up falls back to a
 * default; the rest is kept.
 */
import type { Card, GameState, Pile, Rank, Suit } from '../types/cards'
import type { LoggedAction } from '../engine/gameActions'
import { CARD_BACKS } from '../utils/cardBacks'
import { DEFAULT_OPTIONS, rulesFrom, type GameOptions, type GameRules } from '../types/options'
import { INITIAL_STATS, type GameStats, type LeaderboardEntry } from '../types/stats'

type Fields = Record<string, unknown>
const isObject = (value: unknown): value is Fields => typeof value === 'object' && value !== null
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0
const countOr = (value: unknown, fallback: number) => isCount(value) ? value : fallback
const oneOf = <T>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? value as T : fallback

const SUITS: readonly Suit[] = ['hearts', 'diamonds', 'clubs', 'spades']

// ─── Board ───────────────────────────────────────────────────────────────────

function readPile(value: unknown): Pile | null {
  if (!Array.isArray(value)) return null
  const pile: Pile = []
  for (const card of value as unknown[]) {
    if (!isObject(card) || typeof card.faceUp !== 'boolean') return null
    const { suit, rank } = card
    if (!SUITS.includes(suit as Suit) || !isCount(rank) || rank < 1 || rank > 13) return null
    if (card.id !== `${suit as Suit}-${rank}`) return null
    pile.push({ id: card.id, suit: suit as Suit, rank: rank as Rank, faceUp: card.faceUp } satisfies Card)
  }
  return pile
}

/** A complete 52-card board in a shape the rules allow, or null. */
export function readBoard(value: unknown): GameState | null {
  if (!isObject(value) || !Array.isArray(value.foundations) || !Array.isArray(value.tableau)) return null
  if (value.foundations.length !== 4 || value.tableau.length !== 7) return null
  const stock = readPile(value.stock)
  const waste = readPile(value.waste)
  const foundations = value.foundations.map(readPile)
  const tableau = value.tableau.map(readPile)
  if (!stock || !waste || foundations.includes(null) || tableau.includes(null)) return null
  const board = { stock, waste, foundations, tableau } as GameState
  const cards = [stock, waste, ...board.foundations, ...board.tableau].flat()
  if (cards.length !== 52 || new Set(cards.map(card => card.id)).size !== 52) return null
  if (!waste.every(card => card.faceUp)) return null
  const builtUp = board.foundations.every(pile =>
    pile.every((card, i) => card.faceUp && card.rank === i + 1 && card.suit === pile[0].suit))
  const hiddenFirst = board.tableau.every(pile =>
    pile.every((card, i) => i === 0 || card.faceUp || !pile[i - 1].faceUp))
  return builtUp && hiddenFirst ? board : null
}

export function readMoveLog(value: unknown): LoggedAction[] {
  if (!Array.isArray(value)) return []
  const known = value.every((action: unknown) => {
    if (!isObject(action)) return false
    switch (action.type) {
      case 'draw': return action.drawMode === 1 || action.drawMode === 3
      case 'recycle': case 'undo': return true
      case 'flip': return isCount(action.colIndex) && action.colIndex < 7
      case 'move': {
        const slots = { tableau: 7, foundation: 4 }
        const { fromType, fromIndex, toType, toIndex, cardIndex } = action
        const from = fromType === 'waste' ||
          ((fromType === 'tableau' || fromType === 'foundation') && isCount(fromIndex) && fromIndex < slots[fromType])
        return from && isCount(cardIndex) && isCount(toIndex) &&
          (toType === 'tableau' || toType === 'foundation') && toIndex < slots[toType]
      }
      default: return false
    }
  })
  return known ? value as LoggedAction[] : []
}

export const MAX_SEED_LENGTH = 64

/** Seeds come from links and saved games, so they are length-capped before use. */
export function readSeed(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= MAX_SEED_LENGTH ? value : null
}

// ─── Options ─────────────────────────────────────────────────────────────────

const limit = (value: unknown, fallback: number | 'unlimited'): number | 'unlimited' =>
  value === 'unlimited' || (isCount(value) && value <= 99) ? value : fallback

export function readRules(value: unknown, fallback: GameRules): GameRules {
  if (!isObject(value)) return rulesFrom(fallback)
  return {
    drawMode: oneOf(value.drawMode, [1, 3] as const, fallback.drawMode),
    stockRecycles: limit(value.stockRecycles, fallback.stockRecycles),
    undoLimit: limit(value.undoLimit, fallback.undoLimit),
    scoringMode: oneOf(value.scoringMode, ['standard', 'vegas', 'casual'] as const, fallback.scoringMode),
  }
}

export function readOptions(value: unknown): GameOptions {
  const saved = isObject(value) ? value : {}
  const flag = (key: keyof GameOptions) =>
    typeof saved[key] === 'boolean' ? saved[key] : DEFAULT_OPTIONS[key] as boolean
  return {
    ...readRules(saved, DEFAULT_OPTIONS),
    deckLocation: oneOf(saved.deckLocation, ['left', 'right'] as const, DEFAULT_OPTIONS.deckLocation),
    cardBackId: oneOf(saved.cardBackId, CARD_BACKS.map(back => back.id), DEFAULT_OPTIONS.cardBackId),
    aiSpeed: oneOf(saved.aiSpeed, ['slow', 'normal', 'fast'] as const, DEFAULT_OPTIONS.aiSpeed),
    interactionMode: oneOf(saved.interactionMode, ['single-tap', 'double-tap'] as const, DEFAULT_OPTIONS.interactionMode),
    colorScheme: oneOf(saved.colorScheme, ['standard', 'dark', 'cosmic'] as const, DEFAULT_OPTIONS.colorScheme),
    animationsEnabled: flag('animationsEnabled'),
    hintsEnabled: flag('hintsEnabled'),
    showAI4ME: flag('showAI4ME'),
    selectAndPlaceEnabled: flag('selectAndPlaceEnabled'),
    highlightLegalTargets: flag('highlightLegalTargets'),
    highContrastCards: flag('highContrastCards'),
  }
}

// ─── Stats ───────────────────────────────────────────────────────────────────

function readEntry(value: unknown): LeaderboardEntry[] {
  if (!isObject(value) || typeof value.date !== 'string' || Number.isNaN(Date.parse(value.date))) return []
  if (typeof value.score !== 'number' || !Number.isFinite(value.score)) return []
  // A win takes time. Zero-second rows were written when a finished game was reloaded.
  if (!isCount(value.timeSeconds) || value.timeSeconds === 0) return []
  return [{
    id: typeof value.id === 'string' ? value.id : `${value.date}-${value.score}`,
    date: value.date,
    drawMode: oneOf(value.drawMode, [1, 3] as const, 1),
    scoringMode: oneOf(value.scoringMode, ['standard', 'vegas'] as const, 'standard'),
    timeSeconds: value.timeSeconds,
    moves: countOr(value.moves, 0),
    score: value.score,
    undosUsed: countOr(value.undosUsed, 0),
  }]
}

export function readStats(value: unknown): GameStats {
  if (!isObject(value)) return INITIAL_STATS
  const gamesWon = countOr(value.gamesWon, 0)
  const currentStreak = countOr(value.currentStreak, 0)
  return {
    // The very first deal used to go uncounted, which could leave more wins than games.
    gamesPlayed: Math.max(countOr(value.gamesPlayed, 0), gamesWon),
    gamesWon,
    currentStreak,
    bestStreak: Math.max(countOr(value.bestStreak, 0), currentStreak),
    bestTimeSeconds: isCount(value.bestTimeSeconds) && value.bestTimeSeconds > 0 ? value.bestTimeSeconds : null,
    bestScore: typeof value.bestScore === 'number' && Number.isFinite(value.bestScore) ? value.bestScore : null,
    leaderboard: Array.isArray(value.leaderboard) ? value.leaderboard.flatMap(readEntry) : [],
  }
}
