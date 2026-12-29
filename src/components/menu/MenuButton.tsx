/**
 * @module MenuButton
 * Hamburger icon button — fixed to the bottom-left of the viewport. On phones
 * the menu button sits in the action bar instead.
 */

import { useGameScale } from '../../hooks/useGameScale'

interface MenuButtonProps {
  onClick: () => void
}

export function MenuButton({ onClick }: MenuButtonProps) {
  const { isPhone } = useGameScale()
  if (isPhone) return null
  return (
    <button
      type="button"
      aria-label="Open menu"
      title="Menu"
      onClick={onClick}
      className="fixed menu-button-safe-pos z-10 w-12 h-12 rounded-md bg-black/55 hover:bg-black/75 text-white transition-colors cursor-pointer border-0 flex items-center justify-center"
    >
      {/* Hamburger icon */}
      <svg
        width="18"
        height="13"
        viewBox="0 0 18 13"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect x="0" y="0"  width="18" height="2" rx="1" fill="currentColor" />
        <rect x="0" y="5.5" width="18" height="2" rx="1" fill="currentColor" />
        <rect x="0" y="11" width="18" height="2" rx="1" fill="currentColor" />
      </svg>
    </button>
  )
}
