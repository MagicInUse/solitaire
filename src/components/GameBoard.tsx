import { DndContext, DragOverlay, MeasuringStrategy } from "@dnd-kit/core"
import { useEffect, useState } from "react"
import { LayoutGroup } from "framer-motion"
import { Coins, Star, Timer } from 'lucide-react'
import { clsx } from 'clsx'
import { canUndo as canUndoNow, isInProgress, undosLeft as undosLeftNow, useGameStore } from "../store/useGameStore"
import { useOptionsStore } from "../store/useOptionsStore"
import { useAnimationStore } from '../store/useAnimationStore'
import { say, show } from '../store/useStatusStore'
import { useAnimations }   from '../hooks/useAnimations'
import { useGameScale }    from "../hooks/useGameScale"
import { useTimer }        from "../hooks/useTimer"
import { useAIPlayer, useAutoPlaySwitch } from '../hooks/useAIPlayer'
import { useAutoComplete }     from '../controllers/useAutoComplete'
import { useBoardAnalysis }    from '../controllers/useBoardAnalysis'
import { useBoardKeyboard }    from '../controllers/useBoardKeyboard'
import { useDeadGameDetector } from '../controllers/useDeadGameDetector'
import { useGameController }   from '../controllers/useGameController'
import { useHintController }   from '../controllers/useHintController'
import { useStatsRecorder }    from '../controllers/useStatsRecorder'
import { isLegalDestination, type Destination } from '../controllers/interactions'
import { calculateScore, calculateVegasScore, formatVegasScore, formatTime } from "../utils/scoring"
import { visibleWaste }    from '../utils/layout'
import { TableauColumn }   from "./TableauColumn"
import { Foundation }      from "./Foundation"
import { StockPile }       from "./StockPile"
import { WastePile }       from "./WastePile"
import { RecycleAnimation } from './RecycleAnimation'
import { DragStack }       from "./DragStack"
import { GameActions }     from './GameActions'
import { GameCanvas }      from "./GameCanvas"
import { StatusLine }      from './StatusLine'
import { WinCascade }      from "./WinCascade"
import { WinDialog }       from './WinDialog'
import { DeadGameModal }   from "./DeadGameModal"
import type { PanelId }    from './menu/MenuModal'

interface GameBoardProps {
  /** A menu or dialog from outside the board is open: hold the clock and AI4ME. */
  covered: boolean
  onOpenMenu: (panel?: PanelId) => void
}

const KEYBOARD_HELP = 'Arrow keys move between piles and cards. Enter picks up a card and places it. ' +
  'Escape puts it back. F sends a card to its foundation. D draws, U undoes, H gives a hint, S reads the score. ' +
  'Question mark opens the full list.'

/**
 * Root game component — layout and wiring only.
 *
 * Moves live in useGameController, keyboard play in useBoardKeyboard, and the
 * rules in `src/engine/`.
 */
