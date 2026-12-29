/**
 * @module store/safeStorage
 * localStorage that never throws. Browsers block it in some private modes and
 * refuse writes when it is full; the game should carry on unsaved instead of
 * failing in the middle of a move.
 */
import { createJSONStorage, type StateStorage } from 'zustand/middleware'

let warned = false
function report(error: unknown) {
  if (warned) return
  warned = true
  console.warn('Saving is unavailable; this session will not be remembered.', error)
}

const storage: StateStorage = {
  getItem(name) {
    try {
      const value = localStorage.getItem(name)
      if (value !== null) JSON.parse(value) // Unreadable data counts as no data.
      return value
    } catch (error) {
      report(error)
      return null
    }
  },
  setItem(name, value) {
    try { localStorage.setItem(name, value) } catch (error) { report(error) }
  },
  removeItem(name) {
    try { localStorage.removeItem(name) } catch (error) { report(error) }
  },
}

export const safeStorage = <T>() => createJSONStorage<T>(() => storage)
