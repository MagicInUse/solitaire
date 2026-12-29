/**
 * @module DeadGameModal
 * Shown only after an exhaustive search of the visible cards finds no progress.
 */

import { Modal }           from './ui/Modal'
import { Button }          from './ui/Button'
import { BrokenCardIcon }  from './icons/BrokenCardIcon'

interface DeadGameModalProps {
  open: boolean
  canUndo: boolean
  onClose: () => void
  onUndo: () => void
  onRestart: () => void
  onNewGame: () => void
}

export function DeadGameModal({ open, canUndo, onClose, onUndo, onRestart, onNewGame }: DeadGameModalProps) {
  // The search can finish while the player is still pressing keys, so what gets
  // the focus must be harmless: never the button that gives up the game.
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="No moves left that help"
      icon={<BrokenCardIcon size={22} />}
      description={'Nothing you can see leads to another card on a foundation or a new card turned over.' +
        (canUndo ? ' Undoing a few moves may open another way.' : '')}
    >
      <div className="flex flex-col gap-2.5">
        {canUndo && <Button variant="primary" onClick={onUndo}>Undo last move</Button>}
        <Button onClick={onClose}>Keep looking</Button>
        <Button onClick={onRestart}>Restart this deal</Button>
        <Button onClick={onNewGame}>New game</Button>
      </div>
    </Modal>
  )
}
