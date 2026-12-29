import { Undo2, Lightbulb, Bot, Zap, Menu, LoaderCircle, type LucideIcon } from 'lucide-react'

interface ActionProps {
  Icon: LucideIcon
  label: string
  /** Name for screen readers when the label alone is not clear. */
  spoken?: string
  iconSize: number
  busy?: boolean
  pressed?: boolean
  /** Greyed out but still focusable and pressable: focus is not lost, and the handler can say why. */
  unavailable?: boolean
  onClick: () => void
}

function Action({ Icon, label, spoken, iconSize, busy = false, pressed, unavailable = false, onClick }: ActionProps) {
  const Shown = busy ? LoaderCircle : Icon
  return (
    <button
      type="button"
      className="game-action"
      onClick={onClick}
      aria-label={spoken}
      aria-pressed={pressed}
      aria-disabled={unavailable || undefined}
      aria-busy={busy || undefined}
      title={spoken}
    >
      <Shown size={iconSize} aria-hidden="true" className={busy ? 'animate-spin motion-reduce:animate-none' : undefined} />
      <span>{label}</span>
    </button>
  )
}

interface GameActionsProps {
  iconSize: number
  undoUnavailable: boolean
  /** Finite when the rules limit undo. */
  undosLeft: number
  showHint: boolean
  hintBusy: boolean
  hintUnavailable: boolean
  showAI: boolean
  aiPlaying: boolean
  aiThinking: boolean
  aiUnavailable: boolean
  showAuto: boolean
  autoCompleting: boolean
  autoUnavailable: boolean
  onUndo: () => void
  onHint: () => void
  onAI: () => void
  onAuto: () => void
  /** Present on phones, where the menu button lives in the same bar. */
  onMenu?: () => void
}

export function GameActions(props: GameActionsProps) {
  const { iconSize, undosLeft } = props
  const limited = undosLeft !== Infinity
  return (
    <div className="game-action-buttons" role="group" aria-label="Game controls">
      <Action Icon={Undo2} iconSize={iconSize} label={limited ? `Undo ${undosLeft}` : 'Undo'}
        spoken={limited ? `Undo, ${undosLeft} left` : 'Undo'}
        unavailable={props.undoUnavailable} onClick={props.onUndo} />
      {props.showHint && <Action Icon={Lightbulb} iconSize={iconSize} label="Hint" busy={props.hintBusy}
        unavailable={props.hintUnavailable} onClick={props.onHint} />}
      {props.showAI && <Action Icon={Bot} iconSize={iconSize} label={props.aiPlaying ? 'Stop' : 'AI4ME'}
        spoken={props.aiPlaying ? 'Stop AI4ME' : 'AI4ME, plays the game for you'}
        pressed={props.aiPlaying} busy={props.aiThinking}
        unavailable={props.aiUnavailable} onClick={props.onAI} />}
      {props.showAuto && <Action Icon={Zap} iconSize={iconSize} label={props.autoCompleting ? 'Stop' : 'Finish'}
        spoken={props.autoCompleting ? 'Stop finishing' : 'Finish, moves every card to the foundations'}
        pressed={props.autoCompleting} unavailable={props.autoUnavailable} onClick={props.onAuto} />}
      {props.onMenu && <Action Icon={Menu} iconSize={iconSize} label="Menu" onClick={props.onMenu} />}
    </div>
  )
}
