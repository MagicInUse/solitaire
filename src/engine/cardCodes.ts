/**
 * @module engine/cardCodes
 * Compact card numbers for the search worker: 1-52, with 0 for a card whose
 * face the player has not seen.
 */
import type { Card, Suit } from '../types/cards'
import { canPlaceOnFoundation, canPlaceOnTableau } from './rules'

const SUITS: Suit[] = ['hearts', 'diamonds', 'clubs', 'spades']
const CARDS: Card[] = SUITS.flatMap(suit =>
  Array.from({ length: 13 }, (_, i): Card => ({
    id: `${suit}-${i + 1}`, suit, rank: (i + 1) as Card['rank'], faceUp: true,
  })),
)

export function cardCode(card: Pick<Card, 'suit' | 'rank'>): number {
  return SUITS.indexOf(card.suit) * 13 + card.rank
}

/** The face behind a code; only call it for a card the player has seen. */
export const cardOf = (code: number) => CARDS[code - 1]
export const rankOf = (code: number) => code === 0 ? 0 : (code - 1) % 13 + 1
export const suitOf = (code: number) => Math.floor((code - 1) / 13)
export const isRed = (code: number) => code <= 26

// Placement tables are compiled from the rulebook, not a second set of rules.
const TABLEAU = CARDS.map(c => [
  canPlaceOnTableau(c, []),
  ...CARDS.map(top => canPlaceOnTableau(c, [top])),
])
const FOUNDATION = CARDS.map(c => [
  canPlaceOnFoundation(c, []),
  ...CARDS.map(top => canPlaceOnFoundation(c, [top])),
])

/** `top` is 0 for an empty pile. */
export const fitsTableau = (code: number, top: number) => TABLEAU[code - 1][top]
export const fitsFoundation = (code: number, top: number) => FOUNDATION[code - 1][top]

export const foundationTotal = (foundations: number[]) =>
  foundations.reduce((total, top) => total + rankOf(top), 0)

/**
 * A card is safe on its foundation when nothing still in play could need it as
 * a landing spot: both opposite-colour foundations are at most one rank behind.
 */
export function isSafeOnFoundation(code: number, foundations: number[]): boolean {
  if (rankOf(code) <= 2) return true
  return foundations.filter(top =>
    top && isRed(top) !== isRed(code) && rankOf(top) >= rankOf(code) - 1).length === 2
}
