/**
 * @module Modal
 * Animated dialog, portalled to `document.body`.
 *
 * While it is open the rest of the page is inert: it cannot be clicked, focused
 * or read. Focus starts inside, stays inside, and goes back to where it was —
 * or to the board, if that element is gone.
 */

import { createPortal } from 'react-dom'
import { useEffect, useId, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X } from 'lucide-react'
import { DURATION, EASE } from '../../constants/animations'
import { useAnimations } from '../../hooks/useAnimations'

interface ModalProps {
  open: boolean
  onClose: () => void
  title: string
  children: React.ReactNode
  icon?: React.ReactNode
  /** What the dialog has to say. Read out with the title when it opens. */
  description?: string
  /** Where focus starts. Defaults to the first control after the close button. */
  initialFocus?: string
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]'

/** What Tab would reach: one stop per radio group, and nothing taken out of the tab order. */
function tabStops(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(element =>
    element.tabIndex >= 0 && !(element instanceof HTMLInputElement && element.type === 'radio' && !element.checked))
}

let openModals = 0
function setPageInert(delta: 1 | -1) {
  openModals += delta
  const root = document.getElementById('root')
  if (root) root.inert = openModals > 0
}

export function Modal({ open, onClose, title, children, icon, description, initialFocus }: ModalProps) {
  const animationsEnabled = useAnimations()
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    if (!open) return
    const dialog = dialogRef.current
    const before = document.activeElement
    setPageInert(1)
    const start = (initialFocus && dialog?.querySelector<HTMLElement>(initialFocus)) ||
      (dialog && tabStops(dialog).find(element => !element.hasAttribute('data-close'))) || dialog
    start?.focus()
    // A control that removes itself takes the focus with it; keep it in here,
    // or Tab and Escape stop working.
    const observer = new MutationObserver(() => {
      if (document.activeElement === document.body) dialog?.focus()
    })
    if (dialog) observer.observe(dialog, { childList: true, subtree: true })
    return () => {
      observer.disconnect()
      setPageInert(-1)
      if (openModals > 0) return
      const back = before instanceof HTMLElement && before !== document.body && before.isConnected ? before
        : document.querySelector<HTMLElement>('[data-spot][tabindex="0"]')
      back?.focus({ preventScroll: true })
    }
  }, [open, initialFocus])

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      onClose()
      return
    }
    if (event.key !== 'Tab' || !dialogRef.current) return
    const stops = tabStops(dialogRef.current)
    const edge = event.shiftKey ? stops[0] : stops[stops.length - 1]
    if (!stops.length || document.activeElement === edge || document.activeElement === dialogRef.current) {
      event.preventDefault()
      ;(event.shiftKey ? stops[stops.length - 1] : stops[0])?.focus()
    }
  }

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="modal fixed inset-0 z-50 flex items-center justify-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={description ? descriptionId : undefined}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: animationsEnabled ? DURATION.base : 0 }}
          onKeyDown={handleKeyDown}
        >
          <div className="modal-backdrop absolute inset-0 bg-black/60" onClick={onClose} />

          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            className="modal-surface relative z-10 border rounded-2xl shadow-2xl w-full max-w-120 max-h-full mx-3 flex flex-col overflow-hidden outline-none"
            initial={animationsEnabled ? { scale: 0.94, opacity: 0, y: 10 } : false}
            animate={{ scale: 1,    opacity: 1, y: 0 }}
            exit={animationsEnabled ? { scale: 0.97, opacity: 0, y: 4 } : { opacity: 0 }}
            transition={{ duration: animationsEnabled ? DURATION.base : 0, ease: EASE.modal }}
          >
            <div className="flex items-center justify-between gap-3 pl-5 pr-2 py-1.5 border-b border-white/12 shrink-0">
              <h2 id={titleId} className="text-white text-[16px] font-semibold flex items-center gap-2">
                {icon}{title}
              </h2>
              <button
                type="button"
                aria-label="Close"
                data-close
                onClick={onClose}
                className="icon-button"
              >
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            {description
              ? <div className="p-5 flex flex-col gap-4 overflow-y-auto">
                  <p id={descriptionId} className="text-white/85 text-[14px] leading-relaxed">{description}</p>
                  {children}
                </div>
              : children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  )
}
