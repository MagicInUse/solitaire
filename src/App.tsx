import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { GameBoard }   from './components/GameBoard'
import { MenuButton }  from './components/menu/MenuButton'
import { MenuModal, type PanelId } from './components/menu/MenuModal'
import { LiveRegion }  from './components/StatusLine'
import { UpdateBanner } from './components/UpdateBanner'
import { Modal }       from './components/ui/Modal'
import { Button }      from './components/ui/Button'
import { isInProgress, useGameStore } from './store/useGameStore'
import { useOptionsStore } from './store/useOptionsStore'
import { readSeed } from './store/validation'

const UPDATE_CHECK_MS = 60 * 60 * 1000

/**
 * `?seed=<seed>` opens one particular deal. It is used once and then dropped
 * from the address, so refreshing continues the game instead of restarting it.
 */
function takeSeedFromAddress(): string | null {
  const url = new URL(window.location.href)
  if (!url.searchParams.has('seed')) return null
  const seed = readSeed(url.searchParams.get('seed'))
  url.searchParams.delete('seed')
  window.history.replaceState(window.history.state, '', url)
  return seed
}

export default function App() {
  const [menu, setMenu] = useState<{ open: boolean; panel: PanelId }>({ open: false, panel: 'new-game' })
  /** A deal from a link that would replace a game in progress. */
  const [offeredSeed, setOfferedSeed] = useState<string | null>(null)

  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      // Long-running sessions still hear about new versions. Being offline is not an error.
      if (registration) setInterval(() => { registration.update().catch(() => {}) }, UPDATE_CHECK_MS)
    },
  })
  const update = () => void updateServiceWorker(true)

  useEffect(() => {
    const seed = takeSeedFromAddress()
    const game = useGameStore.getState()
    if (!seed || seed === game.seed) return
    if (isInProgress(game)) queueMicrotask(() => setOfferedSeed(seed))
    else game.newGame(seed)
  }, [])

  // Lets a game be captured and replayed when reporting a problem.
  const seed = useGameStore(s => s.seed)
  useEffect(() => {
    ;(window as unknown as { __solitaireSeed?: string }).__solitaireSeed = seed
  }, [seed])

  const colorScheme = useOptionsStore(s => s.colorScheme)
  useEffect(() => {
    document.documentElement.dataset.theme = colorScheme
  }, [colorScheme])

  const openMenu = (panel: PanelId = 'new-game') => setMenu({ open: true, panel })

  return (
    <>
      <GameBoard covered={menu.open || offeredSeed !== null} onOpenMenu={openMenu} />
      <MenuButton onClick={() => openMenu()} />
      {needRefresh && <UpdateBanner onUpdate={update} />}
      <MenuModal
        open={menu.open}
        panel={menu.panel}
        onPanelChange={panel => setMenu({ open: true, panel })}
        onClose={() => setMenu(current => ({ ...current, open: false }))}
        onUpdate={needRefresh ? update : undefined}
      />
      <Modal
        open={offeredSeed !== null}
        onClose={() => setOfferedSeed(null)}
        title="Open this deal?"
        description="This link opens a particular deal. You have a game in progress; opening the deal gives it up and counts it as a loss."
      >
        <div className="flex flex-col gap-2.5">
          <Button variant="primary" onClick={() => setOfferedSeed(null)}>Keep my game</Button>
          <Button variant="danger" onClick={() => {
            useGameStore.getState().newGame(offeredSeed ?? undefined)
            setOfferedSeed(null)
          }}>Open the deal</Button>
        </div>
      </Modal>
      <LiveRegion />
    </>
  )
}
