/**
 * @module useStatusStore
 * One place for everything the game says. `say` is for screen readers only;
 * `show` also puts the message on screen.
 */
import { create } from 'zustand'
import { useGameStore } from './useGameStore'

interface Toast {
  id: number
  text: string
  /** Stays until the board changes instead of fading after a few seconds. */
  sticky: boolean
  /** The point in the game it was about; anything later makes it stale. */
  dealId: number
  action: number
}

interface ShowOptions {
  /** Keep it on screen until the board changes. */
  sticky?: boolean
  /** What screen readers hear, when that differs from the text on screen. */
  spoken?: string
}

interface StatusStore {
  spoken: { id: number; text: string }
  toast: Toast | null
  say: (text: string) => void
  show: (text: string, options?: ShowOptions) => void
  hide: () => void
}

export const useStatusStore = create<StatusStore>()((set, get) => ({
  spoken: { id: 0, text: '' },
  toast: null,
  say(text) { set({ spoken: { id: get().spoken.id + 1, text } }) },
  show(text, { sticky = false, spoken = text } = {}) {
    const { dealId, moveLog } = useGameStore.getState()
    get().say(spoken)
    set({ toast: { id: get().spoken.id, text, sticky, dealId, action: moveLog.length } })
  },
  hide() { set({ toast: null }) },
}))

export const say = (text: string) => useStatusStore.getState().say(text)
export const show = (text: string, options?: ShowOptions) => useStatusStore.getState().show(text, options)