export function GameBoard({ covered, onOpenMenu }: GameBoardProps) {
  const {
    foundations, tableau, rules,
    newGame, won, isDealing, setDealing, dealId,
    moveCount, undosUsed, activeHint, undo, seed,
  } = useGameStore()
  const wasteLength = useGameStore(s => s.waste.length)
  const canUndo = useGameStore(canUndoNow)
  const undosLeft = useGameStore(undosLeftNow)
  const inProgress = useGameStore(isInProgress)
  const { deckLocation, cardBackId, hintsEnabled, showAI4ME, highlightLegalTargets } = useOptionsStore()
  const animationsEnabled = useAnimations()
  const view = useGameScale()
  const { scale, layout, isPhone, gap } = view

  const { autoCompleting, setAutoCompleting, canAutoComplete } = useAutoComplete()
  const autoPlay = useAutoPlaySwitch()
  const { isAIPlaying, setIsAIPlaying } = autoPlay
  const controller = useGameController(covered || autoCompleting, () => setIsAIPlaying(false))
  const { dragSourceInfo, dragOverInfo, selection, isRecycling } = controller
  const analysis = useBoardAnalysis(autoCompleting || won || isDealing || isRecycling || dragSourceInfo !== null)
  const { deadGame, dismissDeadGame } = useDeadGameDetector(analysis)
  const [dismissedWin, setDismissedWin] = useState<number | null>(null)
  const showDeadGame = deadGame && !won && !covered
  const showWin = won && dismissedWin !== dealId && !covered
  const paused = covered || showDeadGame || showWin
  const { handleHint, stockHinted } = useHintController(analysis)
  useAIPlayer(analysis, paused, autoPlay)

  const elapsed = useTimer(inProgress && !isDealing && !paused)
  useStatsRecorder()

  const scored = rules.scoringMode !== 'casual'
  const vegas = rules.scoringMode === 'vegas'
  const profit = calculateVegasScore(foundations.reduce((n, pile) => n + pile.length, 0))
  const score = vegas ? formatVegasScore(profit)
    : String(calculateScore({ drawMode: rules.drawMode, timeSeconds: elapsed, moves: moveCount, undosUsed }))
  const scoreLabel = vegas ? 'Profit' : 'Score'
  const profitClass = vegas ? profit >= 0 ? 'text-emerald-200' : 'text-red-100' : undefined

  // A drag blocks the buttons too, but too briefly to be worth dimming them for.
  const animating = isRecycling || isDealing || autoCompleting
  const busy = !!dragSourceInfo || animating

  function handleUndo() {
    if (busy) return
    if (!canUndoNow(useGameStore.getState())) {
      show(won ? 'The game is over.' : undosLeft <= 0 ? 'No undos left in this game.' : 'Nothing to undo.')
      return
    }
    controller.clearSelection()
    setIsAIPlaying(false)
    useAnimationStore.getState().setJustUndid(true)
    undo()
    requestAnimationFrame(() => useAnimationStore.getState().setJustUndid(false))
    say('Undone.')
  }

  function readStatus() {
    const board = useGameStore.getState()
    const home = board.foundations.reduce((n, pile) => n + pile.length, 0)
    show([
      scored && `${scoreLabel} ${score}, time ${formatTime(elapsed)}.`,
      `${moveCount} ${moveCount === 1 ? 'move' : 'moves'}.`,
      `Stock ${board.stock.length}, waste ${board.waste.length}, foundations ${home} of 52.`,
    ].filter(Boolean).join(' '))
  }

  function deal(nextSeed?: string) {
    controller.clearSelection()
    newGame(nextSeed)
  }

  function hint() {
    if (!busy && !won && hintsEnabled && !isAIPlaying) handleHint()
  }

  function toggleAI() {
    if (busy || won) return
    controller.clearSelection()
    setIsAIPlaying(playing => !playing)
  }

  function toggleAutoComplete() {
    if (isAIPlaying || (busy && !autoCompleting)) return
    controller.clearSelection()
    setAutoCompleting(running => !running)
  }

  const { boardRef, cursorId, onFocus, onKeyDown } = useBoardKeyboard(controller, {
    undo: handleUndo,
    hint,
    draw: controller.handleStockClick,
    status: readStatus,
    help: () => onOpenMenu('how-to-play'),
  }, paused)

  useEffect(() => {
    if (dealId > 0) say('New game dealt.')
  }, [dealId])
  useEffect(() => {
    if (won) say(`You win, in ${moveCount} moves.`)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [won])

  // Clear isDealing after the staggered deal animation (~1.1 s).
  useEffect(() => {
    if (!isDealing) return
    const id = setTimeout(() => setDealing(false), animationsEnabled ? 1100 : 0)
    return () => clearTimeout(id)
  }, [dealId, isDealing, setDealing, animationsEnabled])

  function targetHighlighted(dest: Destination) {
    const source = dragSourceInfo ?? selection
    return !!source && isLegalDestination(useGameStore.getState(), source, dest) &&
      (highlightLegalTargets || dragOverInfo?.toType === dest.toType && dragOverInfo.toIndex === dest.toIndex)
  }

  const actions = (
    <GameActions
      iconSize={isPhone ? 20 : 11}
      undoUnavailable={!canUndo || animating} undosLeft={undosLeft}
      showHint={hintsEnabled} hintBusy={analysis.status === 'pending' && !isAIPlaying} hintUnavailable={isAIPlaying || won || animating}
      showAI={showAI4ME} aiPlaying={isAIPlaying} aiThinking={isAIPlaying && analysis.status === 'pending'} aiUnavailable={won || animating}
      showAuto={canAutoComplete || autoCompleting} autoCompleting={autoCompleting}
      autoUnavailable={isAIPlaying || (animating && !autoCompleting)}
      onUndo={handleUndo} onHint={hint} onAI={toggleAI} onAuto={toggleAutoComplete}
      onMenu={isPhone ? () => { controller.clearSelection(); onOpenMenu() } : undefined}
    />
  )

  const fanned = visibleWaste(wasteLength, rules.drawMode)
  const gapClass = layout === 'portrait' ? 'gap-1.5' : 'gap-[18px]'

  const foundationEls = foundations.map((pile, i) => {
    const dest: Destination = { toType: 'foundation', toIndex: i }
    return (
      <Foundation
        key={i}
        index={i}
        pile={pile}
        dragSourceInfo={dragSourceInfo}
        scale={scale}
        onTap={controller.tapCard}
        onTapPile={() => controller.tapPile(dest)}
        cursorId={cursorId}
        selected={selection?.sourceType === 'foundation' && selection.sourceIndex === i}
        legalTarget={targetHighlighted(dest)}
        previewCard={dragOverInfo?.toType === 'foundation' && dragOverInfo.toIndex === i ? dragSourceInfo?.cards[0] : undefined}
        hinted={
          (activeHint?.toType === 'foundation' && activeHint.toIndex === i) ||
          (activeHint?.fromType === 'foundation' && activeHint.fromIndex === i)
        }
      />
    )
  })
  const spacer  = <div key="spacer" className="flex-1" />
  const stockEl = <StockPile key="stock" isRecycling={isRecycling} available={controller.stockAvailable}
    onClick={controller.handleStockClick} hinted={stockHinted} focusable={cursorId === 'stock'} />
  const wasteEl = isRecycling
    ? <div key="waste-placeholder" className={clsx('shrink-0 h-16.75', fanned <= 1 ? 'w-12' : fanned === 2 ? 'w-15.5' : 'w-19')} />
    : <WastePile key="waste" scale={scale} isDraggingNow={dragSourceInfo !== null} onTap={controller.tapCard}
        selected={selection?.sourceType === 'waste'} focusable={cursorId === 'waste'} />

  return (
    <main className="w-full h-full" onClick={event => {
      if (event.target instanceof Element && !controller.isGestureSuppressed() &&
        !event.target.closest('[data-card-id], [data-pile], button')) controller.clearSelection()
    }}>
      <h1 className="sr-only">Solitaire</h1>
      <p id="board-keys" className="sr-only">{KEYBOARD_HELP}</p>
      <LayoutGroup id="board">
      {/* DndContext is OUTSIDE GameCanvas so all dnd-kit coordinate math happens
          in screen space, not inside the CSS transform: scale() container. */}
      <DndContext
        sensors={controller.sensors}
        collisionDetection={controller.collisionDetection}
        accessibility={{ screenReaderInstructions: { draggable: '' }, announcements: {
          onDragStart: () => '', onDragOver: () => '', onDragEnd: () => '', onDragCancel: () => '',
        } }}
        onDragStart={controller.handleDragStart}
        onDragOver={controller.handleDragOver}
        onDragEnd={controller.handleDragEnd}
        onDragCancel={controller.handleDragCancel}
        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      >
        <GameCanvas view={view}>
          <div
            ref={boardRef}
            role="application"
            aria-label="Solitaire board"
            aria-describedby="board-keys"
            onFocus={onFocus}
            onKeyDown={onKeyDown}
            className="w-full h-full p-2.25 flex flex-col gap-1.5"
          >
            <div className={clsx('flex items-start h-16.75 shrink-0', gapClass)}>
              {deckLocation === 'left'
                ? [stockEl, wasteEl, spacer, ...foundationEls]
                : [...foundationEls, spacer, wasteEl, stockEl]}
            </div>

            {!isPhone && <>
              <div className="flex items-center h-6.5 shrink-0" data-drop-block>
                <dl className="hud">
                  {scored && <>
                    <div><dt><Timer size={11} strokeWidth={2} aria-hidden="true" /><span className="sr-only">Time</span></dt><dd>{formatTime(elapsed)}</dd></div>
                    <div className={profitClass}>
                      <dt>{vegas ? <Coins size={12} strokeWidth={1.75} aria-hidden="true" /> : <Star size={11} fill="currentColor" strokeWidth={0} aria-hidden="true" />}<span className="sr-only">{scoreLabel}</span></dt>
                      <dd>{score}</dd>
                    </div>
                  </>}
                  <div><dt>Moves</dt><dd>{moveCount}</dd></div>
                </dl>
                {actions}
              </div>
              <StatusLine className="text-white text-[10px] leading-3.5 h-3.5 shrink-0 truncate" />
            </>}

            <div className={clsx('flex items-start', gapClass)}>
              {tableau.map((pile, i) => {
                const dest: Destination = { toType: 'tableau', toIndex: i }
                return (
                  <TableauColumn
                    key={i}
                    colIndex={i}
                    pile={pile}
                    dragSourceInfo={dragSourceInfo}
                    scale={scale}
                    availableH={view.tableauH}
                    onTap={controller.tapCard}
                    onTapPile={() => controller.tapPile(dest)}
                    cursorId={cursorId}
                    selectedCardIndex={selection?.sourceType === 'tableau' && selection.sourceIndex === i ? selection.cardIndex : undefined}
                    legalTarget={targetHighlighted(dest)}
                    previewCards={dragOverInfo?.toType === 'tableau' && dragOverInfo.toIndex === i ? dragSourceInfo?.cards : undefined}
                    hintSourceCardIndex={activeHint?.fromType === 'tableau' && activeHint.fromIndex === i ? activeHint.cardIndex : undefined}
                    hintTarget={activeHint?.toType === 'tableau' && activeHint.toIndex === i}
                  />
                )
              })}
            </div>
          </div>

          <WinCascade active={won && dismissedWin !== dealId} foundations={foundations} canvasW={view.canvasW} canvasH={view.canvasH} />

          {/* Overlays the top row while waste cards fly back to stock. */}
          {isRecycling && (
            <RecycleAnimation
              visibleWasteCount={fanned}
              deckLocation={deckLocation}
              cardBackId={cardBackId}
              canvasW={view.canvasW}
              gap={gap}
              onComplete={controller.handleRecycleComplete}
            />
          )}
        </GameCanvas>

        {/* DragOverlay sits outside the canvas (screen space). */}
        <DragOverlay dropAnimation={animationsEnabled ? {
          duration: 140,
          easing: 'ease-out',
          // Do not restore dnd-kit's captured opacity over Framer Motion's live value.
          sideEffects: ({ active }) => {
            active.node.dataset.returning = 'true'
            return () => { delete active.node.dataset.returning }
          },
        } : null}>
          {dragSourceInfo && <DragStack cards={dragSourceInfo.cards} scale={scale} offsets={dragSourceInfo.offsets} />}
        </DragOverlay>
      </DndContext>
      </LayoutGroup>

      {isPhone && (
        <div className={clsx('phone-panel', layout === 'portrait' ? 'phone-bar' : 'phone-rail')} data-drop-block>
          <StatusLine className="phone-status" />
          <dl className="phone-stats">
            {scored && <>
              <div className={profitClass}><dt>{scoreLabel}</dt><dd>{score}</dd></div>
              <div><dt>Time</dt><dd>{formatTime(elapsed)}</dd></div>
            </>}
            <div><dt>Moves</dt><dd>{moveCount}</dd></div>
          </dl>
          {actions}
        </div>
      )}

      <DeadGameModal
        open={showDeadGame}
        canUndo={canUndo}
        onClose={dismissDeadGame}
        onUndo={() => { dismissDeadGame(); handleUndo() }}
        onRestart={() => deal(seed || undefined)}
        onNewGame={() => deal()}
      />
      <WinDialog
        open={showWin}
        onClose={() => setDismissedWin(dealId)}
        onNewGame={() => deal()}
        onRestart={() => deal(seed || undefined)}
      />
    </main>
  )
}
