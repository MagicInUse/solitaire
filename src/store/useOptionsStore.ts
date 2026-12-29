/**
 * @module useOptionsStore
 * Persisted Zustand store for all player-configurable game settings.
 *
 * Stored in `localStorage` under `"solitaire-options"` (v4).
 */

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { GameOptions, DrawMode, DeckLocation, ScoringMode, AISpeed, InteractionMode, ColorScheme } from '../types/options'
import { DEFAULT_OPTIONS } from '../types/options'
import { safeStorage } from './safeStorage'
import { readOptions } from './validation'

interface OptionsStore extends GameOptions {
  setDrawMode: (mode: DrawMode) => void
  setDeckLocation: (loc: DeckLocation) => void
  setCardBackId: (id: string) => void
  setAnimationsEnabled: (v: boolean) => void
  setStockRecycles: (v: number | 'unlimited') => void
  setUndoLimit: (v: number | 'unlimited') => void
  setHintsEnabled: (v: boolean) => void
  setScoringMode: (v: ScoringMode) => void
  setAiSpeed: (v: AISpeed) => void
  setShowAI4ME: (v: boolean) => void
  setInteractionMode: (v: InteractionMode) => void
  setSelectAndPlaceEnabled: (v: boolean) => void
  setHighlightLegalTargets: (v: boolean) => void
  setHighContrastCards: (v: boolean) => void
  setColorScheme: (v: ColorScheme) => void
}

export const useOptionsStore = create<OptionsStore>()(
  persist(
    (set) => ({
      ...DEFAULT_OPTIONS,
      setDrawMode:           (drawMode)           => set({ drawMode }),
      setDeckLocation:       (deckLocation)       => set({ deckLocation }),
      setCardBackId:         (cardBackId)         => set({ cardBackId }),
      setAnimationsEnabled:  (animationsEnabled)  => set({ animationsEnabled }),
      setStockRecycles:      (stockRecycles)      => set({ stockRecycles }),
      setUndoLimit:          (undoLimit)          => set({ undoLimit }),
      setHintsEnabled:       (hintsEnabled)       => set({ hintsEnabled }),
      setScoringMode:        (scoringMode)        => set({ scoringMode }),
      setAiSpeed:            (aiSpeed)            => set({ aiSpeed }),
      setShowAI4ME:          (showAI4ME)          => set({ showAI4ME }),
      setInteractionMode:    (interactionMode)    => set({ interactionMode }),
      setSelectAndPlaceEnabled: (selectAndPlaceEnabled) => set({ selectAndPlaceEnabled }),
      setHighlightLegalTargets: (highlightLegalTargets) => set({ highlightLegalTargets }),
      setHighContrastCards: (highContrastCards) => set({ highContrastCards }),
      setColorScheme:        (colorScheme)        => set({ colorScheme }),
    }),
    {
      name: 'solitaire-options',
      version: 4,
      storage: safeStorage<GameOptions>(),
      partialize: options => readOptions(options),
      // v1 → v2: introduce interactionMode. Existing installs adopt the new
      // single-tap default (the previous implicit behaviour was double-tap,
      // but single-tap is the new product default for everyone).
      // v2 → v3: introduce colorScheme. Existing installs default to 'standard'.
      // v3 -> v4: selection, destination guidance and readable cards default off.
      migrate: (persisted, version) => {
        const state = (persisted ?? {}) as Partial<GameOptions>
        if (version < 2 && state.interactionMode === undefined) {
          state.interactionMode = DEFAULT_OPTIONS.interactionMode
        }
        if (version < 3 && state.colorScheme === undefined) {
          state.colorScheme = DEFAULT_OPTIONS.colorScheme
        }
        return { ...DEFAULT_OPTIONS, ...state }
      },
      merge: (persisted, current) => ({ ...current, ...readOptions(persisted) }),
    }
  )
)
