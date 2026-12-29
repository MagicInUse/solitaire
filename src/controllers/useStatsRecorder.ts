/**
 * @module controllers/useStatsRecorder
 * Adds a won game to the stats, exactly once, even across reloads. Games that
 * AI4ME played part of are the player's to enjoy but not to score.
 */
import { useEffect } from 'react'
import { useGameStore }  from '../store/useGameStore'
import { useStatsStore } from '../store/useStatsStore'
import { finalScore } from '../utils/scoring'

export function useStatsRecorder(): void {
  const won = useGameStore((s) => s.won)
  const resultRecorded = useGameStore((s) => s.resultRecorded)

  // Declared after the timer in GameBoard, so the clock has been saved by now.
  useEffect(() => {
    if (!won || resultRecorded) return
    const game = useGameStore.getState()
    if (game.resultRecorded) return
    game.markResultRecorded()
    if (game.autoPlayed) return
    useStatsStore.getState().recordWin({
      drawMode:      game.rules.drawMode,
      scoringMode:   game.rules.scoringMode,
      timeSeconds:   game.elapsedSeconds,
      moves:         game.moveCount,
      score:         finalScore(game),
      undosUsed:     game.undosUsed,
      alreadyPlayed: game.countedAtDeal,
    })
  }, [won, resultRecorded])
}
