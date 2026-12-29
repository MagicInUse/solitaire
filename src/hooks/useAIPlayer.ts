import { useEffect, useRef, useState } from 'react'
import type React from 'react'
import { recyclesLeft, useGameStore } from '../store/useGameStore'
import { useOptionsStore } from '../store/useOptionsStore'
import { isLegalPlanAction } from '../engine/analysis'
import { describeAction } from '../controllers/describeHint'
import type { BoardAnalysis } from '../controllers/useBoardAnalysis'
import { say, show } from '../store/useStatusStore'

const SPEED_CONFIG = {
  slow: { execDelay: 900, showHint: true },
  normal: { execDelay: 500, showHint: true },
  fast: { execDelay: 200, showHint: false },
}

export interface AutoPlaySwitch {
  isAIPlaying: boolean
  setIsAIPlaying: React.Dispatch<React.SetStateAction<boolean>>
}

/** Whether AI4ME is on. It belongs to one deal, so a new game starts with it off. */
export function useAutoPlaySwitch(): AutoPlaySwitch {
  const dealId = useGameStore(s => s.dealId)
  const [playing, setPlaying] = useState<{ dealId: number; enabled: boolean } | null>(null)
  return {
    isAIPlaying: playing?.dealId === dealId && playing.enabled,
    setIsAIPlaying: value => setPlaying(current => {
      const active = current?.dealId === dealId && current.enabled
      return { dealId, enabled: typeof value === 'function' ? value(active) : value }
    }),
  }
}

/**
 * Decisions are supplied by the shared worker; this hook only schedules legal actions.
 *
 * @param paused - A menu or dialog is open: hold still, and carry on once it closes.
 */
export function useAIPlayer(analysis: BoardAnalysis, paused: boolean, { isAIPlaying, setIsAIPlaying }: AutoPlaySwitch): void {
  const dealId = useGameStore(s => s.dealId)
  const turnOff = useRef(() => setIsAIPlaying(false))
  useEffect(() => { turnOff.current = () => setIsAIPlaying(false) })
  const won = useGameStore(s => s.won)
  const isDealing = useGameStore(s => s.isDealing)
  const aiSpeed = useOptionsStore(s => s.aiSpeed)
  const showAI4ME = useOptionsStore(s => s.showAI4ME)

  useEffect(() => {
    if (!isAIPlaying) return
    const stop = (reason?: string) => {
      const timer = setTimeout(() => {
        turnOff.current()
        if (reason) show(`AI4ME stopped. ${reason}`, { sticky: true })
      }, 0)
      return () => clearTimeout(timer)
    }
    if (won || !showAI4ME) return stop()
    if (paused || isDealing || analysis.status === 'paused') return
    if (analysis.status === 'error') return stop('Something went wrong while planning the next move.')
    if (analysis.status !== 'ready' || !analysis.input || !analysis.result) return
    const { input, result } = analysis
    if (result.status === 'unknown') return stop('This one is too tangled to be sure of a good move.')
    if (result.status === 'no-progress') return stop('No move left gains anything.')
    const action = result.plan[0]
    if (!action) return stop()
    if (!isLegalPlanAction(input, action)) {
      console.error('Analysis returned an illegal action', action)
      return stop()
    }
    const source = useGameStore.getState()
    const cfg = SPEED_CONFIG[aiSpeed]
    const highlight = cfg.showHint && action.kind === 'move'
      ? setTimeout(() => source.setActiveHint(action.move), 0) : undefined
    const timer = setTimeout(() => {
      const live = useGameStore.getState()
      if (live.dealId !== dealId || live.stock !== source.stock || live.waste !== source.waste ||
        live.tableau !== source.tableau || live.foundations !== source.foundations ||
        live.rules.drawMode !== input.drawMode || recyclesLeft(live) !== input.recyclesRemaining) return
      live.markAutoPlayed()
      if (action.kind === 'move') {
        live.moveCards(action.move)
        if (action.move.fromType === 'tableau') live.flipTableauTop(action.move.fromIndex!)
      } else if (action.kind === 'draw') live.drawFromStock()
      else live.resetStock()
      say(`AI4ME: ${describeAction(input, action).spoken}`)
    }, cfg.execDelay)
    return () => {
      clearTimeout(timer)
      if (highlight !== undefined) clearTimeout(highlight)
    }
  }, [isAIPlaying, dealId, won, isDealing, showAI4ME, aiSpeed, analysis, paused])
}
