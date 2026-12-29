/**
 * @module deviceMatrix.test
 * How the board fits real screens: cards as large as the screen allows, room
 * for the controls, and every legal column fully on the board.
 */

import { describe, it, expect } from 'vitest'
import { computeLayout, MAX_SCALE, PHONE_BAR_H, PHONE_RAIL_W, PHONE_STATUS_H } from '../useGameScale'
import { computeColumnOffsets } from '../../utils/layout'
import {
  CARD_W, CARD_H, FACEUP_OFFSET, FACEDOWN_OFFSET, HUD_H, GAP, STATUS_H, MIN_FACEUP_OFFSET, PADDING,
  TABLEAU_TOP, TABLEAU_TOP_PHONE,
} from '../../constants/canvas'
import type { Card, Pile } from '../../types/cards'

/** CSS pixels, with the card width the layout before this one gave each screen. */
const DEVICES: { name: string; w: number; h: number; cardBefore: number }[] = [
  { name: 'iPhone SE (1st gen)',        w: 320,  h: 568,  cardBefore: 32 },
  { name: 'iPhone SE landscape',        w: 667,  h: 375,  cardBefore: 38 },
  { name: 'iPhone 14',                  w: 390,  h: 844,  cardBefore: 48 },
  { name: 'iPhone 14 Pro landscape',    w: 852,  h: 393,  cardBefore: 40 },
  { name: 'iPhone 14 Pro Max landscape',w: 932,  h: 430,  cardBefore: 45 },
  { name: 'iPad Mini',                  w: 768,  h: 1024, cardBefore: 66 },
  { name: 'iPad Mini landscape',        w: 1024, h: 768,  cardBefore: 95 },
  { name: 'iPad Pro 12.9',              w: 1024, h: 1366, cardBefore: 87 },
  { name: 'iPad Pro 12.9 landscape',    w: 1366, h: 1024, cardBefore: 120 },
  { name: 'Laptop 1440 × 900',          w: 1440, h: 900,  cardBefore: 111 },
  { name: 'Desktop 1920 × 1080',        w: 1920, h: 1080, cardBefore: 120 },
]

function buildColumn(faceDown: number, faceUp: number): Pile {
  return [
    ...Array.from({ length: faceDown }, (_, i): Card => ({ id: `fd-${i}`, suit: 'spades', rank: 2, faceUp: false })),
    ...Array.from({ length: faceUp }, (_, i): Card =>
      ({ id: `fu-${i}`, suit: 'hearts', rank: 13 - i as Card['rank'], faceUp: true })),
  ]
}

describe.each(DEVICES)('$name ($w × $h)', ({ w, h, cardBefore }) => {
  const view = computeLayout(w, h)

  it('keeps the board and the controls on screen, side by side', () => {
    const portrait = h > w
    expect(view.layout).toBe(portrait ? 'portrait' : 'landscape')
    const reservedW = view.isPhone && !portrait ? PHONE_RAIL_W : 0
    const reservedH = view.isPhone && portrait ? PHONE_BAR_H + PHONE_STATUS_H : 0
    expect(view.canvasW * view.scale + reservedW).toBeLessThanOrEqual(w + 0.001)
    expect(view.canvasH * view.scale + reservedH).toBeLessThanOrEqual(h + 0.001)
    expect(view.scale).toBeLessThanOrEqual(MAX_SCALE)
  })

  it('never shows smaller cards than before', () => {
    expect(Math.round(CARD_W * view.scale)).toBeGreaterThanOrEqual(cardBefore)
  })

  it('fits the longest legal column, King to Ace on six hidden cards', () => {
    const { fuOffset, fdOffset } = computeColumnOffsets(buildColumn(6, 13), view.tableauH)
    expect(6 * fdOffset + 12 * fuOffset + CARD_H).toBeLessThanOrEqual(view.tableauH + 0.001)
    expect(fuOffset).toBeGreaterThanOrEqual(MIN_FACEUP_OFFSET)
    expect(fdOffset).toBeGreaterThanOrEqual(0)
  })
})

describe('layout', () => {
  it('fills the width of a phone held upright', () => {
    const { scale, canvasW } = computeLayout(390, 844)
    expect(scale * canvasW).toBeCloseTo(390)
  })
  it('moves the score, buttons and messages off the board on phones', () => {
    expect(computeLayout(390, 844).isPhone).toBe(true)
    expect(computeLayout(1440, 900).isPhone).toBe(false)
    expect(TABLEAU_TOP - TABLEAU_TOP_PHONE).toBe(HUD_H + GAP + STATUS_H + GAP)
  })
  it('gives columns whatever height is left over', () => {
    const { canvasH, tableauH } = computeLayout(1920, 1080)
    expect(canvasH).toBeCloseTo(1080 / MAX_SCALE)
    expect(tableauH).toBeCloseTo(canvasH - TABLEAU_TOP - PADDING)
  })
  it('squeezes only columns that would overflow', () => {
    const { tableauH } = computeLayout(1440, 900)
    expect(computeColumnOffsets(buildColumn(0, 4), tableauH)).toEqual({ fuOffset: FACEUP_OFFSET, fdOffset: FACEDOWN_OFFSET })
    expect(computeColumnOffsets(buildColumn(6, 7), tableauH).fuOffset).toBeLessThan(FACEUP_OFFSET)
  })
})
