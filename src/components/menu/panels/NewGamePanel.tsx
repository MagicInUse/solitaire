/**
 * @module NewGamePanel
 * Starts a new deal or the same one again. Giving up a game in progress counts
 * as a loss, so that takes a second press.
 */

import { useState } from 'react'
import { isInProgress, isStarted, useGameStore } from '../../../store/useGameStore'
import { useOptionsStore } from '../../../store/useOptionsStore'
import { Button } from '../../ui/Button'
import { describeRules } from './describeRules'

export function NewGamePanel({ onClose }: { onClose: () => void }) {
  const newGame    = useGameStore((s) => s.newGame)
  const seed       = useGameStore((s) => s.seed)
  const inProgress = useGameStore(isInProgress)
  const started    = useGameStore(isStarted)
  const options    = useOptionsStore()
  const [confirming, setConfirming] = useState<'new' | 'restart' | null>(null)

  function start(kind: 'new' | 'restart') {
    if (inProgress && confirming !== kind) {
      setConfirming(kind)
      return
    }
    newGame(kind === 'restart' ? seed : undefined)
    onClose()
  }

  if (confirming) {
    return (
      <div className="flex flex-col gap-4" role="alert">
        <p className="text-white text-[14px] leading-relaxed">
          This gives up your current game and counts it as a loss.
        </p>
        <Button autoFocus onClick={() => setConfirming(null)}>Keep playing</Button>
        <Button variant="danger" onClick={() => start(confirming)}>
          {confirming === 'new' ? 'Give up and deal a new game' : 'Give up and restart this deal'}
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="menu-note">{describeRules(options)} You can change this under Rules.</p>
      <Button variant="primary" onClick={() => start('new')}>New game</Button>
      {started && seed && <Button onClick={() => start('restart')}>Restart this deal</Button>}
    </div>
  )
}
