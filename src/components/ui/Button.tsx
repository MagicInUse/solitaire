/**
 * @module Button
 * Consistent button component used throughout the menu and overlays.
 *
 * Variants:
 * - `primary`  — solid; the one thing most people want here
 * - `ghost`    — outlined; everything else
 * - `danger`   — red; deletes something for good
 */

import type { ButtonHTMLAttributes } from 'react'
import { clsx } from 'clsx'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'ghost' | 'danger'
}

const VARIANTS = {
  primary: 'bg-white hover:bg-white/88 text-[#131f13] border-white',
  ghost:   'bg-white/5 hover:bg-white/14 text-white border-white/40',
  danger:  'bg-red-900/60 hover:bg-red-800/80 text-red-100 border-red-300/60',
}

export function Button({ variant = 'ghost', className, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={clsx(
        'min-h-11 px-5 py-2 rounded-lg border text-[14px] font-semibold transition-colors duration-150 cursor-pointer',
        'disabled:opacity-45 disabled:cursor-not-allowed',
        VARIANTS[variant], className,
      )}
      {...props}
    />
  )
}
