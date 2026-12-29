/**
 * @module WinDialog
 * How the game went and what to do next. Always shown, whatever the animation
 * setting; the falling cards behind it are the optional part.
 */

import { Trophy } from 'lucide-react'
import { useGameStore } from '../store/useGameStore'
import { finalScore, formatTime, formatVegasScore } from '../utils/scoring'
import { Modal } from './ui/Modal'
import { Button } from './ui/Button'

interface WinDialogProps {
  open: boolean
  onClose: () => void
  onNewGame: () => void
  onRestart: () => void
}

export function WinDialog({ open, onClose, onNewGame, onRestart }: WinDialogProps) {
  const game = useGameStore()
  const { scoringMode } = game.rules
  const results = [
    ...(scoringMode === 'casual' ? [] : [
      { label: scoringMode === 'vegas' ? 'Profit' : 'Score', value: scoringMode === 'vegas' ? formatVegasScore(finalScore(game)) : finalScore(game) },
      { label: 'Time', value: formatTime(game.elapsedSeconds) },
    ]),
    { label: 'Moves', value: game.moveCount },
  ]

  return (
    <Modal open={open} onClose={onClose} title="You win!" icon={<Trophy size={22} aria-hidden="true" className="text-yellow-400" />}>
      <div className="p-5 flex flex-col gap-4 overflow-y-auto">
        <dl className="flex gap-2">
          {results.map(({ label, value }) => (
            <div key={label} className="stat-tile flex-1">
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {game.autoPlayed && (
          <p className="menu-note">AI4ME played part of this game, so it is not added to your stats.</p>
        )}
        <div className="flex flex-col gap-2.5">
          <Button variant="primary" onClick={onNewGame}>New game</Button>
          <Button onClick={onRestart}>Play this deal again</Button>
        </div>
      </div>
    </Modal>
  )
}
