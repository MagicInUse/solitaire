import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useGameStore } from '../store/useGameStore'
import { useStatusStore } from '../store/useStatusStore'

const FADE_AFTER_MS = 6000

/** The one place on screen where the game explains itself. */
export function StatusLine({ className }: { className: string }) {
  const toast = useStatusStore(s => s.toast)
  const action = useGameStore(s => s.moveLog.length)
  const dealId = useGameStore(s => s.dealId)
  const current = toast && toast.dealId === dealId && toast.action === action ? toast : null

  useEffect(() => {
    if (!current || current.sticky) return
    const timer = setTimeout(() => useStatusStore.getState().hide(), FADE_AFTER_MS)
    return () => clearTimeout(timer)
  }, [current])

  // LiveRegion reads it out; this copy is only for the eyes.
  return <p className={className} aria-hidden="true" data-drop-block>{current?.text}</p>
}

/** Speaks everything the game says. Outside #root, so an open dialog does not silence it. */
export function LiveRegion() {
  const { id, text } = useStatusStore(s => s.spoken)
  // Alternating a trailing space makes screen readers repeat an identical message.
  return createPortal(
    <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">{text}{id % 2 ? '\u00A0' : ''}</div>,
    document.body,
  )
}
