/**
 * @module canvas
 * Fixed design-canvas dimensions and layout constants.
 *
 * All values are logical pixels. A CSS `transform: scale()` fits the canvas to
 * the screen at runtime (see useGameScale). The canvas has a fixed width per
 * orientation; its height grows to use whatever room the screen has left, so
 * cards are as large as the width allows and long columns get more space.
 */

// ─── Design canvas ────────────────────────────────────────────────────────────

/** Portrait width: 7 columns + 6 gaps + padding, edge to edge. */
export const CANVAS_W_PORTRAIT = 390
/** Landscape width: the same columns with roomier 18 px gaps. */
export const CANVAS_W_LANDSCAPE = 462

/** The least height a board needs, and the most it is given, per screen shape. */
export const CANVAS_H = {
  portrait:       { min: 500, max: 750 },
  landscape:      { min: 390, max: 500 },
  /** Phones show score and buttons beside the board, so it needs less height. */
  landscapePhone: { min: 340, max: 500 },
} as const

// ─── Card dimensions (standard playing card ratio 1 : 1.396) ─────────────────

/** Card width in logical pixels. */
export const CARD_W = 48
/** Card height in logical pixels (ratio 1 : 1.396). */
export const CARD_H = 67

// ─── Spacing ──────────────────────────────────────────────────────────────────
// Portrait:  9*2 + 7*48 + 6*6  = 390
// Landscape: 9*2 + 7*48 + 6*18 = 462

/** Outer padding on all edges of the canvas. */
export const PADDING = 9
/** Gap between rows, and between columns in portrait. */
export const GAP     = 6
/** Gap between columns in landscape. */
export const GAP_LANDSCAPE = 18
/** Horizontal pixel offset between fanned waste cards (draw-3 fan). */
export const FAN_OFFSET = 14

// ─── Tableau card overlap ─────────────────────────────────────────────────────

/** Pixel offset between face-down cards — tight, only the back pattern shows. */
export const FACEDOWN_OFFSET     = 18
/** Pixel offset between face-up cards — wide enough to read rank + suit corner. */
export const FACEUP_OFFSET       = 34
/** Absolute minimum face-down offset for extreme stacks. */
export const MIN_FACEDOWN_OFFSET =  8
/** Absolute minimum face-up offset; 9 px corner font remains readable. */
export const MIN_FACEUP_OFFSET   = 12

// ─── Tableau area geometry ────────────────────────────────────────────────────
// Used by the compression utility to know how much vertical space is available.

/** Height of the HUD row (timer · score · moves · undo/hint buttons). */
export const HUD_H = 26
/** Height of the message line below the HUD. */
export const STATUS_H = 14

/** Where the columns start on phones, whose HUD and messages sit off the canvas. */
export const TABLEAU_TOP_PHONE = PADDING + CARD_H + GAP
/** Where the columns start everywhere else. */
export const TABLEAU_TOP = TABLEAU_TOP_PHONE + HUD_H + GAP + STATUS_H + GAP
