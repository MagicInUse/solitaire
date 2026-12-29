/**
 * @module AssistPanel
 * Help during play: hints, legal destinations and the AI4ME auto-player.
 */

import { useOptionsStore } from '../../../store/useOptionsStore'
import { Switch } from '../../ui/Switch'
import { ChoiceGroup } from '../../ui/ChoiceGroup'

export function AssistPanel() {
  const options = useOptionsStore()

  return (
    <div className="flex flex-col gap-6">
      <Switch checked={options.hintsEnabled} onChange={options.setHintsEnabled} label="Hints"
        note="Adds a Hint button that points out a good move and says what it is for." />
      <Switch checked={options.highlightLegalTargets} onChange={options.setHighlightLegalTargets} label="Show where cards can go"
        note="Outlines every pile that takes the card you are holding." />
      <Switch checked={options.showAI4ME} onChange={options.setShowAI4ME} label="AI4ME"
        note="Adds a button that plays the game for you. Press it again to take over. A game it helped to win is not added to your stats." />
      {options.showAI4ME && (
        <ChoiceGroup legend="AI4ME speed" value={options.aiSpeed} onChange={options.setAiSpeed} choices={[
          { value: 'slow', label: 'Slow' },
          { value: 'normal', label: 'Normal' },
          { value: 'fast', label: 'Fast' },
        ]} />
      )}
      <p className="menu-note">
        Hints and AI4ME play fair. They use only the cards you can see and the ones already turned over,
        never a hidden card, so a good move can still turn out badly.
      </p>
    </div>
  )
}
