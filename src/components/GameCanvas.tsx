import { motion } from 'framer-motion'
import { clsx } from 'clsx'
import type { GameLayout } from '../hooks/useGameScale'
import { DebugOverlay } from './DebugOverlay'
import { isDebugEnabled } from '../utils/debug'

interface GameCanvasProps {
  view: GameLayout
  children: React.ReactNode
}

/**
 * Full-screen felt with the scaled board centred in the room that the phone
 * controls and the device's safe areas leave free.
 *
 * All child layout uses logical canvas pixels; the CSS scale is applied only here.
 */
export function GameCanvas({ view, children }: GameCanvasProps) {
  const { scale, layout, isPhone, canvasW, canvasH } = view
  return (
    <div className="game-canvas-felt fixed inset-0 overflow-hidden">
      {isDebugEnabled() && <DebugOverlay />}
      <div className={clsx('board-area', isPhone && (layout === 'portrait' ? 'beside-bar' : 'beside-rail'))}>
        <motion.div
          className="shrink-0 relative overflow-visible"
          layoutRoot
          style={{ width: canvasW, height: canvasH, scale, transformOrigin: 'center center' }}
        >
          {children}
        </motion.div>
      </div>
    </div>
  )
}
