import { useState, useEffect } from 'react'
import {
  CANVAS_H, CANVAS_W_LANDSCAPE, CANVAS_W_PORTRAIT, GAP, GAP_LANDSCAPE, PADDING, TABLEAU_TOP, TABLEAU_TOP_PHONE,
} from '../constants/canvas'

/**
 * Cards stop growing here, so the board stays a comfortable size on large
 * screens: 120 px wide cards, with felt around the board.
 */
export const MAX_SCALE = 2.5

/** Held upright: a message line and a button bar sit below the board. */
export const PHONE_BAR_H = 64
export const PHONE_STATUS_H = 40
/** Held sideways: score, buttons and messages sit in a rail beside the board. */
export const PHONE_RAIL_W = 152

export type GameLayoutMode = 'portrait' | 'landscape'

export interface GameLayout {
  /** Uniform CSS scale factor, capped at {@link MAX_SCALE}. */
  scale: number
  layout: GameLayoutMode
  isPhone: boolean
  /** Logical size of the canvas before scaling. */
  canvasW: number
  canvasH: number
  /** Logical gap between columns. */
  gap: number
  /** Logical height left for the columns. */
  tableauH: number
}

/**
 * Fits the board to a viewport.
 *
 * Takes measured dimensions instead of reading `window.innerWidth/innerHeight`:
 * iOS Safari can report the old size while the device is being turned.
 */
export function computeLayout(w: number, h: number): GameLayout {
  const isPhone = w < 768 || (w <= 960 && h <= 500)
  const layout: GameLayoutMode = h > w ? 'portrait' : 'landscape'
  const portrait = layout === 'portrait'
  const roomW = Math.max(1, w - (isPhone && !portrait ? PHONE_RAIL_W : 0))
  const roomH = Math.max(1, h - (isPhone && portrait ? PHONE_BAR_H + PHONE_STATUS_H : 0))
  const canvasW = portrait ? CANVAS_W_PORTRAIT : CANVAS_W_LANDSCAPE
  const { min, max } = CANVAS_H[portrait ? 'portrait' : isPhone ? 'landscapePhone' : 'landscape']
  const scale = Math.min(roomW / canvasW, roomH / min, MAX_SCALE)
  const canvasH = Math.min(max, Math.max(min, roomH / scale))
  return {
    scale, layout, isPhone, canvasW, canvasH,
    gap: portrait ? GAP : GAP_LANDSCAPE,
    tableauH: canvasH - (isPhone ? TABLEAU_TOP_PHONE : TABLEAU_TOP) - PADDING,
  }
}

/** Read the committed rendered dimensions of <html> — reliable on iOS during rotation.
 *  Subtracts computed padding (env safe-area-inset-*) so the returned size
 *  matches the content box that ResizeObserver.contentRect reports, keeping
 *  the initial scale consistent with all subsequent recalculations. */
function getDocumentDimensions(): [number, number] {
  const el = document.documentElement
  const cs = getComputedStyle(el)
  const w = el.clientWidth
    - (parseFloat(cs.paddingLeft)   || 0)
    - (parseFloat(cs.paddingRight)  || 0)
  const h = el.clientHeight
    - (parseFloat(cs.paddingTop)    || 0)
    - (parseFloat(cs.paddingBottom) || 0)
  return [w, h]
}

/**
 * The current {@link GameLayout}, recalculated whenever the viewport changes.
 *
 * Two complementary listeners keep iOS orientation changes covered:
 * - **ResizeObserver** on `<html>`: primary trigger; uses `entry.contentRect`
 *   so the dimensions come from the observer callback, not a separate
 *   `window.innerWidth` read that may still be stale.
 * - **`orientationchange`** (debounced 150 ms): secondary safety-net for
 *   browsers where the ResizeObserver fires before the layout has settled.
 */
export function useGameScale(): GameLayout {
  const [gameLayout, setGameLayout] = useState<GameLayout>(() => computeLayout(...getDocumentDimensions()))

  useEffect(() => {
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (entry) setGameLayout(computeLayout(entry.contentRect.width, entry.contentRect.height))
    })
    ro.observe(document.documentElement)

    let orientationTimer: ReturnType<typeof setTimeout>
    const handleOrientationChange = () => {
      clearTimeout(orientationTimer)
      orientationTimer = setTimeout(() => setGameLayout(computeLayout(...getDocumentDimensions())), 150)
    }
    window.addEventListener('orientationchange', handleOrientationChange)

    return () => {
      ro.disconnect()
      window.removeEventListener('orientationchange', handleOrientationChange)
      clearTimeout(orientationTimer)
    }
  }, [])

  return gameLayout
}
