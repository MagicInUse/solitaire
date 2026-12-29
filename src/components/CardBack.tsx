import { clsx } from 'clsx'
import vqLogo from '../assets/veriquery-logo.png'
import { getCardBack } from '../utils/cardBacks'

/** The back of a card, drawn to fill its parent. `small` is for the menu's previews. */
export function CardBack({ id, small = false }: { id: string; small?: boolean }) {
  const back = getCardBack(id)
  const inset = small ? 'inset-0.75' : 'inset-1'
  return (
    <div className={clsx('relative w-full h-full rounded-[5px] border card-outline-themed overflow-hidden flex items-center justify-center', `card-back-${back.id}`)}>
      <div className={clsx('absolute rounded-xs', inset, `card-back-${back.id}-inner`)} />
      <div className={clsx('absolute rounded-xs border z-2', inset, `card-back-${back.id}-border`)} />
      {back.showLogo ? (
        <img src={vqLogo} className={clsx('h-auto opacity-90 relative z-3', small ? 'w-3.5' : 'w-5')} alt="" draggable={false} />
      ) : back.CenterIcon ? (
        <back.CenterIcon size={small ? 12 : 16} fill="currentColor" strokeWidth={0} className="relative z-3 opacity-35" />
      ) : null}
    </div>
  )
}
