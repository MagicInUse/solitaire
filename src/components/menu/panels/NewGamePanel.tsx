/**
 * @module NewGamePanel
 * Starts a new deal, the same one again or the one before it. Giving up a game in progress counts
 * as a loss, so that takes a second press.
 */

import { useState } from 'react'
import { isInProgress, isStarted, previousDeal, useGameStore } from '../../../store/useGameStore'
import { useOptionsStore } from '../../../store/useOptionsStore'
import { Button } from '../../ui/Button'
import { describeRules } from './describeRules'

type Start = 'new' | 'restart' | 'previous'

const GIVE_UP: Record<Start, string> = {
  new: 'Give up and deal a new game',
  restart: 'Give up and restart this deal',
  previous: 'Give up and replay the previous deal',
}

export function NewGamePanel({ onClose }: { onClose: () => void }) {
  const newGame    = useGameStore((s) => s.newGame)
  const seed       = useGameStore((s) => s.seed)
  const previous   = useGameStore(previousDeal)
  const inProgress = useGameStore(isInProgress)
  const started    = useGameStore(isStarted)
  const options    = useOptionsStore()
  const [asked, setAsked] = useState<Start | null>(null)
  const [confirming, setConfirming] = useState(false)

  function deal(kind: Start) {
    newGame({ new: undefined, restart: seed, previous: previous ?? undefined }[kind])
    onClose()
  }

  function start(kind: Start) {
    if (!inProgress) return deal(kind)
    setAsked(kind)
    setConfirming(true)
  }

  // The keys keep React from turning a button of one view into a button of the
  // other. It would hold on to the focus, and a second Enter would give up the game.
  if (confirming && asked) {
    return (
      <div key="confirm" className="flex flex-col gap-4" role="alert">
        <p className="text-white text-[14px] leading-relaxed">
          This gives up your current game and counts it as a loss.
        </p>
        <Button autoFocus onClick={() => setConfirming(false)}>Keep playing</Button>
        {/* It appears under the pointer, so the rest of a double-click must not press it. */}
        <Button variant="danger" onClick={(event) => { if (event.detail <= 1) deal(asked) }}>
          {GIVE_UP[asked]}
        </Button>
      </div>
    )
  }

  return (
    <div key="choose" className="flex flex-col gap-4">
      <p className="menu-note">{describeRules(options)} You can change this under Rules.</p>
      <Button variant="primary" autoFocus={asked === 'new'} onClick={() => start('new')}>New game</Button>
      {started && seed && (
        <Button autoFocus={asked === 'restart'} onClick={() => start('restart')}>Restart this deal</Button>
      )}
      {previous && (
        <Button autoFocus={asked === 'previous'} onClick={() => start('previous')}>Replay previous deal</Button>
      )}
    </div>
  )
}
