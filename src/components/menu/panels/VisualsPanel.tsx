/**
 * @module VisualsPanel
 * Theme, card backs, readability and animations.
 */

import { useRef } from 'react'
import { useOptionsStore } from '../../../store/useOptionsStore'
import { usePrefersReducedMotion } from '../../../hooks/useAnimations'
import { CARD_BACKS } from '../../../utils/cardBacks'
import { CardBack } from '../../CardBack'
import { Switch } from '../../ui/Switch'
import { ChoiceGroup } from '../../ui/ChoiceGroup'

export function VisualsPanel() {
  const options = useOptionsStore()
  const reducedMotion = usePrefersReducedMotion()
  const darkPresses = useRef<number[]>([])

  /** Easter egg: five quick presses on Dark. */
  function handleThemePress(theme: 'standard' | 'dark', now: number) {
    if (theme !== 'dark') return
    darkPresses.current = [...darkPresses.current.filter(at => now - at < 2000), now]
    if (darkPresses.current.length < 5) return
    darkPresses.current = []
    options.setColorScheme('cosmic')
  }

  return (
    <div className="flex flex-col gap-6">
      <ChoiceGroup
        legend="Theme"
        value={options.colorScheme === 'cosmic' ? 'dark' : options.colorScheme}
        onChange={options.setColorScheme}
        onPress={handleThemePress}
        choices={[{ value: 'standard', label: 'Green' }, { value: 'dark', label: 'Dark' }]}
      />
      <Switch checked={options.highContrastCards} onChange={options.setHighContrastCards} label="Easy-to-read cards"
        note="White cards with larger corners and strong red and black, in any theme." />
      <ChoiceGroup legend="Card back" layout="grid" value={options.cardBackId} onChange={options.setCardBackId}
        choices={CARD_BACKS.map(back => ({
          value: back.id,
          label: back.label,
          art: <span className="w-9.5 h-13.25"><CardBack id={back.id} small /></span>,
        }))} />
      <Switch checked={options.animationsEnabled} onChange={options.setAnimationsEnabled} label="Animations"
        note={reducedMotion
          ? 'Your device asks apps to reduce motion, so animations stay off here too.'
          : 'Turn off for instant card moves.'} />
    </div>
  )
}
