/**
 * @module RulesPanel
 * Everything that decides how a game plays and scores.
 */

import { isInProgress, useGameStore } from '../../../store/useGameStore'
import { useOptionsStore } from '../../../store/useOptionsStore'
import type { DrawMode, ScoringMode } from '../../../types/options'
import { ChoiceGroup, type Choice } from '../../ui/ChoiceGroup'

const SCORING: Choice<ScoringMode>[] = [
  { value: 'standard', label: 'Standard', detail: 'Starts at 1000. Moves, time and undos cost points; draw 3 pays half as much again.' },
  { value: 'vegas',    label: 'Vegas',    detail: 'Each deal costs $52. Every card on a foundation pays $5.' },
  { value: 'casual',   label: 'Casual',   detail: 'No score and no timer. Wins and losses still count.' },
]

const DRAW: Choice<DrawMode>[] = [
  { value: 1, label: 'Draw 1', detail: 'One card at a time.' },
  { value: 3, label: 'Draw 3', detail: 'Three at a time; only the top one can be played.' },
]

const RECYCLES: Choice<number | 'unlimited'>[] = [
  { value: 'unlimited', label: 'No limit' },
  { value: 3, label: '3' },
  { value: 2, label: '2' },
  { value: 1, label: '1' },
]

const UNDOS: Choice<number | 'unlimited'>[] = [
  { value: 'unlimited', label: 'No limit' },
  { value: 3, label: '3' },
  { value: 1, label: '1' },
  { value: 0, label: 'Off' },
]

export function RulesPanel() {
  const options = useOptionsStore()
  const inProgress = useGameStore(isInProgress)

  return (
    <div className="flex flex-col gap-6">
      {inProgress && (
        <p className="menu-callout">Changes here apply to your next game. The one you are playing keeps its rules.</p>
      )}
      <ChoiceGroup legend="Draw" choices={DRAW} value={options.drawMode} onChange={options.setDrawMode} />
      <ChoiceGroup
        legend="Turning the waste over"
        note="How many times you can go through the cards again once the stock is empty."
        choices={RECYCLES} value={options.stockRecycles} onChange={options.setStockRecycles}
      />
      <ChoiceGroup legend="Undo" note="How many times you can undo in one game."
        choices={UNDOS} value={options.undoLimit} onChange={options.setUndoLimit} />
      <ChoiceGroup legend="Scoring" layout="list" choices={SCORING} value={options.scoringMode} onChange={options.setScoringMode} />
    </div>
  )
}
