import { useState } from 'react'
import { X } from 'lucide-react'
import { isInProgress, useGameStore } from '../store/useGameStore'

/**
 * Offers a waiting update between games. During a game the menu mentions it
 * instead, so a long game never hides it for good.
 */
export function UpdateBanner({ onUpdate }: { onUpdate: () => void }) {
  const playing = useGameStore(isInProgress)
  const [dismissed, setDismissed] = useState(false)
  if (playing || dismissed) return null

  return (
    <div role="region" aria-label="Update" className="update-banner fixed left-1/2 -translate-x-1/2 z-40 flex items-center gap-1 pl-4 rounded-lg bg-black/90 text-white text-[14px] font-semibold whitespace-nowrap">
      Update available
      <button type="button" className="min-h-11 px-3 underline cursor-pointer" onClick={onUpdate}>Reload</button>
      <button type="button" aria-label="Not now" className="icon-button" onClick={() => setDismissed(true)}>
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  )
}
