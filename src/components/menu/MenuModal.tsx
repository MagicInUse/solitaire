/**
 * @module MenuModal
 * Main game menu: one dialog with a tab per panel.
 */

import { useRef, type KeyboardEvent } from 'react'
import { Spade, BookOpen, CircleQuestionMark, Palette, Settings, Trophy, Lightbulb, type LucideIcon } from 'lucide-react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { NewGamePanel }     from './panels/NewGamePanel'
import { HowToPlayPanel }   from './panels/HowToPlayPanel'
import { RulesPanel }       from './panels/RulesPanel'
import { VisualsPanel }     from './panels/VisualsPanel'
import { OptionsPanel }     from './panels/OptionsPanel'
import { AssistPanel }      from './panels/AssistPanel'
import { StatsPanel }       from './panels/StatsPanel'

export type PanelId = 'new-game' | 'how-to-play' | 'rules' | 'assist' | 'visuals' | 'options' | 'stats'

const TABS: { id: PanelId; label: string; Icon: LucideIcon }[] = [
  { id: 'new-game',    label: 'New game',    Icon: Spade },
  { id: 'how-to-play', label: 'How to play', Icon: CircleQuestionMark },
  { id: 'rules',       label: 'Rules',       Icon: BookOpen },
  { id: 'assist',      label: 'Hints',       Icon: Lightbulb },
  { id: 'visuals',     label: 'Visuals',     Icon: Palette },
  { id: 'options',     label: 'Options',     Icon: Settings },
  { id: 'stats',       label: 'Stats',       Icon: Trophy },
]

interface MenuModalProps {
  open: boolean
  panel: PanelId
  onPanelChange: (panel: PanelId) => void
  onClose: () => void
  /** Present when a new version is ready to load. */
  onUpdate?: () => void
}

export function MenuModal({ open, panel, onPanelChange, onClose, onUpdate }: MenuModalProps) {
  const tabRefs = useRef<Partial<Record<PanelId, HTMLButtonElement | null>>>({})

  function handleTabKeyDown(event: KeyboardEvent) {
    const at = TABS.findIndex(tab => tab.id === panel)
    let next: number
    switch (event.key) {
      case 'ArrowDown': case 'ArrowRight': next = (at + 1) % TABS.length; break
      case 'ArrowUp': case 'ArrowLeft': next = (at - 1 + TABS.length) % TABS.length; break
      case 'Home': next = 0; break
      case 'End': next = TABS.length - 1; break
      default: return
    }
    event.preventDefault()
    onPanelChange(TABS[next].id)
    tabRefs.current[TABS[next].id]?.focus()
  }

  return (
    <Modal open={open} onClose={onClose} title="Menu" initialFocus='[role="tab"][aria-selected="true"]'>
      <div className="menu-layout">
        <div role="tablist" aria-label="Menu sections" className="menu-tabs" onKeyDown={handleTabKeyDown}>
          {TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              ref={(element) => { tabRefs.current[id] = element }}
              id={`menu-tab-${id}`}
              role="tab"
              aria-selected={panel === id}
              aria-controls={panel === id ? 'menu-panel' : undefined}
              tabIndex={panel === id ? 0 : -1}
              onClick={() => onPanelChange(id)}
              className="menu-tab"
            >
              <Icon size={16} strokeWidth={1.75} aria-hidden="true" className="shrink-0" />
              {label}
            </button>
          ))}
        </div>

        {/* The key resets the scroll position and any half-finished confirmation. */}
        <div key={panel} role="tabpanel" id="menu-panel" aria-labelledby={`menu-tab-${panel}`} tabIndex={0} className="menu-panel">
          {onUpdate && panel === 'new-game' && (
            <div className="flex items-center justify-between gap-3 mb-5">
              <p className="text-[14px] text-white">A new version is ready. Your game is kept.</p>
              <Button onClick={onUpdate}>Update</Button>
            </div>
          )}
          {panel === 'new-game'    && <NewGamePanel onClose={onClose} />}
          {panel === 'how-to-play' && <HowToPlayPanel />}
          {panel === 'rules'       && <RulesPanel />}
          {panel === 'assist'      && <AssistPanel />}
          {panel === 'visuals'     && <VisualsPanel />}
          {panel === 'options'     && <OptionsPanel />}
          {panel === 'stats'       && <StatsPanel />}
        </div>
      </div>
    </Modal>
  )
}
