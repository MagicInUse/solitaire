/**
 * @module ChoiceGroup
 * Pick one of a few options. Native radio buttons underneath, so arrow keys,
 * grouping and state all work the way every platform expects.
 */

import { useId, type ReactNode } from 'react'
import { clsx } from 'clsx'

export interface Choice<T> {
  value: T
  label: string
  /** One line on what the option does. */
  detail?: string
  /** Picture above or beside the label. */
  art?: ReactNode
}

interface ChoiceGroupProps<T> {
  legend: string
  note?: string
  value: T
  onChange: (value: T) => void
  choices: Choice<T>[]
  /** `row` for short labels side by side, `list` for options that need explaining. */
  layout?: 'row' | 'list' | 'grid'
  /** Fires on every click, including on the option already chosen. */
  onPress?: (value: T, timeStamp: number) => void
}

export function ChoiceGroup<T extends string | number>({
  legend, note, value, onChange, choices, layout = 'row', onPress,
}: ChoiceGroupProps<T>) {
  const id = useId()
  return (
    <fieldset className="flex flex-col gap-2 border-0 min-w-0" aria-describedby={note ? `${id}-note` : undefined}>
      <legend className="menu-heading">{legend}</legend>
      {note && <p id={`${id}-note`} className="menu-note">{note}</p>}
      <div className={clsx('choices', `choices-${layout}`)}>
        {choices.map(choice => (
          <label key={choice.value} className="choice" onClick={event => {
            if (event.target instanceof HTMLInputElement) onPress?.(choice.value, event.timeStamp)
          }}>
            <input
              type="radio"
              className="sr-only"
              name={id}
              checked={value === choice.value}
              onChange={() => onChange(choice.value)}
              aria-labelledby={`${id}-${choice.value}-name`}
              aria-describedby={choice.detail ? `${id}-${choice.value}` : undefined}
            />
            {choice.art && <span aria-hidden="true" className="flex">{choice.art}</span>}
            <span id={`${id}-${choice.value}-name`} className="choice-label">{choice.label}</span>
            {choice.detail && <span id={`${id}-${choice.value}`} className="menu-note">{choice.detail}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
