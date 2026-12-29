/**
 * @module OptionsPanel
 * How the board is controlled and laid out, and installing the app.
 */

import { useOptionsStore }   from '../../../store/useOptionsStore'
import { useInstallPrompt }  from '../../../hooks/useInstallPrompt'
import { Button }  from '../../ui/Button'
import { ChoiceGroup } from '../../ui/ChoiceGroup'

type TapMode = 'single-tap' | 'double-tap' | 'select'

const filled = (count: number) => Array.from({ length: count }, (_, i) =>
  <span key={i} className="w-3.5 h-5 rounded-[2px] bg-white/70" />)
const outlined = Array.from({ length: 4 }, (_, i) =>
  <span key={i} className="w-3.5 h-5 rounded-[2px] border border-white/60" />)
const schematic = (left: boolean) => (
  <span className="flex gap-0.5 w-full">
    {left ? filled(2) : outlined}<span className="flex-1" />{left ? outlined : filled(2)}
  </span>
)

export function OptionsPanel() {
  const { deckLocation, setDeckLocation, interactionMode, setInteractionMode,
    selectAndPlaceEnabled, setSelectAndPlaceEnabled } = useOptionsStore()
  const { canInstall, install } = useInstallPrompt()

  function setTapMode(mode: TapMode) {
    setSelectAndPlaceEnabled(mode === 'select')
    if (mode !== 'select') setInteractionMode(mode)
  }

  return (
    <div className="flex flex-col gap-6">
      <ChoiceGroup<TapMode>
        legend="Tapping a card"
        note="Dragging and the keyboard always work."
        layout="list"
        value={selectAndPlaceEnabled ? 'select' : interactionMode}
        onChange={setTapMode}
        choices={[
          { value: 'single-tap', label: 'Quick', detail: 'One tap sends a card to its foundation if it fits. If not, it is picked up for your next tap to place.' },
          { value: 'double-tap', label: 'Double tap', detail: 'One tap picks a card up. Two quick taps send it to its foundation.' },
          { value: 'select', label: 'Choose every move', detail: 'One tap picks a card up, the next places it. Nothing moves by itself.' },
        ]}
      />
      <ChoiceGroup legend="Stock and waste" value={deckLocation} onChange={setDeckLocation} choices={[
        { value: 'left', label: 'On the left', art: schematic(true) },
        { value: 'right', label: 'On the right', art: schematic(false) },
      ]} />
      {canInstall && (
        <section className="flex flex-col gap-2">
          <h3 className="menu-heading">Install</h3>
          <p className="menu-note">Put Solitaire on your home screen or desktop. It works offline.</p>
          <Button onClick={install}>Install app</Button>
        </section>
      )}
    </div>
  )
}
