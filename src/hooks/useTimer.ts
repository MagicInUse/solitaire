import { useEffect, useState } from 'react'
import { useGameStore } from '../store/useGameStore'

const SAVE_EVERY_SECONDS = 5

/**
 * This game's play time in whole seconds.
 *
 * Runs only while `active` and the tab is visible, picks up where the saved
 * game left off, and saves itself every few seconds and whenever it stops.
 */
export function useTimer(active: boolean): number {
  const dealId = useGameStore(s => s.dealId)
  const savedSeconds = useGameStore(s => s.elapsedSeconds)
  const [clock, setClock] = useState(() => ({ dealId, seconds: useGameStore.getState().elapsedSeconds }))
  if (clock.dealId !== dealId) setClock({ dealId, seconds: 0 })

  useEffect(() => {
    if (!active) return
    let base = useGameStore.getState().elapsedSeconds
    let since: number | null = null
    let saved = base
    const read = () => base + (since === null ? 0 : Math.floor((Date.now() - since) / 1000))
    const save = (seconds: number) => {
      if (seconds === saved || useGameStore.getState().dealId !== dealId) return
      saved = seconds
      useGameStore.getState().setElapsed(seconds)
    }
    const stop = () => {
      if (since === null) return
      base = read()
      since = null
      save(base)
    }
    const start = () => { if (since === null && !document.hidden) since = Date.now() }
    const onVisibility = () => { if (document.hidden) stop(); else start() }
    const tick = setInterval(() => {
      const seconds = read()
      setClock(current => current.dealId === dealId && current.seconds !== seconds ? { dealId, seconds } : current)
      if (seconds - saved >= SAVE_EVERY_SECONDS) save(seconds)
    }, 250)
    start()
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', stop)
    return () => {
      stop()
      clearInterval(tick)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', stop)
    }
  }, [active, dealId])

  return Math.max(savedSeconds, clock.dealId === dealId ? clock.seconds : 0)
}
