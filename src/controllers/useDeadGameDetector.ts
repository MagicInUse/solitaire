import { useState } from 'react'
import { useGameStore } from '../store/useGameStore'
import type { BoardAnalysis } from './useBoardAnalysis'

/**
 * Whether to tell the player that no progress is left. Only an exhaustive
 * search of the visible cards may say so.
 *
 * Once waved away, it stays quiet while the player looks around or steps back,
 * and speaks up again only after the game has been playable in between.
 */
export function useDeadGameDetector(analysis: BoardAnalysis): { deadGame: boolean; dismissDeadGame: () => void } {
  const dealId = useGameStore(s => s.dealId)
  const [quietDeal, setQuietDeal] = useState<number | null>(null)
  const status = analysis.status === 'ready' ? analysis.result?.status : undefined
  if (quietDeal !== null && (status === 'found' || status === 'won')) setQuietDeal(null)
  return {
    deadGame: status === 'no-progress' && quietDeal !== dealId,
    dismissDeadGame: () => setQuietDeal(dealId),
  }
}
