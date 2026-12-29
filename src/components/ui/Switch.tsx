/**
 * @module Switch
 * On/off setting. The whole row is the control, so it is easy to hit.
 */

import { useId } from 'react'

interface SwitchProps {
  checked: boolean
  onChange: (value: boolean) => void
  label: string
  /** What the setting does; read out after the label. */
  note?: string
}

export function Switch({ checked, onChange, label, note }: SwitchProps) {
  const noteId = useId()
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={note ? noteId : undefined}
        onClick={() => onChange(!checked)}
        className="switch"
      >
        <span>{label}</span>
        <span className="switch-track" aria-hidden="true" />
      </button>
      {note && <p id={noteId} className="menu-note">{note}</p>}
    </div>
  )
}
