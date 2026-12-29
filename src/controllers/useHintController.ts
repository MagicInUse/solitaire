import { useEffect, useState } from 'react'
import { useGameStore } from '../store/useGameStore'
import { show } from '../store/useStatusStore'
import { describeHint } from './describeHint'
import type { BoardAnalysis } from './useBoardAnalysis'

const SEARCHING = 'Looking for a move…'

/** Hints and Auto Play recommend the first step of the same visible-card plan. */
export function useHintController(analysis: BoardAnalysis) {
  const activeHint = useGameStore(s => s.activeHint)
  const position = useGameStore(s => `${s.dealId}:${s.moveLog.length}`)
  const [stockHintAt, setStockHintAt] = useState<string | null>(null)
  /** Asked for while the search was still running; answered as soon as it is ready. */
  const [waitingAt, setWaitingAt] = useState<string | null>(null)
  const waiting = waitingAt === position

  function giveHint() {
    const { setActiveHint } = useGameStore.getState()
    setActiveHint(null)
    setStockHintAt(null)
    const { status, result, input } = analysis
    if (status === 'error') show('Hints are not working right now. Make a move or reload to try again.')
    else if (!result || !input) return
    else if (result.status === 'no-progress') show('No move left gains anything. Undo, or start a new game.', { sticky: true })
    else if (result.status === 'unknown') show('No clear move found. This one is too tangled to be sure either way.', { sticky: true })
    else if (result.plan.length) {
      const step = result.plan[0]
      if (step.kind === 'move') setActiveHint(step.move)
      else setStockHintAt(position)
      const { shown, spoken } = describeHint(input, result)
      show(shown, { spoken, sticky: true })
    }
  }

  function handleHint() {
    if (analysis.status === 'paused') return
    if (analysis.status === 'pending') {
      setWaitingAt(position)
      show(SEARCHING, { sticky: true })
      return
    }
    giveHint()
  }

  const settled = analysis.status === 'ready' || analysis.status === 'error'
  useEffect(() => {
    if (!waiting || !settled) return
    const frame = requestAnimationFrame(() => { setWaitingAt(null); giveHint() })
    return () => cancelAnimationFrame(frame)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, settled])

  return { handleHint, stockHinted: stockHintAt === position && !activeHint }
}
